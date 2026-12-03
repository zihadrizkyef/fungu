/**
 * Pure model helpers: reads the model list from ACP `configOptions` and keeps only opencode zen
 * free models. The list is whatever the user's own opencode answers (it depends on their
 * credentials), never `opencode models` and never a list written in code.
 *
 * opencode v2.4.3/v2.4.4 returns three config options (`model`, `effort` category `thought_level`,
 * `mode`). Only `model` is read here; `effort` is tolerated and ignored, never an error.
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

/**
 * Only the `opencode` provider (opencode zen) belongs in Fungu's "opencode (free)" group. Users
 * may have other providers configured in their opencode (`kenari`, `deepseek`, an older
 * `opencode-go`, …); their models are not the zen free list, may be stale after opencode removes
 * them, and must never appear in Fungu (screenshot: opencode zen → Models → Free).
 */
const OPENCODE_ZEN_MODEL_PREFIX = "opencode/";

/**
 * Free models must say so in the id (`-free` / `:free`) or in the label ("Free").
 * `*-contributor` models without such a marker (e.g. `opencode-go/beam-contributor`) are NOT
 * offered: the protocol gives no price proof, and Fungu never risks a paid model
 * (docs/fungu/opencode-subscription.md, "Keterbatasan").
 */
const FREE_MODEL_ID_PATTERN = /(-free|:free)$/i;
const FREE_MODEL_LABEL_PATTERN = /(\(free\)|\bfree)$/i;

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
 * `true` for free models of opencode's own zen provider: the id must start with `opencode/` and
 * end in `-free`/`:free`, carry a label that says "Free", or be the known free
 * `opencode/big-pickle`. Other providers and paid models never pass.
 */
export function isOpencodeFreeModel(model: { value: string; label?: string }): boolean {
  if (!model.value.startsWith(OPENCODE_ZEN_MODEL_PREFIX)) return false;
  if (KNOWN_FREE_MODELS.has(model.value)) return true;
  if (FREE_MODEL_ID_PATTERN.test(model.value)) return true;
  return model.label !== undefined && FREE_MODEL_LABEL_PATTERN.test(model.label.trim());
}

/**
 * Free zen models from the `model` config option, in opencode's own order (`opencode/*` is the
 * only provider offered, so its default free model stays first).
 */
export function selectOpencodeFreeModels(options: readonly AcpConfigOption[]): OpencodeModel[] {
  const select = options.find((option) => option.id === "model" || option.category === "model");
  if (!select) return [];
  return select.options
    .map((option) => ({ value: option.value, label: option.name }))
    .filter(isOpencodeFreeModel);
}

export function toOpencodeModelList(models: readonly OpencodeModel[] | null): OpencodeModelList {
  if (models && models.length > 0) return { source: "opencode", models: [...models] };
  return { source: "unavailable", models: [] };
}

/** Models shown in the composer. `visible` undefined = all free models (user never changed it). */
export function filterVisibleOpencodeModels(
  models: readonly OpencodeModel[],
  visible: readonly string[] | null | undefined,
): OpencodeModel[] {
  return visible ? models.filter((model) => visible.includes(model.value)) : [...models];
}
