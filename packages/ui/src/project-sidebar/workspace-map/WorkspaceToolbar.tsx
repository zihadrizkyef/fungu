import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { cn } from "@/components/lib/utils.js";
import { barFilterKeys, clearFilter, toggleFilter, type MapFilterKey } from "./map-filters.js";
import type { MapFilters } from "./model.js";
import { AMBER, FilterChip } from "./WorkspaceNodes.js";
import { MapViewPanel, type MapViewLabels } from "./MapViewPanel.js";

/**
 * Top bar of the project map (T-185, split out of `WorkspaceMap.tsx` in T-183).
 *
 * Three zones, like the legacy bar (T-089): the breadcrumb pill ("🍄 Semua", then the
 * entered branch — the only way back to the whole map since T-245), the centered
 * search, and the right cluster — "butuh kamu" count,
 * plan quota and "Tampilan" (the working filters). Settings moved to the title bar
 * menu (T-198). "Proyek baru" (T-181) is no longer on the bar; creation stays
 * reachable from the empty state and the canvas double-click.
 *
 * Filters the user turned on are echoed as removable pills (T-185), so a narrowed map
 * always says so and can be widened without hunting in a menu. T-243 moved them from
 * a strip floating over the canvas into the bar's right cluster, next to "Tampilan",
 * like the legacy bar marks its filters (`BarAtas.tsx:177-243`).
 *
 * T-187: the bar uses the legacy Fungu panel/line/ink palette and the mockup chip
 * shape; the active chip is a tint of the selected color, not an upstream token.
 */

/** Tiny Fungu mushroom mark for the root pill (same artwork as the startup logo). */
function FunguMark({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="704"
      height="610"
      fill="none"
      viewBox="160 220 704 610"
      className={cn("shrink-0", className)}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M400 580H624C620 690 640 760 664 806Q674 830 644 830H380Q350 830 360 806C384 760 404 690 400 580Z"
        fill="#faf7f2"
      />
      <path
        d="M160 570C160 360 320 220 512 220C704 220 864 360 864 570Q864 612 822 612H202Q160 612 160 570Z"
        fill="#e59a2e"
      />
      <g stroke="#b86f0c" strokeWidth="20" strokeLinecap="round" fill="none">
        <path d="M512 372L352 492" />
        <path d="M512 372L690 470" />
      </g>
      <g fill="#faf7f2">
        <circle cx="512" cy="372" r="62" />
        <circle cx="352" cy="492" r="44" />
        <circle cx="690" cy="470" r="48" />
      </g>
    </svg>
  );
}

/** Tag texts of the legacy `LABEL_PENANDA` (`BarAtas.tsx:100-104`). */
const FILTER_LABEL_ID: Record<MapFilterKey, string> = {
  attentionOnly: "filter.tag.attention",
  pinnedOnly: "filter.tag.pinned",
  showDone: "filter.tag.done",
};

