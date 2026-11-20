import type { ReactNode } from "react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  barFilterKeys,
  clearFilter,
  toggleFilter,
  type MapFilterKey,
} from "./map-filters.js";
import type { MapFilters } from "./model.js";
import type { MapTidyShape } from "./arrange-store.js";
import { FilterChip } from "./WorkspaceNodes.js";
import { CardIcon } from "./card-parts.js";
import { MapViewPanel, type MapViewLabels } from "./MapViewPanel.js";

/**
 * Top bar of the project map (T-185, split out of `WorkspaceMap.tsx` in T-183).
 *
 * Three zones, like the legacy bar (T-089): the breadcrumb pill ("🍄 Semua", then the
 * entered branch — the only way back to the whole map since T-245), the centered
 * search, and the right cluster — "butuh kamu" count,
 * plan quota, "Tampilan" (the working filters) and the square ⚙ "Pengaturan" button
 * last, like the legacy bar (`BarAtas.tsx:244-250`, T-258; it opens the upstream
 * settings tab). "Proyek baru" (T-181) is no longer on the bar; creation stays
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
  tidyShape,
  onGoRoot,
  onGoTrail,
  onOpenSearch,
  onTidy,
  onOpenSettings,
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
  /** Shape the map is currently tidied into (T-262); highlighted in the menu. */
  tidyShape: MapTidyShape;
  onGoRoot(): void;
  /** Jump to an ancestor card of the trail. */
  onGoTrail(key: string): void;
  onOpenSearch(): void;
  /** Tidy the positions into a shape, keeping the order the cards are in (T-262). */
  onTidy(shape: MapTidyShape): void;
  /** The ⚙ button: the upstream settings tab (T-258). */
  onOpenSettings(): void;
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
      attentionOnly: {
        label: t("filter.attention"),
        hint: t("view.attentionHint"),
      },
      pinnedOnly: { label: t("view.focus"), hint: t("view.focusHint") },
      showDone: { label: t("view.done"), hint: t("view.doneHint") },
    },
    tidy: t("tidy"),
    tidyHint: t("view.tidyHint"),
    shapes: [
      { id: "rapi", label: t("tidy.rapi"), hint: t("view.tidyRapi") },
      { id: "bagan", label: t("tidy.bagan"), hint: t("view.tidyBagan") },
      { id: "akar", label: t("tidy.akar"), hint: t("view.tidyAkar") },
    ],
    shapeActive: t("tidy.active"),
  };

  return (
    <div className="fungu-toolbar-wrap">
      <div className="fungu-toolbar" data-testid="project-map-toolbar">
        {/* The crumb pill only exists inside an entered branch: it is the way back to
            the whole map. On the whole map there is nothing to go back to, so no pill. */}
        {viewTrail.length > 0 ? (
          <nav
            aria-label={t("crumb.label")}
            className="fungu-crumb"
            title={meta}
          >
            {/* Root crumb (T-245, legacy `BarAtas.tsx:150-162`). */}
            <button
              type="button"
              className="fungu-crumb-item fungu-crumb-root"
              data-testid="project-map-crumb-root"
              onClick={onGoRoot}
            >
              {/* Legacy crumb: the 🍄 emoji, then " Semua" (`BarAtas.tsx:152`). */}
              <span aria-hidden="true">🍄</span>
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
        ) : null}

        <div className="fungu-search-zone">
          <button
            type="button"
            data-testid="project-map-search"
            className="fungu-search"
            title={t("search.hint")}
            aria-label={t("search.hint")}
            onClick={onOpenSearch}
          >
            <CardIcon name="search" />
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
              icon={<CardIcon name="bell" />}
              title={
                attentionDisabled
                  ? t("filter.attentionNone")
                  : t("filter.attentionHint")
              }
              disabled={attentionDisabled}
              onClick={() => onChange(toggleFilter(filters, "attentionOnly"))}
            />
          </div>

          {quota}

          <MapViewPanel
            filters={filters}
            tidyShape={tidyShape}
            labels={viewLabels}
            onChange={onChange}
            onTidy={onTidy}
          />

          {/* Legacy `.kan-ibtn.kotak` "Pengaturan" (`BarAtas.tsx:244-250`): 36 × 36, gear. */}
          <button
            type="button"
            data-testid="project-map-settings"
            className="fungu-chip fungu-chip-square"
            title={t("settings")}
            aria-label={t("settings")}
            onClick={onOpenSettings}
          >
            <CardIcon name="gear" />
          </button>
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
                aria-label={t("filter.remove", {
                  name: t(FILTER_LABEL_ID[key]),
                })}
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
