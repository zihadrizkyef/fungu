import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
} from "react";
import { ChevronDown, GitBranch, Plus, Target } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import type {
  CanvasDraftNode,
  CanvasMoreNode,
  CanvasNode,
  CanvasProjectNode,
  CanvasTaskNode,
} from "@/project-sidebar/canvas/canvas-model.js";

/** Tinggi satu baris judul tertinggi (project 13 px / task 12.4 px, line-height 1.22) + cadangan. */
const CANVAS_TITLE_LINE_HEIGHT = 16;

/**
 * Jumlah baris judul yang muat di dalam node (docs/fungu/kanvas.md): maksimal 2 baris pada
 * ukuran awal dan bertambah saat node diperbesar. Dipakai `.fungu-canvas-node-title` sebagai
 * `-webkit-line-clamp` supaya sisa teks dipotong dengan elipsis, bukan terpotong mentah.
 */
export function canvasTitleLineClamp(height: number): number {
  // Kurangi border 2 px atas-bawah; padding node hanya horizontal (`0 10px`).
  return Math.max(1, Math.floor((height - 4) / CANVAS_TITLE_LINE_HEIGHT));
}

/** Posisi/ukuran node di scene kanvas. */
export function canvasNodeStyle(node: CanvasNode): CSSProperties {
  return {
    width: node.width,
    height: node.height,
    transform: `translate(${node.x}px, ${node.y}px)`,
    "--fungu-canvas-title-lines": canvasTitleLineClamp(node.height),
  } as CSSProperties;
}

const CANVAS_RESIZE_EDGES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"] as const;

/**
 * Handel resize di tepi/sudut node (docs/fungu/kanvas.md). Kursor berubah menjadi
 * ns/ew/nwse/nesw-resize saat hover; diletakkan sesudah isi node supaya tepi tetap
 * bisa dijangkau walau teks memenuhi node.
 */
export function CanvasResizeHandles() {
  return (
    <>
      {CANVAS_RESIZE_EDGES.map((edge) => (
        <span
          key={edge}
          className="fungu-canvas-resize"
          data-canvas-resize={edge}
          aria-hidden="true"
        />
      ))}
    </>
  );
}

export interface CanvasTaskNodeViewProps {
  node: CanvasTaskNode;
  active: boolean;
  dim: boolean;
  /** Fungu: chat "Nanti" (docs/fungu/chat-nanti.md); hanya redup, tanpa ikon/teks tambahan. */
  later: boolean;
  /** Fungu: mode Lihat semua menandai chat yang belum difokuskan (docs/project-focus.md). */
  ghost?: boolean;
  selected: boolean;
  dragging: boolean;
  resizing: boolean;
  title: string;
  /** Fungu: aksi Fokuskan pada node redup di mode Lihat semua. */
  onFocus?: () => void;
  focusLabel?: string;
  /** `formatWorktreeLabel` result; null for chats that run in the workspace root. */
  worktreeLabel: string | null;
  /** `taskList.managedWorktreeLabel`, used as the icon's accessible name. */
  worktreeAriaLabel: string;
  onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode): void;
  /** Klik kanan pada node chat membuka menu aksi (docs/fungu/kanvas.md). */
  onContextMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasTaskNode): void;
}

