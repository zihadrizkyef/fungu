import {
  Fragment,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { LayoutGrid, Maximize2, Minus, Plus } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { formatWorktreeLabel } from "@/managed-worktrees/index.js";
import {
  canvasEdgePath,
  canvasNoteEdgePath,
  firstPromptLine,
  type CanvasDraftNode,
  type CanvasModel,
  type CanvasNode,
  type CanvasNoteNode,
  type CanvasProjectNode,
  type CanvasTaskNode,
} from "@/project-sidebar/canvas/canvas-model.js";
import {
  CanvasDraftNodeView,
  CanvasNoteNodeView,
  CanvasProjectNodeView,
  CanvasTaskNodeView,
} from "@/project-sidebar/canvas/canvas-nodes.js";
import type { ProjectTask } from "@/project-sidebar/contract.js";
import type { CanvasNote } from "@/project-sidebar/canvas/canvas-note-store.js";

export interface CanvasSceneProps {
  model: CanvasModel;
  camera: { x: number; y: number; k: number };
  panning: boolean;
  sceneMoving: boolean;
  rasterTick: number;
  markerId: string;
  laterTaskKeys?: ReadonlySet<string>;
  /** Fungu: project "Nanti" (docs/fungu/chat-nanti.md); seluruh klaster diredupkan. */
  laterProjectKeys?: ReadonlySet<string>;
  collapsed: ReadonlySet<string>;
  selectedKey: string | null;
  selectedProjectKey: string | null;
  draggingKey: string | null;
  resizingKey: string | null;
  menuTaskKey: string | null;
  menuDraftKey: string | null;
  /** Flow A: node draf yang kartu bacanya terbuka; node lain + garis lain diredupkan. */
  readingDraftKey: string | null;
  /** Fungu: id catatan yang sedang diedit inline (docs/fungu/catatan-kanvas.md). */
  editingNoteId: string | null;
  menuNoteKey: string | null;

  isTaskActive(task: ProjectTask): boolean;
  onNodeKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode): void;
  onOpenTaskMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasTaskNode): void;
  onOpenDraftMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasDraftNode): void;
  onOpenNoteMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasNoteNode): void;
  onNoteCommit(note: CanvasNote, text: string): void;
  onCreateChat?(node: CanvasProjectNode): void;
  onToggleCollapse(node: CanvasProjectNode): void;
}

/**
 * Fungu: edges + node project/chat/draf. Dipisah dari CanvasView supaya view tetap di bawah
 * batas file dan logika kamera/state tidak bercampur dengan markup besar.
 */
