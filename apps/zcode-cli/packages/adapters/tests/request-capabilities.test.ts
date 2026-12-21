import { expect, it } from "vitest";
import { resolveModelRequestCapabilities } from "../src/model/tool-search.js";

it.each([
  ["anthropic-messages", true],
  ["openai-chat-completions", false],
  ["openai-responses", false],
])("uses the Anthropic request shape only on the Anthropic protocol (%s)", (apiType, anthropic) => {
  const capabilities = resolveModelRequestCapabilities(apiType, { type: "api-key" });
  expect(capabilities.foldRemindersIntoToolResults).toBe(anthropic);
  expect(capabilities.dropReasoningOnlyOrBlankAssistants).toBe(anthropic);
  expect(capabilities.toolSearch?.protocolSupported).toBe(anthropic);
});

it("Claude Agent memaksa ToolSearch Local dan tidak mengaku mendukung ToolSearch native", () => {
  const capabilities = resolveModelRequestCapabilities(
    "anthropic-messages",
    { type: "api-key" },
    { forceLocalToolSearch: true },
  );
  expect(capabilities.toolSearch).toEqual({
    protocolSupported: false,
    defaultEnabled: false,
    forceLocal: true,
  });
  // Bentuk request lain tetap mengikuti protokol (api.type hanya pengisi skema registri).
  expect(capabilities.foldRemindersIntoToolResults).toBe(true);
  expect(
    resolveModelRequestCapabilities("anthropic-messages", { type: "api-key" }).toolSearch?.forceLocal,
  ).toBeUndefined();
});
