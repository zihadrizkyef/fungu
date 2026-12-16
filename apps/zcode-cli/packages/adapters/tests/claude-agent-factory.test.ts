// C2: satu case `claude-agent` di factory model (`model-execution.ts`), tanpa cabang provider lain.
import { describe, expect, it } from "vitest";
import {
  createRegistryProviderConfig,
  parseProviderConfig,
} from "@zcode/provider";
import { CLAUDE_AGENT_PROVIDER_ID } from "@zcode/shared/claude-cli";
import { AiSdkModelExecution } from "../src/model/model-execution.js";

function providerConfig() {
  // `api.type` hanya pengisi skema registri; jenis provider ditentukan oleh id-nya.
  const provider = createRegistryProviderConfig(
    parseProviderConfig({
      group: "standard-personal",
      access: { type: "api-key", apiKey: "unused" },
      api: { type: "anthropic-messages", baseUrl: "https://claude-agent.invalid/v1" },
    }),
  );
  if (!provider.ok) throw new Error("Invalid provider fixture");
  return provider.config;
}

const OPTION_SPECS = {
  reasoningLevel: { map: "{}" },
  maxOutputTokens: { map: "{}" },
};

describe("factory model: provider claude-agent", () => {
  it("membuat LanguageModelV3 Claude Agent tanpa memulai proses", () => {
    const execution = new AiSdkModelExecution({ env: {} });
    const bound = execution.bindModel({
      providerId: CLAUDE_AGENT_PROVIDER_ID,
      modelId: "haiku",
      providerConfig: providerConfig(),
      supportsJsonSchemaOutput: false,
      optionSpecs: OPTION_SPECS,
    });
    expect(bound.resolved.providerKind).toBe("claude-agent");
    expect(bound.resolved.model).toMatchObject({
      specificationVersion: "v3",
      provider: CLAUDE_AGENT_PROVIDER_ID,
      modelId: "haiku",
    });
  });

  it("provider lain dengan api.type yang sama tetap memakai jalur API biasa", () => {
    const execution = new AiSdkModelExecution({ env: {} });
    const bound = execution.bindModel({
      providerId: "some-other-provider",
      modelId: "claude-x",
      providerConfig: providerConfig(),
      supportsJsonSchemaOutput: false,
      optionSpecs: OPTION_SPECS,
    });
    expect(bound.resolved.providerKind).toBe("anthropic");
  });
});
