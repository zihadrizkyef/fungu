/**
 * Penulisan baris transkrip Claude ke session store (docs/fungu/claude-subscription.md §4).
 *
 * Guard "tanpa store / tanpa isi" tinggal di sini supaya `claudeChatSession` cukup memanggil
 * satu fungsi per baris dan tetap di bawah batas ukuran file modul.
 */
import {
  createToolCallId,
  type SessionId,
  type SessionStorePort,
  type TurnInputIntentMetadata,
} from "@zcode/contracts";
import {
  saveClaudeAssistantMessage,
  saveClaudeToolPart,
  saveClaudeUserMessage,
  type ClaudeAttachmentMeta,
} from "./transcriptPersistence.js";
import type { ActiveTurn, ClaudeToolRecord } from "./claudeChatTurn.js";

export interface ClaudeTranscriptContext {
  sessionStore: SessionStorePort | undefined;
  sessionId: SessionId;
  workingDirectory: string;
}

export async function saveClaudeUserRow(
  context: ClaudeTranscriptContext,
  params: {
    messageId: ActiveTurn["userMessageId"];
    createdAt: number;
    text: string;
    attachments: readonly ClaudeAttachmentMeta[];
    turnId: ActiveTurn["turnId"];
    sourceCommandId?: string;
    intent?: TurnInputIntentMetadata;
  },
): Promise<void> {
  if (!context.sessionStore) return;
  await saveClaudeUserMessage(context.sessionStore, {
    sessionId: context.sessionId,
    messageId: params.messageId,
    createdAt: params.createdAt,
    text: params.text,
    attachments: params.attachments,
    turnId: params.turnId,
    ...(params.sourceCommandId ? { sourceCommandId: params.sourceCommandId } : {}),
    ...(params.intent ? { intent: params.intent } : {}),
  });
}

export async function saveClaudeToolRow(
  context: ClaudeTranscriptContext,
  tools: ReadonlyMap<string, ClaudeToolRecord>,
  turn: ActiveTurn,
  key: string,
  status: "pending" | "completed" | "error",
  output = "",
): Promise<void> {
  const record = tools.get(key);
  if (!context.sessionStore || !record) return;
  await saveClaudeToolPart(context.sessionStore, {
    sessionId: context.sessionId,
    messageId: turn.assistantMessageId,
    // Id yang sama dengan event ToolCallScheduled/ToolCallResult (`createToolCallId(key)`);
    // map `tools` memakai id mentah, jadi part lama tidak bisa dipasangkan saat cold resume.
    callId: String(createToolCallId(key)),
    record,
    status,
    output,
  });
}

export async function saveClaudeAssistantRow(
  context: ClaudeTranscriptContext,
  turn: ActiveTurn,
  costUsd: number | null,
): Promise<void> {
  if (!context.sessionStore) return;
  if (turn.segments.length === 0 && turn.toolCallCount === 0) return;
  await saveClaudeAssistantMessage(context.sessionStore, {
    sessionId: context.sessionId,
    messageId: turn.assistantMessageId,
    parentId: turn.userMessageId,
    workingDirectory: context.workingDirectory,
    createdAt: turn.startedAt,
    costUsd,
    segments: turn.segments,
    turnId: turn.turnId,
  });
}
