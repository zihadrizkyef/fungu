/**
 * Pure model helpers: reads the model list from ACP `configOptions` and keeps only free models.
 * The list is whatever the user's own opencode answers (it depends on their credentials), never
 * `opencode models` and never a list written in code.
 */
import type {
  AcpConfigOption,
  AcpConfigSelectValue,
  OpencodeModel,
  OpencodeModelList,
} from "./contract.js";

const hasText = (v: unknown): v is string => typeof v === "string" && v.length > 0;

/** Models opencode itself offers for free although their id carries no `-free` marker. */
const KNOWN_FREE_MODELS: ReadonlySet<string> = new Set(["opencode/big-pickle"]);

/** Reads `configOptions` leniently: unknown shapes are skipped, grouped selects are flattened. */
export function parseAcpConfigOptions(value: unknown): AcpConfigOption[] {
  if (!Array.isArray(value)) return [];
  const result: AcpConfigOption[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const r = entry as Record<string, unknown>;
    if (!hasText(r.id)) continue;
    const options: AcpConfigSelectValue[] = [];
    const collect = (list: unknown): void => {
      if (!Array.isArray(list)) return;
      for (const item of list) {
        if (typeof item !== "object" || item === null) continue;
        const o = item as Record<string, unknown>;
        if (hasText(o.value))
          options.push({ value: o.value, name: hasText(o.name) ? o.name : o.value });
        else collect(o.options);
      }
    };
    collect(r.options);
    result.push({
      id: r.id,
      ...(hasText(r.category) ? { category: r.category } : {}),
      ...(hasText(r.currentValue) ? { currentValue: r.currentValue } : {}),
      options,
    });
  }
  return result;
}

/**
 * `true` for models opencode offers without charge: an id ending in `-free` or `:free`, a label
 * that says "Free", or the known free `opencode/big-pickle`. Paid models never pass.
 */
export function isOpencodeFreeModel(model: { value: string; label?: string }): boolean {
  if (KNOWN_FREE_MODELS.has(model.value)) return true;
  if (/(-free|:free)$/i.test(model.value)) return true;
  return model.label !== undefined && /(\(free\)|\bfree)$/i.test(model.label.trim());
}

/** Free models from the `model` config option, `opencode/*` first so the default is predictable. */
export function selectOpencodeFreeModels(options: readonly AcpConfigOption[]): OpencodeModel[] {
  const select = options.find((option) => option.id === "model" || option.category === "model");
  if (!select) return [];
  const free = select.options
    .map((option) => ({ value: option.value, label: option.name }))
    .filter(isOpencodeFreeModel);
  const own = free.filter((model) => model.value.startsWith("opencode/"));
  return [...own, ...free.filter((model) => !model.value.startsWith("opencode/"))];
}

export function toOpencodeModelList(models: readonly OpencodeModel[] | null): OpencodeModelList {
  if (models && models.length > 0) return { source: "opencode", models: [...models] };
  return { source: "unavailable", models: [] };
}
