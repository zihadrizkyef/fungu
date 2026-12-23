import type { PointerEvent as ReactPointerEvent } from "react";
import {
  clampCanvasNodeSize,
  type CanvasNode,
  type CanvasNodeSize,
  type CanvasPoint,
} from "@/project-sidebar/canvas/canvas-model.js";

/** Arah handel resize di tepi/sudut node. */
export type CanvasResizeEdge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export type CanvasDragMode = "pan" | "node" | "resize" | "box";

export interface CanvasPointerModifiers {
  shift: boolean;
  /** Ctrl, atau Cmd di macOS (Ctrl+klik di sana adalah klik kanan). */
  ctrl: boolean;
}

/** Subset kamera yang dipakai drag; skala mengubah client px menjadi koordinat kanvas. */
export interface CanvasDragCamera {
  x: number;
  y: number;
  k: number;
}

/** Jarak (px layar) sebelum klik dianggap drag, supaya klik biasa tidak menggeser node. */
export const CANVAS_DRAG_THRESHOLD_PX = 3;

export interface CanvasPointerDragInput {
  event: ReactPointerEvent<HTMLElement>;
  /** Node di bawah pointer, atau null untuk pan kanvas. */
  node: CanvasNode | null;
  /** Terisi bila pointer mulai di handel resize. */
  resizeEdge: CanvasResizeEdge | null;
  /** Menarik kotak di latar alih-alih menggeser kanvas. */
  box: boolean;
  /** Geser paksa (tombol tengah, atau Spasi + tombol kiri): selalu pan dan tidak pernah jadi klik. */
  forced?: boolean;
}

export interface CanvasPointerDragHandlers {
  getCamera(): CanvasDragCamera;
  onStart(mode: CanvasDragMode, key: string | null): void;
  /** Ambang drag terlampaui: sembunyikan HUD sementara dan sejenisnya. */
  onThresholdCrossed(): void;
  onPanTo(point: CanvasPoint): void;
  /** `client` = titik pointer di layar, untuk mencari node di bawah kursor. */
  onNodeMove(key: string, point: CanvasPoint, client: CanvasPoint, ctrl: boolean): void;
  onBoxMove(from: CanvasPoint, to: CanvasPoint): void;
  /** Kotak dilepas; dipanggil sebelum onEnd, tidak saat pointer dibatalkan. */
  onBoxDrop(from: CanvasPoint, to: CanvasPoint): void;
  /** Node dilepas setelah digeser; dipanggil sebelum onEnd, tidak saat pointer dibatalkan. */
  onNodeDrop(key: string): void;
  /** position null berarti hanya ukuran berubah (tepi timur/selatan). */
  onNodeResize(key: string, size: CanvasNodeSize, position: CanvasPoint | null): void;
  onEnd(): void;
  /** Pointer dilepas tanpa melewati ambang: perlakukan sebagai klik node. */
  onClick(mode: CanvasDragMode, key: string | null, modifiers: CanvasPointerModifiers): void;
}

interface CanvasDragState {
  mode: CanvasDragMode;
  pointerId: number;
  key: string | null;
  edge: CanvasResizeEdge | null;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  startWidth: number;
  startHeight: number;
  moved: boolean;
}

function resizeNode(
  edge: CanvasResizeEdge,
  state: CanvasDragState,
  deltaX: number,
  deltaY: number,
): { size: CanvasNodeSize; position: CanvasPoint | null } {
  let width = state.startWidth;
  let height = state.startHeight;
  if (edge.includes("e")) width = state.startWidth + deltaX;
  if (edge.includes("w")) width = state.startWidth - deltaX;
  if (edge.includes("s")) height = state.startHeight + deltaY;
  if (edge.includes("n")) height = state.startHeight - deltaY;
  const size = clampCanvasNodeSize(width, height);
  // Tepi barat/utara menggeser posisi supaya tepi seberang tetap di tempat.
  const anchored = edge.includes("w") || edge.includes("n");
  const position = anchored
    ? {
        x: state.startX + (edge.includes("w") ? state.startWidth - size.width : 0),
        y: state.startY + (edge.includes("n") ? state.startHeight - size.height : 0),
      }
    : null;
  return { size, position };
}

/** Seretan tombol bar bawah; di bawah jarak ini tetap dihitung klik. */
const CANVAS_CREATE_DRAG_THRESHOLD_PX = 5;

/**
 * Fungu: sesi seret "buat di sini" dari bar bawah (docs/fungu/kanvas-nyaman.md Tahap 2). Esc,
 * pointercancel, dan blur membatalkan dan memanggil `onCancel`, supaya pemanggil membuang klik
 * yang menyusul.
 */