export function CanvasTaskNodeView({
  node,
  active,
  dim,
  later,
  ghost = false,
  selected,
  dragging,
  resizing,
  title,
  onFocus,
  focusLabel,
  worktreeLabel,
  worktreeAriaLabel,
  onKeyDown,
  onContextMenu,
}: CanvasTaskNodeViewProps) {
  return (
    <div
      key={node.key}
      className={cn(
        "fungu-canvas-node fungu-canvas-node--task",
        node.status === "running" && "is-running",
        node.status === "attention" && "is-attention",
        node.status === "error" && "is-error",
        selected && "is-selected",
        active && "is-active",
        later && "is-later",
        ghost && "is-ghost",
        dim && "is-dim",
        dragging && "is-dragging",
        resizing && "is-resizing",
      )}
      data-canvas-node-key={node.key}
      data-testid={`fungu-canvas-task-${node.task.taskId}`}
      style={canvasNodeStyle(node)}
      role="button"
      tabIndex={0}
      aria-current={active ? "true" : undefined}
      aria-label={title}
      title={title}
      onKeyDown={(event) => onKeyDown(event, node)}
      onContextMenu={(event) => onContextMenu(event, node)}
    >
      {node.status === "attention" || node.status === "error" ? (
        <span className="fungu-canvas-status is-attention" aria-hidden="true" />
      ) : null}
      {/* Fungu: penanda node chat yang berjalan di worktree (docs/fungu/kanvas.md). */}
      {worktreeLabel ? (
        <span
          className="fungu-canvas-worktree"
          data-testid={`fungu-canvas-worktree-${node.task.taskId}`}
          role="img"
          aria-label={worktreeAriaLabel}
          title={worktreeLabel}
        >
          <GitBranch aria-hidden="true" />
        </span>
      ) : null}
      <span className="fungu-canvas-node-title">{title}</span>
      {node.unread && !active ? <span className="fungu-canvas-unread" aria-hidden="true" /> : null}
      {node.status === "running" ? <CanvasRunningSweep /> : null}
      {onFocus ? (
        <button
          type="button"
          className="fungu-canvas-focus"
          data-testid={`fungu-canvas-task-focus-${node.task.taskId}`}
          aria-label={focusLabel}
          title={focusLabel}
          onClick={(event) => {
            event.stopPropagation();
            onFocus();
          }}
        >
          <Target aria-hidden="true" />
        </button>
      ) : null}
      <CanvasResizeHandles />
    </div>
  );
}

export interface CanvasDraftNodeViewProps {
  node: CanvasDraftNode;
  dim: boolean;
  selected: boolean;
  dragging: boolean;
  resizing: boolean;
  /** Baris pertama prompt, sudah dipotong; kosong memakai label tanpa judul. */
  title: string;
  onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode): void;
  /** Klik kanan pada draf membuka menu Jalankan/Hapus. */
  onContextMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasDraftNode): void;
}

/**
 * Fungu: node draf prompt (docs/fungu/draft-prompt.md §2). Memakai gaya node chat dengan
 * `is-draft` (putus-putus, redup seperti Chat Nanti); tanpa ikon atau teks tambahan.
 */
export function CanvasDraftNodeView({
  node,
  dim,
  selected,
  dragging,
  resizing,
  title,
  onKeyDown,
  onContextMenu,
}: CanvasDraftNodeViewProps) {
  return (
    <div
      key={node.key}
      className={cn(
        "fungu-canvas-node fungu-canvas-node--task is-draft",
        selected && "is-selected",
        dim && "is-dim",
        dragging && "is-dragging",
        resizing && "is-resizing",
      )}
      data-canvas-node-key={node.key}
      data-testid={`fungu-canvas-draft-${node.draft.id}`}
      style={canvasNodeStyle(node)}
      role="button"
      tabIndex={0}
      aria-label={title}
      title={title}
      onKeyDown={(event) => onKeyDown(event, node)}
      onContextMenu={(event) => onContextMenu(event, node)}
    >
      <span className="fungu-canvas-node-title">{title}</span>
      <CanvasResizeHandles />
    </div>
  );
}

/**
 * Penanda node chat berjalan: pita cahaya yang mengitari border dengan laju tetap
 * (docs/fungu/kanvas.md). Empat lapis garis bertumpuk membentuk pita bertepi lembut; geraknya
 * di canvas.css (`.fungu-canvas-sweep`). pathLength 100 membuat laju sama di setiap sisi kartu.
 */
function CanvasRunningSweep() {
  return (
    <svg className="fungu-canvas-sweep" aria-hidden="true" focusable="false">
      <rect pathLength={100} />
      <rect pathLength={100} />
      <rect pathLength={100} />
      <rect pathLength={100} />
    </svg>
  );
}

export interface CanvasProjectNodeViewProps {
  node: CanvasProjectNode;
  name: string;
  countLabel: string;
  /** Fungu: teks angka saat mode Lihat semua menampilkan `tampil / total`. */
  countText?: string;
  newChatLabel: string;
  toggleLabel: string;
  /** Fungu: project belum difokuskan pada mode Lihat semua. */
  ghost?: boolean;
  selected: boolean;
  dim: boolean;
  /** Fungu: project "Nanti" (docs/fungu/chat-nanti.md); redup seperti chat Nanti. */
  later: boolean;
  dragging: boolean;
  resizing: boolean;
  collapsed: boolean;
  onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode): void;
  onCreateChat?(node: CanvasProjectNode): void;
  onToggleCollapse(node: CanvasProjectNode): void;
  /** Fungu: aksi Fokuskan pada node project redup di mode Lihat semua. */
  onFocus?(): void;
  focusLabel?: string;
}

