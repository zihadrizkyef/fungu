import {
  useCallback,
  useEffect,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { BookOpen, CircleCheck, Clock, Pencil, Play, Trash2 } from "lucide-react";
import { toast } from "@/components/ui/toast.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { ProjectTask, VirtualProject } from "@/project-sidebar/contract.js";
import { taskFocusKey } from "@/project-sidebar/focus.js";
import { projectKey } from "@/project-sidebar/view.js";
import { CanvasColorMenuRow } from "@/project-sidebar/canvas/canvas-color-menu.js";
import { CanvasArchiveMenuItem } from "@/project-sidebar/canvas/canvas-task-menu-items.js";
import type { RecordCanvasUndo } from "@/project-sidebar/canvas/canvas-history.js";
import {
  CanvasBackgroundMenuItems,
  CanvasProjectMenuItems,
} from "@/project-sidebar/canvas/canvas-holder-menu.js";
import { useCanvasNoteStore, type CanvasNote } from "@/project-sidebar/canvas/canvas-note-store.js";
import {
  CanvasGroupMenuItems,
  CanvasMoveMenu,
  CanvasMoveMenuItem,
  type CanvasTreeMenuActions,
} from "@/project-sidebar/canvas/canvas-tree-menu.js";
import { useCanvasTreeStore } from "@/project-sidebar/canvas/canvas-tree-store.js";
import type { PromptDraft } from "@/store/promptDraftStore.js";
import type {
  CanvasDraftNode,
  CanvasModel,
  CanvasNode,
  CanvasNoteNode,
  CanvasPoint,
  CanvasProjectNode,
  CanvasTaskNode,
} from "@/project-sidebar/canvas/canvas-model.js";

const MENU_WIDTH_PX = 196;
/** Perkiraan tinggi menu untuk menjaganya tetap di dalam kanvas; 30 px per item + padding. */
const MENU_HEIGHT_PX = 186;
const PROJECT_MENU_HEIGHT_PX = 280;
const GROUP_MENU_HEIGHT_PX = 279;
const BACKGROUND_MENU_HEIGHT_PX = 200;
const DRAFT_MENU_HEIGHT_PX = 142;
const NOTE_MENU_HEIGHT_PX = 174;
/** Fungu: daftar Pindahkan ke… (docs/fungu/pohon-kanvas.md). */
const MOVE_MENU_HEIGHT_PX = 290;
const MENU_MARGIN_PX = 6;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Titik kanvas (koordinat scene, bukan layar) di bawah kursor saat menu dibuka. Dipakai node
 * catatan baru supaya lahir tepat di tempat klik kanan (docs/fungu/catatan-kanvas.md).
 * Event keyboard tidak punya koordinat: pakai sudut kanan-bawah elemen pemicu.
 */
function pointerCanvasPoint(
  canvas: HTMLElement,
  event: ReactMouseEvent<HTMLElement>,
  camera: { x: number; y: number; k: number },
): CanvasPoint {
  const rect = canvas.getBoundingClientRect();
  const hasPointerPosition = event.clientX !== 0 || event.clientY !== 0;
  const anchor = hasPointerPosition
    ? { x: event.clientX, y: event.clientY }
    : (() => {
        const targetRect = event.currentTarget.getBoundingClientRect();
        return { x: targetRect.right, y: targetRect.bottom };
      })();
  return {
    x: (anchor.x - rect.left - camera.x) / camera.k,
    y: (anchor.y - rect.top - camera.y) / camera.k,
  };
}

/**
 * Posisi menu di dalam kanvas (relatif ke kanvas, bukan viewport). Dibuka di titik kursor;
 * event keyboard (tombol Menu / Shift+F10) tidak punya koordinat, jadi pakai sudut kanan-bawah
 * elemen yang menerima event.
 */
function placeMenu(
  canvas: HTMLElement,
  event: ReactMouseEvent<HTMLElement>,
  heightPx: number,
): { x: number; y: number } {
  const canvasRect = canvas.getBoundingClientRect();
  const maxX = Math.max(MENU_MARGIN_PX, canvas.clientWidth - MENU_WIDTH_PX - MENU_MARGIN_PX);
  const maxY = Math.max(MENU_MARGIN_PX, canvas.clientHeight - heightPx - MENU_MARGIN_PX);
  const hasPointerPosition = event.clientX !== 0 || event.clientY !== 0;
  const anchor = hasPointerPosition
    ? { x: event.clientX, y: event.clientY }
    : (() => {
        const rect = event.currentTarget.getBoundingClientRect();
        return { x: rect.right, y: rect.bottom };
      })();
  return {
    x: clamp(anchor.x - canvasRect.left, MENU_MARGIN_PX, maxX),
    y: clamp(anchor.y - canvasRect.top, MENU_MARGIN_PX, maxY),
  };
}

/** State menu kanvas: satu menu terbuka sekaligus; kind menentukan isi menu. */
type CanvasMenuState =
  | { kind: "task"; key: string; x: number; y: number }
  | { kind: "project"; key: string; x: number; y: number; world: CanvasPoint }
  | { kind: "draft"; key: string; x: number; y: number }
  | { kind: "note"; key: string; x: number; y: number }
  | { kind: "group"; key: string; x: number; y: number }
  | { kind: "move"; key: string; x: number; y: number }
  | { kind: "background"; x: number; y: number; world: CanvasPoint };

export interface CanvasTaskMenuOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  nodeByKey: ReadonlyMap<string, CanvasNode>;
  /** Fungu: kamera kanvas untuk menerjemahkan titik klik menjadi koordinat catatan baru. */
  getCamera?: () => { x: number; y: number; k: number };
  /** Selesai = keluar dari daftar fokus (bukan arsip); Urungkan memfokuskan ulang. */
  onSetTaskFocused?: (task: ProjectTask, focused: boolean) => void;
  /** Fungu: kunci chat "Nanti" untuk memilih label item (Tandai nanti / Fokuskan lagi). */
  laterTaskKeys?: ReadonlySet<string>;
  /** Fungu: Tandai nanti / Fokuskan lagi; tanpa ini itemnya disembunyikan. */
  onSetTaskLater?: (task: ProjectTask, later: boolean) => void;
  /** Fungu: Ganti nama membuka kotak teks di node; tanpa ini itemnya disembunyikan. */
  onRenameTask?: ((key: string) => void) | undefined;
  /** Rename/arsip memakai hook aksi baris sidebar (mutasi + refresh); tanpa ini itemnya disembunyikan. */
  refreshTasks?: () => Promise<void>;
  /** Fungu: Unfocus project dari menu node project (keluar dari daftar fokus). */
  onSetProjectFocused?: (project: VirtualProject, focused: boolean) => void;
  /**
   * Fungu: Hapus project dari menu node project (docs/fungu/proyek-ganda.md). Jalurnya sama dengan
   * baris sidebar (`service.deleteProject` + refresh); menu hanya meminta konfirmasi lebih dulu.
   */
  onDeleteProject?: (project: VirtualProject) => void;
  /** Fungu: kunci project "Nanti" untuk memilih label item (Tandai nanti / Fokuskan lagi). */
  laterProjectKeys?: ReadonlySet<string>;
  /** Fungu: Tandai nanti / Fokuskan lagi untuk project; tanpa ini itemnya disembunyikan. */
  onSetProjectLater?: (project: VirtualProject, later: boolean) => void;
  /** Fungu: Focus dari menu latar kanvas; membuka dialog Fokus. */
  onOpenFocus?: (project?: VirtualProject) => void;
  /** Fungu: Rapikan dari menu latar; di dalam cabang hanya cabang itu yang dirapikan. */
  onTidy(): void;
  /** Fungu: Muat semua dari menu latar. */
  onFit(): void;
  /** Fungu: Chat baru di sini (menu latar), jalur yang sama dengan bar bawah. */
  onNewChat?: (() => void) | undefined;
  /** Fungu: Baca / Jalankan / Hapus draf dari menu draf; dipakai kanvas lewat callback. */
  onReadDraft?: (draft: PromptDraft) => void;
  onRunDraft?: (draft: PromptDraft) => void;
  onDeleteDraft?: (draft: PromptDraft) => void;
  /** Fungu: Catatan baru di menu latar, di titik kursor (docs/fungu/catatan-kanvas.md). */
  onCreateNote?: (world: CanvasPoint) => void;
  /** Fungu: Edit / Hapus di menu catatan. */
  onStartNoteEdit?: (note: CanvasNote) => void;
  onDeleteNote?: (note: CanvasNote) => void;
  /** Fungu: pohon kanvas (docs/fungu/pohon-kanvas.md §Interaksi). */
  model: CanvasModel;
  treeActions: CanvasTreeMenuActions;
  onMoveNode(key: string, target: string | null): void;
  onCreateGroup(world: CanvasPoint): void;
  /** Fungu: riwayat Urungkan kanvas (docs/fungu/kanvas-nyaman.md §Tahap 1). */
  record: RecordCanvasUndo;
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
  getCamera,
  onSetTaskFocused,
  laterTaskKeys,
  onSetTaskLater,
  onRenameTask,
  refreshTasks,
  onSetProjectFocused,
  onDeleteProject,
  laterProjectKeys,
  onSetProjectLater,
  onOpenFocus,
  onTidy,
  onFit,
  onNewChat,
  onReadDraft,
  onRunDraft,
  onDeleteDraft,
  onCreateNote,
  onStartNoteEdit,
  onDeleteNote,
  model,
  treeActions,
  onMoveNode,
  onCreateGroup,
  record,
}: CanvasTaskMenuOptions) {
  const { intl } = useZCodeIntl();
  const [menu, setMenu] = useState<CanvasMenuState | null>(null);

  const closeMenu = useCallback(() => setMenu(null), []);

  // Fungu: Pindahkan ke… mengganti isi menu di tempat yang sama, digeser bila tidak muat.
  const openMoveMenu = useCallback(() => {
    setMenu((current) => {
      if (!current || current.kind === "background") return current;
      const height = containerRef.current?.clientHeight ?? 0;
      const y = clamp(
        current.y,
        MENU_MARGIN_PX,
        Math.max(MENU_MARGIN_PX, height - MOVE_MENU_HEIGHT_PX - MENU_MARGIN_PX),
      );
      return { kind: "move", key: current.key, x: current.x, y };
    });
  }, [containerRef]);

  // Menu latar tidak terikat node, jadi hanya menu task/project yang ditutup saat node hilang.
  useEffect(() => {
    if (menu && menu.kind !== "background" && !nodeByKey.has(menu.key)) setMenu(null);
  }, [menu, nodeByKey]);

  useEffect(() => {
    if (!menu) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-canvas-menu]")) return;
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
    (event: ReactMouseEvent<HTMLElement>, node: CanvasTaskNode) => {
      // Klik kanan membuka menu node (docs/fungu/kanvas.md): default browser diganti menu ini.
      event.preventDefault();
      event.stopPropagation();
      const canvas = containerRef.current;
      if (!canvas) return;
      const position = placeMenu(canvas, event, MENU_HEIGHT_PX);
      setMenu({ kind: "task", key: node.key, ...position });
    },
    [containerRef],
  );

  // Fungu: klik kanan draf membuka menu Jalankan/Hapus (docs/fungu/draft-prompt.md §4).
  const openDraftMenu = useCallback(
    (event: ReactMouseEvent<HTMLElement>, node: CanvasDraftNode) => {
      event.preventDefault();
      event.stopPropagation();
      const canvas = containerRef.current;
      if (!canvas) return;
      setMenu({ kind: "draft", key: node.key, ...placeMenu(canvas, event, DRAFT_MENU_HEIGHT_PX) });
    },
    [containerRef],
  );

  // Fungu: klik kanan latar kanvas (atau node tanpa proyek) membuka menu latar.
  const openBackgroundMenu = useCallback(
    (event: ReactMouseEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      const canvas = containerRef.current;
      if (!canvas) return;
      const world = pointerCanvasPoint(canvas, event, getCamera?.() ?? { x: 0, y: 0, k: 1 });
      setMenu({
        kind: "background",
        ...placeMenu(canvas, event, BACKGROUND_MENU_HEIGHT_PX),
        world,
      });
    },
    [containerRef, getCamera],
  );

  // Fungu: klik kanan node project membuka menu project; node tanpa project (tanpa proyek)
  // memakai menu latar karena tidak ada yang bisa di-unfocus.
  const openProjectMenu = useCallback(
    (event: ReactMouseEvent<HTMLElement>, node: CanvasProjectNode) => {
      if (!node.project) {
        openBackgroundMenu(event);
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const canvas = containerRef.current;
      if (!canvas) return;
      setMenu({
        kind: "project",
        key: node.key,
        ...placeMenu(canvas, event, PROJECT_MENU_HEIGHT_PX),
        world: pointerCanvasPoint(canvas, event, getCamera?.() ?? { x: 0, y: 0, k: 1 }),
      });
    },
    [containerRef, getCamera, openBackgroundMenu],
  );

  // Fungu: klik kanan catatan membuka menu Edit/Lepas-Tempel/Hapus (docs/fungu/catatan-kanvas.md).
  const openNoteMenu = useCallback(
    (event: ReactMouseEvent<HTMLElement>, node: CanvasNoteNode) => {
      event.preventDefault();
      event.stopPropagation();
      const canvas = containerRef.current;
      if (!canvas) return;
      setMenu({ kind: "note", key: node.key, ...placeMenu(canvas, event, NOTE_MENU_HEIGHT_PX) });
    },
    [containerRef],
  );

  const openGroupMenu = useCallback(
    (event: ReactMouseEvent<HTMLElement>, node: CanvasNode) => {
      event.preventDefault();
      event.stopPropagation();
      const canvas = containerRef.current;
      if (!canvas) return;
      setMenu({ kind: "group", key: node.key, ...placeMenu(canvas, event, GROUP_MENU_HEIGHT_PX) });
    },
    [containerRef],
  );

  // Klik kanan di kanvas (docs/fungu/kanvas.md): node project -> menu project; node chat
  // ditangani handler node sendiri (stopPropagation); latar dan "Tanpa proyek" -> menu latar.
  // Kontrol HUD/toolbar dan menu yang sudah terbuka dibiarkan memakai default.
  const handleContextMenu = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement;
      if (
        target.closest(
          "button, input, textarea, [data-canvas-menu], .fungu-canvas-hud, .fungu-canvas-toolbar",
        )
      ) {
        return;
      }
      const nodeElement = target.closest<HTMLElement>("[data-canvas-node-key]");
      const key = nodeElement?.dataset.canvasNodeKey;
      const node = key ? (nodeByKey.get(key) ?? null) : null;
      if (node?.kind === "task" || node?.kind === "draft" || node?.kind === "note") return;
      event.preventDefault();
      if (node?.kind === "project") {
        openProjectMenu(event, node);
        return;
      }
      openBackgroundMenu(event);
    },
    [nodeByKey, openBackgroundMenu, openProjectMenu],
  );

  const markTaskDone = useCallback(
    (task: ProjectTask) => {
      setMenu(null);
      if (!onSetTaskFocused) return;
      // Keluar fokus ikut menghapus tanda Nanti; Urungkan harus mengembalikan keduanya.
      const wasLater = laterTaskKeys?.has(taskFocusKey(task)) ?? false;
      const title = task.title.trim() || intl.formatMessage({ id: "project.canvasUntitled" });
      onSetTaskFocused(task, false);
      const undo = record(() => {
        onSetTaskFocused(task, true);
        if (wasLater) onSetTaskLater?.(task, true);
      });
      // docs/fungu/kanvas.md: chat yang sedang dibuka ikut hilang karena
      // useTaskFocus menekan chat aktif yang baru diselesaikan.
      // variant "success" wajib: toast default upstream hanya merender teks,
      // tombol aksi (Urungkan) baru muncul di layout notice.
      toast(intl.formatMessage({ id: "project.canvasMarkDoneToast" }, { title }), {
        variant: "success",
        actionLabel: intl.formatMessage({ id: "project.canvasUndo" }),
        onAction: undo,
        durationMs: 7000,
        dedupeKey: `fungu-canvas-done:${task.workspaceIdentity?.trim() || task.workspacePath}:${task.taskId}`,
      });
    },
    [intl, laterTaskKeys, onSetTaskFocused, onSetTaskLater, record],
  );

  const unfocusProject = useCallback(
    (project: VirtualProject) => {
      setMenu(null);
      if (!onSetProjectFocused) return;
      const wasLater = laterProjectKeys?.has(projectKey(project)) ?? false;
      onSetProjectFocused(project, false);
      const undo = record(() => {
        onSetProjectFocused(project, true);
        if (wasLater) onSetProjectLater?.(project, true);
      });
      toast(intl.formatMessage({ id: "project.canvasUnfocusToast" }, { name: project.name }), {
        variant: "success",
        actionLabel: intl.formatMessage({ id: "project.canvasUndo" }),
        onAction: undo,
        durationMs: 7000,
        dedupeKey: `fungu-canvas-unfocus:${project.hostId}:${project.id}`,
      });
    },
    [intl, laterProjectKeys, onSetProjectFocused, onSetProjectLater, record],
  );

  const menuNode = menu && menu.kind !== "background" ? (nodeByKey.get(menu.key) ?? null) : null;

  let menuElement: ReactNode = null;
  if (menu?.kind === "task" && menuNode?.kind === "task") {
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
          className="is-primary"
          data-testid="fungu-canvas-menu-done"
          onClick={() => markTaskDone(menuTask)}
        >
          <CircleCheck className="size-3.5" aria-hidden="true" />
          <span>{intl.formatMessage({ id: "project.canvasMarkDone" })}</span>
        </button>
        {onSetTaskLater ? (
          <button
            type="button"
            role="menuitem"
            data-testid="fungu-canvas-menu-later"
            onClick={() => {
              closeMenu();
              onSetTaskLater(menuTask, !laterTaskKeys?.has(openNode.key));
            }}
          >
            <Clock className="size-3.5" aria-hidden="true" />
            <span>
              {intl.formatMessage({
                id: laterTaskKeys?.has(openNode.key)
                  ? "project.canvasResumeFocus"
                  : "project.canvasMarkLater",
              })}
            </span>
          </button>
        ) : null}
        {onRenameTask ? (
          <button
            type="button"
            role="menuitem"
            data-testid="fungu-canvas-menu-rename"
            onClick={() => {
              closeMenu();
              onRenameTask(openNode.key);
            }}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
            <span>{intl.formatMessage({ id: "project.canvasRenameChat" })}</span>
          </button>
        ) : null}
        <CanvasMoveMenuItem onSelect={openMoveMenu} />
        {refreshTasks ? (
          <CanvasArchiveMenuItem
            task={menuTask}
            refreshTasks={refreshTasks}
            closeMenu={closeMenu}
            record={record}
            onRestoreFocus={(task) => {
              onSetTaskFocused?.(task, true);
              if (laterTaskKeys?.has(openNode.key)) onSetTaskLater?.(task, true);
            }}
          />
        ) : null}
      </div>
    );
  } else if (menu?.kind === "project" && menuNode?.kind === "project" && menuNode.project) {
    const menuProject = menuNode.project;
    menuElement = (
      <div
        className="fungu-canvas-menu"
        data-canvas-menu=""
        role="menu"
        aria-label={intl.formatMessage({ id: "project.canvasMenu" })}
        style={{ left: menu.x, top: menu.y }}
      >
        <CanvasProjectMenuItems
          node={menuNode}
          project={menuProject}
          isBranch={model.branch === menuNode.key}
          later={laterProjectKeys?.has(menuNode.key) ?? false}
          actions={treeActions}
          closeMenu={closeMenu}
          onMove={openMoveMenu}
          onToggleLater={
            onSetProjectLater
              ? () => onSetProjectLater(menuProject, !laterProjectKeys?.has(menuNode.key))
              : undefined
          }
          onOpenFocus={onOpenFocus}
          onUnfocus={() => unfocusProject(menuProject)}
          onDeleteProject={onDeleteProject}
        />
      </div>
    );
  } else if (menu?.kind === "draft" && menuNode?.kind === "draft") {
    // Fungu: memakai shell menu yang sama dengan menu chat/latar; hanya isinya berbeda.
    const menuDraft = menuNode.draft;
    menuElement = (
      <div
        className="fungu-canvas-menu"
        data-canvas-menu=""
        data-testid="fungu-canvas-menu-draft"
        role="menu"
        aria-label={intl.formatMessage({ id: "project.canvasNodeMenu" })}
        style={{ left: menu.x, top: menu.y }}
      >
        <button
          type="button"
          role="menuitem"
          className="is-primary"
          data-testid="fungu-canvas-menu-read-draft"
          onClick={() => {
            closeMenu();
            onReadDraft?.(menuDraft);
          }}
        >
          <BookOpen className="size-3.5" aria-hidden="true" />
          <span>{intl.formatMessage({ id: "promptDraft.read" })}</span>
        </button>
        <button
          type="button"
          role="menuitem"
          data-testid="fungu-canvas-menu-run-draft"
          onClick={() => {
            closeMenu();
            onRunDraft?.(menuDraft);
          }}
        >
          <Play className="size-3.5" aria-hidden="true" />
          <span>{intl.formatMessage({ id: "promptDraft.run" })}</span>
        </button>
        <CanvasMoveMenuItem onSelect={openMoveMenu} />
        <button
          type="button"
          role="menuitem"
          data-testid="fungu-canvas-menu-delete-draft"
          onClick={() => {
            closeMenu();
            onDeleteDraft?.(menuDraft);
          }}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          <span>{intl.formatMessage({ id: "promptDraft.delete" })}</span>
        </button>
      </div>
    );
  } else if (menu?.kind === "note" && menuNode?.kind === "note") {
    // Fungu: menu catatan = Edit, Pindahkan, Hapus. Tidak ada "Jadikan draf"
    // (docs/fungu/catatan-kanvas.md): catatan tidak pernah dikirim ke agen, beda dari draf prompt.
    const menuNote = menuNode.note;
    menuElement = (
      <div
        className="fungu-canvas-menu"
        data-canvas-menu=""
        data-testid="fungu-canvas-menu-note"
        role="menu"
        aria-label={intl.formatMessage({ id: "project.canvasNoteMenu" })}
        style={{ left: menu.x, top: menu.y }}
      >
        <button
          type="button"
          role="menuitem"
          className="is-primary"
          data-testid="fungu-canvas-menu-edit-note"
          onClick={() => {
            closeMenu();
            onStartNoteEdit?.(menuNote);
          }}
        >
          <Pencil className="size-3.5" aria-hidden="true" />
          <span>{intl.formatMessage({ id: "project.canvasNoteEdit" })}</span>
        </button>
        <CanvasMoveMenuItem onSelect={openMoveMenu} />
        <hr />
        <CanvasColorMenuRow
          kind="note"
          value={menuNote.color}
          onChange={(color) => useCanvasNoteStore.getState().setColor(menuNote.id, color)}
          record={record}
          closeMenu={closeMenu}
        />
        <hr />
        <button
          type="button"
          role="menuitem"
          data-testid="fungu-canvas-menu-delete-note"
          onClick={() => {
            closeMenu();
            onDeleteNote?.(menuNote);
          }}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          <span>{intl.formatMessage({ id: "project.canvasNoteDelete" })}</span>
        </button>
      </div>
    );
  } else if (menu?.kind === "group" && menuNode?.kind === "group") {
    const menuGroup = menuNode.group;
    menuElement = (
      <div
        className="fungu-canvas-menu"
        data-canvas-menu=""
        data-testid="fungu-canvas-menu-group"
        role="menu"
        aria-label={intl.formatMessage({ id: "project.canvasGroupMenu" })}
        style={{ left: menu.x, top: menu.y }}
      >
        <CanvasGroupMenuItems
          node={menuNode}
          isBranch={model.branch === menuNode.key}
          actions={treeActions}
          closeMenu={closeMenu}
          onMove={openMoveMenu}
          colorRow={
            <CanvasColorMenuRow
              kind="group"
              value={menuGroup.color}
              onChange={(color) => useCanvasTreeStore.getState().setGroupColor(menuGroup.id, color)}
              record={record}
              closeMenu={closeMenu}
            />
          }
        />
      </div>
    );
  } else if (menu?.kind === "move" && menuNode) {
    menuElement = (
      <div
        className="fungu-canvas-menu"
        data-canvas-menu=""
        data-testid="fungu-canvas-menu-move-list"
        role="menu"
        aria-label={intl.formatMessage({ id: "project.canvasMoveTo" })}
        style={{ left: menu.x, top: menu.y, width: MENU_WIDTH_PX + 40 }}
      >
        <CanvasMoveMenu
          nodeKeys={[menuNode.key]}
          model={model}
          onMove={(target) => {
            closeMenu();
            onMoveNode(menuNode.key, target);
          }}
        />
      </div>
    );
  } else if (menu?.kind === "background") {
    menuElement = (
      <div
        className="fungu-canvas-menu"
        data-canvas-menu=""
        role="menu"
        aria-label={intl.formatMessage({ id: "project.canvasMenu" })}
        style={{ left: menu.x, top: menu.y }}
      >
        <CanvasBackgroundMenuItems
          world={menu.world}
          closeMenu={closeMenu}
          onCreateNote={onCreateNote}
          onCreateChat={onNewChat}
          onCreateGroup={onCreateGroup}
          onOpenFocus={onOpenFocus}
          onTidy={onTidy}
          onFit={onFit}
        />
      </div>
    );
  }

  return {
    menu,
    openMenu,
    openDraftMenu,
    openNoteMenu,
    openGroupMenu,
    handleContextMenu,
    closeMenu,
    menuElement,
  };
}
