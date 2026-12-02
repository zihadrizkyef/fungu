/**
 * Turn-shape types of the opencode runtime: the tracked turn (anchor for every event emitted
 * from its stream) and one tool call as opencode reports it over ACP.
 */
import type { MessageId, PartId, QueryId, TraceContext, TurnId } from "@zcode/contracts";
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
  /** Text / reasoning parts in stream order; a tool call closes the open ones. */
  segments: TranscriptSegment[];
  openText: TranscriptSegment | null;
  openThinking: TranscriptSegment | null;
  toolCallCount: number;
  startedAt: number;
  resolve: (result: TurnResult) => void;
  reject: (error: unknown) => void;
}

/** A tool call as tracked between `tool_call`, its updates, and the permission request. */
export interface OpencodeToolRecord {
  partId: PartId;
  startedAt: number;
  /** Fungu tool name (`Read`, `Bash`, ...) once known. */
  tool: string;
  input: Record<string, unknown>;
  /** v2.4.3 lowercase `name`, plus ACP `kind`/title kept to re-normalize when input arrives. */
  name: string | undefined;
  kind: string | undefined;
  title: string | undefined;
  rawInput: Record<string, unknown>;
  locations: string[];
  /** `ToolCallScheduled`/`Started` already emitted; deferred until the real input is known. */
  emitted: boolean;
  /** `ToolCallResult` already emitted. */
  finished: boolean;
}
