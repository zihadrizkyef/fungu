/**
 * claude-cli-runtime usage example: route a prompt to Claude when the selection asks for it.
 */
import type { TraceContext } from "@zcode/contracts";
import type { ClaudeChatController } from "./controller.js";

export async function exampleAdmitClaudePrompt(
  controller: ClaudeChatController,
  traceContext: TraceContext,
): Promise<void> {
  const selection = { providerId: "claude-cli", modelId: "haiku", options: { reasoningLevel: "medium" } };
  if (!controller.handles(selection)) return;
  const receipt = await controller.admit("Hello", selection, undefined, { traceContext });
  if (receipt.kind === "started") await receipt.completion;
}
