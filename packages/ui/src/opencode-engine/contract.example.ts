/**
 * opencode-engine usage example: map the reported models into one composer group per provider,
 * like the opencode CLI model picker.
 */
import { buildOpencodeModelSelectGroups } from "./opencodeComposerOptions.js";

export function exampleOpencodeGroups() {
  return buildOpencodeModelSelectGroups(
    {
      source: "opencode",
      models: [
        { value: "opencode/big-pickle", label: "opencode/Big Pickle", provider: "opencode" },
        { value: "anthropic/claude-sonnet-4-5", label: "anthropic/Claude Sonnet", provider: "anthropic" },
      ],
    },
    (provider) => `Opencode CLI · ${provider}`,
  );
}
