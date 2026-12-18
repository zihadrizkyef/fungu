/**
 * Fungu: panel kuota langganan generik untuk engine luar dengan capability `quotaReactive`
 * (Q16, docs/fungu/qwen-cli.md §Galat). Proyeksi baca dari `snapshot.usage.engineQuota`:
 * sinyal hanya tiba saat engine menolak prompt karena kredit habis — tanpa persen pemakaian
 * dan tanpa polling, jadi tidak ada bar atau tombol refresh (beda dari panel Claude).
 * Identitas engine datang dari snapshot-nya sendiri; tidak ada cabang per provider di sini.
 */
import type { SessionEngineQuotaState } from "@zcode/shared/zcode-protocol-v4";
import type { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { formatQuotaResetTime } from "@/lib/codingPlanQuotaPresentation.js";

export type ChatEngineQuotaSnapshot = SessionEngineQuotaState;

export function ChatEngineQuotaPanel({
  quota,
  intl,
  locale,
  separated = false,
}: {
  quota: ChatEngineQuotaSnapshot;
  intl: ReturnType<typeof useZCodeIntl>["intl"];
  locale: string;
  separated?: boolean;
}) {
  const resetTime = formatQuotaResetTime({
    locale,
    value: quota.resetAt ? Date.parse(quota.resetAt) : null,
    format: "adaptive",
  });
  const exhaustedLabel =
    quota.window === "weekly"
      ? intl.formatMessage({ id: "chat.engineQuota.weeklyExhausted" })
      : intl.formatMessage({ id: "chat.engineQuota.creditsExhausted" });
  return (
    <div
      className={separated ? "border-t border-border pt-2" : undefined}
      data-testid="chat-engine-quota-panel"
    >
      <div className="mb-2 flex min-w-0 items-center gap-3">
        <span className="min-w-0 truncate text-ui-base font-medium text-foreground">
          {intl.formatMessage({ id: "chat.engineQuota.title" }, { engine: quota.engineLabel })}
        </span>
        {quota.plan ? (
          <span className="ml-auto shrink-0 rounded bg-surface-hover px-1.5 py-0.5 text-ui-xs capitalize text-foreground-subtle">
            {quota.plan}
          </span>
        ) : null}
      </div>
      <div className="min-w-0 space-y-0.5 text-ui-sm">
        <div className="min-w-0 text-destructive">{exhaustedLabel}</div>
        <div className="min-w-0 text-ui-xs text-foreground-subtle">
          {resetTime
            ? intl.formatMessage({ id: "chat.engineQuota.resets" }, { reset: resetTime })
            : intl.formatMessage({ id: "chat.engineQuota.resetUnknown" })}
        </div>
      </div>
    </div>
  );
}
