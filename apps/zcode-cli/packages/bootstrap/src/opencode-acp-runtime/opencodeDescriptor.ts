/**
 * Descriptor engine opencode untuk lapisan ACP generik (docs/fungu/opencode-subscription.md;
 * tabel "Beda opencode vs Qwen" di docs/fungu/qwen-cli-tasks.md Q1). Semua fakta khusus
 * opencode berkumpul di sini: spawn `opencode acp` (resolver binary + env izin di
 * `@zcode/shared/opencode/node`), `initialize` dengan `_meta` kanal child-session, pemilihan
 * model lewat `session/set_config_option`, parsing `configOptions`, klasifikasi galat berbasis
 * teks, fallback optionId izin, dan tracker subagent. Sesi/controller generik di
 * `../acp-engine/` tidak menyebut opencode sama sekali.
 */
import {
  ACP_INITIALIZE_PARAMS,
  OPENCODE_CHILD_UPDATE_METHOD,
  OPENCODE_INTERACTION_PREFIX,
  OPENCODE_PROVIDER_ID,
  classifyOpencodeError,
  isOpencodeErrorRetryable,
  opencodeAutoAllows,
  opencodePolicyFromSessionMode,
  parseAcpConfigOptions,
  parseOpencodeChildUpdate,
  selectOpencodeModels,
  type OpencodeErrorCode,
  type OpencodePolicy,
} from "@zcode/shared/opencode";
import { OpencodeNotInstalledError, startOpencodeAcp } from "@zcode/shared/opencode/node";
import {
  AcpTurnError,
  type AcpEngineDescriptor,
  type AcpPolicy,
} from "../acp-engine/index.js";
import {
  registerOpencodeInteraction,
  registerOpencodeModeSync,
  registerOpencodeStop,
} from "./interactionBridge.js";
import { opencodePermissionOptionFallbacks } from "./opencodePermission.js";
import { OpencodeSubagentTracker } from "./opencodeSubagent.js";
import { opencodeStreamHooks } from "./opencodeStream.js";
import { OPENCODE_AGENT_NAME } from "./opencodeTurn.js";
import { readStoredOpencodeSession, writeStoredOpencodeSession } from "./sessionResume.js";

/** Proses `opencode acp` yang menganggur selama ini ditutup (docs/fungu/opencode-subscription.md §2). */
export const OPENCODE_IDLE_PROCESS_TIMEOUT_MS = 10 * 60_000;

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

/**
 * Policy generik selalu berasal dari `opencodePolicyFromSessionMode`, jadi agentMode-nya pasti
 * `"build" | "plan"`; cast ini menyempitkan kembali tipe generik untuk helper shared.
 */
const asOpencodePolicy = (policy: AcpPolicy): OpencodePolicy => policy as OpencodePolicy;

