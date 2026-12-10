/**
 * Helper policy murni engine Qwen: mode Fungu -> approval mode Qwen, siapa menjawab izin, dan
 * klasifikasi galat. Tanpa akses proses atau file (bagian node hidup di `node.ts`, Q5).
 */
import { claudePermissionModeFromSessionMode } from "../claude-cli/index.js";
import { QWEN_AUTH_ERROR_CODE, QWEN_SESSION_LOST_CODE } from "./contract.js";
import type { QwenErrorCode, QwenPolicy } from "./contract.js";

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
 * (`claudePermissionModeFromSessionMode`). Pemetaan final diverifikasi Q9.
 *
 * Beda dengan opencode: opencode tidak punya classifier sisi engine sehingga `guarded`
 * (Autonomous) jatuh ke auto-allow klien; Qwen punya mode `auto` ("auto-approve aksi aman,
 * tanya aksi berisiko") yang semantiknya persis `guarded`, jadi `guarded` dipetakan ke `auto`
 * dan hanya dontAsk/bypassPermissions (Full access) yang memakai `yolo`.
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
