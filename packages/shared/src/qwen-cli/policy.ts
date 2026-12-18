/**
 * Helper policy murni engine Qwen: mode Fungu -> approval mode Qwen, siapa menjawab izin, dan
 * klasifikasi galat. Tanpa akses proses atau file (bagian node hidup di `node.ts`, Q5).
 */
import { claudePermissionModeFromSessionMode } from "../claude-cli/index.js";
import { QWEN_AUTH_ERROR_CODE, QWEN_SESSION_LOST_CODE } from "./contract.js";
import type { QwenErrorCode, QwenPolicy, QwenSubscriptionQuota } from "./contract.js";

/**
 * Literal optionId izin Qwen (`ToolConfirmationOutcome`, probe Q0). Invariant: lapisan ACP
 * generik memilih opsi by `kind` dari `options` yang benar-benar dikirim; optionId yang tidak
 * ditawarkan membuat Qwen melempar galat, jadi literal ini hanya fallback/dokumentasi.
 * `proceed_always` = allow_always untuk edit; exec/mcp/info memakai `proceed_always_project`
 * atau `proceed_always_user`. Keluar plan menawarkan `restore_previous`, `proceed_always`
 * ("auto-accept edits"), `proceed_once` ("manually approve"), `cancel` ("keep planning").
 */
export const QWEN_PERMISSION_OPTION_IDS = {
  allowOnce: "proceed_once",
  rejectOnce: "cancel",
  allowAlwaysEdit: "proceed_always",
  allowAlwaysExecProject: "proceed_always_project",
  allowAlwaysExecUser: "proceed_always_user",
  proceedOnceAndSwitchToDefault: "proceed_once_and_switch_to_default",
  restorePrevious: "restore_previous",
} as const;

/**
 * Fallback optionId bila satu request izin tidak membawa `kind` yang dikenali (dipakai
 * `AcpPermissionOptionFallbacks` descriptor, Q9). "Izinkan selalu" yang sesungguhnya = opsi
 * pertama ber-kind `allow_always` yang dikirim (exec: `proceed_always_project`).
 */
export const QWEN_PERMISSION_OPTION_FALLBACKS = {
  allowOnce: QWEN_PERMISSION_OPTION_IDS.allowOnce,
  allowAlways: QWEN_PERMISSION_OPTION_IDS.allowAlwaysEdit,
  rejectOnce: QWEN_PERMISSION_OPTION_IDS.rejectOnce,
} as const;

/**
 * Mode composer -> policy Qwen. Mode tak dikenal/absen = tanya (`default`), tidak pernah diam-
 * diam akses penuh. Kosakata mode dan alias dibagi dengan engine Claude
 * (`claudePermissionModeFromSessionMode`).
 *
 * Pemetaan final (dikunci Q9): tanya biasa -> `default`, terima edit otomatis -> `auto-edit`,
 * guarded/Autonomous -> `auto`, izinkan semua (dontAsk/yolo/full access) -> `yolo`,
 * plan -> `plan`; mode tanpa padanan -> `default` (dicatat di docs/fungu/qwen-cli.md §Izin).
 *
 * Keputusan Q9 `guarded` -> `auto` (mempertahankan keputusan sementara Q4): opencode memetakan
 * guarded ke auto-allow sisi KLIEN (`autoAllow:"all"`) karena tidak punya classifier sisi
 * engine — aproksimasi, bukan semantik asli. Qwen seperti Claude: mode `auto` = classifier
 * sisi engine (aksi aman lolos tanpa kartu, aksi berisiko tetap tanya) = persis semantik
 * guarded "Ask when there's risk" (lihat komentar `claudePermissionModeFromSessionMode`).
 * Probe Q0 mengonfirmasi: mode `auto` menyetujui sendiri aksi aman (tanpa `request_permission`)
 * dan `auto` termasuk dalam 5 approval-mode `--approval-mode`. Karena classifier Qwen yang
 * menyaring, `autoAllow` tetap `"none"` — Fungu tidak menambah auto-allow klien di atasnya.
 */
export function qwenPolicyFromSessionMode(mode: string | null | undefined): QwenPolicy {
  switch (claudePermissionModeFromSessionMode(mode)) {
    case "plan":
      return { agentMode: "plan", autoAllow: "none" };
    case "acceptEdits":
      return { agentMode: "auto-edit", autoAllow: "edits" };
    case "auto":
      return { agentMode: "auto", autoAllow: "none" };
    case "dontAsk":
    case "bypassPermissions":
      return { agentMode: "yolo", autoAllow: "all" };
    default:
      return { agentMode: "default", autoAllow: "none" };
  }
}

