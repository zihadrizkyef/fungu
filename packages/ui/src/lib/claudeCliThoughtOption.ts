import type { ZCodeConfigOption } from "@zcode/shared";
import type { DaftarModelClaudeView } from "@zcode/shared/claude-cli";
import { CLAUDE_CLI_PROVIDER_ID } from "./modelSelectionGroups.js";

/**
 * CLI memakai effort `medium` bila sesi tidak dikirimi nilai; Composer menampilkan default
 * yang sama supaya pemilih model Claude langsung terlihat terpilih, bukan "—".
 */
export const DEFAULT_CLAUDE_EFFORT = "medium";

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
  // Nilai kosong/asing berarti belum ada pilihan eksplisit: tampilkan default CLI.
  const currentValue =
    params.currentValue && levels.includes(params.currentValue)
      ? params.currentValue
      : levels.includes(DEFAULT_CLAUDE_EFFORT)
        ? DEFAULT_CLAUDE_EFFORT
        : "";
  return {
    id: "thought_level",
    name: "Thought Level",
    category: "thought_level",
    type: "select",
    currentValue,
    options: levels.map((level) => ({
      value: level,
      name: params.formatLevelName?.(level) ?? level,
    })),
  };
}
