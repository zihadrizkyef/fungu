import type { CSSProperties } from "react";
import type { UsageQuotaSnapshot } from "@zcode/shared";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { formatQuotaResetTime } from "@/lib/codingPlanQuotaPresentation.js";
import { quotaRows, quotaTone } from "./map-quota.js";

/**
 * Detail popover of the map quota chip (T-195), the fork counterpart of the legacy
 * `kuota-pop` (`ChipKuota.tsx:101-124`, `kanvas.css:1239-1325`).
 *
 * The legacy popover drew one meter per window ("5 jam", "7 hari") plus today's
 * cost. The map only has the plan snapshot, so it draws the windows the provider
 * sent and a door to the upstream usage settings; no invented cost numbers.
 */
export function MapQuotaPopover({
  snapshot,
  level,
  onOpenSettings,
}: {
  snapshot: UsageQuotaSnapshot | null;
  level: string | null;
  onOpenSettings(): void;
}) {
  const { intl, locale } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `map.${id}` }, values);
  const rows = quotaRows(snapshot);

  return (
    <div
      className="fungu-quota-pop"
      role="dialog"
      aria-label={t("quota.heading")}
      data-testid="project-map-quota-popover"
      data-no-drag="true"
    >
      <header className="fungu-quota-head">
        <b>{t("quota.heading")}</b>
        {level ? <span className="fungu-quota-plan">{level}</span> : null}
      </header>

      {rows.map((row) => {
        const reset = row.resetAt
          ? formatQuotaResetTime({
              locale,
              value: row.resetAt,
              format: "adaptive",
              compactToday: true,
            })
          : undefined;
        const percent = Math.round(row.remainingPercent);
        return (
          <div className="fungu-quota-meter" key={row.id}>
            <div className="fungu-quota-line">
              <span>{t(`quota.kind.${row.kind}`)}</span>
              <b>{percent}%</b>
            </div>
            <div
              className="fungu-quota-bar"
              role="progressbar"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <i
                className="fungu-quota-fill"
                style={
                  {
                    width: `${percent}%`,
                    "--fungu-tone": `var(--fungu-${quotaTone(row.remainingPercent)})`,
                  } as CSSProperties
                }
              />
            </div>
            {reset ? <div className="fungu-quota-reset">{reset}</div> : null}
          </div>
        );
      })}

      {!rows.length ? <p className="fungu-quota-empty">{t("quota.empty")}</p> : null}

      <button type="button" className="fungu-quota-settings" onClick={onOpenSettings}>
        {t("quota.openSettings")}
      </button>
    </div>
  );
}
