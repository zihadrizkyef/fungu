import {
  useCallback,
  useEffect,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Archive, CircleCheck, MessageSquare } from "lucide-react";
import { toast } from "@/components/ui/toast.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { ProjectTask } from "@/project-sidebar/contract.js";
import { useProjectTaskActions } from "@/project-sidebar/useProjectTaskActions.js";
import type {
  CanvasNode,
  CanvasTaskNode,
} from "@/project-sidebar/canvas/canvas-model.js";

const MENU_WIDTH_PX = 196;
const MENU_HEIGHT_PX = 124;
const MENU_MARGIN_PX = 6;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export interface CanvasTaskMenuOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  nodeByKey: ReadonlyMap<string, CanvasNode>;
  /** Sorot node saat menu dibuka (sama seperti klik node). */
  onMenuOpen(node: CanvasTaskNode): void;
  /** Item "Buka chat" memakai jalur navigasi yang sama dengan klik node. */
  onOpenTask(node: CanvasTaskNode): void;
  /** Selesai = keluar dari daftar fokus (bukan arsip); Urungkan memfokuskan ulang. */
  onSetTaskFocused?: (task: ProjectTask, focused: boolean) => void;
  /** Arsip memakai hook aksi baris sidebar (mutasi + refresh); tanpa ini item arsip disembunyikan. */
  refreshTasks?: () => Promise<void>;
}

/** Item arsip butuh hook per-task, jadi dirender sebagai komponen di dalam menu. */
function CanvasArchiveMenuItem({
  task,
  refreshTasks,
  closeMenu,
}: {
  task: ProjectTask;
  refreshTasks: () => Promise<void>;
  closeMenu: () => void;
}) {
  const { intl } = useZCodeIntl();
  const { archive } = useProjectTaskActions(task, refreshTasks);
  return (
    <button
      type="button"
      role="menuitem"
      data-testid="fungu-canvas-menu-archive"
      onClick={() => {
        closeMenu();
        // archive() menangani error lewat toast dan membersihkan state chat aktif.
        void archive();
      }}
    >
      <Archive className="size-3.5" aria-hidden="true" />
      <span>{intl.formatMessage({ id: "project.canvasArchiveChat" })}</span>
    </button>
  );
}

/**
 * Fungu canvas node menu (docs/fungu/kanvas.md §Interaksi).
 *
 * Posisi menu disimpan relatif terhadap kanvas (bukan viewport) supaya ikut
 * benar saat panel di-resize; menu ditutup oleh pan/zoom, klik luar, atau Esc.
 */
export function useCanvasTaskMenu({
  containerRef,
  nodeByKey,
  onMenuOpen,
  onOpenTask,
  onSetTaskFocused,
  refreshTasks,
}: CanvasTaskMenuOptions) {
  const { intl } = useZCodeIntl();
  const [menu, setMenu] = useState<{ key: string; x: number; y: number } | null>(null);

  const closeMenu = useCallback(() => setMenu(null), []);

  useEffect(() => {
    if (menu && !nodeByKey.has(menu.key)) setMenu(null);
  }, [menu, nodeByKey]);

  useEffect(() => {
    if (!menu) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-canvas-menu], [data-canvas-menu-trigger]")) return;
      setMenu(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    // capture: menu harus tertutup sebelum drag/pan dimulai oleh klik yang sama.
    window.addEventListener("pointerdown", closeOnOutsidePointer, true);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", closeOnOutsidePointer, true);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [menu]);

  const openMenu = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>, node: CanvasTaskNode) => {
      event.stopPropagation();
      const canvas = containerRef.current;
      if (!canvas) return;
      const triggerRect = event.currentTarget.getBoundingClientRect();
      const canvasRect = canvas.getBoundingClientRect();
      const maxX = Math.max(
        MENU_MARGIN_PX,
        canvas.clientWidth - MENU_WIDTH_PX - MENU_MARGIN_PX,
      );
      const maxY = Math.max(
        MENU_MARGIN_PX,
        canvas.clientHeight - MENU_HEIGHT_PX - MENU_MARGIN_PX,
      );
      onMenuOpen(node);
      setMenu({
        key: node.key,
        x: clamp(
          triggerRect.right - canvasRect.left - MENU_WIDTH_PX,
          MENU_MARGIN_PX,
          maxX,
        ),
        y: clamp(triggerRect.bottom - canvasRect.top + 4, MENU_MARGIN_PX, maxY),
      });
    },
    [containerRef, onMenuOpen],
  );

  const markTaskDone = useCallback(
    (task: ProjectTask) => {
      setMenu(null);
      if (!onSetTaskFocused) return;
      const title = task.title.trim() || intl.formatMessage({ id: "taskList.untitled" });
      onSetTaskFocused(task, false);
      // docs/fungu/kanvas.md: chat yang sedang dibuka ikut hilang karena
      // useTaskFocus menekan chat aktif yang baru diselesaikan.
      // variant "success" wajib: toast default upstream hanya merender teks,
      // tombol aksi (Urungkan) baru muncul di layout notice.
      toast(intl.formatMessage({ id: "project.canvasMarkDoneToast" }, { title }), {
        variant: "success",
        actionLabel: intl.formatMessage({ id: "project.canvasUndo" }),
        onAction: () => onSetTaskFocused(task, true),
        durationMs: 7000,
        dedupeKey: `fungu-canvas-done:${task.workspaceIdentity?.trim() || task.workspacePath}:${task.taskId}`,
      });
    },
    [intl, onSetTaskFocused],
  );

  const menuNode = menu ? (nodeByKey.get(menu.key) ?? null) : null;

  let menuElement: ReactNode = null;
  if (menu && menuNode?.kind === "task") {
    const openNode = menuNode;
    const menuTask = openNode.task;
    menuElement = (
      <div
        className="fungu-canvas-menu"
        data-canvas-menu=""
        data-testid="fungu-canvas-menu"
        role="menu"
        aria-label={intl.formatMessage({ id: "project.canvasNodeMenu" })}
        style={{ left: menu.x, top: menu.y }}
      >
        <button
          type="button"
          role="menuitem"
          data-testid="fungu-canvas-menu-open"
          onClick={() => {
            onOpenTask(openNode);
            closeMenu();
          }}
        >
          <MessageSquare className="size-3.5" aria-hidden="true" />
          <span>{intl.formatMessage({ id: "project.canvasOpenChat" })}</span>
        </button>
        <button
          type="button"
          role="menuitem"
          className="is-primary"
          data-testid="fungu-canvas-menu-done"
          onClick={() => markTaskDone(menuTask)}
        >
          <CircleCheck className="size-3.5" aria-hidden="true" />
          <span>{intl.formatMessage({ id: "project.canvasMarkDone" })}</span>
        </button>
        {refreshTasks ? (
          <CanvasArchiveMenuItem
            task={menuTask}
            refreshTasks={refreshTasks}
            closeMenu={closeMenu}
          />
        ) : null}
      </div>
    );
  }

  return {
    menu,
    openMenu,
    closeMenu,
    isOpenFor: (key: string) => menu?.key === key,
    menuElement,
  };
}
