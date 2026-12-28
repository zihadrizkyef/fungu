import {
  Fragment,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { Check, Maximize2, Minus, Plus } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { formatWorktreeLabel } from "@/managed-worktrees/index.js";
import {
  canvasEdgePath,
  canvasNoteEdgePath,
  firstPromptLine,
  type CanvasDraftNode,
  type CanvasGroupNode,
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
import { CanvasGroupNodeView } from "@/project-sidebar/canvas/canvas-group-node.js";
import { canvasNodeLabel } from "@/project-sidebar/canvas/canvas-grouping.js";
import { canvasPath } from "@/project-sidebar/canvas/canvas-tree.js";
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
  draggingKey: string | null;
  resizingKey: string | null;
  menuTaskKey: string | null;
  menuDraftKey: string | null;
  /** Flow A: node draf yang kartu bacanya terbuka; node lain + garis lain diredupkan. */
  readingDraftKey: string | null;
  /** Fungu: id catatan yang sedang diedit inline (docs/fungu/catatan-kanvas.md). */
  editingNoteId: string | null;
  menuNoteKey: string | null;
  /** Fungu: kelompok yang namanya sedang diedit (docs/fungu/pohon-kanvas.md). */
  editingGroupId: string | null;
  /** Fungu: kotak ganti nama untuk node chat yang sedang diedit; selain itu null. */
  renderTitleEditor(node: CanvasTaskNode): ReactNode;
  /** Fungu: node yang dicentang, atau sedang tertangkap kotak. */
  picked: ReadonlySet<string>;
  onTogglePick(key: string): void;
  /** Fungu: node di bawah seretan; melepas = pindah induk atau jadi satu kelompok. */
  dropTargetKey: string | null;

  isTaskActive(task: ProjectTask): boolean;
  onNodeKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode): void;
  onOpenTaskMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasTaskNode): void;
  onOpenDraftMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasDraftNode): void;
  onOpenNoteMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasNoteNode): void;
  onNoteCommit(note: CanvasNote, text: string): void;
  onCreateChat?(node: CanvasProjectNode): void;
  onToggleCollapse(key: string): void;
  onEnterBranch(key: string): void;
  onOpenGroupMenu(event: ReactMouseEvent<HTMLDivElement>, node: CanvasNode): void;
  onGroupNameCommit(node: CanvasGroupNode, name: string | null): void;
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
  draggingKey,
  resizingKey,
  menuTaskKey,
  menuDraftKey,
  readingDraftKey,
  editingNoteId,
  menuNoteKey,
  editingGroupId,
  renderTitleEditor,
  picked,
  onTogglePick,
  dropTargetKey,

  isTaskActive,
  onNodeKeyDown,
  onOpenTaskMenu,
  onOpenDraftMenu,
  onOpenNoteMenu,
  onNoteCommit,
  onCreateChat,
  onToggleCollapse,
  onEnterBranch,
  onOpenGroupMenu,
  onGroupNameCommit,
}: CanvasSceneProps) {
  const { intl } = useZCodeIntl();
  const untitledLabel = intl.formatMessage({ id: "project.canvasUntitled" });
  const notePlaceholder = intl.formatMessage({ id: "project.canvasNotePlaceholder" });
  const worktreeAriaLabel = intl.formatMessage({ id: "project.canvasWorktreeChat" });

  /*
   * Fungu: Nanti mengikuti pohon (docs/fungu/pohon-kanvas.md): project Nanti meredupkan seluruh
   * turunannya. Menyorot node tidak meredupkan apa pun.
   */
  const paths = new Map(model.nodes.map((node) => [node.key, canvasPath(model.tree, node.key)]));
  const isUnderLater = (key: string) =>
    paths.get(key)?.some((ancestor) => laterProjectKeys?.has(ancestor)) ?? false;
  const countLabelOf = (count: number) =>
    intl.formatMessage(
      { id: count === 1 ? "project.canvasChatCountOne" : "project.canvasChatCount" },
      { count: String(count) },
    );
  // Tanpa chat (hanya project kosong atau catatan), "buka chat" menyesatkan.
  const toggleLabelOf = ({ key, totalTaskCount }: CanvasGroupNode | CanvasProjectNode) => {
    const verb = collapsed.has(key) ? "canvasExpand" : "canvasCollapse";
    return intl.formatMessage({ id: `project.${verb}${totalTaskCount > 0 ? "" : "Contents"}` });
  };
  const enterLabel = intl.formatMessage({ id: "project.canvasEnterBranch" });

  const renderTask = (node: CanvasTaskNode) => {
    const active = isTaskActive(node.task);
    const dim = readingDraftKey !== null;
    return (
      <CanvasTaskNodeView
        key={node.key}
        node={node}
        active={active}
        dim={dim}
        later={(laterTaskKeys?.has(node.key) ?? false) || isUnderLater(node.key)}
        selected={menuTaskKey === node.key || picked.has(node.key)}
        dragging={draggingKey === node.key}
        resizing={resizingKey === node.key}
        title={node.task.title.trim() || untitledLabel}
        worktreeLabel={formatWorktreeLabel(intl, node.task.worktreeRoot)}
        worktreeAriaLabel={worktreeAriaLabel}
        editor={renderTitleEditor(node)}
        onKeyDown={onNodeKeyDown}
        onContextMenu={onOpenTaskMenu}
      />
    );
  };

  const renderDraft = (node: CanvasDraftNode) => {
    // Draf sudah putus-putus; redup project Nanti memakai is-dim yang menang atas is-draft.
    // Saat kartu baca terbuka, hanya node yang dibaca yang tetap solid.
    const dim =
      isUnderLater(node.key) || (readingDraftKey !== null && readingDraftKey !== node.key);
    return (
      <CanvasDraftNodeView
        key={node.key}
        node={node}
        dim={dim}
        selected={menuDraftKey === node.key || readingDraftKey === node.key || picked.has(node.key)}
        dragging={draggingKey === node.key}
        resizing={resizingKey === node.key}
        title={firstPromptLine(node.draft.text) || untitledLabel}
        onKeyDown={onNodeKeyDown}
        onContextMenu={onOpenDraftMenu}
      />
    );
  };

  const renderNote = (node: CanvasNoteNode) => {
    // Catatan hanya redup bila berada di bawah project Nanti (docs/fungu/catatan-kanvas.md).
    const dim = isUnderLater(node.key);
    return (
      <CanvasNoteNodeView
        key={node.key}
        node={node}
        dim={dim}
        selected={selectedKey === node.key || menuNoteKey === node.key || picked.has(node.key)}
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

  const renderProject = (node: CanvasProjectNode) => {
    const name =
      node.kind === "unassigned"
        ? intl.formatMessage({ id: "project.canvasNoProject" })
        : node.name;
    return (
      <CanvasProjectNodeView
        key={node.key}
        node={node}
        name={name}
        countLabel={countLabelOf(node.totalTaskCount)}
        newChatLabel={intl.formatMessage({ id: "project.canvasNewChat" })}
        toggleLabel={toggleLabelOf(node)}
        enterLabel={enterLabel}
        selected={selectedKey === node.key || picked.has(node.key)}
        dim={readingDraftKey !== null}
        later={isUnderLater(node.key)}
        dragging={draggingKey === node.key}
        resizing={resizingKey === node.key}
        dropTarget={dropTargetKey === node.key}
        collapsed={collapsed.has(node.key)}
        {...(node.kind === "project" && !node.compact && model.branch !== node.key
          ? { onEnter: onEnterBranch }
          : {})}
        onKeyDown={onNodeKeyDown}
        {...(onCreateChat ? { onCreateChat } : {})}
        onToggleCollapse={onToggleCollapse}
      />
    );
  };

  const renderGroup = (node: CanvasGroupNode) => (
    <CanvasGroupNodeView
      key={node.key}
      node={node}
      countLabel={countLabelOf(node.totalTaskCount)}
      toggleLabel={toggleLabelOf(node)}
      enterLabel={enterLabel}
      namePlaceholder={intl.formatMessage({ id: "project.canvasGroupPlaceholder" })}
      selected={selectedKey === node.key || picked.has(node.key)}
      dim={readingDraftKey !== null}
      dragging={draggingKey === node.key}
      resizing={resizingKey === node.key}
      dropTarget={dropTargetKey === node.key}
      collapsed={collapsed.has(node.key)}
      editing={editingGroupId === node.group.id}
      {...(model.branch !== node.key ? { onEnter: onEnterBranch } : {})}
      onKeyDown={onNodeKeyDown}
      onContextMenu={onOpenGroupMenu}
      onToggleCollapse={onToggleCollapse}
      onNameCommit={onGroupNameCommit}
    />
  );

  const renderNode = (node: CanvasNode) => {
    switch (node.kind) {
      case "group":
        return renderGroup(node);
      case "task":
        return renderTask(node);
      case "draft":
        return renderDraft(node);
      case "note":
        return renderNote(node);
      default:
        return renderProject(node);
    }
  };

  const dropTarget = dropTargetKey === null ? undefined : model.nodeByKey.get(dropTargetKey);
  const pickLabel = intl.formatMessage({ id: "project.canvasPick" });
  const nodeLabels = {
    untitled: untitledLabel,
    noProject: intl.formatMessage({ id: "project.canvasNoProject" }),
  };
  // Centang diletakkan sesudah node-nya: muncul lewat `:hover +`, tanpa mengubah tiap jenis node.
  const renderPick = (node: CanvasNode) =>
    node.key === model.branch ? null : (
      <button
        type="button"
        className="fungu-canvas-pick"
        data-testid={`fungu-canvas-pick-${node.key}`}
        // Chip sempit: centang digeser ke sudutnya supaya tidak menutupi awal nama.
        style={{
          transform: `translate(${node.x + (node.kind === "project" && node.compact ? -6 : 10)}px, ${node.y}px) translateY(-65%)`,
        }}
        aria-pressed={picked.has(node.key)}
        aria-label={`${pickLabel} · ${canvasNodeLabel(node, nodeLabels)}`}
        title={pickLabel}
        onClick={() => onTogglePick(node.key)}
      >
        <Check aria-hidden="true" />
      </button>
    );

  const renderEdge = (node: CanvasNode) => {
    const parentKey = model.tree.parentOf.get(node.key);
    const parent = parentKey ? model.nodeByKey.get(parentKey) : undefined;
    // Chip sudah berada di bawah kelompoknya; tidak diberi garis.
    if (!parent || (node.kind === "project" && node.compact)) return null;
    if (node.kind === "note") {
      // Garis putus-putus tipis tanpa panah (docs/fungu/catatan-kanvas.md §Tampilan).
      return (
        <path
          key={`edge-${node.key}`}
          data-canvas-edge-key={node.key}
          className={cn("fungu-canvas-edge is-note", isUnderLater(node.key) && "is-dim")}
          d={canvasNoteEdgePath(parent, node)}
        />
      );
    }
    const later = isUnderLater(node.key) || (node.kind === "task" && laterTaskKeys?.has(node.key));
    // Garis ke draf yang dibaca tetap terang (mockup flow A).
    const dim = readingDraftKey !== null && readingDraftKey !== node.key;
    // Garis ke chat/draf yang dipilih menyala; chat yang terbuka punya tali ke kartunya sendiri
    // (docs/fungu/gaya-racikan.md).
    const focus =
      node.kind === "task"
        ? menuTaskKey === node.key
        : node.kind === "draft" && (menuDraftKey === node.key || readingDraftKey === node.key);
    return (
      <path
        key={`edge-${node.key}`}
        data-canvas-edge-key={node.key}
        className={cn(
          "fungu-canvas-edge",
          node.kind === "draft" && "is-draft",
          later && "is-later",
          dim && "is-dim",
          focus && "is-focus",
        )}
        style={
          { "--fungu-project-hue": "hue" in node ? node.hue : undefined } as React.CSSProperties
        }
        d={canvasEdgePath(parent, node)}
        markerEnd={`url(#${markerId})`}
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
        {model.nodes.map(renderEdge)}
        {/* Kosong milik React; diisi canvas-motion.ts dengan garis yang sedang memudar. */}
        <g className="fungu-canvas-edges-leaving" />
      </svg>

      {model.nodes.map((node) => (
        <Fragment key={node.key}>
          {renderNode(node)}
          {renderPick(node)}
        </Fragment>
      ))}
      {dropTarget && dropTarget.kind !== "group" && dropTarget.kind !== "project" ? (
        <div
          className="fungu-canvas-join-outline"
          style={{
            transform: `translate(${dropTarget.x}px, ${dropTarget.y}px)`,
            width: dropTarget.width,
            height: dropTarget.height,
          }}
        />
      ) : null}
      {/* Kosong milik React; diisi canvas-motion.ts dengan node yang sedang memudar. */}
      <div className="fungu-canvas-leaving" />
    </div>
  );
}

export function CanvasToolbar({
  zoomPercent,
  onZoomOut,
  onZoomIn,
  onFit,
}: {
  zoomPercent: number;
  onZoomOut(): void;
  onZoomIn(): void;
  onFit(): void;
}) {
  const { intl } = useZCodeIntl();
  const label = (id: string) => intl.formatMessage({ id });
  return (
    <div
      className="fungu-canvas-toolbar"
      data-testid="fungu-canvas-toolbar"
      // Angka persen dan sela tombol bukan latar kanvas: jangan memulai geser atau melepas pilihan.
      onPointerDown={(event) => event.stopPropagation()}
    >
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
    </div>
  );
}
