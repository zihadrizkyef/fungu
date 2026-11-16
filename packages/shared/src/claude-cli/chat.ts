/**
 * Bagian murni runtime chat Claude (T-209): argumen CLI, baris stdin, env proses anak,
 * dan pembacaan teks/thinking bertahap serta penanda akhir giliran dari stream-json.
 * Tidak ada proses atau berkas di sini, jadi mudah dites dengan fixture.
 */
const NAMA_ENV_DIBUANG: ReadonlySet<string> = new Set([
  "CLAUDECODE",
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_AUTH_TOKEN",
]);

export interface OpsiArgumenChatClaude {
  /** `session_id` Claude dari giliran sebelumnya (`--resume`). */
  lanjutDari?: string | null;
  /** Nilai `--model` (alias atau nama penuh). Kosong = bawaan CLI. */
  model?: string | null;
  /** Nilai `--effort`. Kosong = bawaan model. */
  effort?: string | null;
}

/**
 * Argumen `claude` untuk satu chat. Tanpa `--bare`: opsi itu melewati login langganan (K-03).
 * `--verbose` wajib untuk stream-json bersama `-p`. `--include-partial-messages` memberi delta teks.
 */
export function susunArgumenChatClaude(opsi: OpsiArgumenChatClaude = {}): string[] {
  const args = [
    "-p",
    "--output-format",
    "stream-json",
    "--input-format",
    "stream-json",
    "--verbose",
    "--include-partial-messages",
  ];
  if (opsi.lanjutDari) args.push("--resume", opsi.lanjutDari);
  if (opsi.model) args.push("--model", opsi.model);
  if (opsi.effort) args.push("--effort", opsi.effort);
  return args;
}

/** Satu pesan user = satu baris JSON di stdin, diakhiri `\n`. */
export function barisPesanUserChat(isi: string): string {
  return `${JSON.stringify({ type: "user", message: { role: "user", content: isi } })}\n`;
}

/** Permintaan `interrupt` lewat stdin: menghentikan giliran, proses tetap hidup. */
export function barisInterruptChat(requestId: string): string {
  return `${JSON.stringify({
    type: "control_request",
    request_id: requestId,
    request: { subtype: "interrupt" },
  })}\n`;
}

/**
 * Env untuk proses anak. Membuang variabel yang membuat `claude` mengira berada di sesi lain
 * (`CLAUDE_CODE_*`, `CLAUDECODE`), dan kunci API yang akan mengalihkan penagihan dari langganan
 * (`ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`). Nama dibandingkan tanpa peduli huruf besar-kecil (Windows).
 */
export function bersihkanEnvChat(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const hasil: NodeJS.ProcessEnv = {};
  for (const [nama, nilai] of Object.entries(env)) {
    if (nilai === undefined) continue;
    const huruf = nama.toUpperCase();
    if (huruf.startsWith("CLAUDE_CODE_") || NAMA_ENV_DIBUANG.has(huruf)) continue;
    hasil[nama] = nilai;
  }
  return hasil;
}

export interface PotonganChatClaude {
  jenis: "teks" | "thinking";
  potongan: string;
}

/**
 * Potongan teks atau thinking dari `stream_event` `content_block_delta`. Jenis lain (JSON tool,
 * tanda tangan thinking) mengembalikan `null`. Butuh `--include-partial-messages`.
 */
export function ambilPotonganChatClaude(raw: Record<string, unknown>): PotonganChatClaude | null {
  if (raw.type !== "stream_event") return null;
  const event = raw.event;
  if (typeof event !== "object" || event === null) return null;
  const e = event as { type?: unknown; delta?: unknown };
  if (e.type !== "content_block_delta" || typeof e.delta !== "object" || e.delta === null)
    return null;
  const delta = e.delta as { type?: unknown; text?: unknown; thinking?: unknown };
  if (delta.type === "text_delta" && typeof delta.text === "string") {
    return { jenis: "teks", potongan: delta.text };
  }
  if (delta.type === "thinking_delta" && typeof delta.thinking === "string") {
    return { jenis: "thinking", potongan: delta.thinking };
  }
  return null;
}

export interface HasilGiliranChat {
  /** `true` hanya bila `subtype` = `success` dan `is_error` tidak `true`. */
  sukses: boolean;
  /** `success`, `error_during_execution`, dan lain-lain dari CLI. */
  subtype: string;
  /** `stop_reason` dari CLI (`end_turn`, dll.), atau null. */
  alasanBerhenti: string | null;
  /** Teks galat dari CLI bila giliran gagal (dipotong 500 karakter). */
  galat: string | null;
  /** Biaya kumulatif proses ini (USD) dari CLI, atau null. */
  biayaUsd: number | null;
}

const BATAS_GALAT_CHAT = 500;

/** Penanda akhir giliran: baris `result`. Baris `system` yang datang sesudahnya tidak menutup giliran. */
export function bacaHasilGiliranChat(raw: Record<string, unknown>): HasilGiliranChat | null {
  if (raw.type !== "result") return null;
  const subtype = typeof raw.subtype === "string" ? raw.subtype : "";
  const galatCli = raw.is_error === true;
  const teks = typeof raw.result === "string" ? raw.result : null;
  return {
    sukses: !galatCli && subtype === "success",
    subtype,
    alasanBerhenti: typeof raw.stop_reason === "string" ? raw.stop_reason : null,
    galat: galatCli && teks !== null ? teks.slice(0, BATAS_GALAT_CHAT) : null,
    biayaUsd: typeof raw.total_cost_usd === "number" ? raw.total_cost_usd : null,
  };
}
