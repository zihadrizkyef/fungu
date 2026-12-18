/**
 * Kontrak UI untuk mesin luar (Claude CLI, opencode). Hanya tipe dan data statis; tidak ada status.
 * Spec: docs/fungu/mesin-luar-agnostik.md (tabel Capability).
 */

/** Kemampuan yang dinyatakan tiap mesin. Nama tetap; dipakai UI dan runtime. */
export type ExternalEngineCapability =
  | "effort"
  | "steer"
  | "quota"
  | "quotaReactive"
  | "login"
  | "autoTitle"
  | "idleReap"
  | "retry";

/** Kesiapan model dari mesin luar; `checking` berarti daftar model masih dibaca. */
export type ExternalEngineModelReadiness = "checking" | "ready" | "missing";

export interface ExternalEngineUiDescriptor {
  providerId: string;
  capabilities: ReadonlySet<ExternalEngineCapability>;
}
