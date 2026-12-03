/**
 * Shared turn-shape types for the Claude chat runtime pieces: the process session, the stream
 * mapper, the permission control bridge, and the steer/auto-start anchoring (§7).
 */
import type { MessageId, QueryId, TraceContext, TurnId } from "@zcode/contracts";
import type { TurnResult } from "@zcode/core";
import type { ClaudeTurnResult } from "@zcode/shared/claude-cli";
import type { TranscriptSegment, TranscriptTool } from "./transcriptPersistence.js";

export type ClaudeSegment = TranscriptSegment;
export type ClaudeToolRecord = TranscriptTool;

/** One tracked Claude turn: the anchor for every event emitted from its stream. */
export interface ActiveTurn {
  turnId: TurnId;
  inputId?: string;
  queryId: QueryId;
  userMessageId: MessageId;
  assistantMessageId: MessageId;
  traceContext: TraceContext;
  /** Full answer text across all segments (TurnComplete.response). */
  text: string;
  /** Text / reasoning parts in stream order; a tool call closes the open ones. */
  segments: ClaudeSegment[];
  openText: ClaudeSegment | null;
  openThinking: ClaudeSegment | null;
  toolCallCount: number;
  /** Usage panggilan API utama terakhir (bukan jumlah giliran); sumber meter konteks. */
  lastCallUsage?: ClaudeTurnResult["usage"];
  startedAt: number;
  /** `false` for CLI auto-started turns synthesized from steered stdin writes. */
  userMessagePersisted: boolean;
  resolve: (result: TurnResult) => void;
  reject: (error: unknown) => void;
}

/** A steered stdin write whose delivery the CLI still owes us (docs/claude-subscription.md §7). */
export interface SteeredWrite {
  messageId: MessageId;
  /** Display text emitted on the synthesized TurnStarted. */
  text: string;
}
