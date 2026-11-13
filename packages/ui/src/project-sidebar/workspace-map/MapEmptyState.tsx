import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { MapEmptyView } from "./map-empty.js";

/**
 * Empty-canvas card (T-195), ported from the legacy `kan-kosong`.
 *
 * One card, faded in over the 0.4 s map motion: icon, title, one sentence and a
 * button that does the useful next thing (`mapEmptyView` picked which). The legacy
 * canvas used 🍄 when nothing existed yet and 🔍 when a filter hid everything.
 */
export function MapEmptyState({ view, onAction }: { view: MapEmptyView; onAction(): void }) {
  const { intl } = useZCodeIntl();
  const t = (id: string) => intl.formatMessage({ id: `map.${id}` });
  const icon = view.variant === "first-project" ? "🍄" : "🔍";

  return (
    <div className="fungu-empty-state" data-testid="project-map-empty">
      <div className="fungu-empty-card">
        <span className="fungu-empty-icon" aria-hidden="true">
          {icon}
        </span>
        <h2>{t(`emptyState.${view.variant}.title`)}</h2>
        <p>{t(`emptyState.${view.variant}.text`)}</p>
        <button
          type="button"
          className="fungu-empty-cta"
          data-testid="project-map-empty-cta"
          onClick={onAction}
        >
          {t(`emptyState.${view.variant}.action`)}
        </button>
      </div>
    </div>
  );
}
