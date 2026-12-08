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
  firstPromptLine,
  type CanvasDraftNode,
  type CanvasModel,
  type CanvasNode,
  type CanvasProjectNode,
  type CanvasTaskNode,
} from "@/project-sidebar/canvas/canvas-model.js";
import {
  CanvasDraftNodeView,
  CanvasMoreNodeView,
  CanvasProjectNodeView,
  CanvasTaskNodeView,
} from "@/project-sidebar/canvas/canvas-nodes.js";
import type { ProjectTask, VirtualProject } from "@/project-sidebar/contract.js";
import { CANVAS_PEEK_PAGE } from "@/project-sidebar/canvas/canvas-peek.js";

export interface CanvasSceneProps {
  model: CanvasModel;
  camera: { x: number; y: number; k: number };
  panning: boolean;
  sceneMoving: boolean;
  rasterTick: number;
  markerId: string;
  peek: boolean;
  laterTaskKeys?: ReadonlySet<string>;
  /** Fungu: project "Nanti" (docs/fungu/chat-nanti.md); seluruh klaster diredupkan. */
  laterProjectKeys?: ReadonlySet<string>;
  focusedTaskKeySet: ReadonlySet<string>;
  focusedProjectKeySet: ReadonlySet<string>;
  collapsed: ReadonlySet<string>;
  selectedKey: string | null;
  selectedProjectKey: string | null;
  draggingKey: string | null;
  resizingKey: string | null;
  menuTaskKey: string | null;
  menuDraftKey: string | null;
  isTaskActive(task: ProjectTask): boolean;
  onNodeKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode): void;
  onOpenTaskMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasTaskNode): void;
  onOpenDraftMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasDraftNode): void;
  onCreateChat?(node: CanvasProjectNode): void;
  onToggleCollapse(node: CanvasProjectNode): void;
  onFocusTask(task: ProjectTask): void;
  onFocusProject(project: VirtualProject): void;
  onLoadMore(groupKey: string): void;
}

/**
 * Fungu: edges + node project/chat/draf + baris Muat lagi. Dipisah dari CanvasView supaya
 * view tetap di bawah batas file dan logika kamera/state tidak bercampur dengan markup besar.
 */
