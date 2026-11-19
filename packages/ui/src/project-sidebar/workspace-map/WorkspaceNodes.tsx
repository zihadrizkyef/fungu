import { memo, type ReactNode } from "react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  MAP_FOLD_DOT_X,
  wirePath,
  type MapEdge,
  type MapTaskStatus,
} from "./model.js";
import { STATUS_COLOR } from "./card-parts.js";

export { AMBER, ResizeHandles, STATUS_COLOR } from "./card-parts.js";
export { ProjectNode } from "./ProjectNode.js";
export { TaskNode } from "./TaskNode.js";

/**
 * Cards drawn on the project map (K-72, T-179; canvas engine T-173; cards T-183;
 * legacy skin T-187; project and chat cards moved to `ProjectNode.tsx` / `TaskNode.tsx`
 * in T-193): one card per project, one card per chat, the
 * `+N chat lainnya` card, plus the toolbar chips and the legend.
 *
 * The skin follows the legacy Fungu canvas (K-74): a 2 px status-colored border,
 * a 10% tint of that color over the node surface, solid status pills and count
 * badges, and the dashed `+N` card. All visual rules live in `map-theme.css`;
 * this file only carries the markup and the Fungu palette variables.
 *
 * Interaction lives on the canvas (event delegation, like the legacy
 * `Kanvas.tsx`): a card only carries `data-map-node` / `data-map-key`, the
 * invisible resize handles carry `data-resize-side`, and the canvas decides
 * between select, drag and resize. The map theme follows the app `.dark` class.
 */

type WireBox = { x: number; y: number; w: number; h: number };

/** Curves with arrowheads from each parent to its children, drawn under the cards. */
export const MapWires = memo(function MapWires({
  edges,
  boxes,
  dotKeys,
}: {
  edges: readonly MapEdge[];
  boxes: ReadonlyMap<string, WireBox>;
  /** Cards that carry a fold dot: their wires start at the dot, joined to the card by a trunk. */
  dotKeys: ReadonlySet<string>;
}) {
  return (
    <svg
      className="pointer-events-none absolute left-0 top-0 overflow-visible"
      width={1}
      height={1}
      aria-hidden="true"
    >
      <defs>
        <marker
          id="fungu-map-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
        >
          <path d="M0,0 L10,5 L0,10 z" className="fungu-edge-arrow" />
        </marker>
      </defs>
      {edges.map((edge) => {
        const from = boxes.get(edge.from);
        const to = boxes.get(edge.to);
        if (!from || !to) return null;
        return (
          <path
            key={`${edge.from}>${edge.to}`}
            d={wirePath(from, to, dotKeys.has(edge.from) ? MAP_FOLD_DOT_X : 0)}
            className="fungu-edge"
            markerEnd="url(#fungu-map-arrow)"
          />
        );
      })}
      {[...dotKeys].map((key) => {
        const box = boxes.get(key);
        if (!box) return null;
        const y = box.y + box.h / 2;
        const x = box.x + box.w;
        return (
          <path
            key={`${key}#trunk`}
            d={`M${x},${y} L${x + MAP_FOLD_DOT_X},${y}`}
            className="fungu-edge"
          />
        );
      })}
    </svg>
  );
});

/** Chat-column card that collects everything past `MAP_CHAT_LIMIT` (legacy `+N lainnya`). */
export const MoreNode = memo(function MoreNode({
  nodeKey,
  x,
  y,
  w,
  h,
  count,
  hint,
  openLabel,
  onOpen,
  entering,
}: {
  nodeKey: string;
  x: number;
  y: number;
  w: number;
  h: number;
  count: number;
  hint: string;
  openLabel: string;
  /** Opens the project's chat list, where the folded chats live (T-184). */
  onOpen(): void;
  /** First time this card is drawn: play the appearance animation (T-186). */
  entering?: boolean;
}) {
  const { intl } = useZCodeIntl();
  return (
    <button
      type="button"
      data-map-node="true"
      data-map-key={nodeKey}
      data-kind="more"
      data-testid="project-map-more"
      aria-label={openLabel}
      title={`${intl.formatMessage({ id: "map.moreChats" }, { count })} · ${hint}`}
      className={cn(
        "fungu-card fungu-card-more select-none",
        entering && "fungu-card-enter",
      )}
      style={{ left: x, top: y, width: w, height: h }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
      onDoubleClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <span className="shrink-0">＋</span>
      <span className="min-w-0 truncate">
        {intl.formatMessage({ id: "map.moreChats" }, { count })}
      </span>
    </button>
  );
});

export function FilterChip({
  active,
  label,
  count,
  icon,
  title,
  disabled,
  onClick,
}: {
  active: boolean;
  label: string;
  count?: number;
  /** Leading line icon, like the legacy bell of "Butuh kamu" (`BarAtas.tsx:187`). */
  icon?: ReactNode;
  /** Hover explanation; the legacy bar explains why "Butuh kamu" is disabled. */
  title?: string;
  disabled?: boolean;
  onClick(): void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      title={title}
      disabled={disabled}
      onClick={onClick}
      // Legacy `kan-butuh`: dim at 0, amber when there is something, solid when filtering.
      className="fungu-chip fungu-chip-attention"
      data-has={count ? "true" : undefined}
    >
      {icon}
      {label}
      {count ? <span className="fungu-chip-count">{count}</span> : null}
    </button>
  );
}

export function LegendItem({
  status,
  label,
}: {
  status: MapTaskStatus;
  label: string;
}) {
  return (
    <span className="fungu-legend-item">
      <span
        className="fungu-legend-dot"
        style={{ backgroundColor: STATUS_COLOR[status] }}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}
