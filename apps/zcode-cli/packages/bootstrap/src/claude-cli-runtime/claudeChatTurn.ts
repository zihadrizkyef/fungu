/**
 * Shared turn-shape types for the Claude chat runtime pieces: the process session, the stream
 * mapper, the permission control bridge, and the steer/auto-start anchoring (§7).
 */
import type { MessageId } from "@zcode/contracts";
import type { ClaudeTurnResult } from "@zcode/shared/claude-cli";
import type { ExternalActiveTurn } from "../external-engine/index.js";
import type { TranscriptSegment, TranscriptTool } from "./transcriptPersistence.js";

export type ClaudeSegment = TranscriptSegment;
export type ClaudeToolRecord = TranscriptTool;

/** One tracked Claude turn: the anchor for every event emitted from its stream. Base fields live in external-engine. */
export interface ActiveTurn extends ExternalActiveTurn {
  /** Usage panggilan API utama terakhir (bukan jumlah giliran); sumber meter konteks. */
  lastCallUsage?: ClaudeTurnResult["usage"];
  /** `false` for CLI auto-started turns synthesized from steered stdin writes. */
  userMessagePersisted: boolean;
}

/** A steered stdin write whose delivery the CLI still owes us (docs/claude-subscription.md §7). */
export interface SteeredWrite {
  messageId: MessageId;
  /** Display text emitted on the synthesized TurnStarted. */
  text: string;
}
