import {
  canvasBounds,
  type CanvasBounds,
  type CanvasDraftNode,
  type CanvasModel,
} from "@/project-sidebar/canvas/canvas-model.js";
import type { CanvasCamera } from "@/project-sidebar/canvas/canvas-storage.js";
import {
  CANVAS_VIEW_PADDING_PX,
  CANVAS_ZOOM_MIN,
  clamp,
} from "@/project-sidebar/canvas/canvas-view-config.js";

/**
 * Kartu baca draf (flow A, docs/fungu/draft-prompt.md §2). Lebar/tinggi dipakai juga oleh
 * perhitungan kamera supaya node + kartu muat di area kanvas yang tidak tertutup panel chat.
 */
export const CANVAS_READ_CARD_WIDTH_PX = 400;
export const CANVAS_READ_CARD_GAP_PX = 14;
export const CANVAS_READ_CARD_MAX_HEIGHT_PX = 340;

/**
 * Lebar area kanvas di sisi kanan yang tertutup panel chat mengambang.
 *
 * Shell menaruh panel chat sebagai elemen `#content` yang mengambang di kanan (lihat
 * `WorkspaceShellLayout.tsx`), jadi CSS `--fungu-canvas-safe-right` tidak bisa dibaca sebagai
 * angka dari sini (custom property tetap token mentah). Mengukur langsung kotak panel memberi
 * angka yang sama untuk kamera tanpa menambah state atau protokol baru.
 */
export function readCanvasReservedRightPx(container: HTMLElement): number {
  if (typeof document === "undefined") return 0;
  const panel = document.getElementById("content");
  // Panel yang ditutup dengan X tetap ter-mount dan digeser lewat transform. Penanda ini terpasang
  // sejak awal, jadi di tengah animasi geser pun lebarnya sudah 0.
  if (!panel || panel.dataset.chatPanelHidden === "true") return 0;
  const containerRect = container.getBoundingClientRect();
  const panelRect = panel.getBoundingClientRect();
  if (panelRect.width <= 0 || panelRect.height <= 0) return 0;
  // Saat panel digeser masuk kembali, buang translateX yang sedang berjalan supaya yang terukur
  // posisi akhirnya, bukan posisi antara.
  const slideX = new DOMMatrixReadOnly(getComputedStyle(panel).transform).m41;
  const overlap = containerRect.right - (panelRect.left - slideX);
  if (overlap <= 0) return 0;
  // Kanvas harus tetap punya area klik; bila "panel" ternyata bukan kartu di kanan (mis. lebar
  // jendela ekstrem), abaikan pengukuran dan kembali ke kanvas penuh.
  const maxReserved = Math.max(0, containerRect.width - 240);
  return Math.round(Math.min(overlap, maxReserved));
}

/**
 * Kamera untuk memuat `bounds` di area kanvas, menyisihkan lebar panel chat di kanan.
 * `reservedRight` 0 berarti kanvas penuh.
 */
export function cameraForBounds(
  container: HTMLElement,
  bounds: CanvasBounds,
  reservedRight = 0,
  maxScale = 1.1,
  /** Fungu: tinggi breadcrumb cabang di bawah HUD. */
  extraTop = 0,
): CanvasCamera | null {
  if (bounds.width <= 0 || bounds.height <= 0) return null;
  const padX = CANVAS_VIEW_PADDING_PX;
  // HUD mengambang di atas; sisakan ruang ekstra supaya node tidak tertutup.
  const padTop = CANVAS_VIEW_PADDING_PX + 26 + extraTop;
  // Bar bawah juga mengambang; isi tidak boleh berada di baliknya.
  const padBottom = CANVAS_VIEW_PADDING_PX + 34;
  const availWidth = container.clientWidth - reservedRight - padX * 2;
  const availHeight = container.clientHeight - padTop - padBottom;
  if (availWidth <= 0 || availHeight <= 0) return null;
  const scale = clamp(
    Math.min(availWidth / bounds.width, availHeight / bounds.height),
    CANVAS_ZOOM_MIN,
    maxScale,
  );
  return {
    k: scale,
    x: padX + (availWidth - bounds.width * scale) / 2 - bounds.x * scale,
    y: padTop + (availHeight - bounds.height * scale) / 2 - bounds.y * scale,
  };
}

/** Kamera yang memuat seluruh isi cabang yang sedang tampil. */
export function cameraForModel(container: HTMLElement, model: CanvasModel): CanvasCamera | null {
  // Isi ditaruh di area yang tidak tertutup panel chat; di cabang, breadcrumb juga menutup
  // sebagian atas.
  return cameraForBounds(
    container,
    canvasBounds(model),
    readCanvasReservedRightPx(container),
    undefined,
    model.branch === null ? 0 : 34,
  );
}

/** Bounds gabungan node draf + kartu baca yang diletakkan di kanan node (Keputusan 7). */
export function draftCardBounds(node: CanvasDraftNode): CanvasBounds {
  const cardX = node.x + node.width + CANVAS_READ_CARD_GAP_PX;
  return {
    x: node.x,
    y: node.y,
    width: cardX + CANVAS_READ_CARD_WIDTH_PX - node.x,
    height: Math.max(node.height, CANVAS_READ_CARD_MAX_HEIGHT_PX),
  };
}

export interface CanvasViewportSize {
  width: number;
  height: number;
}

export interface CanvasDraftCardPlacement {
  left: number;
  top: number;
  maxHeight: number;
}

/**
 * Posisi kartu baca di koordinat viewport kanvas (bukan scene), dihitung dari posisi node saat
 * ini sehingga kartu ikut pan/zoom. Nilai di-clamp agar kartu tidak keluar dari kanvas.
 */
export function placeDraftCard(
  node: CanvasDraftNode,
  camera: CanvasCamera,
  viewport: CanvasViewportSize,
): CanvasDraftCardPlacement {
  return {
    left: clamp(
      camera.x + (node.x + node.width) * camera.k + CANVAS_READ_CARD_GAP_PX,
      8,
      Math.max(8, viewport.width - CANVAS_READ_CARD_WIDTH_PX - 8),
    ),
    top: clamp(
      camera.y + node.y * camera.k,
      8,
      Math.max(8, viewport.height - CANVAS_READ_CARD_MAX_HEIGHT_PX - 8),
    ),
    maxHeight: Math.max(120, Math.min(CANVAS_READ_CARD_MAX_HEIGHT_PX, viewport.height - 16)),
  };
}
