/**
 * Kontrak publik modul domain Qwen Code CLI Fungu (docs/fungu/qwen-cli.md): tipe dan konstanta
 * untuk chat lewat proses `qwen --acp` milik user (Agent Client Protocol, JSON-RPC 2.0 over
 * stdio). Data kredensial/akun tidak pernah masuk tipe ini: Fungu tidak membaca berkas auth
 * Qwen (`~/.qwen/subscription_credentials.json`, `~/.qwen/settings.json` milik CLI user).
 */

/** Id provider pseudo untuk model Qwen di `modelSelection.providerId`. */
export const QWEN_CLI_PROVIDER_ID = "qwen-cli";

/** Tipe entri session-store generik yang menyimpan id sesi ACP Qwen (tanpa perubahan schema). */
export const QWEN_CLI_SESSION_ENTRY_TYPE = "fungu:qwen-cli-session-id";

/** Prefiks id interaksi untuk permintaan izin yang dijawab proses `qwen`. */
export const QWEN_CLI_INTERACTION_PREFIX = "qwen:";

/** Variabel env yang meng-override path binary `qwen` (dipakai resolver `node.ts`, Q5). */
export const QWEN_CLI_BINARY_ENV = "FUNGU_QWEN_BIN";

/** State binary `qwen` di mesin user. */
export type QwenStatus =
  | { installed: false; reason: "not-found" | "failed" }
  | { installed: true; version: string | null };

/** Kosakata approval-mode Qwen (qwen 0.29.8, choices `--approval-mode`). */
export const QWEN_APPROVAL_MODES = ["plan", "default", "auto-edit", "auto", "yolo"] as const;

export type QwenApprovalMode = (typeof QWEN_APPROVAL_MODES)[number];

/**
 * Mode sesi ACP yang baru dibuat. Invariant: Fungu wajib menyetel mode policy secara eksplisit
 * setelah `session/new` dan tidak boleh mengandalkan default binary ini — `auto` menyetujui
 * sendiri aksi aman sehingga kartu izin tidak muncul (probe Q0; docs/fungu/qwen-cli.md
 * §Perilaku produk 2).
 */
export const QWEN_DEFAULT_ACP_MODE: QwenApprovalMode = "auto";

/**
 * Kode JSON-RPC galat auth dari `session/new`: "Authentication required: …" (belum login) dan
 * "Authentication failed: …" (refresh gagal). `initialize` tidak pernah menolak walau belum
 * login (probe Q0), jadi kode ini satu-satunya sinyal needsLogin yang andal.
 */
export const QWEN_AUTH_ERROR_CODE = -32000;

/** Kode JSON-RPC `session/load` saat sesi sudah tidak ada (bandingkan: opencode `-32602`). */
export const QWEN_SESSION_LOST_CODE = -32002;

/**
 * Params `initialize` yang dikirim Fungu (dipakai fetch daftar model Q6 dan descriptor engine Q7).
 * Tanpa capability `fs`/`terminal`: Qwen membaca/menulis disk lokal sendiri dan shell jalan
 * lokal (sama dengan opencode, probe Q0). Tanpa `_meta` child-session: Qwen tidak punya kanal
 * sesi anak — progres subagent datang sebagai `tool_call_update` induk (`_meta.subagentProgress`).
 */
export const QWEN_ACP_INITIALIZE_PARAMS = {
  protocolVersion: 1,
  clientCapabilities: {
    fs: { readTextFile: false, writeTextFile: false },
    terminal: false,
  },
  clientInfo: { name: "fungu", version: "1" },
} as const;

/** Satu model Qwen untuk composer (dari `models.availableModels`). */
export interface QwenModel {
  /**
   * modelId opaque untuk `session/set_config_option` (`model`). Id berlangganan berformat
   * `<base>(<authType>)`, mis. `qwen4-max(qwen-subscription)` — perlakukan sebagai string
   * opaque; pecah hanya lewat `parseQwenModelId`.
   */
  value: string;
  /** Nama tampilan dari Qwen, mis. "Qwen4-Max". */
  label: string;
  /** Base model id tanpa sufiks auth (`qwen4-max`); id utuh bila tanpa tanda kurung. */
  baseModelId: string;
  /** Auth type di dalam tanda kurung (`qwen-subscription`); `null` bila tidak ada. */
  authType: string | null;
}

/**
 * Daftar model untuk composer. `source` menandakan bagaimana daftar diperoleh:
 * `qwen` = jawaban nyata; `needs-login` = `session/new` menolak dengan `-32000` (user belum
 * login atau belum memilih model/provider lewat `/auth` — status, bukan galat; probe Q0);
 * `unavailable` = tidak terpasang, tidak menjawab, atau timeout.
 */
export interface QwenModelList {
  source: "qwen" | "needs-login" | "unavailable";
  models: QwenModel[];
}

/** Kode `TurnError.error.code` yang diproduksi engine Qwen. */
export type QwenErrorCode =
  | "fungu.qwen.notInstalled"
  | "fungu.qwen.authRequired"
  | "fungu.qwen.modelNotFound"
  | "fungu.qwen.processExited"
  | "fungu.qwen.error";

/** Bagaimana mode sesi Fungu dipetakan ke Qwen (approval mode + siapa menjawab izin). */
export interface QwenPolicy {
  /** Approval mode Qwen (config option `mode` / `--approval-mode`). */
  agentMode: QwenApprovalMode;
  /**
   * Siapa menjawab `session/request_permission` sisi klien: `none` = user (edit dan exec),
   * `edits` = edit di-auto-allow dan exec tetap tanya, `all` = semua di-auto-allow. Bentuknya
   * sama dengan policy opencode supaya lapisan ACP generik memperlakukan kedua engine seragam.
   */
  autoAllow: "none" | "edits" | "all";
}
