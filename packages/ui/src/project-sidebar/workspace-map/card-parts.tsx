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
  /** Hover "Bikin node di dalam": a subgroup of this project (T-256, legacy icon set). */
  addNode(key: string): void;
  /** Hover "Folder kerja": the upstream project editor, where the folder lives (T-256). */
  setFolder(key: string): void;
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

/**
 * Line icons of the card actions, copied from the legacy `ikon-kartu.tsx` (T-090):
 * 16 px, stroke 1.8, colour from the surrounding text. The map cards use these instead
 * of lucide so they look exactly like the legacy canvas (T-256).
 */
const CARD_ICON_SHAPES = {
  chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
  node: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="2" />
      <path d="M7 11v5a3 3 0 0 0 3 3h3" />
      <rect x="14" y="14" width="7" height="7" rx="2" />
    </>
  ),
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  focus: (
    <>
      <path d="M4 9V6a2 2 0 0 1 2-2h3M15 4h3a2 2 0 0 1 2 2v3M20 15v3a2 2 0 0 1-2 2h-3M9 20H6a2 2 0 0 1-2-2v-3" />
      <rect x="9" y="9" width="6" height="6" rx="1.5" />
    </>
  ),
  done: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  delete: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  pencil: <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />,
  // Bar icons, copied from the legacy `kanvas/ikon.tsx` (T-257): same 16 px / 1.8 stroke.
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  bell: (
    <>
      <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </>
  ),
  view: (
    <>
      <path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="8" cy="12" r="2" />
      <circle cx="18" cy="18" r="2" />
    </>
  ),
} as const;

export type CardIconName = keyof typeof CARD_ICON_SHAPES;

export function CardIcon({ name, size = 16 }: { name: CardIconName; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {CARD_ICON_SHAPES[name]}
    </svg>
  );
}

/** Fold toggle of a group/project card: the legacy `.kan-tog` text arrow ▾ / ▸. */
export function FoldToggle({
  expanded,
  label,
  onToggle,
}: {
  expanded: boolean;
  label: string;
  onToggle(): void;
}) {
  return (
    <button
      type="button"
      data-no-drag="true"
      aria-label={label}
      aria-expanded={expanded}
      title={label}
      className="fungu-toggle"
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
    >
      {expanded ? "▾" : "▸"}
    </button>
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
export function HoverActions({ actions }: { actions: readonly HoverAction[] }) {
  if (actions.length === 0) return null;
  return (
    <span className="fungu-hover-actions">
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
        aria-label={label}
        aria-haspopup="menu"
        onClick={(event) => {
          event.stopPropagation();
          const rect = event.currentTarget.getBoundingClientRect();
          onMenu(rect.left, rect.bottom + 4);
        }}
      >
        ⋯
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
      if (kind === "group") return t("menu.deleteGroup");
      if (kind === "project") return t("menu.deleteProject");
      return t("menu.delete");
    case "all-chats":
      return kind === "group" ? t("menu.allChatsGroup") : t("menu.allChats");
  }
}
