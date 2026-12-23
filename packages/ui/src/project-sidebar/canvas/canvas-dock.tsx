/**
 * Fungu: bar bawah Catatan · Chat · Kelompok dan klik dua kali latar (docs/fungu/kanvas-nyaman.md
 * Tahap 2). Semua lewat aksi yang sudah ada; hook ini hanya menentukan tempat dan induknya.
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import { Folder, MessageSquare, StickyNote } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { readCanvasReservedRightPx } from "@/project-sidebar/canvas/canvas-fit.js";
import { canvasNodeLabel } from "@/project-sidebar/canvas/canvas-grouping.js";
import {
  CANVAS_SIZES,
  canvasBounds,
  type CanvasModel,
  type CanvasNode,
  type CanvasNodeSize,
  type CanvasPoint,
  type CanvasPositions,
} from "@/project-sidebar/canvas/canvas-model.js";
import type { CanvasNoteActions } from "@/project-sidebar/canvas/canvas-note-actions.js";
import type { CanvasPicks } from "@/project-sidebar/canvas/canvas-picks.js";
import { startCanvasCreateDrag } from "@/project-sidebar/canvas/canvas-pointer-drag.js";
import type { CanvasCamera } from "@/project-sidebar/canvas/canvas-storage.js";
import type { CanvasTreeActions } from "@/project-sidebar/canvas/canvas-tree-actions.js";
import {
  CANVAS_DOT_SIZE_PX,
  snapToCanvasGrid,
} from "@/project-sidebar/canvas/canvas-view-config.js";
import type { CanvasSpacePanState } from "@/project-sidebar/canvas/canvas-window-keys.js";

type CanvasDockKind = "note" | "chat" | "group";

const DOCK_ITEMS = [
  { kind: "note", Icon: StickyNote, labelId: "project.canvasDockNote" },
  { kind: "chat", Icon: MessageSquare, labelId: "project.canvasDockChat" },
  { kind: "group", Icon: Folder, labelId: "project.canvasDockGroup" },
] as const;

const NOTE_SIZE = { width: CANVAS_SIZES.noteWidth, height: CANVAS_SIZES.noteHeight };
const GROUP_SIZE = { width: CANVAS_SIZES.projectWidth, height: CANVAS_SIZES.groupHeight };

/** Jarak minimum node baru dari node lain. */
const FREE_SPOT_GAP_PX = 8;
const FREE_SPOT_MAX_RINGS = 120;

interface Rect extends CanvasPoint, CanvasNodeSize {}

/**
 * Titik grid kosong terdekat dari `desired` (sudut kiri atas). Deterministik: cincin demi cincin,
 * jarak seri dimenangkan yang lebih dulu diperiksa.
 */
function findFreeSpot(
  obstacles: readonly Rect[],
  desired: CanvasPoint,
  size: CanvasNodeSize,
): CanvasPoint | null {
  const origin = snapToCanvasGrid(desired);
  const free = (x: number, y: number) =>
    !obstacles.some(
      (item) =>
        x < item.x + item.width + FREE_SPOT_GAP_PX &&
        x + size.width + FREE_SPOT_GAP_PX > item.x &&
        y < item.y + item.height + FREE_SPOT_GAP_PX &&
        y + size.height + FREE_SPOT_GAP_PX > item.y,
    );
  let best: CanvasPoint | null = null;
  let bestSteps = Number.POSITIVE_INFINITY;
  // Cincin ke-r tidak punya titik yang lebih dekat dari r langkah.
  for (let ring = 0; ring <= FREE_SPOT_MAX_RINGS && ring < bestSteps; ring += 1) {
    for (let dy = -ring; dy <= ring; dy += 1) {
      // Baris tepi diperiksa penuh, baris tengah hanya kedua ujungnya.
      const stride = Math.abs(dy) === ring ? 1 : ring * 2;
      for (let dx = -ring; dx <= ring; dx += stride) {
        const steps = Math.hypot(dx, dy);
        if (steps >= bestSteps) continue;
        const x = origin.x + dx * CANVAS_DOT_SIZE_PX;
        const y = origin.y + dy * CANVAS_DOT_SIZE_PX;
        if (!free(x, y)) continue;
        best = { x, y };
        bestSteps = steps;
      }
    }
  }
  return best;
}

/** Permukaan kanvas (latar dan isi scene), bukan HUD, zoom, bar, menu, atau kartu baca. */
function isCanvasSurface(target: Element, container: HTMLElement): boolean {
  if (!container.contains(target)) return false;
  return (
    target === container ||
    target.closest(".fungu-canvas-scene, .fungu-canvas-dots, .fungu-canvas-empty") !== null
  );
}

/** Latar = permukaan kanvas tanpa node atau tombol di bawahnya. */
function isCanvasBackground(target: EventTarget, container: HTMLElement): boolean {
  return (
    target instanceof Element &&
    isCanvasSurface(target, container) &&
    target.closest("button, [data-canvas-node-key]") === null
  );
}

