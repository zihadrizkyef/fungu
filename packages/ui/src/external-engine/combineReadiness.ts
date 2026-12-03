import type { ExternalEngineModelReadiness } from "./contract.js";

/**
 * Gabungan kesiapan beberapa sumber model mesin luar. Satu sumber `ready` sudah cukup;
 * bila tidak ada yang `ready` tetapi ada yang `checking`, hasilnya `checking` (banner ditahan);
 * selain itu `missing`.
 */
export function combineExternalEngineReadiness(
  values: readonly ExternalEngineModelReadiness[],
): ExternalEngineModelReadiness {
  if (values.includes("ready")) return "ready";
  if (values.includes("checking")) return "checking";
  return "missing";
}
