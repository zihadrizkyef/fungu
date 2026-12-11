/**
 * Cross-engine context bridge for opencode (docs/fungu/opencode-subscription.md §7). Sejak Q3b
 * logikanya generik di `../acp-engine/acpCatchUp.ts` (pesan milik engine dikenali dari
 * `info.agent`); file ini mempertahankan nama ekspor lama dengan agent name opencode.
 */
import type { SessionId, SessionStorePort } from "@zcode/contracts";
import { buildAcpCatchUp, buildAcpRuntimeCatchUp } from "../acp-engine/index.js";
import { OPENCODE_AGENT_NAME } from "./opencodeTurn.js";

/**
 * Turns opencode has not seen: everything after its last own message, or the whole history when
 * `includeAll` (a failed `session/load` left opencode without its old context).
 */
export function buildOpencodeCatchUp(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  includeAll = false,
): Promise<string | undefined> {
  return buildAcpCatchUp(store, sessionId, OPENCODE_AGENT_NAME, includeAll);
}

/**
 * opencode turns the ZCode runtime has not seen: opencode messages after the last message of
 * any other engine, created after `runtimeSeenUntil` (older ones were hydrated on cold resume).
 */
export function buildOpencodeRuntimeCatchUp(
  store: SessionStorePort | undefined,
  sessionId: SessionId,
  runtimeSeenUntil: number,
): Promise<string | undefined> {
  return buildAcpRuntimeCatchUp(store, sessionId, OPENCODE_AGENT_NAME, runtimeSeenUntil);
}
