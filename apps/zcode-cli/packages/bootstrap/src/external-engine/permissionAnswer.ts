/**
 * Reads the v4 permission-dialog answer for engines that answer their own permission requests
 * (opencode). Same option ids the Claude bridge treats as "allow" (claudeChatToolSets.ts).
 */
import type { ExternalEngineInteractionAnswer } from "./contract.js";

const ALLOW_OPTION_IDS: ReadonlySet<string> = new Set([
  "allow",
  "allowOnce",
  "allowAlways",
  "allowSession",
  "fullAccess",
  "allowAndSwitchGuarded",
]);

/** `true` when the user allowed the tool call. */
export function isAllowAnswer(answer: ExternalEngineInteractionAnswer): boolean {
  return (
    answer.action === "accept" ||
    (answer.optionId !== undefined && ALLOW_OPTION_IDS.has(answer.optionId))
  );
}

/** `true` when the user asked to remember the decision for the rest of the session. */
export function isRememberAnswer(answer: ExternalEngineInteractionAnswer): boolean {
  return answer.optionId === "allowAlways" || answer.optionId === "allowSession";
}
