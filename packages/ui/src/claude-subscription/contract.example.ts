/**
 * claude-subscription usage example: map the CLI model list into the composer model group.
 */
import { toClaudeModelList } from "@zcode/shared/claude-cli";
import type { ModelSelectGroup } from "@/ModelConfigSelect.js";
import { buildClaudeModelSelectGroup } from "./claudeComposerOptions.js";
import { buildClaudeAgentLabelMap, applyClaudeAgentModelLabels } from "./claudeAgentLabels.js";

export function exampleClaudeGroup() {
  const list = toClaudeModelList([
    { value: "haiku", label: "Haiku 5.5", description: "", effortLevels: ["low", "medium"] },
  ]);
  return buildClaudeModelSelectGroup(list, undefined, "Claude");
}

export function exampleClaudeAgentLabels(groups: readonly ModelSelectGroup[]) {
  const list = toClaudeModelList([
    { value: "haiku", label: "Haiku 5.5", description: "", effortLevels: ["low", "medium"] },
  ]);
  return applyClaudeAgentModelLabels(groups, buildClaudeAgentLabelMap(list));
}
