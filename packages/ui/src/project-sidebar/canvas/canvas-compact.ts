/**
 * Fungu: chip untuk project yang belum berisi apa pun di dalam kelompok
 * (docs/fungu/kanvas-nyaman.md Tahap 4). Fungsi murni untuk `buildCanvasModel`.
 */
import { canvasCharEm, type CanvasPoint } from "@/project-sidebar/canvas/canvas-model.js";

export const CANVAS_CHIP = {
  height: 26,
  gap: 6,
  /** Jarak blok chip dari bawah kelompok. */
  offset: 7,
  perRow: 3,
  maxRowWidth: 388,
} as const;

/** Padding 12 + 4, gap 2, bintik topi 16, dan tempat tombol `+` 20 px (canvas.css). */
const CHIP_FRAME_PX = 54;

/** Lebar chip menurut namanya; nama yang melebihi satu baris dipotong elipsis. */
export function canvasChipWidth(name: string): number {
  const em = Array.from(name).reduce((sum, char) => sum + canvasCharEm(char), 0);
  // Cadangan 6% + 4 px, sama dengan canvasHolderWidth.
  const text = Math.ceil(em * 12.4 * 1.06) + 4;
  return Math.min(CANVAS_CHIP.maxRowWidth, text + CHIP_FRAME_PX);
}

/** Menjejerkan chip; titik relatif terhadap sudut kiri atas blok. */
export function canvasChipFlow(widths: readonly number[]): {
  points: CanvasPoint[];
  width: number;
  height: number;
} {
  let x = 0;
  let y = 0;
  let inRow = 0;
  let width = 0;
  const points = widths.map((chipWidth) => {
    if (inRow > 0 && (inRow >= CANVAS_CHIP.perRow || x + chipWidth > CANVAS_CHIP.maxRowWidth)) {
      x = 0;
      y += CANVAS_CHIP.height + CANVAS_CHIP.gap;
      inRow = 0;
    }
    const point = { x, y };
    width = Math.max(width, x + chipWidth);
    x += chipWidth + CANVAS_CHIP.gap;
    inRow += 1;
    return point;
  });
  return { points, width, height: points.length > 0 ? y + CANVAS_CHIP.height : 0 };
}
