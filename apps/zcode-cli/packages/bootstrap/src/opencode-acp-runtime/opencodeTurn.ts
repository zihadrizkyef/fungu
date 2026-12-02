/**
 * Turn-shape types of the opencode runtime: the tracked turn (anchor for every event emitted
 * from its stream). Tool-call tracking (`OpencodeToolRecord`) is added by T7; the core turn
 * shape is enough for text/reasoning streaming and turn completion.
 */
import type { MessageId, QueryId, TraceContext, TurnId } from "@zcode/contracts";
import type { TurnResult } from "@zcode/core";
import type { TranscriptSegment } from "../external-engine/index.js";

/** One tracked opencode turn. */
export interface OpencodeActiveTurn {
  turnId: TurnId;
  inputId?: string;
  queryId: QueryId;
  userMessageId: MessageId;
  assistantMessageId: MessageId;
  traceContext: TraceContext;
  /** Full answer text across all segments (TurnComplete.response). */
  text: string;
  /** Text / reasoning parts in stream order. */
  segments: TranscriptSegment[];
  openText: TranscriptSegment | null;
  openThinking: TranscriptSegment | null;
  toolCallCount: number;
  startedAt: number;
  resolve: (result: TurnResult) => void;
  reject: (error: unknown) => void;
}
