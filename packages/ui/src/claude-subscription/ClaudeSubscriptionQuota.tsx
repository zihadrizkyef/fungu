/**
 * Fungu: Claude subscription quota meters in the context popover (docs/fungu/kuota-claude.md).
 * Panel is a projection of account quota (`getUsage`) with the session snapshot as fallback
 * (docs/fungu/kuota-claude-akun.md); the refresh button is the only manual write trigger.
 */
import { RefreshCwIcon } from "lucide-react";
import type { SessionUsageState } from "@zcode/shared/zcode-protocol-v4";
import { cn } from "@/components/lib/utils.js";
import type { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { formatQuotaResetTime } from "@/lib/codingPlanQuotaPresentation.js";
import { getContextQuotaMeterGridClass } from "@/chat-input-toolbar/contextQuotaMeterGrid.js";

export type ChatClaudeQuotaSnapshot = NonNullable<SessionUsageState["claudeQuota"]>;
type ChatClaudeQuotaWindow = NonNullable<ChatClaudeQuotaSnapshot["fiveHour"]>;

/** `true` when the snapshot carries at least one recognizable quota window. */
export function hasChatClaudeQuota(
  quota: ChatClaudeQuotaSnapshot | null | undefined,
): quota is ChatClaudeQuotaSnapshot {
  return Boolean(quota && (quota.fiveHour !== null || quota.sevenDay !== null));
}

// Batas warna bar per aturan perilaku spec: normal <80%, peringatan ≥80%, habis 100%/rejected.
const CLAUDE_QUOTA_WARNING_PERCENT = 80;

function claudeQuotaBarTone(percent: number, status: string): string {
  if (status === "rejected" || percent >= 100) {
    return "bg-destructive";
  }
  if (percent >= CLAUDE_QUOTA_WARNING_PERCENT) {
    return "bg-warning";
  }
  return "bg-success";
}

function ChatClaudeQuotaMeter({
  label,
  window: quotaWindow,
  status,
  intl,
  locale,
}: {
  label: string;
  window: ChatClaudeQuotaWindow;
  status: string;
  intl: ReturnType<typeof useZCodeIntl>["intl"];
  locale: string;
}) {
  const resetTime = formatQuotaResetTime({
    locale,
    value: quotaWindow.resetAt ? Date.parse(quotaWindow.resetAt) : null,
    format: "adaptive",
  });
  const percent = Math.max(0, Math.min(100, quotaWindow.usedPercent));

  return (
    <div className="min-w-0 space-y-1.5">
      <div className="min-w-0 space-y-0.5 text-ui-sm">
        <div className="min-w-0 truncate text-foreground-subtle">{label}</div>
        {/* 重置时间降为 ui-xs 并右对齐：数字留给主读数。单行 + truncate 是刻意的，
            窄列换行会把 "resets Nov 29" 折成两行，两条进度条被顶得一高一低。 */}
        <div className="flex min-w-0 items-baseline justify-between gap-2 whitespace-nowrap">
          <span className="shrink-0 font-mono tabular-nums text-foreground">
            {intl.formatMessage({ id: "chat.claudeQuota.used" }, { percent })}
          </span>
          {resetTime ? (
            <span className="min-w-0 truncate text-right text-ui-xs text-foreground-subtle">
              {intl.formatMessage({ id: "chat.claudeQuota.resets" }, { reset: resetTime })}
            </span>
          ) : null}
        </div>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-hover">
        {/* Lebar bar = persen terpakai; transisi halus mengikuti pola meter GLM di panel ini.
            min-w-1.5 保证 1% 的份额仍然看得见，与 Coding Plan 额度条一致。 */}
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none",
            percent > 0 && "min-w-1.5",
            claudeQuotaBarTone(percent, status),
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

export function ChatClaudeQuotaPanel({
  quota,
  intl,
  locale,
  separated = false,
  onRefresh,
  refreshing = false,
}: {
  quota: ChatClaudeQuotaSnapshot;
  intl: ReturnType<typeof useZCodeIntl>["intl"];
  locale: string;
  separated?: boolean;
  /** Refresh manual (`getUsage({ refresh: true })`); tanpa prop ini tombol tidak dirender. */
  onRefresh?: () => void;
  /** `true` selama refresh manual berjalan: ikon berputar dan tombol disabled (anti spam klik). */
  refreshing?: boolean;
}) {
  const meters: Array<{
    key: string;
    label: string;
    window: ChatClaudeQuotaWindow;
  }> = [];
  if (quota.fiveHour !== null) {
    meters.push({
      key: "fiveHour",
      label: intl.formatMessage({ id: "chat.claudeQuota.fiveHour" }),
      window: quota.fiveHour,
    });
  }
  if (quota.sevenDay !== null) {
    meters.push({
      key: "sevenDay",
      label: intl.formatMessage({ id: "chat.claudeQuota.weekly" }),
      window: quota.sevenDay,
    });
  }

  return (
    <div className={separated ? "border-t border-border pt-2" : undefined}>
      <div className="mb-2 flex min-w-0 items-center gap-3">
        <span className="min-w-0 truncate text-ui-base font-medium text-foreground">
          {intl.formatMessage({ id: "chat.claudeQuota.title" })}
        </span>
        {onRefresh ? (
          <button
            type="button"
            aria-busy={refreshing}
            aria-label={intl.formatMessage({ id: "chat.claudeQuota.refresh" })}
            // Spam klik: `disabled` selama request berjalan menutup klik beruntun sebelum
            // hook sempat menggabungkannya; hook tetap meng-coalesce + cooldown (aturan 13).
            disabled={refreshing}
            className="ml-auto inline-flex size-6 shrink-0 items-center justify-center rounded text-foreground-subtle transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-70"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onRefresh();
            }}
          >
            <RefreshCwIcon
              aria-hidden="true"
              className={cn(
                "size-3.5",
                refreshing && "animate-spin motion-reduce:animate-none",
              )}
            />
          </button>
        ) : null}
      </div>
      {/* 列间距放到 16px：两条 bar 在 8px 间距下几乎接在一起，读起来像一个双色进度条。 */}
      <div className={cn("grid gap-x-4 gap-y-2", getContextQuotaMeterGridClass(meters.length))}>
        {meters.map((meter) => (
          <ChatClaudeQuotaMeter
            key={meter.key}
            label={meter.label}
            status={quota.status}
            window={meter.window}
            intl={intl}
            locale={locale}
          />
        ))}
      </div>
    </div>
  );
}
