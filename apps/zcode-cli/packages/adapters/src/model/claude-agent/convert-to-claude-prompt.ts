// ============================================================
// Prompt `LanguageModelV3` -> masukan Claude Agent (docs/fungu/claude-sebagai-model.md, C2 dan C8)
// ============================================================
//
// Proses `claude` baru tidak punya riwayat. ZCode mengirim SELURUH riwayat di tiap `doStream`,
// jadi untuk proses baru riwayat dikirim sebagai daftar blok teks di dalam pesan user pertama
// (`buildFreshContent`). Bentuk daftar itu sengaja DETERMINISTIK dan STABIL SEBAGAI PREFIKS (C8):
// satu blok per pesan user, satu blok per rentetan assistant+tool, blok pembuka konstan. Cache
// prompt hanya cocok pada batas blok yang byte-nya identik dari awal, jadi giliran N+1 membaca
// semua blok giliran N dari cache dan hanya menulis balasan assistant + pesan user yang baru.
// Thinking lama tidak dikirim ulang (tanda tangannya terikat pada proses/prompt asal). Menyambung proses yang
// sudah hidup (hasil tool) tidak memakai transkrip sama sekali: hanya hasil tool yang dikirim lewat server MCP.
//
// Ganti model di tengah sesi (C6): ZCode memiliki riwayat kanonis, jadi proses `claude` selalu bisa dibangun
// ulang dari prompt ini, apa pun provider yang menulis riwayatnya. Reasoning dari siapa pun (Claude Agent
// sendiri, Anthropic bertanda tangan, GLM) tidak dikirim ulang; lampiran non-gambar dan gambar di riwayat
// lama menjadi catatan teks; hanya gambar di pesan user TERAKHIR (dan di hasil tool yang dikirim langsung ke
// proses hidup, `toClaudeToolResult`) yang diteruskan sebagai gambar.
// Proses hidup tidak dipakai ulang lintas giliran pengguna (keputusan dan alasan di spec, Log C6).

import type {
  ClaudeAgentUserContent,
  ClaudeContentBlock,
  ClaudeToolResult,
  LanguageModelV3FilePart,
  LanguageModelV3Message,
  LanguageModelV3Prompt,
  LanguageModelV3ToolResultOutput,
  LanguageModelV3ToolResultPart,
} from "./types.js";

export interface SplitPrompt {
  /** Semua pesan `system` digabung; menjadi `systemPrompt` proses Claude. */
  readonly system: string;
  /** Pesan non-system, urut. */
  readonly conversation: readonly LanguageModelV3Message[];
}

export function splitPrompt(prompt: LanguageModelV3Prompt): SplitPrompt {
  const system: string[] = [];
  const conversation: LanguageModelV3Message[] = [];
  for (const message of prompt) {
    if (message.role === "system") system.push(message.content);
    else conversation.push(message);
  }
  return { system: system.join("\n\n"), conversation };
}

/**
 * Hasil tool pada ekor riwayat (satu atau beberapa pesan `tool` berurutan di akhir), diindeks
 * menurut `toolCallId`. Kosong bila pesan terakhir bukan hasil tool.
 */
export function trailingToolResults(
  conversation: readonly LanguageModelV3Message[],
): Map<string, LanguageModelV3ToolResultPart> {
  const results = new Map<string, LanguageModelV3ToolResultPart>();
  for (let index = conversation.length - 1; index >= 0; index--) {
    const message = conversation[index]!;
    if (message.role !== "tool") break;
    for (const part of message.content) {
      if (part.type === "tool-result") results.set(part.toolCallId, part);
    }
  }
  return results;
}

/** Semua `toolCallId` yang sudah dipanggil model pada riwayat (pesan assistant). */
export function toolCallIdsInHistory(conversation: readonly LanguageModelV3Message[]): Set<string> {
  const ids = new Set<string>();
  for (const message of conversation) {
    if (message.role !== "assistant") continue;
    for (const part of message.content) {
      if (part.type === "tool-call") ids.add(part.toolCallId);
    }
  }
  return ids;
}

/**
 * Blok pembuka KONSTAN: bagian dari prefiks cache, jangan diubah per request (tanpa waktu, id, atau
 * data riwayat). Mengubah teksnya sekali membuang cache semua sesi yang berjalan, jadi ubah hanya bila perlu.
 */
const CONVERSATION_PREAMBLE =
  "The conversation so far follows as labelled blocks: [user], [assistant], [tool result ...]. " +
  "The labels are markup for you only: do not repeat or imitate them. " +
  "Reply as the assistant to the latest [user] block.";
