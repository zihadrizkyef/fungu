/**
 * Text / reasoning segment streaming shared by the external engines: the same `ModelStreaming`
 * event sequence (`*_start`, `*_delta`, `*_end`) the ZCode runtime emits, so projection and
 * store need no engine awareness. A tool call closes the open segments, so content after it
 * gets its own row.
 */
import { SessionEventType, createPartId, type MessageId } from "@zcode/contracts";
import type { TranscriptSegment } from "./transcript.js";

/** Minimal turn shape the segment streaming needs. */
export interface SegmentedTurn {
  assistantMessageId: MessageId;
  /** Full answer text across all segments (TurnComplete.response). */
  text: string;
  segments: TranscriptSegment[];
  openText: TranscriptSegment | null;
  openThinking: TranscriptSegment | null;
}

export type SegmentEmit<T extends SegmentedTurn> = (
  turn: T,
  type: SessionEventType,
  payload: unknown,
) => void;

export function appendSegmentDelta<T extends SegmentedTurn>(
  emit: SegmentEmit<T>,
  turn: T,
  kind: "text" | "thinking",
  text: string,
): void {
  if (text === "") return;
  const isText = kind === "text";
  if (isText) turn.text += text;
  let segment = isText ? turn.openText : turn.openThinking;
  if (!segment) {
    segment = { kind, partId: createPartId(), text: "" };
    turn.segments.push(segment);
    if (isText) turn.openText = segment;
    else turn.openThinking = segment;
    emit(turn, SessionEventType.ModelStreaming, {
      delta: "",
      done: false,
      kind: isText ? "text_start" : "reasoning_start",
      assistantMessageId: turn.assistantMessageId,
      partId: segment.partId,
    });
  }
  segment.text += text;
  emit(turn, SessionEventType.ModelStreaming, {
    delta: text,
    done: false,
    kind: isText ? "text_delta" : "reasoning_delta",
    assistantMessageId: turn.assistantMessageId,
    partId: segment.partId,
  });
}

/** Ends the open text / reasoning parts so content after a tool call gets its own row. */
export function closeSegments<T extends SegmentedTurn>(emit: SegmentEmit<T>, turn: T): void {
  for (const segment of [turn.openThinking, turn.openText]) {
    if (!segment) continue;
    emit(turn, SessionEventType.ModelStreaming, {
      delta: "",
      done: true,
      kind: segment.kind === "text" ? "text_end" : "reasoning_end",
      assistantMessageId: turn.assistantMessageId,
      partId: segment.partId,
    });
  }
  turn.openText = null;
  turn.openThinking = null;
}
