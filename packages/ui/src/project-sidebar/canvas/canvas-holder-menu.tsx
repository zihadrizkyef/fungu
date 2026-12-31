/**
 * Fungu: isi menu klik kanan node project dan latar kanvas (docs/fungu/kanvas-nyaman.md Tahap 2).
 * Menu kelompok di `canvas-tree-menu.tsx` memakai blok buat yang sama supaya susunannya konsisten.
 */
import {
  Clock,
  EyeOff,
  FolderPlus,
  History,
  LayoutGrid,
  Maximize2,
  MessageSquarePlus,
  StickyNote,
} from "lucide-react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { VirtualProject } from "@/project-sidebar/contract.js";
import type { CanvasPoint, CanvasProjectNode } from "@/project-sidebar/canvas/canvas-model.js";
import { CanvasDeleteProjectMenuItem } from "@/project-sidebar/canvas/canvas-project-delete-item.js";
import {
  CanvasCreateMenuItems,
  CanvasEnterMenuItem,
  CanvasMenuItem,
  CanvasMoveMenuItem,
  type CanvasTreeMenuActions,
} from "@/project-sidebar/canvas/canvas-tree-menu.js";

export function CanvasProjectMenuItems({
  node,
  project,
  isBranch,
  later,
  actions,
  closeMenu,
  onMove,
  onToggleLater,
  onOpenFocus,
  onUnfocus,
  onDeleteProject,
}: {
  node: CanvasProjectNode;
  project: VirtualProject;
  isBranch: boolean;
  later: boolean;
  actions: CanvasTreeMenuActions;
  closeMenu(): void;
  onMove(): void;
  /** Tanpa ini item Tandai nanti disembunyikan. */
  onToggleLater?: (() => void) | undefined;
  onOpenFocus?: ((project: VirtualProject) => void) | undefined;
  onUnfocus(): void;
  onDeleteProject?: ((project: VirtualProject) => void) | undefined;
}) {
  const { intl } = useZCodeIntl();
  return (
    <>
      <CanvasCreateMenuItems node={node} actions={actions} closeMenu={closeMenu} />
      <hr />
      <CanvasEnterMenuItem
        node={node}
        isBranch={isBranch}
        actions={actions}
        closeMenu={closeMenu}
      />
      <CanvasMoveMenuItem onSelect={onMove} />
      <hr />
      {onToggleLater ? (
        <CanvasMenuItem
          icon={<Clock className="size-3.5" aria-hidden="true" />}
          label={intl.formatMessage({
            id: later ? "project.canvasResumeFocus" : "project.canvasMarkLater",
          })}
          testId="fungu-canvas-menu-later-project"
          onSelect={() => {
            closeMenu();
            onToggleLater();
          }}
        />
      ) : null}
      {onOpenFocus ? (
        <CanvasMenuItem
          icon={<History className="size-3.5" aria-hidden="true" />}
          label={intl.formatMessage({ id: "project.focusDialogTitle" })}
          testId="fungu-canvas-menu-history-project"
          onSelect={() => {
            closeMenu();
            onOpenFocus(project);
          }}
        />
      ) : null}
      <CanvasMenuItem
        icon={<EyeOff className="size-3.5" aria-hidden="true" />}
        label={intl.formatMessage({ id: "project.unfocus" })}
        testId="fungu-canvas-menu-unfocus-project"
        onSelect={onUnfocus}
      />
      {onDeleteProject ? (
        <>
          <hr />
          <CanvasDeleteProjectMenuItem
            project={project}
            onDismiss={closeMenu}
            onDelete={onDeleteProject}
          />
        </>
      ) : null}
    </>
  );
}

export function CanvasBackgroundMenuItems({
  world,
  closeMenu,
  onCreateNote,
  onCreateChat,
  onCreateGroup,
  onOpenFocus,
  onTidy,
  onFit,
}: {
  /** Titik klik dalam koordinat scene. */
  world: CanvasPoint;
  closeMenu(): void;
  onCreateNote?: ((world: CanvasPoint) => void) | undefined;
  onCreateChat?: (() => void) | undefined;
  onCreateGroup(world: CanvasPoint): void;
  onOpenFocus?: (() => void) | undefined;
  onTidy(): void;
  onFit(): void;
}) {
  const { intl } = useZCodeIntl();
  const text = (id: string) => intl.formatMessage({ id });
  const run = (action: () => void) => () => {
    closeMenu();
    action();
  };
  return (
    <>
      {onCreateNote ? (
        <CanvasMenuItem
          icon={<StickyNote className="size-3.5" aria-hidden="true" />}
          label={text("project.canvasNewNoteHere")}
          testId="fungu-canvas-menu-new-note"
          onSelect={run(() => onCreateNote(world))}
        />
      ) : null}
      {onCreateChat ? (
        <CanvasMenuItem
          icon={<MessageSquarePlus className="size-3.5" aria-hidden="true" />}
          label={text("project.canvasNewChatHere")}
          testId="fungu-canvas-menu-new-chat-here"
          onSelect={run(onCreateChat)}
        />
      ) : null}
      <CanvasMenuItem
        icon={<FolderPlus className="size-3.5" aria-hidden="true" />}
        label={text("project.canvasNewGroupHere")}
        testId="fungu-canvas-menu-new-group"
        onSelect={run(() => onCreateGroup(world))}
      />
      <hr />
      <CanvasMenuItem
        icon={<History className="size-3.5" aria-hidden="true" />}
        label={`${text("project.focusDialogTitle")}...`}
        testId="fungu-canvas-menu-focus"
        onSelect={run(() => onOpenFocus?.())}
      />
      <CanvasMenuItem
        icon={<LayoutGrid className="size-3.5" aria-hidden="true" />}
        label={text("project.canvasTidy")}
        testId="fungu-canvas-menu-tidy"
        onSelect={run(onTidy)}
      />
      <CanvasMenuItem
        icon={<Maximize2 className="size-3.5" aria-hidden="true" />}
        label={text("project.canvasFit")}
        testId="fungu-canvas-menu-fit"
        onSelect={run(onFit)}
      />
    </>
  );
}
