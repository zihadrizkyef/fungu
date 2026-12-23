/**
 * Fungu: warna catatan dan kelompok (docs/fungu/kanvas-nyaman.md §Tahap 3). Bawaan = field
 * `color` tidak ada.
 */
export const CANVAS_COLORS = ["red", "orange", "green", "blue", "purple"] as const;

export type CanvasColor = (typeof CANVAS_COLORS)[number];

/** Mengganti warna; dipakai juga saat membaca storage, sehingga nilai tak dikenal jadi bawaan. */
export function withCanvasColor<T extends { color?: CanvasColor }>(item: T, color: unknown): T {
  const next = { ...item };
  const known = CANVAS_COLORS.find((value) => value === color);
  if (known) next.color = known;
  else delete next.color;
  return next;
}
