import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { PendingAutoRetry } from "./contract.js";

/** Interval tick hitung mundur; hanya komponen ini yang re-render, bukan SessionPane. */
const COUNTDOWN_TICK_MS = 500;

/**
 * Fungu: baris hitung mundur auto retry di atas banner error
 * (docs/fungu/auto-retry-error.md). Tampilan saja — timer percobaan tetap milik
 * `useAutoRetryFailedTurn`.
 */
export function AutoRetryNotice({
  pending,
  onCancel,
}: {
  pending: PendingAutoRetry | null;
  onCancel: () => void;
}) {
  const { intl } = useZCodeIntl();
  const [now, setNow] = useState(() => Date.now());
  const retryAt = pending?.retryAt ?? null;

  useEffect(() => {
    if (retryAt === null) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), COUNTDOWN_TICK_MS);
    return () => window.clearInterval(timer);
  }, [retryAt]);

  if (!pending) return null;
  const seconds = Math.max(1, Math.ceil((pending.retryAt - now) / 1000));

  return (
    <div
      data-testid="chat-auto-retry-notice"
      role="status"
      aria-live="polite"
      className="flex w-full min-w-0 flex-wrap items-center gap-2 rounded-xl border-[0.5px] border-border bg-surface py-2 pl-3 pr-2 text-ui-base text-foreground-subtle"
    >
      <div className="min-w-0 flex-1 truncate">
        {intl.formatMessage(
          { id: "chat.autoRetry.countdown" },
          {
            seconds: String(seconds),
            attempt: String(pending.attempt),
            maxAttempts: String(pending.maxAttempts),
          },
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        data-testid="chat-auto-retry-cancel"
        onClick={onCancel}
      >
        {intl.formatMessage({ id: "chat.autoRetry.cancel" })}
      </Button>
    </div>
  );
}