export function startCanvasCreateDrag(
  event: ReactPointerEvent<HTMLElement>,
  handlers: {
    onMove(client: CanvasPoint): void;
    onDrop(client: CanvasPoint): void;
    onCancel(): void;
    onEnd(): void;
  },
): () => void {
  const { pointerId, clientX, clientY } = event;
  let moved = false;
  const onPointerMove = (moveEvent: PointerEvent) => {
    if (moveEvent.pointerId !== pointerId) return;
    const distance = Math.hypot(moveEvent.clientX - clientX, moveEvent.clientY - clientY);
    if (!moved && distance < CANVAS_CREATE_DRAG_THRESHOLD_PX) return;
    moved = true;
    handlers.onMove({ x: moveEvent.clientX, y: moveEvent.clientY });
  };
  const finish = () => {
    cleanup();
    handlers.onEnd();
  };
  const onPointerUp = (upEvent: PointerEvent) => {
    if (upEvent.pointerId !== pointerId) return;
    finish();
    if (moved) handlers.onDrop({ x: upEvent.clientX, y: upEvent.clientY });
  };
  const cancel = () => {
    handlers.onCancel();
    finish();
  };
  const onPointerCancel = (cancelEvent: PointerEvent) => {
    if (cancelEvent.pointerId === pointerId) cancel();
  };
  const onKeyDown = (keyEvent: KeyboardEvent) => {
    if (keyEvent.key !== "Escape") return;
    // Esc hanya membatalkan seretan; jangan ikut melepas pilihan atau menutup panel chat.
    keyEvent.preventDefault();
    keyEvent.stopImmediatePropagation();
    cancel();
  };

  function cleanup() {
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerCancel);
    window.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("blur", cancel);
  }

  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);
  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("blur", cancel);

  return cleanup;
}

/**
 * Memulai satu sesi pointer drag/pan/resize (docs/fungu/kanvas.md).
 *
 * Hanya mengelola state transien pointer; semua state kanvas tetap dimiliki CanvasView
 * lewat handler. Mengembalikan fungsi pembersih listener, atau null bila pointer bukan
 * tombol kiri (kecuali geser paksa).
 */
export function startCanvasPointerDrag(
  input: CanvasPointerDragInput,
  handlers: CanvasPointerDragHandlers,
): (() => void) | null {
  const { event, node, resizeEdge, box, forced = false } = input;
  if (!forced && event.button !== 0) return null;
  const mode: CanvasDragMode = box ? "box" : !node ? "pan" : resizeEdge ? "resize" : "node";
  const camera = handlers.getCamera();
  const state: CanvasDragState = {
    mode,
    pointerId: event.pointerId,
    key: node ? node.key : null,
    edge: resizeEdge,
    startClientX: event.clientX,
    startClientY: event.clientY,
    startX: node ? node.x : camera.x,
    startY: node ? node.y : camera.y,
    startWidth: node ? node.width : 0,
    startHeight: node ? node.height : 0,
    moved: false,
  };

  const modifiers: CanvasPointerModifiers = {
    shift: event.shiftKey,
    ctrl: event.ctrlKey || event.metaKey,
  };
  const start: CanvasPoint = { x: event.clientX, y: event.clientY };

  handlers.onStart(state.mode, state.key);

  const onPointerMove = (moveEvent: PointerEvent) => {
    if (moveEvent.pointerId !== state.pointerId) return;
    const deltaX = moveEvent.clientX - state.startClientX;
    const deltaY = moveEvent.clientY - state.startClientY;
    if (!state.moved && Math.hypot(deltaX, deltaY) < CANVAS_DRAG_THRESHOLD_PX) return;
    if (!state.moved) handlers.onThresholdCrossed();
    state.moved = true;
    const cameraNow = handlers.getCamera();
    if (state.mode === "pan") {
      handlers.onPanTo({ x: state.startX + deltaX, y: state.startY + deltaY });
      return;
    }
    if (state.mode === "box") {
      handlers.onBoxMove(start, { x: moveEvent.clientX, y: moveEvent.clientY });
      return;
    }
    if (!state.key) return;
    if (state.mode === "resize" && state.edge) {
      const { size, position } = resizeNode(
        state.edge,
        state,
        deltaX / cameraNow.k,
        deltaY / cameraNow.k,
      );
      handlers.onNodeResize(state.key, size, position);
      return;
    }
    handlers.onNodeMove(
      state.key,
      {
        x: state.startX + deltaX / cameraNow.k,
        y: state.startY + deltaY / cameraNow.k,
      },
      { x: moveEvent.clientX, y: moveEvent.clientY },
      moveEvent.ctrlKey || moveEvent.metaKey,
    );
  };

  const finish = (pointerId: number) => {
    if (pointerId !== state.pointerId) return;
    cleanup();
    handlers.onEnd();
    if (!state.moved && !forced) handlers.onClick(state.mode, state.key, modifiers);
  };

  const onPointerUp = (upEvent: PointerEvent) => {
    if (
      upEvent.pointerId === state.pointerId &&
      state.moved &&
      state.mode === "node" &&
      state.key
    ) {
      handlers.onNodeDrop(state.key);
    }
    if (upEvent.pointerId === state.pointerId && state.moved && state.mode === "box") {
      handlers.onBoxDrop(start, { x: upEvent.clientX, y: upEvent.clientY });
    }
    finish(upEvent.pointerId);
  };
  const onPointerCancel = (cancelEvent: PointerEvent) => finish(cancelEvent.pointerId);
  const onBlur = () => {
    cleanup();
    handlers.onEnd();
  };

  function cleanup() {
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerCancel);
    window.removeEventListener("blur", onBlur);
  }

  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);
  window.addEventListener("blur", onBlur);

  return cleanup;
}
