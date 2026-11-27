/**
 * Writes Claude chat turns into the CLI session store so cold resume rebuilds the transcript.
 * Only existing message/part shapes are used; no schema change.
 */
import {
  createPartId,
  type MessageId,
  type PartId,
  type SessionId,
  type SessionStorePort,
} from "@zcode/contracts";

export const CLAUDE_CLI_AGENT_NAME = "claude-cli";
const TOOL_ERROR_LIMIT = 500;

type MessageInput = Parameters<SessionStorePort["saveMessage"]>[0];
type PartInput = Parameters<SessionStorePort["savePart"]>[0];

export interface TranscriptSegment {
  kind: "text" | "thinking";
  partId: PartId;
  text: string;
}

export interface TranscriptTool {
  partId: PartId;
  startedAt: number;
  tool: string;
  input: unknown;
}

export async function saveClaudeUserMessage(
  store: SessionStorePort,
  params: { sessionId: SessionId; messageId: MessageId; createdAt: number; text: string },
): Promise<void> {
  await store.saveMessage({
    id: params.messageId,
    sessionID: params.sessionId,
    role: "user",
    time: { created: params.createdAt },
    agent: CLAUDE_CLI_AGENT_NAME,
    semantics: {
      origin: "real_user",
      kind: "user_prompt",
      uiVisibility: "visible",
      providerVisibility: "visible",
      transcriptVisibility: "visible",
    },
  } as MessageInput);
  await store.savePart({
    id: createPartId(),
    sessionID: params.sessionId,
    messageID: params.messageId,
    type: "text",
    text: params.text,
    time: { start: params.createdAt, end: params.createdAt },
  } as PartInput);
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
  },
): Promise<void> {
  const completed = Date.now();
  await store.saveMessage({
    id: params.messageId,
    sessionID: params.sessionId,
    role: "assistant",
    time: { created: params.createdAt, completed },
    parentID: params.parentId,
    mode: "build",
    agent: CLAUDE_CLI_AGENT_NAME,
    path: { cwd: params.workingDirectory, root: params.workingDirectory },
    cost: params.costUsd ?? 0,
    tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
    semantics: {
      origin: "agent_runtime",
      kind: "assistant_response",
      uiVisibility: "visible",
      providerVisibility: "visible",
      transcriptVisibility: "visible",
    },
  } as MessageInput);
  for (const segment of params.segments) {
    await store.savePart({
      id: segment.partId,
      sessionID: params.sessionId,
      messageID: params.messageId,
      type: segment.kind === "text" ? "text" : "reasoning",
      text: segment.text,
      time: { start: params.createdAt, end: completed },
    } as PartInput);
  }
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
  const { record, status } = params;
  const output = params.output ?? "";
  const now = Date.now();
  const state =
    status === "pending"
      ? {
          status,
          input: record.input,
          raw: JSON.stringify({ tool: record.tool, input: record.input }),
        }
      : status === "completed"
        ? {
            status,
            input: record.input,
            output,
            title: record.tool,
            metadata: {},
            time: { start: record.startedAt, end: now },
          }
        : {
            status,
            input: record.input,
            error: output.slice(0, TOOL_ERROR_LIMIT),
            time: { start: record.startedAt, end: now },
          };
  await store.savePart({
    id: record.partId,
    sessionID: params.sessionId,
    messageID: params.messageId,
    type: "tool",
    callID: params.callId,
    tool: record.tool,
    state,
  } as PartInput);
}
