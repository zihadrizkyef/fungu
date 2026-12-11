/**
 * qwen-cli-service usage example: list the Qwen models the composer can offer.
 */
import type { IQwenCliService } from "./contract.js";

export async function exampleLoadQwenModels(service: IQwenCliService): Promise<string[]> {
  const status = await service.getStatus();
  if (!status.installed) return [];
  const list = await service.getModels();
  // `needs-login`: the user must run `qwen` → `/auth` (sign in AND select a model) first.
  if (list.source !== "qwen") return [];
  return list.models.map((model) => model.value);
}
