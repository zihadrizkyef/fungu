/**
 * Fungu: node kelompok (docs/fungu/pohon-kanvas.md §Interaksi).
 * Dipisah dari canvas-nodes.tsx supaya berkas itu tetap di bawah batas ukuran.
 */
import {
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { cn } from "@/components/lib/utils.js";
import { CanvasNameEditor } from "@/project-sidebar/canvas/canvas-name-editor.js";
import type { CanvasGroupNode, CanvasNode } from "@/project-sidebar/canvas/canvas-model.js";
import {
  CanvasCountPill,
  CanvasEnterButton,
  CanvasResizeHandles,
  canvasNodeStyle,
} from "@/project-sidebar/canvas/canvas-nodes.js";

export interface CanvasGroupNodeViewProps {
  node: CanvasGroupNode;
  countLabel: string;
  enterLabel: string;
  namePlaceholder: string;
  selected: boolean;
  dim: boolean;
  dragging: boolean;
  resizing: boolean;
  dropTarget: boolean;
  editing: boolean;
  /** Kosong bila kelompok ini adalah cabang yang sedang ditampilkan. */
  onEnter?(key: string): void;
  onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode): void;
  onContextMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasNode): void;
  /** null = batal (Esc). */
  onNameCommit(node: CanvasGroupNode, name: string | null): void;
}

export function CanvasGroupNodeView({
  node,
  countLabel,
  enterLabel,
  namePlaceholder,
  selected,
  dim,
  dragging,
  resizing,
  dropTarget,
  editing,
  onEnter,
  onKeyDown,
  onContextMenu,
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
      data-color={node.group.color}
      style={canvasNodeStyle(node)}
      role="button"
      tabIndex={0}
      aria-label={`${node.name}, ${countLabel}`}
      title={node.name}
      onKeyDown={(event) => onKeyDown(event, node)}
      onContextMenu={(event) => onContextMenu(event, node)}
    >
      {editing ? (
        <CanvasNameEditor
          className="fungu-canvas-group-input"
          testId={`fungu-canvas-group-input-${node.group.id}`}
          initialValue={node.name}
          label={namePlaceholder}
          onCommit={(name) => onNameCommit(node, name)}
        />
      ) : (
        <>
          <span className="fungu-canvas-node-title">{node.name}</span>
          {node.totalTaskCount > 0 ? (
            <CanvasCountPill count={node.totalTaskCount} label={countLabel} />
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
