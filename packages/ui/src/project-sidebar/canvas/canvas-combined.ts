/**
 * Fungu: tampilan gabungan — beberapa node dari cabang berbeda digambar bersama (docs/fungu/
 * pohon-kanvas.md §Tampilan gabungan). Fungsi murni; nilainya disimpan sebagai cabang aktif di
 * `canvas-tree-store.ts`, dan induk node tidak pernah disentuh.
 */
import type { CanvasModel, CanvasPoint } from "@/project-sidebar/canvas/canvas-model.js";
import { canvasPath } from "@/project-sidebar/canvas/canvas-tree.js";

const COMBINED_PREFIX = "combined:";

export function isCombinedCanvasBranch(branch: string | null): boolean {
  return branch?.startsWith(COMBINED_PREFIX) ?? false;
}

/** Node pilihan sebuah cabang: isi tampilan gabungan, node cabang itu sendiri, atau kosong (Semua). */
export function canvasBranchKeys(branch: string | null): readonly string[] {
  if (branch === null) return [];
  if (!isCombinedCanvasBranch(branch)) return [branch];
  try {
    const parsed: unknown = JSON.parse(branch.slice(COMBINED_PREFIX.length));
    return Array.isArray(parsed)
      ? parsed.filter((key): key is string => typeof key === "string")
      : [];
  } catch {
    return [];
  }
}

/** Satu node = cabang biasa, kosong = Semua. */
export function toCanvasBranch(keys: readonly string[]): string | null {
  const [first, ...rest] = new Set(keys);
  if (first === undefined) return null;
  return rest.length === 0 ? first : `${COMBINED_PREFIX}${JSON.stringify([first, ...rest])}`;
}

/** Kunci posisi blok di tampilan gabungan, terpisah dari posisi node itu di Semua. */
export function combinedPositionKey(key: string): string {
  return `combined|${key}`;
}

/** Apakah node (atau leluhurnya) termasuk yang digambar di cabang ini. */
export function isInCanvasBranch(
  { branch, roots, tree }: Pick<CanvasModel, "branch" | "roots" | "tree">,
  key: string | null,
): boolean {
  return branch === null || canvasPath(tree, key).some((item) => roots.includes(item));
}

/** Tempat menyimpan node yang terlihat di `point`: kunci posisi dan titiknya di koordinat Semua. */
export function storedCanvasPoint(
  { branch, roots, shifts }: Pick<CanvasModel, "branch" | "roots" | "shifts">,
  key: string,
  point: CanvasPoint,
): [key: string, point: CanvasPoint] {
  if (isCombinedCanvasBranch(branch) && roots.includes(key)) {
    return [combinedPositionKey(key), point];
  }
  const shift = shifts.get(key);
  return [key, shift ? { x: point.x - shift.x, y: point.y - shift.y } : point];
}
