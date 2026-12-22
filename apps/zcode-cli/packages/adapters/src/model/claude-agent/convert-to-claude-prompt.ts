// ============================================================
// Prompt `LanguageModelV3` -> masukan Claude Agent (docs/fungu/claude-sebagai-model.md, C2, C6, C11)
// ============================================================
//
// ZCode mengirim SELURUH riwayat di tiap `doStream`. Sesi `claude` yang tersimpan sudah memegang sebagian
// besar darinya, jadi yang dikirim hanya pesan sesudah titik yang dikenal (`buildContent`, C11;
// `claude-agent-checkpoints.ts`). Tanpa sesi yang cocok, seluruh riwayat dikirim sebagai daftar blok berlabel.
// Menyambung proses yang masih hidup (hasil tool) tidak lewat sini: hasilnya dikirim lewat server MCP.
//
// Ganti model di tengah sesi (C6): reasoning dari siapa pun (Claude Agent sendiri, Anthropic bertanda tangan,
// GLM) tidak dikirim ulang; pada daftar berlabel, lampiran non-gambar dan gambar di riwayat lama menjadi
// catatan teks dan hanya gambar di pesan user TERAKHIR yang diteruskan sebagai gambar.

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

const LABEL_NOTE =
  "as labelled blocks: [user], [assistant], [tool result ...]. " +
  "The labels are markup for you only: do not repeat or imitate them. " +
  "Reply as the assistant to the latest [user] block.";
const CONVERSATION_PREAMBLE = `The conversation so far follows ${LABEL_NOTE}`;
const CATCH_UP_PREAMBLE = `The conversation continued without you since your last message. What you missed follows ${LABEL_NOTE}`;
const CONTINUE_NOTE = "Continue from the transcript above.";
const USER_LABEL = "[user]";

/**
 * Isi pesan user untuk proses `claude` baru: pesan mulai indeks `start`. `start` 0 = sesi baru, selain itu
 * sesi yang dilanjutkan dan pesan sebelumnya sudah ada di transkripnya (C11).
 *
 * Hanya pesan user -> dikirim apa adanya (kasus biasa). Ada pesan assistant/tool yang belum dilihat Claude
 * (compaction, model lain, giliran yang dibatalkan) -> daftar blok berlabel.
 */
export function buildContent(
  conversation: readonly LanguageModelV3Message[],
  start = 0,
): ClaudeAgentUserContent {
  const missed = conversation.slice(start).filter((message) => message.role !== "system");
  // Titik yang dilanjutkan sudah mencakup semuanya (mis. putaran tool yang prosesnya mati).
  if (missed.length === 0) return [{ type: "text", text: start > 0 ? CONTINUE_NOTE : "" }];
  if (missed.every((message) => message.role === "user")) return missed.flatMap(userBlocks);

  const blocks: ClaudeContentBlock[] = [
    { type: "text", text: start > 0 ? CATCH_UP_PREAMBLE : CONVERSATION_PREAMBLE },
  ];
  // Rentetan assistant+tool digabung satu blok supaya giliran dengan puluhan langkah tool tetap ringkas.
  let run: string[] = [];
  const flushRun = () => {
    const text = run.filter(Boolean).join("\n\n");
    if (text) blocks.push({ type: "text", text });
    run = [];
  };
  const lastIndex = missed.length - 1;
  missed.forEach((message, index) => {
    if (message.role !== "user") {
      run.push(renderMessage(message));
      return;
    }
    flushRun();
    blocks.push(...labelledUserBlocks(message, index === lastIndex));
  });
  flushRun();
  if (missed[lastIndex]!.role !== "user") blocks.push({ type: "text", text: CONTINUE_NOTE });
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
 * Pesan user dengan label `[user]`. Gambar hanya menjadi blok gambar bila `forwardImages` (pesan user
 * terakhir); selain itu catatan teks.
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
