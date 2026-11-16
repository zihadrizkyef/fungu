/**
 * Public contract of claude-cli: the types callers need to read `claude -p` stream-json output.
 * Parsing functions are in `parser.ts` and are re-exported from `index.ts`.
 */

/** Kind of an event after parsing. */
export type ClaudeEventKind =
  | "system"
  | "stream"
  | "text"
  | "thinking"
  | "tool_use"
  | "tool_result"
  | "user_message"
  /** A "user" message injected by the CLI itself (e.g. the body of a skill that was invoked), not typed by the user. */
  | "injected"
  | "result"
  | "quota"
  /** Not produced by the parser. The runner uses it when a process fails. */
  | "error"
  /** Any line the parser does not know. The original object is kept in `raw`. */
  | "other";

export interface ClaudeEvent {
  kind: ClaudeEventKind;
  /** The raw JSON object from the CLI, unchanged. */
  raw: Record<string, unknown>;
  /** Set when the event comes from a subagent. */
  parentToolId: string | null;
  /** `session_id` when the line has one. */
  sessionId: string | null;
  /** Model name, only on `system`/`init`. */
  model: string | null;
}

export type ParseResult = { ok: true; event: ClaudeEvent } | { ok: false; line: string };

/** Status login langganan dari `claude auth status`. Hanya dua field yang dibaca (lihat `parseStatusLoginClaude`). */
export type StatusLoginClaude =
  | { status: "sudah-login"; kedaluwarsaPada: string | null }
  /** Masih tercatat login, tapi `loginExpiresAt` sudah lewat. */
  | { status: "kedaluwarsa"; kedaluwarsaPada: string }
  | { status: "belum-login" }
  /** `claude auth status` gagal dijalankan atau keluarannya tidak terbaca. */
  | { status: "tidak-diketahui" };

/** Kondisi binary `claude` di mesin user. Tidak memuat token atau data akun. */
export type KondisiClaudeCli =
  | { ada: false; alasan: "tidak-ditemukan" | "gagal-jalan" }
  | { ada: true; lokasi: string | null; versi: string | null; login: StatusLoginClaude };

/** Hasil satu kali jalan `claude auth login` (K-03: Fungu tidak menyentuh token). */
export type HasilLoginClaude = "berhasil" | "gagal" | "batal";

/** Baris "Aplikasi Claude" di Pengaturan. */
export type TampilanBinaryClaude =
  | { status: "belum-diperiksa" }
  | { status: "ada"; versi: string | null }
  | { status: "tidak-ditemukan" }
  | { status: "gagal-jalan" };

/** Baris "Login" di Pengaturan. Hanya ada bila binary ditemukan. */
export type TampilanLoginClaude =
  | { status: "sudah-login" }
  | { status: "kedaluwarsa"; kedaluwarsaPada: string }
  | { status: "belum-login" }
  | { status: "tidak-diketahui" };

/** Tombol login: `tidak` = tidak perlu, `mulai` = tampil Login, `proses` = tampil Salin tautan dan Batal. */
export type AksiLoginClaude = "tidak" | "mulai" | "proses";

export interface TampilanClaudeCli {
  binary: TampilanBinaryClaude;
  login: TampilanLoginClaude | null;
  aksiLogin: AksiLoginClaude;
}

/** Keadaan yang dikirim layanan ke UI. Tidak memuat token, email, atau data akun. */
export interface ClaudeCliView {
  /** null = pemeriksaan pertama belum selesai. */
  kondisi: KondisiClaudeCli | null;
  /** `claude auth login` sedang menunggu user di browser. */
  loginBerjalan: boolean;
  /** Tautan sign-in dari keluaran CLI, untuk tombol Salin tautan. Tidak pernah dicatat ke log. */
  tautanLogin: string | null;
}

/** Satu model di daftar Claude (T-208). `nilai` = nilai untuk `--model`; `effort` kosong = model tanpa effort. */
export interface ModelClaudeCli {
  nilai: string;
  label: string;
  effort: string[];
}

/** Daftar model untuk composer. `cli` = dari `initialize`; `cadangan` = alias bawaan (CLI tidak menjawab). */
export interface DaftarModelClaudeView {
  sumber: "cli" | "cadangan";
  models: ModelClaudeCli[];
}

/** Satu entri menu `/` dari `initialize.commands` (T-215). */
export interface PerintahClaudeCli {
  nama: string;
  deskripsi: string;
  petunjuk: string;
  grup: "perintah" | "plugin" | "skill";
  asal: string;
}