function isHolder(node: CanvasNode | undefined): node is CanvasNode {
  return node?.kind === "group" || node?.kind === "project" || node?.kind === "unassigned";
}

interface DockDrag {
  kind: CanvasDockKind;
  /** Titik pointer relatif kanvas. */
  point: CanvasPoint;
  /** false = di luar permukaan kanvas; melepas di sini tidak membuat apa-apa. */
  valid: boolean;
  holder: CanvasNode | null;
}

export interface CanvasDockOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  modelRef: RefObject<CanvasModel | null>;
  cameraRef: RefObject<CanvasCamera>;
  positionsRef: RefObject<CanvasPositions>;
  spacePanRef: RefObject<CanvasSpacePanState>;
  picks: CanvasPicks;
  treeActions: Pick<CanvasTreeActions, "createGroup" | "createChatIn">;
  createNote: CanvasNoteActions["createNote"];
  onCreateTask?: (() => void) | undefined;
  /** Jalur "Chat baru" per project tersedia, sehingga chat bisa dibuat di dalam node. */
  canCreateInProject: boolean;
  onNodeDoubleClick(event: ReactMouseEvent<HTMLDivElement>): void;
  onPress(): void;
}

export function useCanvasDock(options: CanvasDockOptions) {
  const [drag, setDrag] = useState<DockDrag | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  /** Klik yang menyusul seretan atau pembatalan bukan klik tombol. */
  const draggedRef = useRef(false);
  /** Kedua penekanan klik dua kali harus memenuhi syarat saat ditekan. */
  const armedRef = useRef(false);
  // Sesi seret hidup melewati render; aksinya harus membaca props terbaru saat dilepas.
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => () => cleanupRef.current?.(), []);

  const toWorld = useCallback((client: CanvasPoint): CanvasPoint | null => {
    const { containerRef, cameraRef } = optionsRef.current;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const { x, y, k } = cameraRef.current;
    return { x: (client.x - rect.left - x) / k, y: (client.y - rect.top - y) / k };
  }, []);

  /** Titik kosong terdekat dari tengah area yang tidak tertutup panel chat. */
  const centerSpot = useCallback(
    (size: CanvasNodeSize, shift: number): CanvasPoint | undefined => {
      const { containerRef, modelRef, positionsRef } = optionsRef.current;
      const element = containerRef.current;
      const model = modelRef.current;
      if (!element || !model) return undefined;
      const rect = element.getBoundingClientRect();
      const center = toWorld({
        x: rect.left + (rect.width - readCanvasReservedRightPx(element)) / 2,
        y: rect.top + rect.height / 2,
      });
      if (!center) return undefined;
      const obstacles = model.nodes.map((node): Rect => {
        // Kelompok baru ikut alur tata letak: node tanpa posisi tersimpan bisa turun sejauh `shift`.
        const auto = node.kind === "note" ? node.note.auto : !positionsRef.current[node.key];
        return {
          x: node.x,
          y: node.y,
          width: node.width,
          height: node.height + (auto ? shift : 0),
        };
      });
      const desired = { x: center.x - size.width / 2, y: center.y - size.height / 2 };
      const bounds = canvasBounds(model);
      return (
        findFreeSpot(obstacles, desired, size) ??
        snapToCanvasGrid({ x: desired.x, y: bounds.y + bounds.height + shift + CANVAS_DOT_SIZE_PX })
      );
    },
    [toWorld],
  );

  /**
   * `holder` = node tempat melepas: hasilnya masuk ke sana mengikuti susunan pohon. Tanpa itu
   * masuk ke cabang yang tampil, di `at` atau di dekat tengah area terlihat.
   */
  const create = useCallback(
    (kind: CanvasDockKind, holder: CanvasNode | null, at?: CanvasPoint) => {
      const { modelRef, treeActions, createNote, onCreateTask, canCreateInProject } =
        optionsRef.current;
      const model = modelRef.current;
      if (!model) return;
      const branch = model.branch === null ? null : (model.allNodes.get(model.branch) ?? null);
      if (kind === "chat") {
        // Chat belum punya node sampai pesan pertama, jadi titik lepasnya tidak disimpan.
        const target = holder ?? branch;
        if (target && canCreateInProject) treeActions.createChatIn(target);
        else onCreateTask?.();
        return;
      }
      const size = kind === "note" ? NOTE_SIZE : GROUP_SIZE;
      const shift = kind === "group" ? CANVAS_SIZES.groupHeight + CANVAS_SIZES.blockGap : 0;
      let world: CanvasPoint | undefined;
      if (!holder) {
        world = at
          ? snapToCanvasGrid({ x: at.x - size.width / 2, y: at.y - size.height / 2 })
          : centerSpot(size, shift);
      }
      if (kind === "note") createNote(holder ?? branch, world);
      else treeActions.createGroup(holder?.key ?? model.branch, world);
    },
    [centerSpot],
  );

  const activate = useCallback(
    (kind: CanvasDockKind, event: ReactMouseEvent<HTMLButtonElement>) => {
      // detail 0 = dari keyboard.
      const keyboard = event.detail === 0;
      if (!keyboard && draggedRef.current) return;
      const { picks, onPress } = optionsRef.current;
      onPress();
      // Alat kotak butuh mouse; dari keyboard langsung dibuat kelompok kosong.
      if (kind === "group" && !keyboard) picks.setToolActive(true);
      else create(kind, null);
    },
    [create],
  );

  const targetAt = useCallback((client: CanvasPoint) => {
    const { containerRef, modelRef } = optionsRef.current;
    const container = containerRef.current;
    const top = document.elementFromPoint(client.x, client.y);
    if (!container || !top || !isCanvasSurface(top, container)) {
      return { valid: false, holder: null };
    }
    for (const element of document.elementsFromPoint(client.x, client.y)) {
      const key = element.closest<HTMLElement>("[data-canvas-node-key]")?.dataset.canvasNodeKey;
      const node = key === undefined ? undefined : modelRef.current?.nodeByKey.get(key);
      if (isHolder(node)) return { valid: true, holder: node };
    }
    return { valid: true, holder: null };
  }, []);

  const startDrag = useCallback(
    (kind: CanvasDockKind, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (event.button !== 0 || cleanupRef.current) return;
      draggedRef.current = false;
      cleanupRef.current = startCanvasCreateDrag(event, {
        onMove: (client) => {
          if (!draggedRef.current) optionsRef.current.onPress();
          draggedRef.current = true;
          const rect = optionsRef.current.containerRef.current?.getBoundingClientRect();
          const point = { x: client.x - (rect?.left ?? 0), y: client.y - (rect?.top ?? 0) };
          setDrag({ kind, point, ...targetAt(client) });
        },
        onDrop: (client) => {
          const { valid, holder } = targetAt(client);
          const at = valid ? toWorld(client) : null;
          if (at) create(kind, holder, at);
        },
        onCancel: () => {
          draggedRef.current = true;
        },
        onEnd: () => {
          cleanupRef.current = null;
          setDrag(null);
        },
      });
    },
    [create, targetAt, toWorld],
  );

  const handleMouseDown = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    const { picks, spacePanRef } = optionsRef.current;
    const eligible =
      event.button === 0 &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      picks.picked.size === 0 &&
      !picks.toolActive &&
      !spacePanRef.current.held &&
      isCanvasBackground(event.target, event.currentTarget);
    // Klik pertama sudah bisa melepas pilihan atau mematikan alat sebelum klik kedua.
    armedRef.current = event.detail <= 1 ? eligible : armedRef.current && eligible;
  }, []);

  const handleDoubleClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const { picks, onNodeDoubleClick } = optionsRef.current;
      if (armedRef.current && isCanvasBackground(event.target, event.currentTarget)) {
        armedRef.current = false;
        const at = toWorld({ x: event.clientX, y: event.clientY });
        if (!at) return;
        event.preventDefault();
        create("note", null, at);
        return;
      }
      if (picks.picked.size === 0) onNodeDoubleClick(event);
    },
    [create, toWorld],
  );

  return {
    drag,
    dropTargetKey: drag?.holder?.key ?? null,
    activate,
    startDrag,
    handleMouseDown,
    handleDoubleClick,
  };
}

