import { describe, expect, it } from "vitest";
import {
  mergeClaudeSubscriptionReadiness,
  type ZCodeAgentProviderReadinessSnapshot,
} from "../src/zcode-agent/zcodeAgentService.js";

// T-237: Claude subscription alone must let the ZCode agent start model execution.
const emptyRegistry: ZCodeAgentProviderReadinessSnapshot = {
  providerCount: 0,
  revision: "model-selection:1",
  readiness: { ready: false },
};

describe("mergeClaudeSubscriptionReadiness", () => {
  it("is ready through claude-cli when the registry is empty and the subscription is on", () => {
    expect(mergeClaudeSubscriptionReadiness(emptyRegistry, true)).toEqual({
      providerCount: 0,
      revision: "model-selection:1+claude-subscription",
      readiness: { ready: true, providerId: "claude-cli" },
    });
  });

  it("stays not ready when the subscription is off", () => {
    expect(mergeClaudeSubscriptionReadiness(emptyRegistry, false)).toBe(emptyRegistry);
  });

  it("keeps a ready registry snapshot untouched", () => {
    const ready: ZCodeAgentProviderReadinessSnapshot = {
      providerCount: 1,
      revision: "model-selection:2",
      readiness: { ready: true, providerId: "opencode-go", modelId: "m" },
    };
    expect(mergeClaudeSubscriptionReadiness(ready, true)).toBe(ready);
  });

  it("is ready without any registry source when the subscription is on", () => {
    expect(mergeClaudeSubscriptionReadiness(undefined, true)?.readiness.ready).toBe(true);
    expect(mergeClaudeSubscriptionReadiness(undefined, false)).toBeUndefined();
  });
});
