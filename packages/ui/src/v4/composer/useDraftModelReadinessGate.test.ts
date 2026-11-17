import { describe, expect, it } from "vitest";
import { isDraftModelReadinessGateEnabled } from "./useDraftModelReadinessGate.js";

// T-237: the registry gate must not block drafts when Claude subscription is on.
describe("isDraftModelReadinessGateEnabled", () => {
  it("gates a new ZCode draft without Claude subscription", () => {
    expect(
      isDraftModelReadinessGateEnabled({
        sessionId: null,
        provider: "glm",
        claudeSubscriptionReady: false,
      }),
    ).toBe(true);
  });

  it("does not gate when Claude subscription is ready", () => {
    expect(
      isDraftModelReadinessGateEnabled({
        sessionId: null,
        provider: "glm",
        claudeSubscriptionReady: true,
      }),
    ).toBe(false);
  });

  it("does not gate existing sessions", () => {
    expect(
      isDraftModelReadinessGateEnabled({
        sessionId: "s1",
        provider: "glm",
        claudeSubscriptionReady: false,
      }),
    ).toBe(false);
  });
});
