/**
 * opencode-engine usage example: map the free-model list into the composer model group.
 */
import { buildOpencodeModelSelectGroup } from "./opencodeComposerOptions.js";

export function exampleOpencodeGroup() {
  return buildOpencodeModelSelectGroup(
    {
      source: "opencode",
      models: [{ value: "opencode/big-pickle", label: "opencode/Big Pickle" }],
    },
    "opencode (free)",
  );
}