const CONTINUE_NOTE = "Continue from the transcript above.";
const USER_LABEL = "[user]";
/** Harus 1 jam: API menolak titik cache `claude` (1 jam) yang datang sesudah titik 5 menit. */
const CACHE_POINT = { type: "ephemeral", ttl: "1h" } as const;

/**
 * Isi pesan user pertama untuk proses `claude` baru.
 *
 * Perbaikan C8 (cache prompt): dulu seluruh riwayat diratakan menjadi SATU blok `<transcript>` yang isinya
 * berubah di tiap giliran, diikuti pesan terakhir mentah. Cache prompt Anthropic hanya cocok pada batas blok
 * yang identik dari awal, jadi seluruh bagian pesan (konteks awal ZCode ~12K token + riwayat) ditulis ulang
 * di setiap giliran pengguna (terukur 11,7K-14K token cache write per giliran, 6x Claude Code). Sekarang
 * tiap pesan menjadi blok sendiri dan pesan user terakhir memakai label yang sama dengan saat ia nanti
 * menjadi riwayat, sehingga blok giliran N persis sama di giliran N+1. Rentetan assistant+tool digabung
 * satu blok supaya satu giliran dengan puluhan langkah tool tidak melewati batas telusur ~20 blok API.
 *
 * Perbaikan C10: prefiks yang sama saja tidak cukup. `claude` menambahkan pesan "# Environment" sesudah isi
 * ini dan menaruh satu-satunya titik cache pesan di sana; giliran berikutnya posisi itu berisi blok lain,
 * jadi seluruh riwayat ditulis ulang. Karena itu blok terakhir yang bentuknya tetap diberi titik cache sendiri.
 */
export function buildFreshContent(
  conversation: readonly LanguageModelV3Message[],
): ClaudeAgentUserContent {
  const only = conversation.length === 1 ? conversation[0] : undefined;
  // Satu pesan user tanpa riwayat (judul, verifier, probe): tidak ada prefiks yang perlu dijaga.
  if (only?.role === "user") return userBlocks(only);
  if (conversation.length === 0) return [{ type: "text", text: "" }];

  const blocks: ClaudeContentBlock[] = [{ type: "text", text: CONVERSATION_PREAMBLE }];
  let run: string[] = [];
  const flushRun = () => {
    const text = run.filter(Boolean).join("\n\n");
    if (text) blocks.push({ type: "text", text });
    run = [];
  };
  const lastIndex = conversation.length - 1;
  // Blok terakhir yang byte-nya sama di giliran berikutnya. Pesan bergambar tidak ikut: di riwayat gambarnya
  // menjadi catatan teks. Rentetan assistant+tool di ekor juga tidak: masih bertambah di putaran berikutnya.
  let stableIndex = 0;
  conversation.forEach((message, index) => {
    if (message.role === "assistant" || message.role === "tool") {
      run.push(renderMessage(message));
      return;
    }
    flushRun();
    if (message.role !== "user") return;
    stableIndex = blocks.length - 1;
    const added = labelledUserBlocks(message, index === lastIndex);
    blocks.push(...added);
    if (added.every((block) => block.type === "text")) stableIndex = blocks.length - 1;
  });
  flushRun();
  if (conversation[lastIndex]!.role !== "user") blocks.push({ type: "text", text: CONTINUE_NOTE });
  const stable = blocks[stableIndex];
  if (stable?.type === "text") blocks[stableIndex] = { ...stable, cache_control: CACHE_POINT };
  return blocks;
}

type UserMessage = Extract<LanguageModelV3Message, { role: "user" }>;

function userBlocks(message: UserMessage): ClaudeContentBlock[] {
  const blocks: ClaudeContentBlock[] = [];
  for (const part of message.content) {
    if (part.type === "text") {
      blocks.push({ type: "text", text: part.text });
      continue;
    }
    blocks.push(fileBlock(part));
  }
  return blocks;
}

/**
 * Pesan user dengan label `[user]`. Untuk pesan yang hanya berisi teks hasilnya byte-identik dengan
 * `renderMessage` (bentuk saat pesan itu menjadi riwayat); itu yang menjaga prefiks cache. Gambar hanya
 * menjadi blok gambar bila `forwardImages` (pesan user terakhir); selain itu catatan teks.
 */
function labelledUserBlocks(message: UserMessage, forwardImages: boolean): ClaudeContentBlock[] {
  const blocks: ClaudeContentBlock[] = [];
  let lines: string[] = [];
  let labelled = false;
  const flushText = () => {
    if (labelled && lines.length === 0) return;
    blocks.push({
      type: "text",
      text: `${labelled ? "" : `${USER_LABEL}\n`}${lines.join("\n")}`,
    });
    labelled = true;
    lines = [];
  };
  for (const part of message.content) {
    if (part.type === "text") {
      lines.push(part.text);
      continue;
    }
    const block = forwardImages ? fileBlock(part) : undefined;
    if (block?.type === "image") {
      flushText();
      blocks.push(block);
    } else {
      lines.push(fileNote(part));
    }
  }
  flushText();
  return blocks;
}

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

