/**
 * Kontrak publik claude-cli-service: dipakai pengaturan (T-207) dan runtime (T-209).
 * Fungsi dan kelas ada di `index.ts`; tipe hasil ada di `@zcode/shared/claude-cli`.
 */
import type { Event } from "@zcode/rpc";
import { ServiceChannels } from "@zcode/shared";
import type {
  ClaudeCliView,
  DaftarModelClaudeView,
  PerintahClaudeCli,
} from "@zcode/shared/claude-cli";
import { createServiceDescriptor } from "../descriptors.js";

export type { FungsiJalan, HasilJalan, OpsiDeteksi } from "./claudeCliDeteksi.js";
export type { FungsiBukaLogin, HasilMulaiLogin, OpsiLogin, ProsesLogin } from "./claudeCliLogin.js";
export type {
  ClaudeCliView,
  DaftarModelClaudeView,
  ModelClaudeCli,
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
  /**
   * Daftar model Claude untuk composer (T-208). Dari `initialize` CLI, di-cache selama versi binary
   * sama; kalau CLI tidak menjawab, `sumber` = `cadangan` (alias). `segarkan` = abaikan cache.
   */
  getDaftarModel(segarkan?: boolean): Promise<DaftarModelClaudeView>;
  /**
   * Menu `/` dari `initialize.commands` (T-215), di-cache per folder kerja chat.
   * `null` bila CLI tidak menjawab atau folder tidak bisa dibaca.
   */
  getDaftarPerintah(folder: string): Promise<PerintahClaudeCli[] | null>;
}

/** Hanya lokal desktop: binary `claude` ada di mesin user, bukan di remote. */
export const IClaudeCliService = createServiceDescriptor<IClaudeCliService>(
  ServiceChannels.ClaudeCli,
);
