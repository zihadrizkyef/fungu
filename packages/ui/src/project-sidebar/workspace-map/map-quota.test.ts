import { describe, expect, it } from "vitest";
import type { UsageQuotaLimit, UsageQuotaSnapshot } from "@zcode/shared";
import {
  limitRemainingPercent,
  mapQuotaView,
  primaryQuotaLimit,
  quotaPercentText,
} from "./map-quota.js";

function limit(overrides: Partial<UsageQuotaLimit> = {}): UsageQuotaLimit {
  return { type: "TOKENS_LIMIT", usageDetails: [], ...overrides };
}

function snapshot(
  limits: UsageQuotaLimit[],
  level: string | null = "GLM Lite",
): UsageQuotaSnapshot {
  return { level, limits };
}

describe("limitRemainingPercent", () => {
  it("inverts the used percentage from the quota API", () => {
    expect(limitRemainingPercent(limit({ percentage: 35 }))).toBe(65);
  });

  it("falls back to amounts when the payload has no percentage", () => {
    expect(limitRemainingPercent(limit({ number: 200, usage: 50 }))).toBe(75);
    expect(limitRemainingPercent(limit({ unit: 100, currentValue: 100 }))).toBe(0);
  });

  it("clamps out-of-range values and refuses unknown shapes", () => {
    expect(limitRemainingPercent(limit({ percentage: 140 }))).toBe(0);
    expect(limitRemainingPercent(limit({ percentage: -20 }))).toBe(100);
    expect(limitRemainingPercent(limit())).toBeNull();
    expect(limitRemainingPercent(limit({ number: 0, usage: 1 }))).toBeNull();
  });
});

describe("primaryQuotaLimit", () => {
  it("picks the tightest bucket so the chip warns first", () => {
    const weekly = limit({ type: "TOKENS_LIMIT", percentage: 10 });
    const window = limit({ type: "TOKENS_LIMIT", percentage: 80 });
    expect(primaryQuotaLimit(snapshot([weekly, window]))).toBe(window);
  });

  it("still picks a bucket that only carries amounts", () => {
    const amounts = limit({ type: "CREDIT_LIMIT", number: 100, usage: 40 });
    expect(primaryQuotaLimit(snapshot([amounts]))).toBe(amounts);
  });

  it("returns null without a plan or usable numbers", () => {
    expect(primaryQuotaLimit(null)).toBeNull();
    expect(primaryQuotaLimit(snapshot([]))).toBeNull();
  });
});

describe("mapQuotaView", () => {
  it("turns a snapshot into the chip view", () => {
    const view = mapQuotaView(snapshot([limit({ percentage: 42, nextResetTime: 1_800 })]));
    expect(view).toEqual({
      remainingPercent: 58,
      level: "GLM Lite",
      kind: "TOKENS_LIMIT",
      resetAt: 1_800,
    });
    expect(quotaPercentText(view!)).toBe("58%");
  });

  it("keeps the chip hidden when the plan has no numbers", () => {
    expect(mapQuotaView(snapshot([limit()]))).toBeNull();
    expect(mapQuotaView(null)).toBeNull();
  });

  it("drops a blank plan name instead of showing an empty level", () => {
    const view = mapQuotaView(snapshot([limit({ percentage: 0 })], "   "));
    expect(view?.level).toBeNull();
  });
});
