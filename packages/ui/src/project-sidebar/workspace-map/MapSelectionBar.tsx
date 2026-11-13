import type { ReactNode } from "react";
import { Archive, FolderInput, Star, Trash2, X } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import type { Camera } from "./gesture.js";
import type { MapSelectionAction } from "./node-actions.js";

/**
 * Multi-select overlay (T-184), ported from the legacy `KotakPilih.tsx` (T-090).
 *
 * Drawn in **screen space** so the dashed box and the action bar keep their size
 * while the canvas is zoomed out. The bar only offers actions that have a real
 * upstream path for chats: pin, move to another project, archive (undoable) and
 * delete (confirmed). Selecting more than one card is the entry point; a single
 * card uses its own menu.
 */

/** Gap between the selection box and the cards inside it (legacy `JEDA`). */
const GAP = 14;

export interface SelectionBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function MapSelectionBar({
  camera,
  boxes,
  countLabel,
  pinState,
  labels,
  onAction,
}: {
  camera: Camera;
  /** World boxes of the selected cards that are still on the canvas. */
  boxes: readonly SelectionBox[];
  /** Already formatted "N dipilih". */
  countLabel: string;
  /** What the pin button does now, so one button can pin and unpin. */
  pinState: "pin" | "unpin";
  labels: Record<MapSelectionAction, string>;
  onAction(action: MapSelectionAction): void;
}) {
  if (!boxes.length) return null;
  const left = Math.min(...boxes.map((box) => box.x)) * camera.k + camera.x - GAP;
  const top = Math.min(...boxes.map((box) => box.y)) * camera.k + camera.y - GAP;
  const right = Math.max(...boxes.map((box) => box.x + box.w)) * camera.k + camera.x + GAP;
  const bottom = Math.max(...boxes.map((box) => box.y + box.h)) * camera.k + camera.y + GAP;

  const button = (action: MapSelectionAction, icon: ReactNode, danger = false) => (
    <button
      type="button"
      aria-label={labels[action]}
      title={labels[action]}
      data-testid={`project-map-selection-${action}`}
      className={cn("fungu-select-button", danger && "fungu-select-danger")}
      onClick={(event) => {
        event.stopPropagation();
        onAction(action);
      }}
    >
      {icon}
    </button>
  );

  return (
    <>
      <div
        className="fungu-select-box"
        aria-hidden="true"
        style={{ left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) }}
      />
      <div
        role="toolbar"
        aria-label={countLabel}
        data-testid="project-map-selection-bar"
        data-no-drag="true"
        className="fungu-select-bar"
        style={{ left: right, top: Math.max(8, top - 44), transform: "translateX(-100%)" }}
      >
        <span className="fungu-select-count">{countLabel}</span>
        <span className="fungu-select-rule" aria-hidden="true" />
        {button("pin", <Star className={cn("size-3.5", pinState === "unpin" && "fill-current")} />)}
        {button("move", <FolderInput className="size-3.5" />)}
        {button("archive", <Archive className="size-3.5" />)}
        <span className="fungu-select-rule" aria-hidden="true" />
        {button("delete", <Trash2 className="size-3.5" />, true)}
        {button("clear", <X className="size-3.5" />)}
      </div>
    </>
  );
}
