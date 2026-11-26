/**
 * claude-cli-service usage example: check the binary, then load the composer model list.
 */
import type { IClaudeCliService } from "./contract.js";

export async function exampleLoadClaudeModels(service: IClaudeCliService): Promise<string[]> {
  const status = await service.getStatus();
  if (!status.installed || status.login !== "logged-in") return [];
  const list = await service.getModels();
  return list.models.map((model) => model.value);
}
