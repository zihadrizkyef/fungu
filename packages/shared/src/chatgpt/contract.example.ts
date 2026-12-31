/** chatgpt usage example: register models only when the plan is usable. */
import type { IChatGptService } from "./contract.js";

export async function exampleListUsableModelIds(service: IChatGptService): Promise<string[]> {
  const status = await service.getStatus();
  if (status.state !== "ready") return [];
  return (await service.listModels()).map((model) => model.id);
}
