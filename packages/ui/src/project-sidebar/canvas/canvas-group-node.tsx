/**
 * Fungu: node kelompok (docs/fungu/pohon-kanvas.md §Interaksi).
 * Dipisah dari canvas-nodes.tsx supaya berkas itu tetap di bawah batas ukuran.
 */
import {
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import type { CanvasGroupNode, CanvasNode } from "@/project-sidebar/canvas/canvas-model.js";
import {
  CanvasEnterButton,
  CanvasResizeHandles,
  canvasNodeStyle,
} from "@/project-sidebar/canvas/canvas-nodes.js";

export interface CanvasGroupNodeViewProps {
  node: CanvasGroupNode;
  countLabel: string;
  toggleLabel: string;
  enterLabel: string;
  namePlaceholder: string;
  selected: boolean;
  dim: boolean;
  dragging: boolean;
  resizing: boolean;
  dropTarget: boolean;
  collapsed: boolean;
  editing: boolean;
  /** Kosong bila kelompok ini adalah cabang yang sedang ditampilkan. */
  onEnter?(key: string): void;
  onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode): void;
  onContextMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasNode): void;
  onToggleCollapse(key: string): void;
  /** null = batal (Esc). */
  onNameCommit(node: CanvasGroupNode, name: string | null): void;
}

export function CanvasGroupNodeView({
  node,
  countLabel,
  toggleLabel,
  enterLabel,
  namePlaceholder,
  selected,
  dim,
  dragging,
  resizing,
  dropTarget,
  collapsed,
  editing,
  onEnter,
  onKeyDown,
  onContextMenu,
  onToggleCollapse,
  onNameCommit,
}: CanvasGroupNodeViewProps) {
  return (
    <div
      className={cn(
        "fungu-canvas-node fungu-canvas-node--group",
        selected && !editing && "is-selected",
        dim && "is-dim",
        dragging && "is-dragging",
        resizing && "is-resizing",
        dropTarget && "is-drop-target",
      )}
      data-canvas-node-key={node.key}
      data-testid={`fungu-canvas-group-${node.group.id}`}
      style={canvasNodeStyle(node)}
      role="button"
      tabIndex={0}
      aria-label={`${node.name}, ${countLabel}`}
      title={node.name}
      onKeyDown={(event) => onKeyDown(event, node)}
      onContextMenu={(event) => onContextMenu(event, node)}
    >
      {editing ? (
        <CanvasGroupNameEditor node={node} placeholder={namePlaceholder} onCommit={onNameCommit} />
      ) : (
        <>
          <span className="fungu-canvas-node-title">{node.name}</span>
          {/* Titik merah hanya saat dilipat: bila terbuka, chat yang butuh user sudah terlihat. */}
          {collapsed && node.hasAttention ? (
            <span className="fungu-canvas-status is-attention" aria-hidden="true" />
          ) : null}
          {node.childCount > 0 ? (
            <button
              type="button"
              className={cn("fungu-canvas-count", collapsed && "is-collapsed")}
              data-testid={`fungu-canvas-toggle-${node.key}`}
              aria-expanded={!collapsed}
              aria-label={`${countLabel}, ${toggleLabel}`}
              title={`${countLabel} · ${toggleLabel}`}
              onClick={(event) => {
                event.stopPropagation();
                onToggleCollapse(node.key);
              }}
            >
              <span>{node.totalTaskCount}</span>
              <ChevronDown className="fungu-canvas-chevron" aria-hidden="true" />
            </button>
          ) : null}
          {onEnter ? (
            <CanvasEnterButton nodeKey={node.key} label={enterLabel} onEnter={onEnter} />
          ) : null}
        </>
      )}
      <CanvasResizeHandles />
    </div>
  );
}

function CanvasGroupNameEditor({
  node,
  placeholder,
  onCommit,
}: {
  node: CanvasGroupNode;
  placeholder: string;
  onCommit(node: CanvasGroupNode, name: string | null): void;
}) {
  // Unmount input ikut memicu blur; tanpa penjaga ini nama tersimpan dua kali atau Esc tersimpan.
  const committedRef = useRef(false);
  const commit = (name: string | null) => {
    if (committedRef.current) return;
    committedRef.current = true;
    onCommit(node, name);
  };
  return (
    <input
      className="fungu-canvas-group-input"
      data-testid={`fungu-canvas-group-input-${node.group.id}`}
      defaultValue={node.name}
      placeholder={placeholder}
      aria-label={placeholder}
      autoFocus
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={(event) => commit(event.currentTarget.value)}
      onKeyDown={(event) => {
        event.stopPropagation();
        // Enter saat IME masih menyusun huruf hanya memilih kandidat, bukan menyimpan nama.
        if (event.nativeEvent.isComposing) return;
        if (event.key !== "Enter" && event.key !== "Escape") return;
        event.preventDefault();
        commit(event.key === "Enter" ? event.currentTarget.value : null);
      }}
    />
  );
}
