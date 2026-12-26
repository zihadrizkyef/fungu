import { readableTitleText } from "@zcode/shared/session-title-text";
import { MentionInlineText } from "@/mentions/mentionChip.js";
import { restoreMentionLinks, toCompactMentionText } from "@/mentions/mentionMarkdown.js";
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  ReactNode,
} from "react";
import { useRef } from "react";
import { ArrowRight, ChevronDown, GitBranch, Plus } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import type {
  CanvasDraftNode,
  CanvasNode,
  CanvasNoteNode,
  CanvasProjectNode,
  CanvasTaskNode,
} from "@/project-sidebar/canvas/canvas-model.js";
import type { CanvasNote } from "@/project-sidebar/canvas/canvas-note-store.js";
import { CanvasNoteMarkdown } from "@/project-sidebar/canvas/canvas-note-markdown.js";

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
    "--fungu-project-hue": "hue" in node ? node.hue : undefined,
  } as CSSProperties;
}

/** Baris teks catatan yang muat: padding 9 px atas + 12 px bawah (zona lipatan), tanpa border; baris 18 px. */
export function canvasNoteLineClamp(height: number): number {
  return Math.max(1, Math.floor((height - 21) / 18));
}

/**
 * Fungu: sudut miring sticky note (docs/fungu/catatan-kanvas.md §Tampilan, 2026-12-18).
 * Deterministik dari id catatan (-1,6°..1,6°) supaya catatan tidak "melompat" setelah reload.
 * Diluruskan saat terpilih, diedit, atau di-resize supaya teks dan handel resize tidak
 * terganggu rotasi; saat diseret kemiringan dipertahankan agar tidak terasa berubah.
 */
export function canvasNoteTilt(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return ((Math.abs(hash) % 33) - 16) / 10;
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

/** Isi pil tombol lipat; angka 0 disembunyikan, panahnya tetap ada. */
export function CanvasCountPill({ count }: { count: number }) {
  return (
    <span className="fungu-canvas-count-pill">
      {count > 0 ? <span>{count}</span> : null}
      <ChevronDown className="fungu-canvas-chevron" aria-hidden="true" />
    </span>
  );
}

/** Tombol panah di kelompok/project: kanvas hanya menampilkan cabang ini. */
export function CanvasEnterButton({
  nodeKey,
  label,
  onEnter,
}: {
  nodeKey: string;
  label: string;
  onEnter(key: string): void;
}) {
  return (
    <button
      type="button"
      className="fungu-canvas-enter"
      data-testid={`fungu-canvas-enter-${nodeKey}`}
      aria-label={label}
      title={`${label} (Alt+→)`}
      onClick={(event) => {
        event.stopPropagation();
        onEnter(nodeKey);
      }}
    >
      <ArrowRight aria-hidden="true" />
    </button>
  );
}

export interface CanvasTaskNodeViewProps {
  node: CanvasTaskNode;
  active: boolean;
  dim: boolean;
  /** Fungu: chat "Nanti" (docs/fungu/chat-nanti.md); hanya redup, tanpa ikon/teks tambahan. */
  later: boolean;
  selected: boolean;
  dragging: boolean;
  resizing: boolean;
  title: string;
  /** `formatWorktreeLabel` result; null for chats that run in the workspace root. */
  worktreeLabel: string | null;
  /** `project.canvasWorktreeChat`, used as the icon's accessible name. */
  worktreeAriaLabel: string;
  /** Kotak ganti nama; bila ada, menggantikan isi node. */
  editor: ReactNode;
  onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode): void;
  /** Klik kanan pada node chat membuka menu aksi (docs/fungu/kanvas.md). */
  onContextMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasTaskNode): void;
}

