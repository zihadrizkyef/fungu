import type { ReactNode } from "react";
import { FolderPlus, Search, Settings } from "lucide-react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { cn } from "@/components/lib/utils.js";
import { activeFilterKeys, clearFilter, toggleFilter, type MapFilterKey } from "./map-filters.js";
import type { MapFilters } from "./model.js";
import { AMBER, FilterChip } from "./WorkspaceNodes.js";
import { MapViewPanel, type MapViewLabels } from "./MapViewPanel.js";

/**
 * Top bar of the project map (T-185, split out of `WorkspaceMap.tsx` in T-183).
 *
 * One row, like the legacy bar (T-089): where you are (breadcrumb), search, the
 * "butuh kamu" count, the plan quota, "Tampilan" (the working filters) and the
 * settings door. "Proyek baru" (T-181) stays on the right, outside the filter chips
 * so it survives a narrow window.
 *
 * Filters the user turned on are echoed as removable tags under the bar (T-185), so
 * a narrowed map always says so and can be widened without hunting in a menu.
 *
 * T-187: the bar uses the legacy Fungu panel/line/ink palette and the mockup chip
 * shape; the active chip is a tint of the selected color, not an upstream token.
 */

const FILTER_LABEL_ID: Record<MapFilterKey, string> = {
  attentionOnly: "filter.attention",
  pinnedOnly: "filter.pinned",
  showDone: "filter.showDoneShown",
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
  onOpenSettings,
  onResetPositions,
  onCreateProject,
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
  onOpenSettings(): void;
  onResetPositions(): void;
  onCreateProject(): void;
  onChange(filters: MapFilters): void;
}) {
  const { intl } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `map.${id}` }, values);
  const tags = activeFilterKeys(filters);
  // "Butuh kamu" is a filter chip, so it stays clickable while it is on even when the
  // count drops to 0; otherwise the user could not turn it off again (legacy parity).
  const attentionDisabled = attentionCount === 0 && !filters.attentionOnly;
  const viewLabels: MapViewLabels = {
    button: t("view.button"),
    show: t("view.show"),
    position: t("view.position"),
    switches: {
      attentionOnly: { label: t("filter.attention"), hint: t("view.attentionHint") },
      pinnedOnly: { label: t("filter.pinned"), hint: t("view.focusHint") },
      showDone: { label: t("filter.showDoneShown"), hint: t("view.doneHint") },
    },
    reset: t("resetPositions"),
    resetHint: t("view.resetHint"),
    resetNone: t("view.resetNone"),
  };

  return (
    <div className="fungu-toolbar-wrap">
      <div className="fungu-toolbar" data-testid="project-map-toolbar">
        <nav aria-label={t("crumb.label")} className="fungu-crumb" title={meta}>
          <button
            type="button"
            data-testid="project-map-crumb-root"
            className={cn("fungu-crumb-item", !viewTrail.length && "fungu-crumb-current")}
            aria-current={viewTrail.length ? undefined : "page"}
            onClick={onGoRoot}
          >
            {title}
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

        <button
          type="button"
          data-testid="project-map-settings"
          className="fungu-chip fungu-chip-icon"
          title={t("settings")}
          aria-label={t("settings")}
          onClick={onOpenSettings}
        >
          <Settings className="size-3.5" />
        </button>

        <span className="min-w-0 flex-1" />

        <button
          type="button"
          className="fungu-chip fungu-chip-action"
          data-testid="project-map-new-project"
          onClick={onCreateProject}
        >
          <FolderPlus className="size-3.5" />
          {t("newProject")}
        </button>
      </div>

      {tags.length ? (
        <div className="fungu-filter-tags" data-testid="project-map-filter-tags">
          {tags.map((key) => (
            <span key={key} className="fungu-filter-tag">
              {t(FILTER_LABEL_ID[key])}
              <button
                type="button"
                data-testid={`project-map-filter-tag-${key}`}
                className="fungu-filter-tag-x"
                aria-label={t("filter.remove", { name: t(FILTER_LABEL_ID[key]) })}
                onClick={() => onChange(clearFilter(filters, key))}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
