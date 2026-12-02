/**
 * external-engine usage example: how a session routes a prompt to a registered engine.
 */
import type { TraceContext } from "@zcode/contracts";
import type { ExternalEngineHub } from "./registry.js";

export async function exampleAdmitExternalEnginePrompt(
  hub: ExternalEngineHub,
  traceContext: TraceContext,
): Promise<void> {
  const resolved = hub.resolve({ providerId: "claude-cli" });
  if (!resolved) return;
  const receipt = await resolved.controller.admit("Hello", resolved.selection, undefined, { traceContext });
  if (receipt.kind === "started") await receipt.completion;
}
