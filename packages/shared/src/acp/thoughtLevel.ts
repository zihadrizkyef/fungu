import type { AcpThoughtLevelOption } from "./contract.js";

/** ACP category of the effort select; opencode and Qwen Code both use it. */
const THOUGHT_LEVEL_CATEGORY = "thought_level";

const hasText = (v: unknown): v is string => typeof v === "string" && v.length > 0;

/**
 * Reads the effort option out of `configOptions`, leniently: options are plain strings (Qwen) or
 * `{value}` objects (opencode). `null` when the active model has no effort control.
 */
export function readAcpThoughtLevel(configOptions: unknown): AcpThoughtLevelOption | null {
  if (!Array.isArray(configOptions)) return null;
  for (const entry of configOptions) {
    if (typeof entry !== "object" || entry === null) continue;
    const option = entry as Record<string, unknown>;
    if (option.category !== THOUGHT_LEVEL_CATEGORY || !hasText(option.id)) continue;
    const levels = (Array.isArray(option.options) ? option.options : [])
      .map((item) =>
        typeof item === "object" && item !== null ? (item as { value?: unknown }).value : item,
      )
      .filter(hasText);
    if (levels.length === 0) return null;
    return {
      configId: option.id,
      levels,
      currentValue: hasText(option.currentValue) ? option.currentValue : null,
    };
  }
  return null;
}