export function CanvasScene({
  model,
  camera,
  panning,
  sceneMoving,
  rasterTick,
  markerId,
  peek,
  laterTaskKeys,
  laterProjectKeys,
  focusedTaskKeySet,
  focusedProjectKeySet,
  collapsed,
  selectedKey,
  selectedProjectKey,
  draggingKey,
  resizingKey,
  menuTaskKey,
  menuDraftKey,
  isTaskActive,
  onNodeKeyDown,
  onOpenTaskMenu,
  onOpenDraftMenu,
  onCreateChat,
  onToggleCollapse,
  onFocusTask,
  onFocusProject,
  onLoadMore,
}: CanvasSceneProps) {
  const { intl } = useZCodeIntl();
  const untitledLabel = intl.formatMessage({ id: "taskList.untitled" });
  const focusTaskLabel = intl.formatMessage({ id: "taskList.focusTask" });
  const focusProjectLabel = intl.formatMessage({
    id: "project.canvasFocusProject",
  });
  const worktreeAriaLabel = intl.formatMessage({
    id: "taskList.managedWorktreeLabel",
  });
  const loadMoreLabel = (hidden: number) =>
    intl.formatMessage(
      { id: "project.canvasLoadMore" },
      { count: Math.min(CANVAS_PEEK_PAGE, hidden), rest: hidden },
    );

  const renderTask = (node: CanvasTaskNode, projectKeyValue: string) => {
    const active = isTaskActive(node.task);
    const dim = Boolean(selectedProjectKey && selectedProjectKey !== projectKeyValue);
    // Mode Lihat semua: chat yang belum masuk daftar fokus digambar redup + tombol Fokuskan.
    const ghost = peek && !focusedTaskKeySet.has(node.key);
    return (
      <CanvasTaskNodeView
        key={node.key}
        node={node}
        active={active}
        dim={dim}
        later={(laterTaskKeys?.has(node.key) ?? false) || (laterProjectKeys?.has(projectKeyValue) ?? false)}
        ghost={ghost}
        selected={menuTaskKey === node.key}
        dragging={draggingKey === node.key}
        resizing={resizingKey === node.key}
        title={node.task.title.trim() || untitledLabel}
        worktreeLabel={formatWorktreeLabel(intl, node.task.worktreeRoot)}
        worktreeAriaLabel={worktreeAriaLabel}
        {...(ghost
          ? {
              onFocus: () => onFocusTask(node.task),
              focusLabel: focusTaskLabel,
            }
          : {})}
        onKeyDown={onNodeKeyDown}
        onContextMenu={onOpenTaskMenu}
      />
    );
  };

  const renderDraft = (node: CanvasDraftNode, projectKeyValue: string) => {
    // Draf sudah putus-putus; redup project Nanti memakai is-dim yang menang atas is-draft.
    const dim =
      Boolean(selectedProjectKey && selectedProjectKey !== projectKeyValue) ||
      (laterProjectKeys?.has(projectKeyValue) ?? false);
    return (
      <CanvasDraftNodeView
        key={node.key}
        node={node}
        dim={dim}
        selected={menuDraftKey === node.key}
        dragging={draggingKey === node.key}
        resizing={resizingKey === node.key}
        title={firstPromptLine(node.draft.text) || untitledLabel}
        onKeyDown={onNodeKeyDown}
        onContextMenu={onOpenDraftMenu}
      />
    );
  };

  const renderProject = (node: CanvasProjectNode) => {
    const name =
      node.kind === "unassigned"
        ? intl.formatMessage({ id: "project.canvasNoProject" })
        : node.name;
    const ghost = peek && (node.kind === "unassigned" ? true : !focusedProjectKeySet.has(node.key));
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
        {...(peek ? { countText: `${node.tasks.length} / ${node.totalTaskCount}` } : {})}
        newChatLabel={intl.formatMessage({ id: "project.canvasNewChat" })}
        toggleLabel={intl.formatMessage({
          id: collapsed.has(node.key) ? "project.canvasExpand" : "project.canvasCollapse",
        })}
        ghost={ghost}
        selected={selectedKey === node.key}
        dim={Boolean(selectedProjectKey && selectedProjectKey !== node.key)}
        later={laterProjectKeys?.has(node.key) ?? false}
        dragging={draggingKey === node.key}
        resizing={resizingKey === node.key}
        collapsed={collapsed.has(node.key)}
        onKeyDown={onNodeKeyDown}
        {...(ghost && node.project
          ? {
              onFocus: () => onFocusProject(node.project!),
              focusLabel: focusProjectLabel,
            }
          : {})}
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
          const dim = Boolean(selectedProjectKey && selectedProjectKey !== project.key);
          const projectLater = laterProjectKeys?.has(project.key) ?? false;
          const ghostProject =
            peek && project.kind !== "unassigned" && !focusedProjectKeySet.has(project.key);
          return (
            <Fragment key={`edges-${project.key}`}>
              {project.tasks.map((task) => (
                <path
                  key={`edge-${task.key}`}
                  className={cn(
                    "fungu-canvas-edge",
                    (projectLater || laterTaskKeys?.has(task.key)) && "is-later",
                    (dim || (ghostProject && !focusedTaskKeySet.has(task.key))) && "is-dim",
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
                    (dim || ghostProject) && "is-dim",
                  )}
                  d={canvasEdgePath(project, draft)}
                  markerEnd={`url(#${markerId})`}
                />
              ))}
            </Fragment>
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

      {model.more.map((node) => (
        <CanvasMoreNodeView
          key={node.key}
          node={node}
          label={loadMoreLabel(node.hiddenCount)}
          onClick={() => onLoadMore(node.groupKey)}
        />
      ))}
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
