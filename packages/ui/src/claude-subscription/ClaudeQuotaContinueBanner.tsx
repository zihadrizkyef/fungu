import { useEffect, useState } from "react";
import { InfoIcon, XIcon } from "lucide-react";
import {
  TID_CLAUDE_QUOTA_CONTINUE_BANNER,
  TID_CLAUDE_QUOTA_CONTINUE_CHECKBOX,
  TID_CLAUDE_QUOTA_CONTINUE_NOW,
} from "@zcode/shared/test-ids";
import { Button } from "@/components/ui/button.js";
import { Checkbox } from "@/components/ui/checkbox.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { ClaudeQuotaContinueEntry } from "./claudeQuotaContinue.js";

/** Tick hitung mundur; hanya komponen ini yang re-render, bukan SessionPane. */
const STATUS_TICK_MS = 1_000;

const WINDOW_MESSAGE_IDS = {
  five_hour: "chat.claudeQuotaContinue.window.fiveHour",
  weekly: "chat.claudeQuotaContinue.window.weekly",
  opus: "chat.claudeQuotaContinue.window.opus",
  unknown: "chat.claudeQuotaContinue.window.unknown",
} as const;

function formatClock(epochMs: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(
    new Date(epochMs),
  );
}

function formatRelative(epochMs: number, now: number, locale: string): string {
  const minutes = Math.round((epochMs - now) / 60_000);
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  return Math.abs(minutes) < 60
    ? formatter.format(minutes, "minute")
    : formatter.format(Math.round(minutes / 60), "hour");
}

/**
 * Fungu: banner kuota langganan Claude dengan opsi "lanjutkan otomatis"
 * (docs/fungu/claude-quota-continue.md). Tampilan saja; jadwal dan pengiriman giliran
 * milik `useClaudeQuotaContinue`.
 */
export function ClaudeQuotaContinueBanner({
  entry,
  exhausted,
  onEnabledChange,
  onRetryNow,
  onDismiss,
}: {
  entry: ClaudeQuotaContinueEntry;
  exhausted: boolean;
  onEnabledChange: (enabled: boolean) => void;
  onRetryNow: () => void;
  onDismiss: () => void;
}) {
  const { intl, locale } = useZCodeIntl();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), STATUS_TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  const windowLabel = intl.formatMessage({ id: WINDOW_MESSAGE_IDS[entry.limit] });
  const title = intl.formatMessage({ id: "chat.claudeQuotaContinue.title" }, { window: windowLabel });
  const resetLine =
    entry.resetAt === null
      ? intl.formatMessage({ id: "chat.claudeQuotaContinue.resetUnknown" })
      : intl.formatMessage(
          { id: "chat.claudeQuotaContinue.resetAt" },
          {
            time: formatClock(entry.resetAt, locale),
            relative: formatRelative(entry.resetAt, now, locale),
          },
        );
  const statusLine = entry.inFlight
    ? intl.formatMessage({ id: "chat.claudeQuotaContinue.sending" })
    : exhausted
      ? intl.formatMessage({ id: "chat.claudeQuotaContinue.stopped" })
      : entry.nextAttemptAt !== null
        ? intl.formatMessage(
            { id: "chat.claudeQuotaContinue.waitingAt" },
            { time: formatClock(entry.nextAttemptAt, locale) },
          )
        : intl.formatMessage({ id: "chat.claudeQuotaContinue.waiting" });

  return (
    <div className="mb-3 w-full" data-testid={TID_CLAUDE_QUOTA_CONTINUE_BANNER}>
      <div className="flex w-full flex-col gap-2 rounded-xl border-[0.5px] border-border bg-surface py-2 pl-3 pr-2 text-ui-base backdrop-blur-md">
        <div className="flex min-w-0 items-start gap-2">
          <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div className="min-w-0 flex-1 break-words">
            <div className="font-medium text-foreground">{title}</div>
            <div className="text-foreground-subtle">{resetLine}</div>
          </div>
          <div className="inline-flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid={TID_CLAUDE_QUOTA_CONTINUE_NOW}
              disabled={entry.inFlight}
              onClick={onRetryNow}
            >
              {intl.formatMessage({ id: "chat.claudeQuotaContinue.retryNow" })}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={intl.formatMessage({ id: "chat.claudeQuotaContinue.dismiss" })}
              onClick={onDismiss}
            >
              <XIcon className="size-3.5" />
            </Button>
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-foreground">
          <Checkbox
            data-testid={TID_CLAUDE_QUOTA_CONTINUE_CHECKBOX}
            checked={entry.enabled}
            onCheckedChange={(checked) => onEnabledChange(checked === true)}
          />
          <span>{intl.formatMessage({ id: "chat.claudeQuotaContinue.autoContinue" })}</span>
        </label>
        {entry.enabled ? (
          <div role="status" aria-live="polite" className="text-foreground-subtle">
            {statusLine}
          </div>
        ) : null}
      </div>
    </div>
  );
}
