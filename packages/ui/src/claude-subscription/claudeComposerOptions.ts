/**
 * Pure builders that turn the CLI model list into the composer's existing shapes, so the model
 * menu and the thought-level control render Claude without new components.
 */
import type { ZCodeConfigOption } from "@zcode/shared";
import {
  CLAUDE_CLI_PROVIDER_ID,
  DEFAULT_CLAUDE_EFFORT,
  filterVisibleClaudeModels,
  resolveClaudeEffort,
  type ClaudeCliModelList,
} from "@zcode/shared/claude-cli";
import type { ModelSelectGroup } from "@/ModelConfigSelect.js";
import { decodeCustomModelValue, encodeCustomModelValue } from "@/lib/zcodeCustomModelValue.js";
import { CLAUDE_MODEL_GROUP_KEY } from "./contract.js";

export function isClaudeCliProvider(providerId: string | null | undefined): boolean {
  return providerId === CLAUDE_CLI_PROVIDER_ID;
}

export function isClaudeCliModelValue(value: string): boolean {
  return isClaudeCliProvider(decodeCustomModelValue(value)?.providerId);
}

/** "Claude" group for the composer model menu; `null` when no model is visible. */
export function buildClaudeModelSelectGroup(
  list: ClaudeCliModelList,
  visibleModels: readonly string[] | null | undefined,
  label: string,
): ModelSelectGroup | null {
  const models = filterVisibleClaudeModels(list.models, visibleModels);
  if (models.length === 0) return null;
  return {
    key: CLAUDE_MODEL_GROUP_KEY,
    label,
    items: models.map((model) => ({
      key: `${CLAUDE_MODEL_GROUP_KEY}:${model.value}`,
      value: encodeCustomModelValue(CLAUDE_CLI_PROVIDER_ID, model.value),
      name: model.label,
    })),
  };
}

/**
 * Effort option for the selected Claude model, in the same `ZCodeConfigOption` shape as
 * registry models. Levels come from the CLI; default is `medium` like the Claude CLI.
 */
export function buildClaudeThoughtOption(params: {
  list: ClaudeCliModelList | null;
  providerId?: string;
  modelId?: string;
  currentValue?: string;
  formatLevelName?: (level: string) => string;
}): ZCodeConfigOption | null {
  if (!isClaudeCliProvider(params.providerId) || !params.list || !params.modelId) return null;
  const model = params.list.models.find((candidate) => candidate.value === params.modelId);
  const currentValue = resolveClaudeEffort(model, params.currentValue, DEFAULT_CLAUDE_EFFORT);
  if (!model || currentValue === null) return null;
  return {
    id: "thought_level",
    name: "Thought Level",
    category: "thought_level",
    type: "select",
    currentValue,
    options: model.effortLevels.map((level) => ({
      value: level,
      name: params.formatLevelName?.(level) ?? level,
    })),
  };
}
