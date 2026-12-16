/**
 * claude-agent-service usage example: only offer Claude Agent models when the binary is ready.
 */
import type { IClaudeAgentService } from "./contract.js";

export async function exampleLoadClaudeAgentModels(
  service: IClaudeAgentService,
): Promise<string[]> {
  const status = await service.getStatus();
  if (status.state !== "ready") return [];
  const list = await service.getModels();
  return list.models.map((model) => model.value);
}
