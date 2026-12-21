import type { ZCodeConfigOption } from "@zcode/shared";

/**
 * Effort option of an external engine model, in the same `ZCodeConfigOption` shape as registry
 * models. `levels` always comes from the engine; empty = no effort control. An unknown or missing
 * `currentValue` shows `defaultLevel`, else the first level.
 */
export function buildEngineThoughtOption(params: {
  levels: readonly string[];
  currentValue?: string;
  defaultLevel: string;
  formatLevelName?: (level: string) => string;
}): ZCodeConfigOption | null {
  const { levels, currentValue, defaultLevel } = params;
  const first = levels[0];
  if (first === undefined) return null;
  const fallback = levels.includes(defaultLevel) ? defaultLevel : first;
  return {
    id: "thought_level",
    name: "Thought Level",
    category: "thought_level",
    type: "select",
    currentValue: currentValue && levels.includes(currentValue) ? currentValue : fallback,
    options: levels.map((level) => ({
      value: level,
      name: params.formatLevelName?.(level) ?? level,
    })),
  };
}
