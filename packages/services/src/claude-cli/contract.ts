/**
 * Kontrak publik claude-cli-service: dipakai pengaturan (T-207) dan runtime (T-209).
 * Fungsi dan kelas ada di `index.ts`; tipe hasil ada di `@zcode/shared/claude-cli`.
 */
import type { Event } from "@zcode/rpc";
import { ServiceChannels } from "@zcode/shared";
import type { ClaudeCliView } from "@zcode/shared/claude-cli";
import { createServiceDescriptor } from "../descriptors.js";

export type { FungsiJalan, HasilJalan, OpsiDeteksi } from "./claudeCliDeteksi.js";
export type { FungsiBukaLogin, HasilMulaiLogin, OpsiLogin, ProsesLogin } from "./claudeCliLogin.js";
export type {
  ClaudeCliView,
  HasilLoginClaude,
  KondisiClaudeCli,
  StatusLoginClaude,
} from "@zcode/shared/claude-cli";

export interface IClaudeCliService {
  readonly onDidChange: Event<ClaudeCliView>;
  /** Periksa ulang binary, versi, dan status login. */
  getView(): Promise<ClaudeCliView>;
  /** Jalankan `claude auth login`. Kembali saat tautan tercetak atau batas tunggu habis. */
  mulaiLogin(): Promise<ClaudeCliView>;
  /** Batalkan login yang sedang berjalan. */
  batalLogin(): Promise<ClaudeCliView>;
}

/** Hanya lokal desktop: binary `claude` ada di mesin user, bukan di remote. */
export const IClaudeCliService = createServiceDescriptor<IClaudeCliService>(
  ServiceChannels.ClaudeCli,
);
