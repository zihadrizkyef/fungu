import type { ReactNode } from "react";
import { Archive, FolderInput, FoldVertical, Star, Trash2, X } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import type { Camera } from "./gesture.js";
import type { MapSelectionAction } from "./node-actions.js";

/**
 * Multi-select overlay (T-184), ported from the legacy `KotakPilih.tsx` (T-090).
 *
 * Drawn in **screen space** so the dashed box and the action bar keep their size
 * while the canvas is zoomed out. Chat actions need a real upstream path (pin, move,
 * archive with undo, delete with confirm); T-194 adds the legacy **Lipat** action,
 * which folds the selected project and group cards. A button whose selection has no card of the
 * right kind is disabled instead of doing nothing.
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
  hasTasks,
  canFold,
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
  /** The selection includes at least one chat (pin/move/archive/delete). */
  hasTasks: boolean;
  /** The selection includes a project or a group (fold, T-244 R7). */
  canFold: boolean;
  onAction(action: MapSelectionAction): void;
}) {
  if (!boxes.length) return null;
  const left = Math.min(...boxes.map((box) => box.x)) * camera.k + camera.x - GAP;
  const top = Math.min(...boxes.map((box) => box.y)) * camera.k + camera.y - GAP;
  const right = Math.max(...boxes.map((box) => box.x + box.w)) * camera.k + camera.x + GAP;
  const bottom = Math.max(...boxes.map((box) => box.y + box.h)) * camera.k + camera.y + GAP;

  const button = (
    action: MapSelectionAction,
    icon: ReactNode,
    options: { danger?: boolean; disabled?: boolean } = {},
  ) => (
    <button
      type="button"
      aria-label={labels[action]}
      title={labels[action]}
      disabled={options.disabled}
      data-testid={`project-map-selection-${action}`}
      className={cn("fungu-select-button", options.danger && "fungu-select-danger")}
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
        {button("fold", <FoldVertical className="size-3.5" />, { disabled: !canFold })}
        {button(
          "pin",
          <Star className={cn("size-3.5", pinState === "unpin" && "fill-current")} />,
          {
            disabled: !hasTasks,
          },
        )}
        {button("move", <FolderInput className="size-3.5" />, { disabled: !hasTasks })}
        {button("archive", <Archive className="size-3.5" />, {
          // Projects and groups archive the chats of their branch (T-242 R4).
          disabled: !hasTasks && !canFold,
        })}
        <span className="fungu-select-rule" aria-hidden="true" />
        {button("delete", <Trash2 className="size-3.5" />, { danger: true, disabled: !hasTasks })}
        {button("clear", <X className="size-3.5" />)}
      </div>
    </>
  );
}
