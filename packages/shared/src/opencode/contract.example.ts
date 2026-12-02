/**
 * opencode usage example: pick the free models out of an ACP `session/new` result.
 */
import { parseAcpConfigOptions, selectOpencodeFreeModels } from "./index.js";

export function exampleFreeModelIds(sessionNewResult: { configOptions?: unknown }): string[] {
  return selectOpencodeFreeModels(parseAcpConfigOptions(sessionNewResult.configOptions)).map(
    (model) => model.value,
  );
}