/** `true` bila policy menjawab request izin dengan kind tool ACP ini tanpa bertanya. */
export function qwenAutoAllows(policy: QwenPolicy, kind: string | undefined): boolean {
  if (policy.autoAllow === "all") return true;
  return policy.autoAllow === "edits" && kind === "edit";
}

/** `qwen --version` mencetak versi (mis. `0.29.8`); `null` bila tidak ditemukan. */
export function parseQwenVersion(stdout: string): string | null {
  const match = /(\d+\.\d+\.\d+(?:[-+.\w]*)?)/.exec(stdout);
  return match?.[1] ?? null;
}

/**
 * Memetakan galat JSON-RPC (atau teks kegagalan spawn/exit) ke galat Fungu stabil. Beda dengan
 * opencode (klasifikasi berbasis teks), galat auth Qwen dikenali dari kode `-32000` (probe Q0).
 */
export function classifyQwenError(
  message: string,
  rpcCode?: number,
): { code: QwenErrorCode; message: string } {
  const text = message.trim();
  if (/enoent|not installed|command not found|is not recognized/i.test(text)) {
    return {
      code: "fungu.qwen.notInstalled",
      message:
        "Qwen Code is not installed. Run `npm install -g @qwen-code/qwen-code`, sign in with `qwen` → `/auth`, then retry.",
    };
  }
  if (
    rpcCode === QWEN_AUTH_ERROR_CODE ||
    /authentication required|authentication failed|not authenticated|unauthorized/i.test(text)
  ) {
    return {
      code: "fungu.qwen.authRequired",
      // Petunjuk wajib menyebut pemilihan model/provider di /auth, bukan hanya sign-in:
      // kredensial saja tanpa settings.json `security.auth.selectedType` tetap ditolak (Q0).
      message:
        "Qwen needs you to sign in. Run `qwen` in a terminal, then `/auth` to sign in and select a model, then retry.",
    };
  }
  if (/exit code|exited with code|sigterm|sigkill|process stopped/i.test(text)) {
    return {
      code: "fungu.qwen.processExited",
      message: `qwen stopped: ${text.slice(0, 300)}`,
    };
  }
  return {
    code: "fungu.qwen.error",
    message: text === "" ? "Qwen could not answer. Try again." : text.slice(0, 500),
  };
}

/** Galat yang tidak bisa diperbaiki retry: user harus memasang/login `qwen` dulu. */
export function isQwenErrorRetryable(code: QwenErrorCode): boolean {
  return code !== "fungu.qwen.notInstalled" && code !== "fungu.qwen.authRequired";
}

/**
 * `true` bila `session/load` gagal karena sesi hilang (`-32002`) → sesi baru + catch-up penuh
 * (riwayat hidup di `~/.qwen/projects/<project_id>/chats/`, bisa dibersihkan user).
 */
export function isQwenSessionLostError(rpcCode: number | undefined): boolean {
  return rpcCode === QWEN_SESSION_LOST_CODE;
}

/**
 * Membaca sinyal kuota langganan dari `data` galat JSON-RPC prompt (Q16, reaktif). Bentuk
 * nyata (qwen-code `acpAgent.#endFailedModelRound` → `RequestError(-32603, …, {details,
 * subscriptionQuota})`, dibaca `subscriptionQuotaFromError`):
 * `data.subscriptionQuota {type:"subscription_quota", memberType?, resetAt?(unix detik),
 * requestId?}`. Lenient: bentuk tak dikenal → `null`, tidak pernah melempar.
 */
export function qwenSubscriptionQuotaFromErrorData(data: unknown): QwenSubscriptionQuota | null {
  if (typeof data !== "object" || data === null) return null;
  const quota = (data as Record<string, unknown>).subscriptionQuota;
  if (typeof quota !== "object" || quota === null) return null;
  const record = quota as Record<string, unknown>;
  if (record.type !== "subscription_quota") return null;
  const memberType =
    typeof record.memberType === "string" && record.memberType !== "" ? record.memberType : null;
  let resetAt: string | null = null;
  if (typeof record.resetAt === "number" && Number.isInteger(record.resetAt) && record.resetAt > 0) {
    const date = new Date(record.resetAt * 1000);
    if (Number.isFinite(date.getTime())) resetAt = date.toISOString();
  }
  if (memberType === null && resetAt === null) return null;
  return { memberType, resetAt };
}
