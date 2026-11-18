import type { ReactNode } from "react";
import {
  Archive,
  ClipboardCopy,
  Copy,
  FolderInput,
  FolderPlus,
  Maximize2,
  MessageSquarePlus,
  MessagesSquare,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  SquarePen,
  Star,
  Trash2,
} from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { type MapFoldPreview, type MapTask, type MapTaskStatus } from "./model.js";
import { previewTreeLayout } from "./preview.js";
import { RESIZE_SIDES, type ResizeSide } from "./resize.js";
import type { MapMenuAction } from "./node-actions.js";

/**
 * Small pieces shared by the project and chat cards (T-193, split out of
 * `WorkspaceNodes.tsx`): status colors, resize handles, the folder chip with its path
 * tooltip and the dim hover icons.
 */

/**
 * Status colors, from the Fungu palette (same values in light and dark, like the
 * legacy `WARNA_STATUS`). `--fungu-ask` is the amber for "butuh kamu".
 */
export const AMBER = "--fungu-ask";

/**
 * Card actions, one stable bundle per kind (T-186).
 *
 * `MapWorld` builds these once and the memoised cards call them with their own key,
 * so a camera move does not hand every card a fresh set of closures (which would
 * re-render the whole map on every frame).
 */
export interface MapProjectActions {
  toggle(key: string): void;
  doneChip(key: string): void;
  menu(key: string, x: number, y: number): void;
  addChat(key: string): void;
  enter(key: string): void;
  /** Inline rename of the project name (F2, T-242); upstream `saveProject({ name })`. */
  rename(key: string, title: string): void;
  renameCancel(): void;
}

export interface MapTaskActions {
  open(task: MapTask): void;
  menu(key: string, x: number, y: number): void;
  archive(key: string): void;
  delete(key: string): void;
  rename(key: string, title: string): void;
  renameCancel(): void;
}

/** Group card actions (T-174): Fungu display data, no upstream editor involved. */
export interface MapGroupActions {
  toggle(key: string): void;
  /** `✓ N` chip: the chat panel on its "Beres" tab (T-244 R6). */
  doneChip(key: string): void;
  /** Hover "Bikin node di dalam": a subgroup with its name editable (T-244 B9). */
  addNode(key: string): void;
  /** Hover "Folder kerja": the group folder dialog (T-244 B9). */
  setFolder(key: string): void;
  menu(key: string, x: number, y: number): void;
  enter(key: string): void;
  addChat(key: string): void;
  rename(key: string, title: string): void;
  renameCancel(): void;
}

export const STATUS_COLOR: Record<MapTaskStatus, string> = {
  attention: `var(${AMBER})`,
  failed: "var(--fungu-err)",
  running: "var(--fungu-run)",
  waiting: "var(--fungu-idle)",
  draft: "var(--fungu-idle)",
  idle: "var(--fungu-idle)",
  done: "var(--fungu-done)",
};

const HANDLE_BASE = "absolute z-[2]";

/** Eight invisible handles (T-092): only the cursor changes, no border or icon. */
const HANDLE_CLASSES: Record<ResizeSide, string> = {
  e: "top-2.5 -right-[5px] bottom-2.5 w-2.5 cursor-ew-resize",
  w: "top-2.5 bottom-2.5 -left-[5px] w-2.5 cursor-ew-resize",
  s: "right-2.5 -bottom-[5px] left-2.5 h-2.5 cursor-ns-resize",
  n: "-top-[5px] right-2.5 left-2.5 h-2.5 cursor-ns-resize",
  se: "-right-1.5 -bottom-1.5 size-4 cursor-nwse-resize",
  nw: "-top-1.5 -left-1.5 size-4 cursor-nwse-resize",
  ne: "-top-1.5 -right-1.5 size-4 cursor-nesw-resize",
  sw: "-bottom-1.5 -left-1.5 size-4 cursor-nesw-resize",
};

export function ResizeHandles() {
  return RESIZE_SIDES.map((side) => (
    <span
      key={side}
      data-resize-side={side}
      aria-hidden="true"
      className={cn(HANDLE_BASE, HANDLE_CLASSES[side])}
    />
  ));
}

/**
 * Folder chip with the full path as a tooltip on hover (legacy `kan-chip-bungkus` +
 * `kan-tip`): the path shows only while this chip is hovered, after a short delay.
 */
