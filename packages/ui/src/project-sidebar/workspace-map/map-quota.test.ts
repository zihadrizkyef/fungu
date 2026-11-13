import { describe, expect, it } from "vitest";
import type { UsageQuotaLimit, UsageQuotaSnapshot } from "@zcode/shared";
import {
  limitRemainingPercent,
  mapQuotaView,
  primaryQuotaLimit,
  quotaPercentText,
  quotaRows,
  quotaTone,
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

describe("quotaTone", () => {
  it("matches the legacy thresholds on the remaining share", () => {
    expect(quotaTone(100)).toBe("run");
    expect(quotaTone(50)).toBe("run");
    expect(quotaTone(49.9)).toBe("ask");
    expect(quotaTone(20)).toBe("ask");
    expect(quotaTone(19)).toBe("err");
    expect(quotaTone(0)).toBe("err");
  });
});

describe("quotaRows", () => {
  it("lists the known windows first, then the remaining buckets", () => {
    const weekly = limit({ type: "CREDIT_LIMIT", unit: 6, percentage: 30, nextResetTime: 9 });
    const fiveHour = limit({ type: "TOKENS_LIMIT", unit: 3, number: 5, percentage: 70 });
    const tools = limit({ type: "TIME_LIMIT", unit: 1, percentage: 10 });
    const other = limit({ type: "SOMETHING_LIMIT", percentage: 5 });
    expect(quotaRows(snapshot([weekly, other, tools, fiveHour]))).toEqual([
      { id: "fiveHour:3", kind: "fiveHour", remainingPercent: 30, resetAt: null },
      { id: "weekly:0", kind: "weekly", remainingPercent: 70, resetAt: 9 },
      { id: "tool:2", kind: "tool", remainingPercent: 90, resetAt: null },
      { id: "other:1", kind: "other", remainingPercent: 95, resetAt: null },
    ]);
  });

  it("skips buckets without a usable number and empty snapshots", () => {
    expect(quotaRows(snapshot([limit()]))).toEqual([]);
    expect(quotaRows(null)).toEqual([]);
    expect(quotaRows(snapshot([]))).toEqual([]);
  });

  it("labels token buckets that are neither the 5-hour nor the weekly window", () => {
    const monthly = limit({ type: "TOKENS_LIMIT", unit: 30, percentage: 55 });
    expect(quotaRows(snapshot([monthly]))).toEqual([
      { id: "token:0", kind: "token", remainingPercent: 45, resetAt: null },
    ]);
  });
});
