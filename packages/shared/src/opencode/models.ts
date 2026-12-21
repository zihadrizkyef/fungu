/**
 * Pure model helpers: reads every model from ACP `configOptions` and groups it per provider, so
 * the composer and the settings card can mirror the model picker of opencode CLI. The list is
 * whatever the user's own opencode answers (it depends on their credentials), never
 * `opencode models` and never a list written in code. Paid and free models are treated the same:
 * billing belongs to the user's opencode account, Fungu never reads prices.
 *
 * opencode v2.4.3/v2.4.4 returns three config options (`model`, `effort` category `thought_level`,
 * `mode`). Only `model` is read here; `effort` is per model and read with `readAcpThoughtLevel`.
 */
import type {
  AcpConfigOption,
  AcpConfigSelectValue,
  OpencodeModel,
  OpencodeModelGroup,
  OpencodeModelList,
} from "./contract.js";

const hasText = (v: unknown): v is string => typeof v === "string" && v.length > 0;

/** `provider/model` -> `provider`; a value without a slash is kept as its own provider. */
export function opencodeModelProvider(value: string): string {
  const slash = value.indexOf("/");
  return slash > 0 ? value.slice(0, slash) : value;
}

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

/** Every model from the `model` config option, in opencode's own order. */
export function selectOpencodeModels(options: readonly AcpConfigOption[]): OpencodeModel[] {
  const select = options.find((option) => option.id === "model" || option.category === "model");
  if (!select) return [];
  return select.options.map((option) => ({
    value: option.value,
    label: option.name,
    provider: opencodeModelProvider(option.value),
  }));
}

/**
 * Groups models per provider in first-appearance order, the same structure opencode CLI uses in
 * its model picker (`opencode`, `anthropic`, `deepseek`, …).
 */
export function groupOpencodeModels(models: readonly OpencodeModel[]): OpencodeModelGroup[] {
  const order: string[] = [];
  const byProvider = new Map<string, OpencodeModel[]>();
  for (const model of models) {
    const list = byProvider.get(model.provider);
    if (list) {
      list.push(model);
    } else {
      byProvider.set(model.provider, [model]);
      order.push(model.provider);
    }
  }
  return order.map((provider) => ({ provider, models: byProvider.get(provider) ?? [] }));
}

export function toOpencodeModelList(models: readonly OpencodeModel[] | null): OpencodeModelList {
  if (models && models.length > 0) return { source: "opencode", models: [...models] };
  return { source: "unavailable", models: [] };
}

/** Models shown in the composer. `visible` undefined = all models (user never changed it). */
export function filterVisibleOpencodeModels(
  models: readonly OpencodeModel[],
  visible: readonly string[] | null | undefined,
): OpencodeModel[] {
  return visible ? models.filter((model) => visible.includes(model.value)) : [...models];
}
