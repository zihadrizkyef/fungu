import { useEffect, useRef, useState } from "react";
import { ChevronDown, Maximize, RotateCcw } from "lucide-react";
import {
  MAP_VIEW_SWITCHES,
  activeFilterCount,
  toggleFilter,
  type MapFilterKey,
} from "./map-filters.js";
import type { MapFilters } from "./model.js";

/**
 * "Tampilan" popover of the map bar (T-194, port of the legacy `Dropdown`/`Saklar`).
 *
 * The chip carries a badge with how many filters are active, and the panel is split in
 * two sections like the legacy bar: **Tampilkan** with one switch row per filter (title
 * plus the legacy subtitle) and **Posisi** with "Pas ke layar" and the layout reset.
 * T-245 moved "Pas ke layar" here from the canvas corner buttons (the legacy canvas has
 * none; zooming stays on Ctrl+wheel). Not a Radix menu: the
 * map already draws its card menu with the legacy `.fungu-menu` look, and a portal
 * would leave the Fungu tokens behind (T-184 note).
 */

export type MapViewLabels = {
  button: string;
  show: string;
  position: string;
  /** Title and subtitle of each switch, keyed by filter. */
  switches: Record<MapFilterKey, { label: string; hint: string }>;
  fit: string;
  fitHint: string;
  reset: string;
  resetHint: string;
  resetNone: string;
};

export function MapViewPanel({
  filters,
  canReset,
  labels,
  onChange,
  onFit,
  onResetPositions,
}: {
  filters: MapFilters;
  canReset: boolean;
  labels: MapViewLabels;
  onChange(filters: MapFilters): void;
  onFit(): void;
  onResetPositions(): void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const active = activeFilterCount(filters);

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
        data-testid="project-map-view-menu"
        className="fungu-chip"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {labels.button}
        {active > 0 ? (
          <span className="fungu-chip-count" data-testid="project-map-view-count">
            {active}
          </span>
        ) : null}
        <ChevronDown className="size-3" aria-hidden="true" />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={labels.button}
          data-testid="project-map-view-popover"
          className="fungu-menu fungu-viewmenu"
        >
          <h4 className="fungu-menu-head">{labels.show}</h4>
          {MAP_VIEW_SWITCHES.map((key) => {
            const row = labels.switches[key];
            return (
              <button
                key={key}
                type="button"
                role="menuitemcheckbox"
                aria-checked={filters[key]}
                data-testid={`project-map-view-menu-${key}`}
                className="fungu-menu-item fungu-switch-row"
                onClick={() => onChange(toggleFilter(filters, key))}
              >
                <span className="fungu-menu-label">
                  {row.label}
                  <small className="fungu-menu-sub">{row.hint}</small>
                </span>
                <i className="fungu-switch" aria-hidden="true" />
              </button>
            );
          })}
          <div className="fungu-menu-sep" />
          <h4 className="fungu-menu-head">{labels.position}</h4>
          <button
            type="button"
            role="menuitem"
            data-testid="project-map-view-menu-fit"
            className="fungu-menu-item"
            onClick={() => {
              onFit();
              setOpen(false);
            }}
          >
            <span className="fungu-menu-icon" aria-hidden="true">
              <Maximize className="size-3.5" />
            </span>
            <span className="fungu-menu-label">
              {labels.fit}
              <small className="fungu-menu-sub">{labels.fitHint}</small>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!canReset}
            data-testid="project-map-view-menu-reset-positions"
            className="fungu-menu-item"
            onClick={() => {
              onResetPositions();
              setOpen(false);
            }}
          >
            <span className="fungu-menu-icon" aria-hidden="true">
              <RotateCcw className="size-3.5" />
            </span>
            <span className="fungu-menu-label">
              {labels.reset}
              <small className="fungu-menu-sub">
                {canReset ? labels.resetHint : labels.resetNone}
              </small>
            </span>
          </button>
        </div>
      ) : null}
    </span>
  );
}
