/**
 * Descriptor engine Qwen untuk lapisan ACP generik (docs/fungu/qwen-cli.md; tabel "Beda opencode
 * vs Qwen" di docs/fungu/qwen-cli-tasks.md Q1). Semua fakta khusus Qwen berkumpul di sini:
 * spawn `node <cli-entry.js> --acp` (resolver shim di `@zcode/shared/qwen-cli/node`),
 * `initialize` tanpa `_meta` child-session (Qwen tidak punya kanal sesi anak), pemilihan model
 * lewat `session/set_config_option` dengan modelId opaque `<base>(<authType>)`, parsing config
 * bentuk Qwen (configOptions = array string polos; result `session/load` = `{modes, models}`),
 * klasifikasi galat berbasis kode (`-32000` auth, `-32002` sesi hilang), dan fallback optionId
 * izin. Sesi/controller generik di `../acp-engine/` tidak menyebut qwen sama sekali.
 */
import { AcpRpcError } from "@zcode/shared/acp";
import {
  QWEN_ACP_INITIALIZE_PARAMS,
  QWEN_CLI_INTERACTION_PREFIX,
  QWEN_CLI_PROVIDER_ID,
  QWEN_PERMISSION_OPTION_FALLBACKS,
  QWEN_REASONING_EFFORT_CONFIG_ID,
  classifyQwenError,
  isQwenErrorRetryable,
  isQwenSessionLostError,
  qwenAutoAllows,
  qwenPolicyFromSessionMode,
  qwenSubscriptionQuotaFromErrorData,
  selectQwenModels,
  type QwenErrorCode,
  type QwenPolicy,
} from "@zcode/shared/qwen-cli";
import { QwenNotInstalledError, spawnQwenAcp } from "@zcode/shared/qwen-cli/node";
import {
  AcpTurnError,
  type AcpConfigSnapshot,
  type AcpEngineDescriptor,
  type AcpPolicy,
} from "../acp-engine/index.js";
import {
  registerQwenInteraction,
  registerQwenModeSync,
  registerQwenStop,
} from "./interactionBridge.js";
import { qwenQuestionAnswerExtras, qwenSelectPermissionOption } from "./qwenPermission.js";
import { qwenStreamHooks } from "./qwenStream.js";
import { readStoredQwenSession, writeStoredQwenSession } from "./sessionResume.js";

/** Proses `qwen --acp` yang menganggur selama ini ditutup (docs/fungu/qwen-cli.md, capability idleReap). */
export const QWEN_IDLE_PROCESS_TIMEOUT_MS = 10 * 60_000;

/**
 * Nilai `info.agent` pada pesan tersimpan milik engine (catch-up mengenali giliran darinya).
 * Sama dengan providerId, mengikuti pola `claude-cli`.
 */
export const QWEN_AGENT_NAME = QWEN_CLI_PROVIDER_ID;

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

const readString = (record: Record<string, unknown>, key: string): string | null => {
  const value = record[key];
  return typeof value === "string" && value !== "" ? value : null;
};

/**
 * Baca state config Qwen dari tiga bentuk nyata (probe Q0; parser configOptions opencode tidak
 * cocok — opsi Qwen array string polos, bukan `{value,name}`):
 * - `session/new`: `{models:{currentModelId,availableModels}, modes:{currentModeId}, configOptions:[...]}`;
 * - respons `session/set_config_option`: `{configOptions:[...daftar penuh terbaru...]}` —
 *   respons itu satu-satunya sumber `currentValue`, jangan asumsikan switch berhasil;
 * - `session/load`: `{modes, models}` (tanpa configOptions).
 *
 * ConfigOptions tak dikenal (`workflow_mode`) ditoleransi dan diabaikan; `reasoning_effort`
 * dipetakan ke field effort (Q15, capability `effort` = ya). Field yang tidak ada
 * mempertahankan `previous`.
 */
