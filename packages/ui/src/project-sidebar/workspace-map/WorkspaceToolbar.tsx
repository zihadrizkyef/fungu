import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { MapFilters } from "./model.js";
import { AMBER, FilterChip, LegendItem } from "./WorkspaceNodes.js";

/**
 * Top bar of the project map (T-179, split out of `WorkspaceMap.tsx` in T-183 to keep
 * every file under the 800-line source cap). Title + counts on the left, the status
 * filters next to them and the legend on the far right.
 */

export const EMPTY_FILTERS: MapFilters = { attentionOnly: false, showDone: false };

export function WorkspaceToolbar({
  title,
  meta,
  filters,
  attentionCount,
  onChange,
}: {
  title: string;
  meta: string;
  filters: MapFilters;
  attentionCount: number;
  onChange(filters: MapFilters): void;
}) {
  const { intl } = useZCodeIntl();
  const t = (id: string) => intl.formatMessage({ id: `map.${id}` });
  const allActive = !filters.attentionOnly && !filters.showDone;
  return (
    <div
      className="flex h-[54px] shrink-0 items-center gap-2.5 border-b border-border px-4"
      data-testid="project-map-toolbar"
    >
      <div className="grid min-w-0 leading-tight">
        <b className="truncate text-ui-lg font-semibold text-foreground">{title}</b>
        <span
          className="truncate text-ui-xs tabular-nums text-foreground-subtlest"
          data-testid="project-map-meta"
        >
          {meta}
        </span>
      </div>

      <div className="ml-1.5 hidden items-center gap-1 min-[520px]:flex">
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

      <div
        className="hidden items-center gap-3 text-[10.5px] text-foreground-subtlest min-[1120px]:flex"
        aria-hidden="true"
      >
        <LegendItem status="attention" label={t("status.attention")} />
        <LegendItem status="running" label={t("status.running")} />
        <LegendItem status="waiting" label={t("status.waiting")} />
        <LegendItem status="done" label={t("status.done")} />
      </div>
    </div>
  );
}
