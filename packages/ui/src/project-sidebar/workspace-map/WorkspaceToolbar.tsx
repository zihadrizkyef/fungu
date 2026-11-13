import { FolderPlus } from "lucide-react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { MapFilters } from "./model.js";
import { AMBER, FilterChip, LegendItem } from "./WorkspaceNodes.js";

/**
 * Top bar of the project map (T-179, split out of `WorkspaceMap.tsx` in T-183 to keep
 * every file under the 800-line source cap). Title + counts on the left, the status
 * filters next to them and the legend on the far right.
 *
 * T-187: the bar uses the legacy Fungu panel/line/ink palette and the mockup chip
 * shape; the active chip is a tint of the selected color, not an upstream token.
 *
 * T-181: the primary "new project" chip on the right opens the upstream creation
 * dialog — since the left sidebar is gone, this is the map's only door for it. It is
 * drawn outside the filter chips so it survives the narrow-window rule.
 */

export const EMPTY_FILTERS: MapFilters = { attentionOnly: false, showDone: false };

export function WorkspaceToolbar({
  title,
  meta,
  filters,
  attentionCount,
  onCreateProject,
  onChange,
}: {
  title: string;
  meta: string;
  filters: MapFilters;
  attentionCount: number;
  onCreateProject(): void;
  onChange(filters: MapFilters): void;
}) {
  const { intl } = useZCodeIntl();
  const t = (id: string) => intl.formatMessage({ id: `map.${id}` });
  const allActive = !filters.attentionOnly && !filters.showDone;
  return (
    <div className="fungu-toolbar" data-testid="project-map-toolbar">
      <div className="fungu-toolbar-heading">
        <b className="fungu-toolbar-title">{title}</b>
        <span className="fungu-toolbar-meta" data-testid="project-map-meta">
          {meta}
        </span>
      </div>

      <div className="fungu-chips">
        <FilterChip
          active={allActive}
          label={t("filter.all")}
          onClick={() => onChange(EMPTY_FILTERS)}
        />
        <FilterChip
          active={filters.attentionOnly}
          label={t("filter.attention")}
          count={attentionCount}
          dotColor={`var(${AMBER})`}
          onClick={() => onChange({ ...filters, attentionOnly: !filters.attentionOnly })}
        />
        <FilterChip
          active={filters.showDone}
          label={t("filter.showDone")}
          onClick={() => onChange({ ...filters, showDone: !filters.showDone })}
        />
      </div>

      <span className="min-w-0 flex-1" />

      <div className="fungu-legend" aria-hidden="true">
        <LegendItem status="attention" label={t("status.attention")} />
        <LegendItem status="running" label={t("status.running")} />
        <LegendItem status="waiting" label={t("status.waiting")} />
        <LegendItem status="done" label={t("status.done")} />
      </div>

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
  );
}
