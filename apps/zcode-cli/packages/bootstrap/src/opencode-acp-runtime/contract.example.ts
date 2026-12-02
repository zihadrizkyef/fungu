/**
 * opencode-acp-runtime usage example: route a prompt to opencode when the selection asks for it.
 */
import type { TraceContext } from "@zcode/contracts";
import type { ExternalEngineController } from "../external-engine/index.js";

export async function exampleAdmitOpencodePrompt(
  controller: ExternalEngineController,
  traceContext: TraceContext,
): Promise<void> {
  const selection = { providerId: "opencode-acp", modelId: "opencode/mimo-v2.6-flash-free" };
  if (!controller.handles(selection)) return;
  const receipt = await controller.admit("Hello", selection, undefined, { traceContext });
  if (receipt.kind === "started") await receipt.completion;
}
