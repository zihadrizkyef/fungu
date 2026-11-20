import { memo, type ReactNode } from "react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { MAP_FOLD_DOT_X, type MapEdge, type MapTaskStatus } from "./model.js";
import { STATUS_COLOR } from "./card-parts.js";
import {
  BAGAN_LINK_PORTS,
  DEFAULT_LINK_PORTS,
  linkWirePath,
  type MapLinkPort,
  type MapLinkPortPair,
} from "./map-links.js";
import type { MapLinkView } from "./useMapPointer.js";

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

/** The wire being dragged: path plus how the layer should draw it. */
interface WirePreview {
  d: string;
  /** The loose end is on a card, so the wire would really attach there. */
  snapped: boolean;
  /** Arrow at the child end (a rewire always points at its child). */
  arrow: boolean;
}

const POINTER_FROM: MapLinkPort = { side: "right", t: 0.5 };
const POINTER_TO: MapLinkPort = { side: "left", t: 0.5 };
const pointerBox = (point: { x: number; y: number }): WireBox => ({
  x: point.x,
  y: point.y,
  w: 0,
  h: 0,
});

function previewPath(
  link: MapLinkView,
  boxes: ReadonlyMap<string, WireBox>,
): WirePreview | null {
  if (link.mode === "new") {
    const from = boxes.get(link.sourceKey);
    if (!from) return null;
    if (link.targetKey && link.targetPort) {
      const to = boxes.get(link.targetKey);
      if (!to) return null;
      return {
        d: linkWirePath(from, link.fromPort, to, link.targetPort),
        snapped: link.valid,
        arrow: link.valid,
      };
    }
    return {
      d: linkWirePath(from, link.fromPort, pointerBox(link.pointer), POINTER_TO, { endGap: 0 }),
      snapped: false,
      arrow: false,
    };
  }
  if (!link.childKey || !link.childPort) return null;
  const child = boxes.get(link.childKey);
  if (!child) return null;
  if (link.targetKey && link.targetPort) {
    const from = boxes.get(link.targetKey);
    if (!from) return null;
    return {
      d: linkWirePath(from, link.targetPort, child, link.childPort),
      snapped: link.valid,
      arrow: true,
    };
  }
  return {
    d: linkWirePath(pointerBox(link.pointer), POINTER_FROM, child, link.childPort, { endGap: 0 }),
    snapped: false,
    arrow: true,
  };
}

/** Curves with arrowheads from each parent to its children, drawn under the cards. */
export const MapWires = memo(function MapWires({
  edges,
  boxes,
  dots,
  ports,
  link,
}: {
  edges: readonly MapEdge[];
  boxes: ReadonlyMap<string, WireBox>;
  /**
   * Cards that carry a fold dot, with the edge it hangs from: their wires start at the
   * dot, joined to the card by a trunk (T-262).
   */
  dots: ReadonlyMap<string, "right" | "bottom">;
  /** Stored edge of each wire (T-261); missing entries keep the legacy right → left. */
  ports: ReadonlyMap<string, MapLinkPortPair>;
  /** The wire currently being dragged, drawn dashed over the map. */
  link: MapLinkView | null;
}) {
  const preview = link ? previewPath(link, boxes) : null;
  return (
    <svg className="fungu-wires" aria-hidden="true">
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
        {/* Second copy for accent wires (hover, preview): marker content sits in
            <defs>, so a `:hover` rule cannot recolour it — CSS swaps the marker
            itself with `marker-end` instead. */}
        <marker
          id="fungu-map-arrow-accent"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
        >
          <path d="M0,0 L10,5 L0,10 z" className="fungu-edge-arrow-accent" />
        </marker>
      </defs>
      {edges.map((edge) => {
        // The wire being pulled off is hidden; the dashed preview stands in for it.
        if (link?.mode === "rewire" && link.childKey === edge.to) return null;
        const from = boxes.get(edge.from);
        const to = boxes.get(edge.to);
        if (!from || !to) return null;
        // Bagan lays children under the card, so its default ports go bottom → top;
        // a port the user stored by hand still wins (T-261).
        const fallback = edge.side === "v" ? BAGAN_LINK_PORTS : DEFAULT_LINK_PORTS;
        const pair = ports.get(edge.to) ?? fallback;
        const dotSide = dots.get(edge.from);
        const inset = dotSide && pair.from.side === dotSide ? MAP_FOLD_DOT_X : 0;
        const d = linkWirePath(from, pair.from, to, pair.to, { fromInset: inset });
        return (
          <g key={`${edge.from}>${edge.to}`} className="fungu-wire">
            <path d={d} className="fungu-edge" markerEnd="url(#fungu-map-arrow)" />
            {edge.removable ? (
              <path d={d} className="fungu-edge-hit" data-wire-child={edge.to} />
            ) : null}
          </g>
        );
      })}
      {[...dots].map(([key, side]) => {
        const box = boxes.get(key);
        if (!box) return null;
        const x = side === "bottom" ? box.x + box.w / 2 : box.x + box.w;
        const y = side === "bottom" ? box.y + box.h : box.y + box.h / 2;
        const d =
          side === "bottom"
            ? `M${x},${y} L${x},${y + MAP_FOLD_DOT_X}`
            : `M${x},${y} L${x + MAP_FOLD_DOT_X},${y}`;
        return <path key={`${key}#trunk`} d={d} className="fungu-edge" />;
      })}
      {preview ? (
        <path
          d={preview.d}
          className={cn(
            "fungu-edge-preview",
            preview.snapped && "fungu-edge-preview-snapped",
          )}
          markerEnd={preview.arrow ? "url(#fungu-map-arrow-accent)" : undefined}
        />
      ) : null}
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
