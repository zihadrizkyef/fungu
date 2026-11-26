/**
 * claude-subscription usage example: map the CLI model list into the composer model group.
 */
import { toClaudeModelList } from "@zcode/shared/claude-cli";
import { buildClaudeModelSelectGroup } from "./claudeComposerOptions.js";

export function exampleClaudeGroup() {
  const list = toClaudeModelList([
    { value: "haiku", label: "Haiku 5.5", description: "", effortLevels: ["low", "medium"] },
  ]);
  return buildClaudeModelSelectGroup(list, undefined, "Claude");
}