export function CanvasProjectNodeView({
  node,
  name,
  countLabel,
  countText,
  newChatLabel,
  toggleLabel,
  ghost = false,
  selected,
  dim,
  later,
  dragging,
  resizing,
  collapsed,
  onKeyDown,
  onCreateChat,
  onToggleCollapse,
  onFocus,
  focusLabel,
}: CanvasProjectNodeViewProps) {
  return (
    <div
      key={node.key}
      className={cn(
        "fungu-canvas-node",
        node.kind === "unassigned" ? "fungu-canvas-node--unassigned" : "fungu-canvas-node--project",
        ghost && "is-ghost",
        selected && "is-selected",
        later && "is-later",
        dim && "is-dim",
        dragging && "is-dragging",
        resizing && "is-resizing",
      )}
      data-canvas-node-key={node.key}
      data-testid={`fungu-canvas-project-${
        node.project ? `${node.project.hostId}-${node.project.id}` : "unassigned"
      }`}
      style={canvasNodeStyle(node)}
      role="button"
      tabIndex={0}
      aria-label={`${name}, ${countLabel}`}
      title={name}
      onKeyDown={(event) => onKeyDown(event, node)}
    >
      <span className="fungu-canvas-node-title">{name}</span>
      {node.hasAttention ? (
        <span className="fungu-canvas-status is-attention" aria-hidden="true" />
      ) : null}
      {/* Fungu: node project/unassigned bisa langsung membuat chat baru; tombol muncul saat hover atau terpilih. */}
      {onCreateChat ? (
        <button
          type="button"
          className="fungu-canvas-create"
          data-testid={`fungu-canvas-create-${
            node.project ? `${node.project.hostId}-${node.project.id}` : "unassigned"
          }`}
          aria-label={`${newChatLabel} · ${name}`}
          title={`${newChatLabel} · ${name}`}
          onClick={(event) => {
            event.stopPropagation();
            onCreateChat(node);
          }}
        >
          <Plus aria-hidden="true" />
        </button>
      ) : null}
      {onFocus ? (
        <button
          type="button"
          className="fungu-canvas-focus"
          data-testid={`fungu-canvas-project-focus-${
            node.project ? `${node.project.hostId}-${node.project.id}` : "unassigned"
          }`}
          aria-label={focusLabel}
          title={focusLabel}
          onClick={(event) => {
            event.stopPropagation();
            onFocus();
          }}
        >
          <Target aria-hidden="true" />
        </button>
      ) : null}
      {node.totalTaskCount > 0 ? (
        <button
          type="button"
          className={cn("fungu-canvas-count", collapsed && "is-collapsed")}
          data-testid={`fungu-canvas-toggle-${
            node.project ? `${node.project.hostId}-${node.project.id}` : "unassigned"
          }`}
          aria-label={`${countText ?? countLabel}, ${toggleLabel}`}
          title={`${countText ?? countLabel} · ${toggleLabel}`}
          onClick={(event) => {
            event.stopPropagation();
            onToggleCollapse(node);
          }}
        >
          <span>{countText ?? node.totalTaskCount}</span>
          <ChevronDown className="fungu-canvas-chevron" aria-hidden="true" />
        </button>
      ) : (
        <span className="fungu-canvas-count is-static" aria-label={countLabel}>
          0
        </span>
      )}
      <CanvasResizeHandles />
    </div>
  );
}

/** Fungu: tombol "Muat lagi" di mode Lihat semua (docs/project-focus.md). */
export function CanvasMoreNodeView({
  node,
  label,
  onClick,
}: {
  node: CanvasMoreNode;
  label: string;
  onClick(): void;
}) {
  return (
    <button
      type="button"
      className="fungu-canvas-more"
      data-testid={`fungu-canvas-more-${node.groupKey}`}
      style={canvasNodeStyle(node)}
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      {label}
    </button>
  );
}