export function parseQwenConfig(
  result: Record<string, unknown>,
  previous: AcpConfigSnapshot,
): AcpConfigSnapshot {
  let modelIds = previous.modelIds;
  let currentModelId = previous.currentModelId;
  let currentModeId = previous.currentModeId;
  let effortIds = previous.effortIds;
  let currentEffortId = previous.currentEffortId;

  // `models`/`modes` ada di result `session/new` dan `session/load`.
  const available = selectQwenModels(result).map((model) => model.value);
  if (available.length > 0) modelIds = available;
  const models = asRecord(result.models);
  currentModelId = readString(models, "currentModelId") ?? currentModelId;
  const modes = asRecord(result.modes);
  currentModeId = readString(modes, "currentModeId") ?? currentModeId;

  // `configOptions` ada di result `session/new` dan setiap respons `set_config_option`.
  if (Array.isArray(result.configOptions)) {
    for (const entry of result.configOptions) {
      const option = asRecord(entry);
      if (option.id === "model") {
        const ids = Array.isArray(option.options)
          ? option.options.filter((value): value is string => typeof value === "string" && value !== "")
          : [];
        if (ids.length > 0) modelIds = ids;
        currentModelId = readString(option, "currentValue") ?? currentModelId;
      } else if (option.id === "mode") {
        currentModeId = readString(option, "currentValue") ?? currentModeId;
      } else if (option.id === QWEN_REASONING_EFFORT_CONFIG_ID) {
        // Q15: opsi Qwen array string polos (bukan `{value,name}`); respons set_config_option
        // adalah satu-satunya sumber currentValue.
        const levels = Array.isArray(option.options)
          ? option.options.filter((value): value is string => typeof value === "string" && value !== "")
          : [];
        if (levels.length > 0) effortIds = levels;
        currentEffortId = readString(option, "currentValue") ?? currentEffortId ?? null;
      }
    }
  }

  return {
    modelIds,
    currentModelId,
    currentModeId,
    ...(effortIds ? { effortIds } : {}),
    ...(currentEffortId !== undefined ? { currentEffortId } : {}),
  };
}