export function CanvasDock({
  dock,
  hidden,
}: {
  dock: ReturnType<typeof useCanvasDock>;
  hidden: boolean;
}) {
  const { intl } = useZCodeIntl();
  const text = (id: string) => intl.formatMessage({ id });
  const { drag } = dock;
  const dragged = drag ? DOCK_ITEMS.find((item) => item.kind === drag.kind) : undefined;
  return (
    <>
      {hidden ? null : (
        <div className="fungu-canvas-dock-area">
          <div
            className="fungu-canvas-dock"
            data-testid="fungu-canvas-dock"
            role="toolbar"
            aria-label={text("project.canvasDock")}
            // Sela tombol bukan latar kanvas: jangan memulai geser atau membuka menu latar.
            onPointerDown={(event) => event.stopPropagation()}
            onContextMenu={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
          >
            {DOCK_ITEMS.map(({ kind, Icon, labelId }) => (
              <button
                key={kind}
                type="button"
                data-testid={`fungu-canvas-dock-${kind}`}
                aria-label={text(labelId)}
                title={text("project.canvasDockHint")}
                onPointerDown={(event) => dock.startDrag(kind, event)}
                onClick={(event) => dock.activate(kind, event)}
              >
                <Icon className="size-4" aria-hidden="true" />
                <span>{text(labelId)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {drag && dragged ? (
        <div
          className={cn("fungu-canvas-drag-tip", !drag.valid && "is-quiet")}
          data-testid="fungu-canvas-dock-ghost"
          style={{ left: drag.point.x + 16, top: drag.point.y + 20 }}
        >
          {text(dragged.labelId)}
          {drag.holder
            ? ` → ${canvasNodeLabel(drag.holder, {
                untitled: text("project.canvasUntitled"),
                noProject: text("project.canvasNoProject"),
              })}`
            : null}
        </div>
      ) : null}
    </>
  );
}