function fileBlock(part: LanguageModelV3FilePart): ClaudeContentBlock {
  const mediaType = part.mediaType === "image/*" ? "image/png" : part.mediaType;
  const data = base64Of(part.data);
  if (IMAGE_TYPES.has(mediaType) && data !== undefined) {
    return { type: "image", source: { type: "base64", media_type: mediaType, data } };
  }
  return { type: "text", text: `[attachment omitted: ${part.filename ?? part.mediaType}]` };
}

/** Base64 dari data file, atau `undefined` bila datanya berupa URL (tidak diunduh di sini). */
function base64Of(data: LanguageModelV3FilePart["data"]): string | undefined {
  if (data instanceof URL) return undefined;
  if (typeof data === "string") {
    if (/^https?:\/\//iu.test(data)) return undefined;
    return data.replace(/^data:[^,]*;base64,/iu, "");
  }
  return Buffer.from(data).toString("base64");
}

function renderMessage(message: LanguageModelV3Message): string {
  switch (message.role) {
    case "system":
      return "";
    case "user": {
      const body = message.content
        .map((part) => (part.type === "text" ? part.text : fileNote(part)))
        .join("\n");
      return `[user]\n${body}`;
    }
    case "assistant": {
      const lines: string[] = [];
      for (const part of message.content) {
        if (part.type === "text") lines.push(`[assistant]\n${part.text}`);
        else if (part.type === "tool-call") {
          lines.push(
            `[assistant called tool ${part.toolName} (id ${part.toolCallId})]\n${stringifyInput(part.input)}`,
          );
        } else if (part.type === "tool-result") {
          lines.push(
            `[tool result for ${part.toolName} (id ${part.toolCallId})]\n${outputText(part.output)}`,
          );
        }
        // `reasoning` dan `file` buatan model tidak dikirim ulang.
      }
      return lines.join("\n\n");
    }
    case "tool":
      return message.content
        .flatMap((part) =>
          part.type === "tool-result"
            ? [
                `[tool result for ${part.toolName} (id ${part.toolCallId})]\n${outputText(part.output)}`,
              ]
            : [],
        )
        .join("\n\n");
  }
}

function fileNote(part: LanguageModelV3FilePart): string {
  return `[attachment omitted: ${part.filename ?? part.mediaType}]`;
}

function stringifyInput(input: unknown): string {
  if (typeof input === "string") return input;
  try {
    return JSON.stringify(input ?? {});
  } catch {
    return String(input);
  }
}

/** Keluaran tool sebagai teks polos (dipakai transkrip dan sebagai isi teks hasil MCP). */
export function outputText(output: LanguageModelV3ToolResultOutput): string {
  switch (output.type) {
    case "text":
    case "error-text":
      return output.value;
    case "json":
    case "error-json":
      return stringifyInput(output.value);
    case "execution-denied":
      return output.reason ?? "Tool execution was denied by the user.";
    case "content":
      return output.value
        .map((item) => (item.type === "text" ? item.text : `[${item.type} omitted]`))
        .join("\n");
  }
}

/**
 * Hasil tool ZCode -> hasil MCP untuk Claude. Teks dan gambar base64 diteruskan; bentuk lain
 * (file non-gambar, URL, id file) diganti catatan teks supaya Claude tahu ada lampiran yang tidak terkirim.
 */
export function toClaudeToolResult(output: LanguageModelV3ToolResultOutput): ClaudeToolResult {
  const isError =
    output.type === "error-text" ||
    output.type === "error-json" ||
    output.type === "execution-denied";
  if (output.type !== "content") {
    return { isError, content: [{ type: "text", text: outputText(output) }] };
  }
  const content: Array<ClaudeToolResult["content"][number]> = [];
  for (const item of output.value) {
    if (item.type === "text") {
      content.push({ type: "text", text: item.text });
    } else if (
      (item.type === "image-data" || item.type === "file-data") &&
      IMAGE_TYPES.has(item.mediaType)
    ) {
      content.push({ type: "image", data: item.data, mimeType: item.mediaType });
    } else {
      content.push({ type: "text", text: `[${item.type} omitted]` });
    }
  }
  if (content.length === 0) content.push({ type: "text", text: "" });
  return { isError, content };
}