export function CanvasScene({
  model,
  camera,
  panning,
  sceneMoving,
  rasterTick,
  markerId,
  laterTaskKeys,
  laterProjectKeys,
  collapsed,
  selectedKey,
  selectedProjectKey,
  draggingKey,
  resizingKey,
  menuTaskKey,
  menuDraftKey,
  readingDraftKey,
  editingNoteId,
  menuNoteKey,

  isTaskActive,
  onNodeKeyDown,
  onOpenTaskMenu,
  onOpenDraftMenu,
  onOpenNoteMenu,
  onNoteCommit,
  onCreateChat,
  onToggleCollapse,
}: CanvasSceneProps) {
  const { intl } = useZCodeIntl();
  const untitledLabel = intl.formatMessage({ id: "taskList.untitled" });
  const notePlaceholder = intl.formatMessage({ id: "project.canvasNotePlaceholder" });
  const worktreeAriaLabel = intl.formatMessage({
    id: "taskList.managedWorktreeLabel",
  });
  const usedLabel = intl.formatMessage({ id: "promptDraft.usedBadge" });

  const renderTask = (node: CanvasTaskNode, projectKeyValue: string) => {
    const active = isTaskActive(node.task);
    const dim =
      Boolean(selectedProjectKey && selectedProjectKey !== projectKeyValue) ||
      readingDraftKey !== null;
    return (
      <CanvasTaskNodeView
        key={node.key}
        node={node}
        active={active}
        dim={dim}
        later={(laterTaskKeys?.has(node.key) ?? false) || (laterProjectKeys?.has(projectKeyValue) ?? false)}
        selected={menuTaskKey === node.key}
        dragging={draggingKey === node.key}
        resizing={resizingKey === node.key}
        title={node.task.title.trim() || untitledLabel}
        worktreeLabel={formatWorktreeLabel(intl, node.task.worktreeRoot)}
        worktreeAriaLabel={worktreeAriaLabel}
        onKeyDown={onNodeKeyDown}
        onContextMenu={onOpenTaskMenu}
      />
    );
  };

  const renderDraft = (node: CanvasDraftNode, projectKeyValue: string) => {
    // Draf sudah putus-putus; redup project Nanti memakai is-dim yang menang atas is-draft.
    // Saat kartu baca terbuka, hanya node yang dibaca yang tetap solid.
    const dim =
      Boolean(selectedProjectKey && selectedProjectKey !== projectKeyValue) ||
      (laterProjectKeys?.has(projectKeyValue) ?? false) ||
      (readingDraftKey !== null && readingDraftKey !== node.key);
    const usedCount = node.draft.useCount ?? 0;
    return (
      <CanvasDraftNodeView
        key={node.key}
        node={node}
        dim={dim}
        selected={menuDraftKey === node.key || readingDraftKey === node.key}
        dragging={draggingKey === node.key}
        resizing={resizingKey === node.key}
        title={firstPromptLine(node.draft.text) || untitledLabel}
        usedCount={usedCount}
        usedLabel={usedLabel}
        usedTitle={intl.formatMessage(
          { id: "promptDraft.usedTooltip" },
          { count: String(usedCount) },
        )}
        onKeyDown={onNodeKeyDown}
        onContextMenu={onOpenDraftMenu}
      />
    );
  };

  /**
   * Fungu: aturan redup catatan (docs/fungu/catatan-kanvas.md §Tampilan) — dipakai node dan garis
   * putus-putusnya. Catatan bebas (`projectNodeKey === null`) tidak pernah redup; catatan yang
   * menempel ikut redup saat project lain disorot atau project pemempelnya ditandai Nanti,
   * sama seperti chat/draf di klaster itu.
   */
  const isNoteDimmed = (projectNodeKey: string | null) =>
    projectNodeKey !== null &&
    ((selectedProjectKey !== null && selectedProjectKey !== projectNodeKey) ||
      (laterProjectKeys?.has(projectNodeKey) ?? false));

  const renderNote = (node: CanvasNoteNode) => {
    const dim = isNoteDimmed(node.projectNodeKey);
    return (
      <CanvasNoteNodeView
        key={node.key}
        node={node}
        dim={dim}
        selected={selectedKey === node.key || menuNoteKey === node.key}
        editing={editingNoteId === node.note.id}
        dragging={draggingKey === node.key}
        resizing={resizingKey === node.key}
        placeholder={notePlaceholder}
        onKeyDown={onNodeKeyDown}
        onContextMenu={onOpenNoteMenu}
        onCommit={onNoteCommit}
      />
    );
  };

  const renderProject = (node: CanvasProjectNode) => {    const name =
      node.kind === "unassigned"
        ? intl.formatMessage({ id: "project.canvasNoProject" })
        : node.name;
    return (
      <CanvasProjectNodeView
        node={node}
        name={name}
        countLabel={intl.formatMessage(
          {
            id:
              node.totalTaskCount === 1 ? "project.canvasChatCountOne" : "project.canvasChatCount",
          },
          { count: String(node.totalTaskCount) },
        )}
        newChatLabel={intl.formatMessage({ id: "project.canvasNewChat" })}
        toggleLabel={intl.formatMessage({
          id: collapsed.has(node.key) ? "project.canvasExpand" : "project.canvasCollapse",
        })}
        selected={selectedKey === node.key}
        dim={
          Boolean(selectedProjectKey && selectedProjectKey !== node.key) ||
          readingDraftKey !== null
        }
        later={laterProjectKeys?.has(node.key) ?? false}
        dragging={draggingKey === node.key}
        resizing={resizingKey === node.key}
        collapsed={collapsed.has(node.key)}
        onKeyDown={onNodeKeyDown}
        {...(onCreateChat ? { onCreateChat } : {})}
        onToggleCollapse={onToggleCollapse}
      />
    );
  };

  return (
    <div
      className={cn(
        "fungu-canvas-scene",
        (panning || sceneMoving) && "is-moving",
        rasterTick === 0 ? "is-reraster-a" : "is-reraster-b",
      )}
      style={
        {
          transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.k})`,
          "--fungu-canvas-k": camera.k,
        } as React.CSSProperties
      }
    >
      <svg className="fungu-canvas-edges" aria-hidden="true">
        <defs>
          <marker
            id={markerId}
            viewBox="0 0 10 10"
            refX="8.4"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
            markerUnits="userSpaceOnUse"
          >
            <path d="M0,0.6 L9,5 L0,9.4 Z" fill="var(--fungu-canvas-edge-arrow)" />
          </marker>
        </defs>
        {model.projects.map((project) => {
          const dim =
            Boolean(selectedProjectKey && selectedProjectKey !== project.key) ||
            readingDraftKey !== null;
          const projectLater = laterProjectKeys?.has(project.key) ?? false;
          return (
            <Fragment key={`edges-${project.key}`}>
              {project.tasks.map((task) => (
                <path
                  key={`edge-${task.key}`}
                  className={cn(
                    "fungu-canvas-edge",
                    (projectLater || laterTaskKeys?.has(task.key)) && "is-later",
                    dim && "is-dim",
                  )}
                  d={canvasEdgePath(project, task)}
                  markerEnd={`url(#${markerId})`}
                />
              ))}
              {project.drafts.map((draft) => (
                <path
                  key={`edge-${draft.key}`}
                  className={cn(
                    "fungu-canvas-edge is-draft",
                    projectLater && "is-later",
                    // Garis ke draf yang dibaca tetap terang (mockup flow A).
                    dim && readingDraftKey !== draft.key && "is-dim",
                  )}
                  d={canvasEdgePath(project, draft)}
                  markerEnd={`url(#${markerId})`}
                />
              ))}
            </Fragment>
          );
        })}
        {/* Fungu: garis project → catatan putus-putus tipis tanpa panah (docs/fungu/catatan-kanvas.md). */}
        {model.notes.map((note) => {
          const project = note.projectNodeKey
            ? (model.nodeByKey.get(note.projectNodeKey) ?? null)
            : null;
          if (!project || project.kind !== "project") return null;
          // Garis ikut redup bersama nodenya (mode sorot maupun tanda Nanti project).
          const dim = isNoteDimmed(project.key);
          return (
            <path
              key={`edge-${note.key}`}
              className={cn("fungu-canvas-edge is-note", dim && "is-dim")}
              d={canvasNoteEdgePath(project, note)}
            />
          );
        })}
      </svg>

      {model.projects.map((project) => (
        <Fragment key={project.key}>
          {renderProject(project)}
          {project.tasks.map((task) => renderTask(task, project.key))}
          {project.drafts.map((draft) => renderDraft(draft, project.key))}
        </Fragment>
      ))}
      {model.notes.map(renderNote)}
    </div>
  );
}

