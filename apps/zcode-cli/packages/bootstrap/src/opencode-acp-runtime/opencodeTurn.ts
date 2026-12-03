/**
 * Turn-shape types of the opencode runtime: the tracked turn (anchor for every event emitted
 * from its stream) and one tool call as opencode reports it over ACP.
 */
import type { PartId } from "@zcode/contracts";
import type { ExternalActiveTurn } from "../external-engine/index.js";

/** One tracked opencode turn: the shared external-engine turn shape (external-engine/turn.ts). */
export type OpencodeActiveTurn = ExternalActiveTurn;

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
