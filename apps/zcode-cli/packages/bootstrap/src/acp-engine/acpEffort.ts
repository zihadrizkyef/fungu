/**
 * Effort generik untuk semua mesin ACP (docs/fungu/mesin-luar-agnostik.md § Effort): dibaca dari
 * opsi `configOptions` berkategori `thought_level`, tanpa hook per mesin.
 */
import { readAcpThoughtLevel, type AcpClient } from "@zcode/shared/acp";
import type { AcpConfigSnapshot } from "./descriptor.js";

/** Opsi effort setelah sebuah respons engine; respons tanpa `configOptions` tidak mengubahnya. */
export function nextThoughtLevel(
  result: Record<string, unknown>,
  previous: AcpConfigSnapshot,
): AcpConfigSnapshot["thoughtLevel"] {
  return Array.isArray(result.configOptions) && result.configOptions.length > 0
    ? readAcpThoughtLevel(result.configOptions)
    : previous.thoughtLevel;
}

/**
 * Mengirim effort pilihan composer. Level yang tidak ditawarkan model aktif (mis. pilihan lama
 * setelah ganti model) dilewati: turn tidak boleh gagal hanya karena effort.
 */
export async function applyAcpEffort(params: {
  client: AcpClient;
  sessionId: string;
  effort: string | undefined;
  config: AcpConfigSnapshot;
  applyResult(result: Record<string, unknown>): void;
}): Promise<void> {
  const { client, sessionId, effort, config, applyResult } = params;
  const option = config.thoughtLevel;
  if (!effort || !option || effort === option.currentValue || !option.levels.includes(effort)) return;
  const response = await client.request("session/set_config_option", {
    sessionId,
    configId: option.configId,
    value: effort,
  });
  if (typeof response === "object" && response !== null) {
    applyResult(response as Record<string, unknown>);
  }
}
