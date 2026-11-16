import type { ZCodeConfigOption } from "@zcode/shared";
import type { DaftarModelClaudeView } from "@zcode/shared/claude-cli";
import { CLAUDE_CLI_PROVIDER_ID } from "./modelSelectionGroups.js";

/**
 * T-214: daftar effort Claude berasal dari binary CLI (`initialize.supportedEffortLevels`),
 * bukan dari registry model ZCode. Dibentuk dengan bentuk `ZCodeConfigOption` yang sama
 * supaya `ThoughtLevelCycleControl` dan menu model bisa dipakai tanpa diubah.
 */
export function bangunOpsiEffortClaude(params: {
  view: DaftarModelClaudeView | null;
  providerId?: string;
  modelId?: string;
  currentValue?: string;
  formatLevelName?: (level: string) => string;
}): ZCodeConfigOption | null {
  if (params.providerId !== CLAUDE_CLI_PROVIDER_ID || !params.view || !params.modelId) return null;
  const model = params.view.models.find((candidate) => candidate.nilai === params.modelId);
  if (!model || model.effort.length === 0) return null;
  const levels = model.effort;
  return {
    id: "thought_level",
    name: "Thought Level",
    category: "thought_level",
    type: "select",
    currentValue:
      params.currentValue && levels.includes(params.currentValue) ? params.currentValue : "",
    options: levels.map((level) => ({
      value: level,
      name: params.formatLevelName?.(level) ?? level,
    })),
  };
}