export const opencodeDescriptor: AcpEngineDescriptor = {
  providerId: OPENCODE_PROVIDER_ID,
  agentName: OPENCODE_AGENT_NAME,
  agentLabel: "opencode",
  logModule: "bootstrap.opencode_acp_runtime",
  errorType: "fungu.opencode.error",
  resultTurnPhase: "opencode_result",
  interactionPrefix: OPENCODE_INTERACTION_PREFIX,
  idleProcessTimeoutMs: OPENCODE_IDLE_PROCESS_TIMEOUT_MS,
  compactCommand: "/compact",
  // Memuat `_meta` opt-in kanal child-session subagent (docs/fungu/subagent-panel-claude.md).
  initializeParams: ACP_INITIALIZE_PARAMS,
  permissionOptionFallbacks: opencodePermissionOptionFallbacks,
  streamHooks: opencodeStreamHooks,
  startProcess: startOpencodeAcp,
  isNotInstalledError: (error) => error instanceof OpencodeNotInstalledError,
  classifyError: (message, rpcCode) => classifyOpencodeError(message, rpcCode),
  isRetryableError: (code) => isOpencodeErrorRetryable(code as OpencodeErrorCode),
  // Perilaku T10 yang sudah teruji: SETIAP kegagalan `session/load` (proses masih hidup)
  // diperlakukan sebagai sesi hilang — v2.4.3 menjawab `-32602 session not found`, dan riwayat
  // penuh tetap dipulihkan lewat catch-up, jadi klasifikasi sempit tidak mengubah hasil.
  isSessionLostError: () => true,
  policyFromSessionMode: (mode) => opencodePolicyFromSessionMode(mode),
  autoAllows: (policy, kind) => opencodeAutoAllows(asOpencodePolicy(policy), kind),
  parseConfig: (result, previous) => {
    // v2.4.3: model/mode hidup di `configOptions` hasil `session/new`/`session/load` dan di
    // setiap respons `set_config_option`; `effort` (thought_level) ditoleransi dan diabaikan.
    const config = parseAcpConfigOptions(result.configOptions);
    if (config.length === 0) return previous;
    return {
      modelIds: selectOpencodeModels(config).map((model) => model.value),
      currentModelId:
        config.find((option) => option.id === "model")?.currentValue ?? previous.currentModelId,
      currentModeId:
        config.find((option) => option.id === "mode")?.currentValue ?? previous.currentModeId,
    };
  },
  selectModel: async ({ client, sessionId, requestedModelId, config, applyResult }) => {
    if (config.modelIds.length === 0) {
      throw new AcpTurnError(
        "fungu.opencode.modelNotFound",
        "opencode did not report any model. Check your opencode setup, then retry.",
      );
    }
    const wanted =
      requestedModelId && requestedModelId !== ""
        ? requestedModelId
        : (config.currentModelId ?? config.modelIds[0] ?? "");
    if (!config.modelIds.some((value) => value === wanted)) {
      throw new AcpTurnError(
        "fungu.opencode.modelNotFound",
        "This model is not offered by your opencode. Pick another model and retry.",
      );
    }
    if (wanted !== config.currentModelId) {
      // v2.4.3: `session/set_config_option` menjawab dengan `configOptions` lengkap; respons itu
      // sumber `currentValue` (T0), bukan asumsi bahwa perpindahan berhasil.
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
  registerStop: (sessionId, stop) => registerOpencodeStop(sessionId, stop),
  registerInteraction: (interactionId, responder) =>
    registerOpencodeInteraction(interactionId, responder),
  registerModeSync: (sessionId, sync) => registerOpencodeModeSync(sessionId, sync),
  readStoredEngineSessionId: async (store, sessionId) =>
    (await readStoredOpencodeSession(store, sessionId))?.opencodeSessionId ?? null,
  writeStoredEngineSessionId: (store, sessionId, engineSessionId) =>
    writeStoredOpencodeSession(store, sessionId, { opencodeSessionId: engineSessionId }),
  createSubagents: (ctx) => {
    const tracker = new OpencodeSubagentTracker({
      openChildSession: ctx.openChildSession,
      sessionStore: ctx.sessionStore,
      workingDirectory: ctx.workingDirectory,
      logger: ctx.logger,
      streamHooks: ctx.streamHooks,
    });
    return {
      onParentUpdate: (turn, update) => tracker.onParentUpdate(ctx.port, turn, update),
      onNotification: (method, params) => {
        // Kanal anak opencode memakai method sendiri dan bisa tiba tanpa giliran induk aktif
        // (subagent latar selesai setelah prompt induk). Replay load induk tetap ditelan.
        if (method !== OPENCODE_CHILD_UPDATE_METHOD) return false;
        if (ctx.isReplaying()) return true;
        const child = parseOpencodeChildUpdate(params);
        if (child) tracker.onChildUpdate(ctx.port, child);
        return true;
      },
      closeAll: (status) => tracker.closeAll(ctx.port, status),
    };
  },
};
