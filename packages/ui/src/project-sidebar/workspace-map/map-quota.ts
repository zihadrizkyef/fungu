import type { UsageQuotaLimit, UsageQuotaSnapshot } from "@zcode/shared";

/**
 * Quota chip of the map bar (T-185).
 *
 * The legacy top bar carried a "kuota" chip, so the map keeps one. Upstream already
 * fetches the coding-plan entitlement snapshot for the sidebar footer; this module
 * only turns that snapshot into the one number the chip shows, and stays pure so the
 * rule is testable without the provider stack.
 */

export interface MapQuotaView {
  /** Share of the plan quota still available, 0-100. */
  remainingPercent: number;
  /** Plan name from the snapshot ("GLM Coding Lite", …), when upstream sent one. */
  level: string | null;
  /** Limit kind the number came from (`tokens`, `prompts`, …), for the tooltip. */
  kind: string;
  /** Next quota reset, epoch ms, when the provider sent one. */
  resetAt: number | null;
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value));
}

/**
 * Remaining share of one limit.
 *
 * `percentage` from the quota API is the **used** share, so it is inverted here (the
 * same rule as `getQuotaRemainingPercentage`). Older payloads only carry amounts, so
 * `usage`/`currentValue` over `number`/`unit` is the fallback.
 */
export function limitRemainingPercent(limit: UsageQuotaLimit): number | null {
  if (typeof limit.percentage === "number" && Number.isFinite(limit.percentage)) {
    return clampPercent(100 - limit.percentage);
  }
  const total = typeof limit.number === "number" ? limit.number : limit.unit;
  const used =
    typeof limit.usage === "number"
      ? limit.usage
      : typeof limit.currentValue === "number"
        ? limit.currentValue
        : null;
  if (typeof total === "number" && total > 0 && used !== null) {
    return clampPercent(100 - (used / total) * 100);
  }
  return null;
}

/**
 * The limit the chip speaks for.
 *
 * A plan can carry several buckets (short window, weekly, one-time). The map chip is
 * a glance, not the usage panel, so it shows the **tightest** bucket with a known
 * percentage: that is the one that will stop work first. Without percentages, the
 * first bucket with amounts wins; with nothing usable, the chip renders nothing.
 */
export function primaryQuotaLimit(snapshot: UsageQuotaSnapshot | null): UsageQuotaLimit | null {
  if (!snapshot?.limits.length) return null;
  let tightest: { limit: UsageQuotaLimit; percent: number } | null = null;
  for (const limit of snapshot.limits) {
    const percent = limitRemainingPercent(limit);
    if (percent === null) continue;
    if (!tightest || percent < tightest.percent) tightest = { limit, percent };
  }
  if (tightest) return tightest.limit;
  return (
    snapshot.limits.find(
      (limit) => typeof limit.remaining === "number" || typeof limit.number === "number",
    ) ?? null
  );
}

/** Chip view of a snapshot; null when the plan or the numbers are missing. */
export function mapQuotaView(snapshot: UsageQuotaSnapshot | null): MapQuotaView | null {
  const limit = primaryQuotaLimit(snapshot);
  if (!limit) return null;
  const remainingPercent = limitRemainingPercent(limit);
  if (remainingPercent === null) return null;
  return {
    remainingPercent,
    level: snapshot?.level?.trim() || null,
    kind: limit.type,
    resetAt: typeof limit.nextResetTime === "number" ? limit.nextResetTime : null,
  };
}

/** Chip text: a whole percent, so the chip does not jitter between renders. */
export function quotaPercentText(view: MapQuotaView): string {
  return `${Math.round(view.remainingPercent)}%`;
}

/** Traffic-light of one quota number; the names match the `--fungu-*` tokens. */
export type MapQuotaTone = "run" | "ask" | "err";

/** Same thresholds as the legacy chip (`pemakaian.ts`), on the remaining share. */
export function quotaTone(remainingPercent: number): MapQuotaTone {
  if (remainingPercent >= 50) return "run";
  if (remainingPercent >= 20) return "ask";
  return "err";
}

/** Buckets the detail popover talks about (legacy "5 jam" / "7 hari" meters). */
export type MapQuotaRowKind = "fiveHour" | "weekly" | "token" | "tool" | "other";

export interface MapQuotaRow {
  id: string;
  kind: MapQuotaRowKind;
  remainingPercent: number;
  /** Next reset, epoch ms, when the provider sent one. */
  resetAt: number | null;
}

/** Window identity of a token/credit bucket, from the upstream `unit`/`number` pair. */
function rowKind(limit: UsageQuotaLimit): MapQuotaRowKind {
  const token = limit.type === "TOKENS_LIMIT" || limit.type === "CREDIT_LIMIT";
  if (token && limit.unit === 3 && limit.number === 5) return "fiveHour";
  if (token && limit.unit === 6) return "weekly";
  if (token) return "token";
  if (limit.type === "TIME_LIMIT") return "tool";
  return "other";
}

/**
 * Every bucket of the plan that the popover can draw, tightest window first.
 *
 * The chip only speaks for one bucket; the popover lists the rest so the user can
 * see why the chip warns. Buckets without a usable number are skipped (nothing
 * honest to draw), and the known windows are ordered like the legacy meters.
 */
export function quotaRows(snapshot: UsageQuotaSnapshot | null): MapQuotaRow[] {
  if (!snapshot?.limits.length) return [];
  const rows: MapQuotaRow[] = [];
  snapshot.limits.forEach((limit, index) => {
    const remainingPercent = limitRemainingPercent(limit);
    if (remainingPercent === null) return;
    const kind = rowKind(limit);
    rows.push({
      id: `${kind}:${index}`,
      kind,
      remainingPercent,
      resetAt: typeof limit.nextResetTime === "number" ? limit.nextResetTime : null,
    });
  });
  const order: Record<MapQuotaRowKind, number> = {
    fiveHour: 0,
    weekly: 1,
    token: 2,
    tool: 3,
    other: 4,
  };
  return rows.sort((left, right) => order[left.kind] - order[right.kind]);
}