export function WorkspaceToolbar({
  title,
  meta,
  filters,
  attentionCount,
  viewTrail,
  quota,
  canReset,
  onGoRoot,
  onGoTrail,
  onOpenSearch,
  onResetPositions,
  onChange,
}: {
  title: string;
  meta: string;
  filters: MapFilters;
  attentionCount: number;
  /**
   * Breadcrumb of the entered branch (T-185/T-174): root-most first, the entered
   * card last. Empty while the whole map is shown.
   */
  viewTrail: ReadonlyArray<{ key: string; name: string }>;
  /** Quota chip node (T-185); absent when the provider has no plan numbers. */
  quota?: ReactNode;
  canReset: boolean;
  onGoRoot(): void;
  /** Jump to an ancestor card of the trail. */
  onGoTrail(key: string): void;
  onOpenSearch(): void;
  /** Frame every card (T-245: moved from the canvas buttons into Tampilan). */
  onResetPositions(): void;
  onChange(filters: MapFilters): void;
}) {
  const { intl } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `map.${id}` }, values);
  const tags = barFilterKeys(filters);
  // "Butuh kamu" is a filter chip, so it stays clickable while it is on even when the
  // count drops to 0; otherwise the user could not turn it off again (legacy parity).
  const attentionDisabled = attentionCount === 0 && !filters.attentionOnly;
  const viewLabels: MapViewLabels = {
    button: t("view.button"),
    show: t("view.show"),
    position: t("view.position"),
    switches: {
      attentionOnly: { label: t("filter.attention"), hint: t("view.attentionHint") },
      pinnedOnly: { label: t("view.focus"), hint: t("view.focusHint") },
      showDone: { label: t("view.done"), hint: t("view.doneHint") },
    },
    reset: t("resetPositions"),
    resetHint: t("view.resetHint"),
    resetNone: t("view.resetNone"),
  };

  return (
    <div className="fungu-toolbar-wrap">
      <div className="fungu-toolbar" data-testid="project-map-toolbar">
        <nav aria-label={t("crumb.label")} className="fungu-crumb" title={meta}>
          {/* Root crumb (T-245, legacy `BarAtas.tsx:150-162`): disabled while the
              whole map is shown, so it doubles as the "you are here" mark. */}
          <button
            type="button"
            className="fungu-crumb-item fungu-crumb-root"
            data-testid="project-map-crumb-root"
            disabled={viewTrail.length === 0}
            aria-current={viewTrail.length === 0 ? "page" : undefined}
            onClick={onGoRoot}
          >
            <FunguMark className="fungu-crumb-mark" />
            {t("crumb.all")}
          </button>
          {viewTrail.map((item, index) => {
            const last = index === viewTrail.length - 1;
            return (
              <span key={item.key} className="contents">
                <span className="fungu-crumb-sep" aria-hidden="true">
                  ›
                </span>
                {last ? (
                  <span
                    className="fungu-crumb-item fungu-crumb-current"
                    data-testid="project-map-crumb-project"
                    aria-current="page"
                  >
                    {item.name}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="fungu-crumb-item"
                    onClick={() => onGoTrail(item.key)}
                  >
                    {item.name}
                  </button>
                )}
              </span>
            );
          })}
        </nav>

        <div className="fungu-search-zone">
          <button
            type="button"
            data-testid="project-map-search"
            className="fungu-search"
            title={t("search.hint")}
            aria-label={t("search.hint")}
            onClick={onOpenSearch}
          >
            <Search className="size-3.5" aria-hidden="true" />
            <span className="fungu-search-label">{t("search.button")}</span>
            <kbd className="fungu-search-kbd">Ctrl K</kbd>
          </button>
        </div>

        <div className="fungu-toolbar-right">
          <div className="fungu-chips">
            <FilterChip
              active={filters.attentionOnly}
              label={t("filter.attention")}
              count={attentionCount}
              dotColor={`var(${AMBER})`}
              title={attentionDisabled ? t("filter.attentionNone") : t("filter.attentionHint")}
              disabled={attentionDisabled}
              onClick={() => onChange(toggleFilter(filters, "attentionOnly"))}
            />
          </div>

          {quota}

          <MapViewPanel
            filters={filters}
            canReset={canReset}
            labels={viewLabels}
            onChange={onChange}
            onResetPositions={onResetPositions}
          />
        </div>
      </div>
      {/* Active filters as tags under the bar, legacy `.kan-penanda` (`BarAtas.tsx:271-285`). */}
      {tags.length > 0 ? (
        <div className="fungu-filter-strip" aria-label={t("filter.active")}>
          {tags.map((key) => (
            <span
              key={key}
              className="fungu-filter-tag"
              data-testid={`project-map-filter-pill-${key}`}
            >
              {t(FILTER_LABEL_ID[key])}
              <button
                type="button"
                data-testid={`project-map-filter-tag-${key}`}
                className="fungu-filter-tag-x"
                aria-label={t("filter.remove", { name: t(FILTER_LABEL_ID[key]) })}
                onClick={() => onChange(clearFilter(filters, key))}
              >
                ✕
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
