/**
 * Judul sesi Claude otomatis (docs/fungu/session-title-ai.md): bagian murni — argumen CLI,
 * prompt, dan pembersihan balasan. Proses `claude -p` satu kali ada di
 * `bootstrap/claude-cli-runtime`, sama seperti legacy Fungu (`judul.ts`).
 *
 * `claude -p` tidak menulis judul sendiri (yang menulis `ai-title` hanya mode interaktif),
 * jadi Fungu meminta binary resmi milik user membuatkannya: satu panggilan `haiku`, tanpa
 * alat, tanpa menyimpan sesi. Binary tidak dibundel dan tidak dimodifikasi.
 */

/** Batas waktu menunggu CLI membuat judul. */
export const CLAUDE_TITLE_TIMEOUT_MS = 45_000;

/** Panjang maksimum judul yang disimpan (sama dengan `titleFromInput`). */
export const CLAUDE_TITLE_MAX_CHARS = 60;

const MAX_TITLE_SOURCE_CHARS = 600;

const truncate = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max)}…` : text;

/**
 * Argumen satu kali untuk judul: model kecil, keluaran JSON, tanpa sesi, tanpa alat.
 * Prompt masuk lewat stdin — bukan argumen posisional — karena `--tools` variadik akan
 * menelan prompt yang ditulis setelahnya. `""` untuk `--tools` mematikan semua alat.
 */
export function buildClaudeTitleArgs(): string[] {
  return [
    "-p",
    "--model",
    "haiku",
    "--output-format",
    "json",
    "--no-session-persistence",
    "--tools",
    "",
  ];
}

/** Prompt singkat: balas hanya judul, dalam bahasa yang sama dengan pesan user. */
export function buildClaudeTitlePrompt(userText: string, answer?: string | null): string {
  const parts = [
    "Generate a short title (at most 7 words) for this conversation. Use the same language as the user's message.",
    "Reply with ONLY the title: no quotes, no trailing period, no explanation.",
    "",
    `User message:\n${truncate(userText.trim(), MAX_TITLE_SOURCE_CHARS)}`,
  ];
  if (answer && answer.trim() !== "") {
    parts.push("", `Assistant answer:\n${truncate(answer.trim(), MAX_TITLE_SOURCE_CHARS)}`);
  }
  return parts.join("\n");
}

/**
 * Balasan `--output-format json` = satu objek `{ result }`. Kembalikan judul terbersihkan,
 * atau `null` bila bukan JSON / judul kosong. Kegagalan judul tidak boleh melempar.
 */
export function readClaudeTitleResult(stdout: string): string | null {
  const text = stdout.trim();
  // `--output-format json` menjamin satu objek JSON. Keluaran lain = CLI aneh/gagal;
  // jangan pernah menjadikan teks galat sebagai judul.
  if (!text.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(text) as { result?: unknown; is_error?: unknown };
    if (parsed.is_error === true) return null;
    return typeof parsed.result === "string" ? cleanClaudeTitle(parsed.result) : null;
  } catch {
    return null;
  }
}

/** Rapikan balasan model jadi satu baris judul yang aman disimpan. */
export function cleanClaudeTitle(raw: string): string | null {
  const line = raw.split(/\r?\n/).find((item) => item.trim() !== "");
  if (!line) return null;
  let title = line
    .trim()
    .replace(/^[#>*\-\s]+/, "")
    .replace(/^(judul|title)\s*:\s*/i, "")
    .replace(/^["'“”‘’`]+|["'“”‘’`]+$/g, "")
    .replace(/[*_`]/g, "")
    .replace(/[.。!！?？:：,，;；]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (title === "") return null;
  if (!/[A-Za-z0-9\u3400-\u9fff]/.test(title)) return null;
  if (title.length > CLAUDE_TITLE_MAX_CHARS) {
    title = `${title.slice(0, CLAUDE_TITLE_MAX_CHARS - 3).trimEnd()}...`;
  }
  return title;
}
