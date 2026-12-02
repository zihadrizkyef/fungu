/**
 * opencode-service usage example: list the free models the composer can offer.
 */
import type { IOpencodeService } from "./contract.js";

export async function exampleLoadOpencodeModels(service: IOpencodeService): Promise<string[]> {
  const status = await service.getStatus();
  if (!status.installed) return [];
  return (await service.getModels()).models.map((model) => model.value);
}
