/**
 * Tipe giliran dasar bersama untuk mesin luar (Fungu, docs/fungu/mesin-luar-agnostik.md B4).
 * Claude (`ActiveTurn`) dan opencode (`OpencodeActiveTurn`) memakai bentuk yang sama; engine
 * menambah field miliknya sendiri lewat `extends`, bukan menyalin definisi.
 */
import type { MessageId, QueryId, TraceContext, TurnId } from "@zcode/contracts";
import type { TurnResult } from "@zcode/core";
import type { TranscriptSegment } from "./transcript.js";

/** One tracked external-engine turn: the anchor for every event emitted from its stream. */
export interface ExternalActiveTurn {
  turnId: TurnId;
  inputId?: string;
  queryId: QueryId;
  userMessageId: MessageId;
  assistantMessageId: MessageId;
  traceContext: TraceContext;
  /** Full answer text across all segments (TurnComplete.response). */
  text: string;
  /** Text / reasoning parts in stream order; a tool call closes the open ones. */
  segments: TranscriptSegment[];
  openText: TranscriptSegment | null;
  openThinking: TranscriptSegment | null;
  toolCallCount: number;
  startedAt: number;
  resolve: (result: TurnResult) => void;
  reject: (error: unknown) => void;
}
