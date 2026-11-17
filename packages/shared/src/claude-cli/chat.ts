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
  /** Mode izin CLI: `default`, `acceptEdits`, `plan`, atau `bypassPermissions`. */
  permissionMode?: string | null;
  /**
   * K-86/T-234: chat ini hasil fork. CLI menyalin transkrip induk ke id sesi baru,
   * bukan menulis ke sesi induk yang sama. Hanya berlaku bersama `lanjutDari`.
   */
  forkDariInduk?: boolean;
}

/** Kunci entri generik di session store CLI untuk `session_id` Claude (tanpa ubah skema). */
export const KUNCI_ENTRY_SESI_CLAUDE = "fungu:claude-session-id";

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
    // K-81/T-218: teks subagent ikut stream supaya bisa dipetakan ke SubagentRow.
    "--forward-subagent-text",
    // K-48/K-81: izin lewat stdio supaya bisa dijembatani ke PermissionDialog Fungu.
    "--permission-prompt-tool",
    "stdio",
  ];
  if (opsi.permissionMode) args.push("--permission-mode", opsi.permissionMode);
  if (opsi.lanjutDari) args.push("--resume", opsi.lanjutDari);
  if (opsi.forkDariInduk && opsi.lanjutDari) args.push("--fork-session");
  if (opsi.model) args.push("--model", opsi.model);
  if (opsi.effort) args.push("--effort", opsi.effort);
  return args;
}

/** Satu pesan user = satu baris JSON di stdin, diakhiri `\n`. */
export function barisPesanUserChat(isi: string): string {
  return `${JSON.stringify({ type: "user", message: { role: "user", content: isi } })}\n`;
}

/** Lampiran yang dikirim sebagai blok konten pesan stream-json (T-221). */
export interface LampiranPesanClaude {
  type?: string;
  path?: string;
  content?: string;
  filename?: string;
  mimeType?: string;
}