export const qwenDescriptor: AcpEngineDescriptor = {
  providerId: QWEN_CLI_PROVIDER_ID,
  agentName: QWEN_AGENT_NAME,
  agentLabel: "Qwen",
  logModule: "bootstrap.qwen_cli_runtime",
  errorType: "fungu.qwen.error",
  resultTurnPhase: "qwen_result",
  interactionPrefix: QWEN_CLI_INTERACTION_PREFIX,
  idleProcessTimeoutMs: QWEN_IDLE_PROCESS_TIMEOUT_MS,
  compactCommand: "/compress",
  // Tanpa `_meta` child-session dan tanpa capability fs/terminal: Qwen membaca/menulis disk
  // lokal sendiri dan shell jalan lokal (probe Q0; sama dengan opencode).
  initializeParams: QWEN_ACP_INITIALIZE_PARAMS,
  permissionOptionFallbacks: QWEN_PERMISSION_OPTION_FALLBACKS,
  streamHooks: qwenStreamHooks,
  // `spawnQwenAcp` menjalankan resolver shimnya sendiri (hasilnya pasangan `{command,args}`:
  // `node <cli-entry.js> --acp` di Windows). `StartAcpProcessOptions.command` (satu path) tidak
  // bisa menyatakan pasangan itu, jadi opsi `command` generik tidak dipakai di sini; override
  // binary lewat env `FUNGU_QWEN_BIN` (dihormati resolver) dan tes memakai seam `start`.
  startProcess: (options) =>
    spawnQwenAcp({
      cwd: options.cwd,
      ...(options.env ? { env: options.env } : {}),
      onNotification: options.onNotification,
      onRequest: options.onRequest,
    }),
  isNotInstalledError: (error) => error instanceof QwenNotInstalledError,
  classifyError: (message, rpcCode) => classifyQwenError(message, rpcCode),
  isRetryableError: (code) => isQwenErrorRetryable(code as QwenErrorCode),
  // Sempit sesuai kode Qwen: hanya `-32002` = sesi hilang (riwayat `~/.qwen/projects/.../chats/`
  // bisa dibersihkan user) → sesi baru + catch-up. Kegagalan `session/load` lain (mis. galat
  // internal) menggagalkan giliran, bukan diam-diam membuang riwayat (beda dari opencode yang
  // memperlakukan setiap kegagalan load sebagai sesi hilang).
  isSessionLostError: (error) => error instanceof AcpRpcError && isQwenSessionLostError(error.code),
  // Invariant (Q0): mode default binary ACP = `auto` (auto-approve aksi aman). Lapisan generik
  // menyetel mode policy secara eksplisit lewat `session/set_config_option` sebelum prompt
  // pertama karena `parseQwenConfig` melaporkan `currentModeId: "auto"` dari `session/new` —
  // tidak pernah mengandalkan default binary. Pemetaan final mode dikunci Q9 (policy Q4):
  // tanya→`default`, terima edit→`auto-edit`, guarded→`auto`, full access→`yolo`, plan→`plan`.
  policyFromSessionMode: (mode) => qwenPolicyFromSessionMode(mode),
  // Policy generik selalu berasal dari `qwenPolicyFromSessionMode`, jadi cast ini hanya
  // menyempitkan kembali tipe generik untuk helper shared (pola descriptor opencode).
  autoAllows: (policy, kind) => qwenAutoAllows(policy as QwenPolicy, kind),
  // Q9: allow_once dimenangkan ke `proceed_once` — `restore_previous` (allow_once pertama di
  // request keluar-plan) tidak pernah dipilih karena mode adalah wilayah Fungu (lihat invariant
  // di qwenPermission.ts). Pilihan lain cukup pilih-by-kind generik dari opsi nyata.
  selectPermissionOption: qwenSelectPermissionOption,
  // Kartu pertanyaan (`ask_user_question`): jawaban dikirim sebagai field top-level `answers`
  // berkunci indeks pertanyaan (docs/fungu/qwen-cli.md §Izin) — konversi milik engine, lapisan
  // generik hanya menggabungkannya ke respons.
  questionAnswerExtras: qwenQuestionAnswerExtras,
  parseConfig: (result, previous) => parseQwenConfig(result, previous),
  selectModel: async ({ client, sessionId, requestedModelId, config, applyResult }) => {
    if (config.modelIds.length === 0) {
      throw new AcpTurnError(
        "fungu.qwen.modelNotFound",
        "Qwen did not report any model. Run `qwen` in a terminal, sign in with `/auth` and select a model, then retry.",
      );
    }
    // modelId Qwen opaque (`<base>(<authType>)`); kosong = pertahankan model aktif engine.
    const wanted =
      requestedModelId && requestedModelId !== ""
        ? requestedModelId
        : (config.currentModelId ?? config.modelIds[0] ?? "");
    if (!config.modelIds.some((value) => value === wanted)) {
      throw new AcpTurnError(
        "fungu.qwen.modelNotFound",
        "This model is not offered by your Qwen account. Pick another model and retry.",
      );
    }
    if (wanted !== config.currentModelId) {
      const response = asRecord(
        await client.request("session/set_config_option", {
          sessionId,
          configId: "model",
          value: wanted,
        }),
      );
      applyResult(response);
    }
    return wanted;
  },
  // Q15 (capability `effort`): configOption `reasoning_effort` (category `thought_level`,
  // opsi none/low/medium/high per probe Q0). Aturan sama dengan model: respons
  // `set_config_option` adalah satu-satunya sumber `currentValue`. Nilai yang tidak ada di
  // daftar engine dilewati tanpa error (turn tidak boleh gagal hanya karena effort).
  selectEffort: async ({ client, sessionId, requestedEffort, config, applyResult }) => {
    const wanted = requestedEffort?.trim();
    if (!wanted) return null;
    const levels = config.effortIds ?? [];
    if (levels.length > 0 && !levels.includes(wanted)) return null;
    if (wanted === config.currentEffortId) return wanted;
    const response = asRecord(
      await client.request("session/set_config_option", {
        sessionId,
        configId: QWEN_REASONING_EFFORT_CONFIG_ID,
        value: wanted,
      }),
    );
    applyResult(response);
    return wanted;
  },
  // Q16 (capability `quota` reaktif): prompt ditolak `-32603` dengan
  // `data.subscriptionQuota {type:"subscription_quota", memberType, resetAt(unix s)}` saat
  // kredit langganan habis (qwen-code `#endFailedModelRound`). `resetAt` tidak diandalkan
  // untuk menyimpulkan jendela; jendela "weekly" mengikuti formatter Qwen (memberType
  // lite/plus/pro = kredit mingguan), selain itu "unknown".
  subscriptionQuotaFromError: (error) => {
    if (!(error instanceof AcpRpcError)) return null;
    const quota = qwenSubscriptionQuotaFromErrorData(error.data);
    if (!quota) return null;
    const weekly =
      quota.memberType !== null && ["lite", "plus", "pro"].includes(quota.memberType.toLowerCase());
    return {
      engine: QWEN_CLI_PROVIDER_ID,
      engineLabel: "Qwen",
      status: "exhausted",
      window: weekly ? "weekly" : "unknown",
      resetAt: quota.resetAt,
      plan: quota.memberType,
      updatedAt: new Date().toISOString(),
    };
  },
  registerStop: (sessionId, stop) => registerQwenStop(sessionId, stop),
  registerInteraction: (interactionId, responder) =>
    registerQwenInteraction(interactionId, responder),
  registerModeSync: (sessionId, sync) => registerQwenModeSync(sessionId, sync),
  readStoredEngineSessionId: async (store, sessionId) =>
    (await readStoredQwenSession(store, sessionId))?.qwenSessionId ?? null,
  writeStoredEngineSessionId: (store, sessionId, engineSessionId) =>
    writeStoredQwenSession(store, sessionId, { qwenSessionId: engineSessionId }),
  // Tanpa `createSubagents`: Qwen tidak punya kanal sesi anak — progres subagent datang sebagai
  // `tool_call_update` induk dengan `_meta.subagentProgress` dan disaring `qwenStream.qwenToolInfo`
  // (tidak pernah menjadi tool baru; kartu `Agent` induk tetap utuh).
};