export function CanvasTaskNodeView({
  node,
  active,
  dim,
  later,
  selected,
  dragging,
  resizing,
  title,
  worktreeLabel,
  worktreeAriaLabel,
  editor,
  onKeyDown,
  onContextMenu,
}: CanvasTaskNodeViewProps) {
  // Judul berisi link mention tampil sebagai nama (docs/fungu/mention-skill-tampil-nama.md).
  const label = readableTitleText(title);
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
        dim && "is-dim",
        dragging && "is-dragging",
        resizing && "is-resizing",
        editor && "is-editing",
      )}
      data-canvas-node-key={node.key}
      data-testid={`fungu-canvas-task-${node.task.taskId}`}
      style={canvasNodeStyle(node)}
      role="button"
      tabIndex={0}
      aria-current={active ? "true" : undefined}
      aria-label={label}
      title={label}
      onKeyDown={(event) => onKeyDown(event, node)}
      onContextMenu={(event) => onContextMenu(event, node)}
    >
      {editor ?? (
        <>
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
          <span className="fungu-canvas-node-title">{label}</span>
          {/* Fungu: chat di luar project aslinya (docs/fungu/pohon-kanvas.md, aturan 2). */}
          {node.ownerName ? (
            <span className="fungu-canvas-owner" title={node.ownerName}>
              {node.ownerName}
            </span>
          ) : null}
          {node.unread && !active ? (
            <span className="fungu-canvas-unread" aria-hidden="true" />
          ) : null}
        </>
      )}
      {node.status === "running" ? <CanvasRunningSweep /> : null}
      {editor ? null : <CanvasResizeHandles />}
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
  /** Klik kanan pada draf membuka menu Baca/Jalankan/Hapus. */
  onContextMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasDraftNode): void;
}

/**
 * Fungu: node draf prompt (docs/fungu/draft-prompt.md §2). Memakai gaya node chat dengan
 * `is-draft` (putus-putus, redup seperti Chat Nanti). Draf yang dijalankan langsung hilang dari
 * kanvas, jadi node tidak punya penanda "dipakai".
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
      aria-label={readableTitleText(title)}
      title={readableTitleText(title)}
      onKeyDown={(event) => onKeyDown(event, node)}
      onContextMenu={(event) => onContextMenu(event, node)}
    >
      <span className="fungu-canvas-node-title">
        <MentionInlineText text={title} />
      </span>
      <CanvasResizeHandles />
    </div>
  );
}

export interface CanvasNoteNodeViewProps {
  node: CanvasNoteNode;
  dim: boolean;
  selected: boolean;
  editing: boolean;
  dragging: boolean;
  resizing: boolean;
  /** `project.canvasNotePlaceholder`; ditampilkan bila teks masih kosong. */
  placeholder: string;
  onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode): void;
  /** Klik kanan catatan membuka menu Edit/Hapus. */
  onContextMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasNoteNode): void;
  /** Dipanggil sekali saat keluar edit; teks kosong ditangani pemanggil (hapus catatan). */
  onCommit(note: CanvasNote, text: string): void;
}

/**
 * Fungu: node catatan (docs/fungu/catatan-kanvas.md §Tampilan, sticky note sejak 2026-12-18).
 * Kertas kuning pastel dengan selotip + lipatan (canvas.css) dan miring stabil per id lewat
 * `transform` tambahan — bukan kartu zaitun/amber seperti node lain. Tanpa ikon dan tanpa judul
 * terpisah. Mode baca memakai Markdown ringan (tautan/butir/kotak centang); mode edit tetap
 * textarea polos.
 */
export function CanvasNoteNodeView({
  node,
  dim,
  selected,
  editing,
  dragging,
  resizing,
  placeholder,
  onKeyDown,
  onContextMenu,
  onCommit,
}: CanvasNoteNodeViewProps) {
  const empty = node.note.text.trim().length === 0;
  // Lurus saat terpilih/diedit/di-resize; kemiringan bertahan saat diseret.
  const tilt = selected || editing || resizing ? 0 : canvasNoteTilt(node.note.id);
  return (
    <div
      key={node.key}
      className={cn(
        "fungu-canvas-node fungu-canvas-node--note",
        selected && "is-selected",
        dim && "is-dim",
        dragging && "is-dragging",
        resizing && "is-resizing",
        editing && "is-editing",
      )}
      data-canvas-node-key={node.key}
      data-testid={`fungu-canvas-note-${node.note.id}`}
      data-color={node.note.color}
      style={
        {
          ...canvasNodeStyle(node),
          transform: `translate(${node.x}px, ${node.y}px) rotate(${tilt}deg)`,
          "--fungu-canvas-note-lines": canvasNoteLineClamp(node.height),
        } as CSSProperties
      }
      role="button"
      tabIndex={0}
      aria-label={empty ? placeholder : readableTitleText(node.note.text)}
      title={readableTitleText(node.note.text)}
      onKeyDown={(event) => onKeyDown(event, node)}
      onContextMenu={(event) => onContextMenu(event, node)}
    >
      {editing ? (
        <CanvasNoteEditor note={node.note} placeholder={placeholder} onCommit={onCommit} />
      ) : (
        <span className={cn("fungu-canvas-note-text", empty && "is-empty")}>
          {empty ? placeholder : <CanvasNoteMarkdown note={node.note} />}
        </span>
      )}
      <CanvasResizeHandles />
    </div>
  );
}

