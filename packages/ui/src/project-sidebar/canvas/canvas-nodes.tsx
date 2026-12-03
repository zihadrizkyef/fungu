import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
} from "react";
import { useEffect, useState } from "react";
import { ChevronDown, GitBranch, Plus } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import type {
  CanvasNode,
  CanvasProjectNode,
  CanvasTaskNode,
} from "@/project-sidebar/canvas/canvas-model.js";

/** Posisi/ukuran node di scene kanvas. */
export function canvasNodeStyle(node: CanvasNode): CSSProperties {
  return {
    width: node.width,
    height: node.height,
    transform: `translate(${node.x}px, ${node.y}px)`,
  };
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
  selected: boolean;
  dragging: boolean;
  resizing: boolean;
  title: string;
  /** `formatWorktreeLabel` result; null for chats that run in the workspace root. */
  worktreeLabel: string | null;
  /** `taskList.managedWorktreeLabel`, used as the icon's accessible name. */
  worktreeAriaLabel: string;
  onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode): void;
  /** Klik kanan pada node chat membuka menu aksi (docs/fungu/kanvas.md). */
  onContextMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasTaskNode): void;
}

const CANVAS_BUDDY_STATES = [
  "jump",
  "happy",
  "angry",
  "run",
  "squish",
  "dizzy",
  "excited",
  "sad",
  "scared",
  "think",
  "proud",
  "sleepy",
  "dance",
  "search",
  "flip",
] as const;
type CanvasBuddyState = (typeof CANVAS_BUDDY_STATES)[number];

/*
 * Bantuan perasaan per keadaan, tepat satu per keadaan (aturan user 2026-12-03): simbol (emote,
 * di sini), warna, partikel, dan bayangan (ketiganya di CSS lewat data-state). Tabel pasangan ada
 * di komentar canvas.css.
 */
const CANVAS_BUDDY_EMOTE: Partial<Record<CanvasBuddyState, string>> = {
  happy: "♥",
  angry: "#",
  squish: "…",
  dizzy: "✦",
  scared: "!",
  think: "?",
  proud: "✧",
  sleepy: "z",
  dance: "♪",
};

/**
 * Penanda node yang sedang bekerja: satu kotak rounded polos (tanpa mata) yang berganti keadaan
 * secara acak (15 keadaan: lompat, senang, marah, lari, lelah, pusing, girang, sedih,
 * takut, berpikir, bangga, mengantuk, menari, mencari, salto) tiap 1,6-2,8 dtk (docs/fungu/kanvas.md). Keadaan hanya
 * state lokal tampilan; geraknya di CSS per `data-state`.
 */
function CanvasWorkingIndicator(_props: { highlighted: boolean }) {
  const [state, setState] = useState<CanvasBuddyState>("jump");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      setState((current) => {
        const options = CANVAS_BUDDY_STATES.filter((item) => item !== current);
        return options[Math.floor(Math.random() * options.length)] ?? current;
      });
      timer = setTimeout(next, 1600 + Math.random() * 1200);
    };
    timer = setTimeout(next, 1600 + Math.random() * 1200);
    return () => clearTimeout(timer);
  }, []);
  return (
    <span className="fungu-canvas-working fungu-canvas-buddy" data-state={state} aria-hidden="true">
      <span className="fungu-canvas-buddy-shadow" />
      <span className="fungu-canvas-buddy-body" />
      <span className="fungu-canvas-buddy-fx" />
      {CANVAS_BUDDY_EMOTE[state] ? (
        <span key={state} className="fungu-canvas-buddy-emote">
          {CANVAS_BUDDY_EMOTE[state]}
        </span>
      ) : null}
    </span>
  );
}

export function CanvasTaskNodeView({
  node,
  active,
  dim,
  selected,
  dragging,
  resizing,
  title,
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
      {/* Fungu: node berjalan memakai karakter kotak berganti keadaan di kanan judul, bukan titik radar (docs/fungu/kanvas.md). */}
      {node.status === "running" ? (
        <CanvasWorkingIndicator highlighted={selected || active} />
      ) : null}
      <CanvasResizeHandles />
    </div>
  );
}

export interface CanvasProjectNodeViewProps {
  node: CanvasProjectNode;
  name: string;
  countLabel: string;
  newChatLabel: string;
  toggleLabel: string;
  selected: boolean;
  dim: boolean;
  dragging: boolean;
  resizing: boolean;
  collapsed: boolean;
  onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode): void;
  onCreateChat?(node: CanvasProjectNode): void;
  onToggleCollapse(node: CanvasProjectNode): void;
}

export function CanvasProjectNodeView({
  node,
  name,
  countLabel,
  newChatLabel,
  toggleLabel,
  selected,
  dim,
  dragging,
  resizing,
  collapsed,
  onKeyDown,
  onCreateChat,
  onToggleCollapse,
}: CanvasProjectNodeViewProps) {
  return (
    <div
      key={node.key}
      className={cn(
        "fungu-canvas-node",
        node.kind === "unassigned" ? "fungu-canvas-node--unassigned" : "fungu-canvas-node--project",
        selected && "is-selected",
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
      {node.totalTaskCount > 0 ? (
        <button
          type="button"
          className={cn("fungu-canvas-count", collapsed && "is-collapsed")}
          data-testid={`fungu-canvas-toggle-${
            node.project ? `${node.project.hostId}-${node.project.id}` : "unassigned"
          }`}
          aria-label={`${countLabel}, ${toggleLabel}`}
          title={`${countLabel} · ${toggleLabel}`}
          onClick={(event) => {
            event.stopPropagation();
            onToggleCollapse(node);
          }}
        >
          <span>{node.totalTaskCount}</span>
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