export function CanvasToolbar({
  zoomPercent,
  onZoomOut,
  onZoomIn,
  onFit,
  onTidy,
}: {
  zoomPercent: number;
  onZoomOut(): void;
  onZoomIn(): void;
  onFit(): void;
  onTidy(): void;
}) {
  const { intl } = useZCodeIntl();
  const label = (id: string) => intl.formatMessage({ id });
  return (
    <div className="fungu-canvas-toolbar" data-testid="fungu-canvas-toolbar">
      <button
        type="button"
        aria-label={label("project.canvasZoomOut")}
        title={label("project.canvasZoomOut")}
        data-testid="fungu-canvas-zoom-out"
        onClick={onZoomOut}
      >
        <Minus className="size-3.5" />
      </button>
      <span className="fungu-canvas-zoom">{zoomPercent}%</span>
      <button
        type="button"
        aria-label={label("project.canvasZoomIn")}
        title={label("project.canvasZoomIn")}
        data-testid="fungu-canvas-zoom-in"
        onClick={onZoomIn}
      >
        <Plus className="size-3.5" />
      </button>
      <button
        type="button"
        aria-label={label("project.canvasFit")}
        title={label("project.canvasFit")}
        data-testid="fungu-canvas-fit"
        onClick={onFit}
      >
        <Maximize2 className="size-3.5" />
      </button>
      <span className="fungu-canvas-toolbar-separator" aria-hidden="true" />
      <button
        type="button"
        aria-label={label("project.canvasTidy")}
        title={label("project.canvasTidy")}
        data-testid="fungu-canvas-tidy"
        onClick={onTidy}
      >
        <LayoutGrid className="size-3.5" />
      </button>
    </div>
  );
}