export function FolderChip({
  label,
  path,
  missing,
}: {
  label: string;
  path: string | undefined;
  missing?: boolean;
}) {
  return (
    <span className="fungu-chip-wrap">
      <span className={cn("fungu-mini", missing && "fungu-mini-missing")}>{label}</span>
      {path ? (
        <span className="fungu-tip" role="tooltip">
          {path}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Mini tree of a folded project or group card (T-244): nested bars, wires and the
 * caption "N chat di dalam · M punya draf". The caption counts every chat of the
 * folded branch, the same set the bars stand for.
 */
export function CardFoldPreview({
  preview,
  drafts,
  testId,
  caption,
}: {
  preview: MapFoldPreview;
  drafts: ReadonlyMap<string, number>;
  testId: string;
  caption(count: number, drafts: number): string;
}) {
  const layout = previewTreeLayout(preview.tree);
  if (!layout.bars.length) return null;
  const draftCount = preview.chatIds.filter((id) => drafts.has(id)).length;
  return (
    <>
      <div className="fungu-embed">
        <svg
          width={layout.width}
          height={layout.height}
          viewBox={`0 0 ${layout.naturalWidth} ${layout.naturalHeight}`}
          aria-hidden="true"
          data-testid={testId}
        >
          {layout.wires.map((wire) => (
            <path
              key={wire.key}
              d={wire.d}
              stroke="var(--fungu-edge)"
              strokeWidth={1 / layout.scale}
              fill="none"
            />
          ))}
          {layout.bars.map((bar) => (
            <rect
              key={bar.key}
              x={bar.x}
              y={bar.y + bar.h * 0.3}
              width={bar.w}
              height={bar.h * 0.4}
              rx={bar.h * 0.2}
              fill={bar.status ? STATUS_COLOR[bar.status] : "var(--fungu-group)"}
            />
          ))}
        </svg>
      </div>
      <div className="fungu-embed-cap">{caption(preview.chatIds.length, draftCount)}</div>
    </>
  );
}

export interface HoverAction {
  id: string;
  label: string;
  icon: ReactNode;
  danger?: boolean;
  onClick(): void;
}

/**
 * Icons at the right of the bottom row: dim until the card is hovered, selected or
 * focused (legacy `kan-aksi-kartu`, T-090 option B). They take the same room whether
 * dim or bright, so the card never changes shape on hover.
 */
export function HoverActions({
  actions,
  inline = false,
}: {
  actions: readonly HoverAction[];
  /** In the title row of a compact project/group card (T-246 P9), not the bottom row. */
  inline?: boolean;
}) {
  if (actions.length === 0) return null;
  return (
    <span className={cn("fungu-hover-actions", inline && "fungu-hover-actions-inline")}>
      {actions.map((action) => (
        <button
          key={action.id}
          type="button"
          data-no-drag="true"
          data-testid={`project-map-action-${action.id}`}
          className={cn("fungu-hover-icon", action.danger && "fungu-hover-danger")}
          data-tip={action.label}
          aria-label={action.label}
          onClick={(event) => {
            event.stopPropagation();
            action.onClick();
          }}
        >
          {action.icon}
        </button>
      ))}
    </span>
  );
}

/** The ⋯ button that opens the card menu at its own screen position (T-184). */
export function CardMenuButton({
  label,
  onMenu,
}: {
  label: string;
  onMenu(x: number, y: number): void;
}) {
  return (
    <span className="fungu-card-actions">
      <button
        type="button"
        data-no-drag="true"
        data-testid="project-map-card-menu"
        className="fungu-card-icon"
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        onClick={(event) => {
          event.stopPropagation();
          const rect = event.currentTarget.getBoundingClientRect();
          onMenu(rect.left, rect.bottom + 4);
        }}
      >
        <MoreHorizontal className="size-3.5" />
      </button>
    </span>
  );
}

export function menuIcon(action: MapMenuAction): ReactNode {
  const className = "size-3.5";
  switch (action) {
    case "enter-project":
      return <Maximize2 className={className} />;
    case "add-chat":
      return <MessageSquarePlus className={className} />;
    case "new-project":
    case "add-group":
      return <FolderPlus className={className} />;
    case "edit-project":
      return <Pencil className={className} />;
    case "set-folder":
      return <FolderInput className={className} />;
    case "rename":
      return <SquarePen className={className} />;
    case "pin":
      return <Star className={className} />;
    case "move":
    case "move-project":
      return <FolderInput className={className} />;
    case "reset-position":
      return <RotateCcw className={className} />;
    case "copy-id":
      return <Copy className={className} />;
    case "copy-for-agent":
      return <ClipboardCopy className={className} />;
    case "archive":
      return <Archive className={className} />;
    case "delete":
      return <Trash2 className={className} />;
    case "all-chats":
      return <MessagesSquare className={className} />;
  }
}

export function menuLabel(
  action: MapMenuAction,
  t: (id: string, values?: Record<string, string | number>) => string,
  pinned: boolean,
  kind: "project" | "task" | "group" | "root" = "project",
): string {
  switch (action) {
    case "enter-project":
      return kind === "group" ? t("menu.enterGroup") : t("menu.enter");
    case "add-chat":
      return t("menu.addChat");
    case "add-group":
      return kind === "root" ? t("menu.addGroupTop") : t("menu.addGroup");
    case "new-project":
      return t("menu.newProject");
    case "edit-project":
      return t("editProject");
    case "set-folder":
      return t("menu.setFolder");
    case "rename":
      return t("menu.rename");
    case "pin":
      return pinned ? t("menu.unpin") : t("menu.pin");
    case "move":
      if (kind === "group") return t("menu.moveGroup");
      if (kind === "project") return t("menu.moveProject");
      return t("menu.move");
    case "move-project":
      return t("menu.moveProject");
    case "reset-position":
      return t("menu.resetPosition");
    case "copy-id":
      return t("menu.copyId");
    case "copy-for-agent":
      return t("menu.copyForAgent");
    case "archive":
      return t("menu.archive");
    case "delete":
      return kind === "group" ? t("menu.deleteGroup") : t("menu.delete");
    case "all-chats":
      return kind === "group" ? t("menu.allChatsGroup") : t("menu.allChats");
  }
}
