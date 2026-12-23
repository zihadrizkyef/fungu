/**
 * Writes Claude chat turns into the CLI session store so cold resume rebuilds the transcript.
 * Only existing message/part shapes are used; no schema change. The storage logic is shared with
 * the other external engines (../external-engine/transcript.ts); this file pins the Claude agent
 * name.
 */
import type {
  MessageId,
  SessionId,
  SessionStorePort,
  TurnId,
  TurnInputIntentMetadata,
} from "@zcode/contracts";
import {
  externalAttachmentMetas,
  saveExternalAssistantMessage,
  saveExternalToolPart,
  saveExternalUserMessage,
  type ExternalAttachmentMeta,
  type ExternalTurnAttachment,
  type TranscriptSegment,
  type TranscriptTool,
} from "../external-engine/index.js";

export const CLAUDE_CLI_AGENT_NAME = "claude-cli";

export type { TranscriptSegment, TranscriptTool };

/** Lampiran masukan Claude; bentuk sama dengan `TurnAttachment` di core (hanya field yang dipakai). */
export type ClaudeTurnAttachment = ExternalTurnAttachment;

/** Bentuk `TurnAttachmentMeta` (contracts) untuk TurnStarted dan file part sesi. */
export type ClaudeAttachmentMeta = ExternalAttachmentMeta;

/**
 * Ringkasan tampilan lampiran untuk satu giliran Claude.
 * Bug 根因：giliran Claude melewati runtime ZCode, sehingga TurnStarted tidak pernah membawa
 * `attachments` dan pesan user tidak menyimpan file part. Akibatnya bubble pesan user tampil
 * tanpa file (dan hilang lagi setelah dibuka ulang). Fungsi ini menyamakan bentuk dengan jalur
 * runtime; tanpa I/O.
 */
export function claudeAttachmentMetas(
  attachments: readonly ClaudeTurnAttachment[],
): ClaudeAttachmentMeta[] {
  return externalAttachmentMetas(attachments);
}

export async function saveClaudeUserMessage(
  store: SessionStorePort,
  params: {
    sessionId: SessionId;
    messageId: MessageId;
    createdAt: number;
    text: string;
    attachments?: readonly ClaudeAttachmentMeta[];
    turnId?: TurnId;
    sourceCommandId?: string;
    intent?: TurnInputIntentMetadata;
  },
): Promise<void> {
  await saveExternalUserMessage(store, { ...params, agentName: CLAUDE_CLI_AGENT_NAME });
}

export async function saveClaudeAssistantMessage(
  store: SessionStorePort,
  params: {
    sessionId: SessionId;
    messageId: MessageId;
    parentId: MessageId;
    workingDirectory: string;
    createdAt: number;
    costUsd: number | null;
    segments: readonly TranscriptSegment[];
    turnId?: TurnId;
  },
): Promise<void> {
  await saveExternalAssistantMessage(store, { ...params, agentName: CLAUDE_CLI_AGENT_NAME });
}

export async function saveClaudeToolPart(
  store: SessionStorePort,
  params: {
    sessionId: SessionId;
    messageId: MessageId;
    callId: string;
    record: TranscriptTool;
    status: "pending" | "completed" | "error";
    output?: string;
  },
): Promise<void> {
  await saveExternalToolPart(store, params);
}
