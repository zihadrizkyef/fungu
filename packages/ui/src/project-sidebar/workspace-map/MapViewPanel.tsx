import { useEffect, useRef, useState } from "react";
import { ListTree, Network, Waypoints } from "lucide-react";
import { CardIcon } from "./card-parts.js";
import {
  MAP_VIEW_SWITCHES,
  activeFilterCount,
  toggleFilter,
  type MapFilterKey,
} from "./map-filters.js";
import type { MapFilters } from "./model.js";
import type { MapTidyShape } from "./arrange-store.js";

/**
 * "Tampilan" popover of the map bar (T-194, port of the legacy `Dropdown`/`Saklar`).
 *
 * The chip carries a badge with how many filters are active, and the panel is split in
 * two sections like the legacy bar: **Tampilkan** with one switch row per filter (title
 * plus the legacy subtitle) and **Posisi** with the tidy shapes (T-262). "Rapikan"
 * never reorders cards: each shape only moves x/y, in the order the cards were left
 * in. Not a Radix menu: the
 * map already draws its card menu with the legacy `.fungu-menu` look, and a portal
 * would leave the Fungu tokens behind (T-184 note).
 */

export type MapViewShape = {
  id: MapTidyShape;
  label: string;
  hint: string;
};

export type MapViewLabels = {
  button: string;
  show: string;
  position: string;
  /** Title and subtitle of each switch, keyed by filter. */
  switches: Record<MapFilterKey, { label: string; hint: string }>;
  tidy: string;
  /** Line under the "Rapikan" heading: the order never changes. */
  tidyHint: string;
  shapes: readonly MapViewShape[];
  /** Marker on the shape the map is currently using. */
  shapeActive: string;
};

const SHAPE_ICONS: Record<MapTidyShape, typeof ListTree> = {
  rapi: ListTree,
  bagan: Network,
  akar: Waypoints,
};

export function MapViewPanel({
  filters,
  tidyShape,
  labels,
  onChange,
  onTidy,
}: {
  filters: MapFilters;
  tidyShape: MapTidyShape;
  labels: MapViewLabels;
  onChange(filters: MapFilters): void;
  onTidy(shape: MapTidyShape): void;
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
        className="fungu-chip fungu-chip-view"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <CardIcon name="view" />
        {labels.button}
        {active > 0 ? (
          <span className="fungu-chip-count" data-testid="project-map-view-count">
            {active}
          </span>
        ) : null}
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
          <div className="fungu-menu-note fungu-tidy-note">
            <b>{labels.tidy}</b> · {labels.tidyHint}
          </div>
          {labels.shapes.map((shape) => {
            const Icon = SHAPE_ICONS[shape.id];
            const checked = tidyShape === shape.id;
            return (
              <button
                key={shape.id}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                data-testid={`project-map-view-menu-tidy-${shape.id}`}
                className="fungu-menu-item fungu-tidy-item"
                onClick={() => {
                  onTidy(shape.id);
                  setOpen(false);
                }}
              >
                <span className="fungu-menu-icon" aria-hidden="true">
                  <Icon className="size-3.5" />
                </span>
                <span className="fungu-menu-label">
                  {shape.label}
                  <small className="fungu-menu-sub">{shape.hint}</small>
                </span>
                {checked ? <span className="fungu-menu-note">{labels.shapeActive}</span> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </span>
  );
}
