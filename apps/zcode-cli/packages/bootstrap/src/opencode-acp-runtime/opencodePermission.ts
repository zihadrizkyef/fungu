/**
 * Bagian khusus opencode dari penanganan izin ACP (docs/fungu/opencode-subscription.md).
 * Logika generik — pilih opsi by kind (`allow_once`/`allow_always`/`reject_once`), bentuk
 * jawaban `{outcome:{outcome:"selected",optionId}}`, dialog `PermissionRequested`/`Resolved`/
 * `Denied`, auto-allow per policy — hidup di `../acp-engine/acpPermission.ts` (Q3b).
 *
 * opencode is started with an "ask for every edit and shell command" config (T0), so every such
 * tool call arrives as `session/request_permission` and Fungu decides by the session mode:
 * auto-allow (guarded edits, full access) or ask the user. Allow -> option `allow_once` (or
 * `allow_always` when the user asked to remember), deny -> `reject_once` (opencode then ends the
 * turn as cancelled).
 */
import type { AcpPermissionOptionFallbacks } from "../acp-engine/index.js";

/**
 * opencode v2.4.3 (T0) mengirim ketiga kind dengan optionId persis `once`/`always`/`reject`;
 * literal ini hanya fallback bila satu request tidak membawa `kind` yang dikenali.
 */
export const opencodePermissionOptionFallbacks: AcpPermissionOptionFallbacks = {
  allowOnce: "once",
  allowAlways: "always",
  rejectOnce: "reject",
};
