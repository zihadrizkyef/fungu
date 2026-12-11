/**
 * qwen-cli-runtime usage example: route a prompt to Qwen when the selection asks for it.
 */
import type { TraceContext } from "@zcode/contracts";
import type { ExternalEngineController } from "../external-engine/index.js";

export async function exampleAdmitQwenPrompt(
  controller: ExternalEngineController,
  traceContext: TraceContext,
): Promise<void> {
  // modelId Qwen opaque: `<base>(<authType>)` dari `models.availableModels` (probe Q0).
  const selection = { providerId: "qwen-cli", modelId: "qwen3.8-flash(qwen-subscription)" };
  if (!controller.handles(selection)) return;
  const receipt = await controller.admit("Hello", selection, undefined, { traceContext });
  if (receipt.kind === "started") await receipt.completion;
}
