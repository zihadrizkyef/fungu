import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, FolderPlus, Search, Settings } from "lucide-react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { cn } from "@/components/lib/utils.js";
import {
  MAP_VIEW_FILTERS,
  activeFilterKeys,
  clearFilter,
  toggleFilter,
  type MapFilterKey,
} from "./map-filters.js";
import type { MapFilters } from "./model.js";
import { AMBER, FilterChip, LegendItem } from "./WorkspaceNodes.js";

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
  viewProject,
  quota,
  canReset,
  onGoRoot,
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
  /** Set while the map shows a single project ("enter project"). */
  viewProject: { key: string; name: string } | null;
  /** Quota chip node (T-185); absent when the provider has no plan numbers. */
  quota?: ReactNode;
  canReset: boolean;
  onGoRoot(): void;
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

  return (
    <div className="fungu-toolbar-wrap">
      <div className="fungu-toolbar" data-testid="project-map-toolbar">
        <nav aria-label={t("crumb.label")} className="fungu-crumb">
          <button
            type="button"
            data-testid="project-map-crumb-root"
            className={cn("fungu-crumb-item", !viewProject && "fungu-crumb-current")}
            aria-current={viewProject ? undefined : "page"}
            onClick={onGoRoot}
          >
            {title}
          </button>
          {viewProject ? (
            <>
              <span className="fungu-crumb-sep" aria-hidden="true">
                ›
              </span>
              <span
                className="fungu-crumb-item fungu-crumb-current"
                data-testid="project-map-crumb-project"
                aria-current="page"
              >
                {viewProject.name || t("unassigned")}
              </span>
            </>
          ) : null}
        </nav>

        <span className="fungu-toolbar-meta" data-testid="project-map-meta">
          {meta}
        </span>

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
            onClick={() => onChange(toggleFilter(filters, "attentionOnly"))}
          />
        </div>

        {quota}

        <ToolbarMenu
          label={t("view.button")}
          testId="project-map-view-menu"
          items={viewMenuItems(filters, canReset, onChange, onResetPositions, t)}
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

export interface ToolbarMenuItem {
  id: string;
  label: string;
  checked?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
  onSelect(): void;
}

/** "Tampilan" popover: the working filters (T-185) plus the layout reset (T-066). */
function viewMenuItems(
  filters: MapFilters,
  canReset: boolean,
  onChange: (filters: MapFilters) => void,
  onResetPositions: () => void,
  t: (id: string, values?: Record<string, string | number>) => string,
): ToolbarMenuItem[] {
  const items: ToolbarMenuItem[] = MAP_VIEW_FILTERS.map((key) => ({
    id: key,
    label: t(FILTER_LABEL_ID[key]),
    checked: filters[key],
    onSelect: () => onChange(toggleFilter(filters, key)),
  }));
  items.push({
    id: "reset-positions",
    label: t("resetPositions"),
    separatorBefore: true,
    disabled: !canReset,
    onSelect: onResetPositions,
  });
  return items;
}

/**
 * Small popover behind a toolbar chip ("Tampilan").
 *
 * Deliberately not a Radix menu: the map already draws its card menu with the legacy
 * `.fungu-menu` look, and a portal would leave the Fungu tokens behind (T-184 note).
 */
function ToolbarMenu({
  label,
  testId,
  items,
}: {
  label: string;
  testId: string;
  items: readonly ToolbarMenuItem[];
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <span className="fungu-menu-wrap" ref={wrapRef}>
      <button
        type="button"
        data-testid={testId}
        className="fungu-chip"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {label}
        <ChevronDown className="size-3" aria-hidden="true" />
      </button>
      {open ? (
        <div role="menu" aria-label={label} className="fungu-menu fungu-viewmenu">
          {items.map((item) => (
            <div key={item.id} className={cn(item.separatorBefore && "fungu-menu-sep")}>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={item.checked}
                data-testid={`${testId}-${item.id}`}
                disabled={item.disabled}
                className="fungu-menu-item"
                onClick={() => {
                  item.onSelect();
                  if (item.checked === undefined) setOpen(false);
                }}
              >
                <span className="fungu-menu-icon" aria-hidden="true">
                  {item.checked ? <Check className="size-3.5" /> : null}
                </span>
                <span className="fungu-menu-label">{item.label}</span>
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </span>
  );
}
