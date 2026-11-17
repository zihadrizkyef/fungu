import { describe, expect, it } from "vitest";
import { shouldOpenProviderLoginEntry } from "./useProviderAvailabilityLoginEntryGuard.js";

// T-237: Claude subscription alone must not force the ZCode login screen.
describe("shouldOpenProviderLoginEntry", () => {
  const empty = { providerFamilyDomain: undefined, hasUser: false, hasUsableProvider: false };

  it("opens login when nothing is set up", () => {
    expect(shouldOpenProviderLoginEntry({ ...empty, claudeSubscriptionReady: false })).toBe(true);
  });

  it("skips login when Claude subscription is on", () => {
    expect(shouldOpenProviderLoginEntry({ ...empty, claudeSubscriptionReady: true })).toBe(false);
  });

  it("skips login when a ZCode provider is usable", () => {
    expect(
      shouldOpenProviderLoginEntry({
        providerFamilyDomain: "global",
        hasUser: false,
        hasUsableProvider: true,
        claudeSubscriptionReady: false,
      }),
    ).toBe(false);
  });
});