/**
 * Editor inline catatan: textarea polos yang mengisi seluruh node. Esc atau klik di luar
 * menyimpan; keluar edit dipicu pemanggil. `committedRef` mencegah simpan ganda karena
 * unmount textarea ikut memicu blur.
 */
function CanvasNoteEditor({
  note,
  placeholder,
  onCommit,
}: {
  note: CanvasNote;
  placeholder: string;
  onCommit(note: CanvasNote, text: string): void;
}) {
  const committedRef = useRef(false);
  const commit = (element: HTMLTextAreaElement) => {
    if (committedRef.current) return;
    committedRef.current = true;
    onCommit(note, restoreMentionLinks(element.value, note.text));
  };
  return (
    <textarea
      className="fungu-canvas-note-input"
      data-testid={`fungu-canvas-note-input-${note.id}`}
      defaultValue={toCompactMentionText(note.text)}
      placeholder={placeholder}
      aria-label={placeholder}
      autoFocus
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onBlur={(event) => commit(event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // Esc menyimpan (bukan membatalkan); jangan biarkan handler kanvas ikut melepas pilihan.
        event.preventDefault();
        event.stopPropagation();
        commit(event.currentTarget);
      }}
    />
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
  newChatLabel: string;
  toggleLabel: string;
  enterLabel: string;
  selected: boolean;
  dim: boolean;
  /** Fungu: project "Nanti" (docs/fungu/chat-nanti.md); redup seperti chat Nanti. */
  later: boolean;
  dragging: boolean;
  resizing: boolean;
  dropTarget: boolean;
  collapsed: boolean;
  /** Fungu: masuk ke cabang; kosong untuk Tanpa proyek dan cabang yang sedang tampil. */
  onEnter?(key: string): void;
  onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode): void;
  onCreateChat?(node: CanvasProjectNode): void;
  onToggleCollapse(key: string): void;
}

export function CanvasProjectNodeView({
  node,
  name,
  countLabel,
  newChatLabel,
  toggleLabel,
  enterLabel,
  selected,
  dim,
  later,
  dragging,
  resizing,
  dropTarget,
  collapsed,
  onEnter,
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
        later && "is-later",
        dim && "is-dim",
        dragging && "is-dragging",
        resizing && "is-resizing",
        dropTarget && "is-drop-target",
        node.compact && "is-chip",
      )}
      data-canvas-node-key={node.key}
      data-testid={`fungu-canvas-project-${
        node.project ? `${node.project.hostId}-${node.project.id}` : "unassigned"
      }`}
      style={canvasNodeStyle(node)}
      role="button"
      tabIndex={0}
      aria-label={node.compact ? name : `${name}, ${countLabel}`}
      title={name}
      onKeyDown={(event) => onKeyDown(event, node)}
    >
      <span className="fungu-canvas-node-title">{name}</span>
      {/* Fungu: node project/unassigned bisa langsung membuat chat baru; tombol muncul saat hover atau terpilih.
          Slotnya selebar 0 supaya tombol yang tersembunyi tidak memakan tempat nama. */}
      {onCreateChat ? (
        <span className="fungu-canvas-create-slot">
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
        </span>
      ) : null}
      {node.hasAttention ? (
        <span className="fungu-canvas-status is-attention" aria-hidden="true" />
      ) : null}
      {node.childCount > 0 ? (
        <button
          type="button"
          className={cn("fungu-canvas-count", collapsed && "is-collapsed")}
          data-testid={`fungu-canvas-toggle-${
            node.project ? `${node.project.hostId}-${node.project.id}` : "unassigned"
          }`}
          aria-label={node.totalTaskCount > 0 ? `${countLabel}, ${toggleLabel}` : toggleLabel}
          title={node.totalTaskCount > 0 ? `${countLabel} · ${toggleLabel}` : toggleLabel}
          onClick={(event) => {
            event.stopPropagation();
            onToggleCollapse(node.key);
          }}
        >
          <CanvasCountPill count={node.totalTaskCount} />
        </button>
      ) : null}
      {onEnter ? (
        <CanvasEnterButton nodeKey={node.key} label={enterLabel} onEnter={onEnter} />
      ) : null}
      {node.compact ? null : <CanvasResizeHandles />}
    </div>
  );
}
