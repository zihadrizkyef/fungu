/**
 * Fungu: penentuan tempat node baru, dipakai bar bawah (canvas-dock.tsx) dan tempel teks
 * (canvas-paste.ts): layar ke dunia, tengah area terlihat, titik kosong, dan cabang tujuan.
 */
import { readCanvasReservedRightPx } from "@/project-sidebar/canvas/canvas-fit.js";
import {
  canvasBounds,
  type CanvasModel,
  type CanvasNode,
  type CanvasNodeSize,
  type CanvasPoint,
  type CanvasPositions,
} from "@/project-sidebar/canvas/canvas-model.js";
import type { CanvasCamera } from "@/project-sidebar/canvas/canvas-storage.js";
import {
  CANVAS_DOT_SIZE_PX,
  snapToCanvasGrid,
} from "@/project-sidebar/canvas/canvas-view-config.js";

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

/**
 * Titik kosong terdekat dari `desired` di antara node yang tampil; bila tidak ketemu, di bawah
 * seluruh isi. `shift` = sejauh apa node bersusunan otomatis bisa turun karena node baru.
 */
export function canvasFreeSpot(
  model: CanvasModel,
  positions: CanvasPositions,
  desired: CanvasPoint,
  size: CanvasNodeSize,
  shift = 0,
): CanvasPoint {
  const obstacles = model.nodes.map((node): Rect => {
    // Kelompok baru ikut alur tata letak: node tanpa posisi tersimpan bisa turun sejauh `shift`.
    const auto = node.kind === "note" ? node.note.auto : !positions[node.key];
    return {
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height + (auto ? shift : 0),
    };
  });
  const spot = findFreeSpot(obstacles, desired, size);
  if (spot) return spot;
  const bounds = canvasBounds(model);
  return snapToCanvasGrid({
    x: desired.x,
    y: bounds.y + bounds.height + shift + CANVAS_DOT_SIZE_PX,
  });
}

/** Titik layar → koordinat node. */
export function canvasClientToWorld(
  container: HTMLElement,
  camera: CanvasCamera,
  client: CanvasPoint,
): CanvasPoint {
  const rect = container.getBoundingClientRect();
  const { x, y, k } = camera;
  return { x: (client.x - rect.left - x) / k, y: (client.y - rect.top - y) / k };
}

/** Tengah area yang tidak tertutup panel chat, dalam koordinat node. */
export function canvasVisibleCenter(container: HTMLElement, camera: CanvasCamera): CanvasPoint {
  const rect = container.getBoundingClientRect();
  return canvasClientToWorld(container, camera, {
    x: rect.left + (rect.width - readCanvasReservedRightPx(container)) / 2,
    y: rect.top + rect.height / 2,
  });
}

/** Permukaan kanvas (latar dan isi scene), bukan HUD, zoom, bar, menu, atau kartu baca. */
export function isCanvasSurface(target: Element, container: HTMLElement): boolean {
  if (!container.contains(target)) return false;
  return (
    target === container ||
    target.closest(".fungu-canvas-scene, .fungu-canvas-dots, .fungu-canvas-empty") !== null
  );
}

/** Node cabang yang sedang dimasuki; node baru tanpa tujuan lain masuk ke sini. */
export function canvasBranchNode(model: CanvasModel): CanvasNode | null {
  return model.branch === null ? null : (model.allNodes.get(model.branch) ?? null);
}