/** Pesan user dengan lampiran: teks + blok gambar (base64) atau rujukan berkas. */
export function barisPesanUserDenganLampiran(
  isi: string,
  lampiran: readonly LampiranPesanClaude[] = [],
): string {
  const blok: Array<Record<string, unknown>> = [{ type: "text", text: isi }];
  for (const item of lampiran) {
    const media = item.mimeType ?? "";
    if (item.type === "image" && typeof item.content === "string" && item.content !== "") {
      const dataURL = /^data:([^;,]+);base64,(.*)$/s.exec(item.content);
      blok.push({
        type: "image",
        source: {
          type: "base64",
          media_type: dataURL?.[1] ?? (media.startsWith("image/") ? media : "image/png"),
          data: dataURL?.[2] ?? item.content,
        },
      });
      continue;
    }
    const nama = item.filename ?? item.path ?? "lampiran";
    blok.push({ type: "text", text: `[Lampiran: ${nama}]` });
  }
  return `${JSON.stringify({ type: "user", message: { role: "user", content: blok } })}\n`;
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

/** Kirim jawaban AskUserQuestion sebagai `tool_result` supaya giliran CLI lanjut (T-217). */
export function barisHasilAlatClaude(toolUseId: string, isi: string): string {
  return `${JSON.stringify({
    type: "user",
    message: {
      role: "user",
      content: [{ type: "tool_result", tool_use_id: toolUseId, content: isi }],
    },
  })}\n`;
}

/** Jawaban `control_request` elicitation MCP → dialog upstream (T-222). */
export function barisJawabanElicitasiClaude(requestId: string, jawaban: unknown): string {
  return `${JSON.stringify({
    type: "control_response",
    response: {
      subtype: "success",
      request_id: requestId,
      response: { behavior: "allow", content: jawaban },
    },
  })}\n`;
}

/** Jawaban untuk `control_request` `can_use_tool` (K-48). `request_id` harus mengulang id permintaan. */
export interface JawabanIzinClaude {
  behavior: "allow" | "deny";
  /** Input alat yang sudah diubah user, bila ada. */
  updatedInput?: unknown;
  /** Aturan izin dari `permission_suggestions` yang diterima user. */
  updatedPermissions?: unknown[];
  /** Alasan penolakan; punya nilai bawaan bila kosong. */
  message?: string;
}

const PESAN_TOLAK = "User tidak mengizinkan alat ini dijalankan. Jangan ulangi tanpa alasan baru.";

/** Satu baris `control_response` sukses untuk menjawab permintaan izin CLI. */
export function barisJawabanIzinClaude(requestId: string, jawaban: JawabanIzinClaude): string {
  const isi: Record<string, unknown> = { behavior: jawaban.behavior };
  if (jawaban.updatedInput !== undefined) isi.updatedInput = jawaban.updatedInput;
  if (jawaban.updatedPermissions && jawaban.updatedPermissions.length > 0) {
    isi.updatedPermissions = jawaban.updatedPermissions;
  }
  if (jawaban.behavior === "deny") isi.message = jawaban.message ?? PESAN_TOLAK;
  return `${JSON.stringify({
    type: "control_response",
    response: { subtype: "success", request_id: requestId, response: isi },
  })}\n`;
}

/** Balasan galat untuk `control_request` yang tidak didukung; CLI tetap menunggu jawaban. */
export function barisGalatKontrolClaude(requestId: string, pesan: string): string {
  return `${JSON.stringify({
    type: "control_response",
    response: { subtype: "error", request_id: requestId, error: pesan },
  })}\n`;
}

/** Kode galat Fungu yang dipetakan ke kartu galat dan status kartu peta. */
export type KodeGalatChatClaude =
  | "fungu.claude.loginExpired"
  | "fungu.claude.cliNotFound"
  | "fungu.claude.processDied"
  | "fungu.claude.generic";

export interface KlasifikasiGalatChatClaude {
  kode: KodeGalatChatClaude;
  pesan: string;
}

/** Terjemahkan pesan galat CLI menjadi kode + pesan Indonesia yang ramah (T-213). */
export function klasifikasiGalatChatClaude(teks: string): KlasifikasiGalatChatClaude {
  const pesan = teks.trim();
  if (
    /oauth session expired|failed to authenticate|could not be refreshed|logged out/i.test(pesan)
  ) {
    return {
      kode: "fungu.claude.loginExpired",
      pesan:
        "Langganan Claude perlu login ulang. Buka Pengaturan → Model → Langganan Claude untuk masuk lagi.",
    };
  }
  if (/enoent|command not found|is not recognized|tidak ditemukan/i.test(pesan)) {
    return {
      kode: "fungu.claude.cliNotFound",
      pesan: "Aplikasi Claude belum terpasang. Pasang Claude CLI di terminal, lalu coba lagi.",
    };
  }
  if (/kode keluar|exited with code|sigterm|sigkill|proses .* berhenti/i.test(pesan)) {
    return {
      kode: "fungu.claude.processDied",
      pesan: "Proses Claude berhenti. Percakapan bisa dilanjutkan.",
    };
  }
  return {
    kode: "fungu.claude.generic",
    pesan: pesan === "" ? "Claude belum bisa menjawab. Coba lagi sebentar." : pesan.slice(0, 500),
  };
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
  /** Pemakaian token dari `result.usage` (T-219). */
  usage?: {
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
  };
}

const BATAS_GALAT_CHAT = 500;

/** Penanda akhir giliran: baris `result`. Baris `system` yang datang sesudahnya tidak menutup giliran. */
export function bacaHasilGiliranChat(raw: Record<string, unknown>): HasilGiliranChat | null {
  if (raw.type !== "result") return null;
  const subtype = typeof raw.subtype === "string" ? raw.subtype : "";
  const galatCli = raw.is_error === true;
  const teks = typeof raw.result === "string" ? raw.result : null;
  const mentahUsage = raw.usage;
  const usageObjek =
    typeof mentahUsage === "object" && mentahUsage !== null
      ? (mentahUsage as Record<string, unknown>)
      : {};
  const angka = (kunci: string): number =>
    typeof usageObjek[kunci] === "number" ? (usageObjek[kunci] as number) : 0;
  return {
    sukses: !galatCli && subtype === "success",
    subtype,
    alasanBerhenti: typeof raw.stop_reason === "string" ? raw.stop_reason : null,
    galat: galatCli && teks !== null ? teks.slice(0, BATAS_GALAT_CHAT) : null,
    biayaUsd: typeof raw.total_cost_usd === "number" ? raw.total_cost_usd : null,
    usage: {
      inputTokens: angka("input_tokens"),
      outputTokens: angka("output_tokens"),
      cacheReadTokens: angka("cache_read_input_tokens"),
      cacheWriteTokens: angka("cache_creation_input_tokens"),
    },
  };
}
