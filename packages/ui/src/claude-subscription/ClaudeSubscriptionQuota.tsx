/**
 * Fungu: Claude subscription quota meters in the context popover (docs/fungu/kuota-claude.md).
 * Read-only projection of `usage.claudeQuota`; the percent shown is utilization (used) — the
 * shape the Claude CLI reports — not the remaining-style GLM meters beside it. No fetch, no
 * second state copy: the session usage state on the v4 snapshot is the only owner.
 */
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
  const percentLabel = intl.formatMessage(
    { id: resetTime ? "chat.claudeQuota.usedOf" : "chat.claudeQuota.used" },
    { percent: quotaWindow.usedPercent, reset: resetTime ?? "" },
  );

  return (
    <div className="min-w-0 space-y-1.5">
      <div className="min-w-0 space-y-0.5 text-ui-sm">
        <div className="min-w-0 truncate text-foreground-subtle">{label}</div>
        <div className="min-w-0 text-ui-sm tabular-nums">
          <span className="font-mono text-foreground">{percentLabel}</span>
        </div>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-hover">
        {/* Lebar bar = persen terpakai; transisi halus mengikuti pola meter GLM di panel ini. */}
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none",
            claudeQuotaBarTone(quotaWindow.usedPercent, status),
          )}
          style={{ width: `${quotaWindow.usedPercent}%` }}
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
}: {
  quota: ChatClaudeQuotaSnapshot;
  intl: ReturnType<typeof useZCodeIntl>["intl"];
  locale: string;
  separated?: boolean;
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
      </div>
      <div className={cn("grid gap-2", getContextQuotaMeterGridClass(meters.length))}>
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
