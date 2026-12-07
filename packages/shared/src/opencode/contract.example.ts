/**
 * opencode usage example: list every model, grouped per provider, out of an ACP `session/new`
 * result (same grouping as the opencode CLI model picker).
 */
import { groupOpencodeModels, parseAcpConfigOptions, selectOpencodeModels } from "./index.js";

export function exampleModelIdsByProvider(
  sessionNewResult: { configOptions?: unknown },
): { provider: string; values: string[] }[] {
  return groupOpencodeModels(
    selectOpencodeModels(parseAcpConfigOptions(sessionNewResult.configOptions)),
  ).map((group) => ({ provider: group.provider, values: group.models.map((m) => m.value) }));
}
