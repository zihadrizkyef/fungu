/**
 * Card selection rules for the map (T-173 correction, legacy parity).
 *
 * A plain click replaces the selection; Ctrl/⌘+click toggles one card without
 * opening it, which is what the legacy canvas did and what T-184 multi-select will
 * build on. Pure module: no DOM, no React.
 */

/** Selection after clicking `key`; `additive` = Ctrl/⌘ held. */
export function selectionAfterClick(
  current: ReadonlySet<string>,
  key: string,
  additive: boolean,
): ReadonlySet<string> {
  if (!additive) return new Set([key]);
  const next = new Set(current);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

/** The only selected key, or null when nothing (or more than one) is selected. */
export function singleSelection(selection: ReadonlySet<string>): string | null {
  return selection.size === 1 ? ([...selection][0] ?? null) : null;
}

/**
 * Selection after a right click on `key` (T-245, legacy `onMenu`): a multi-selection
 * survives so the menu does not silently drop it; otherwise the card becomes the
 * selection, so it is clear which card the menu belongs to.
 */
export function selectionAfterContextMenu(
  current: ReadonlySet<string>,
  key: string,
): ReadonlySet<string> {
  if (current.size >= 2) return current;
  return current.size === 1 && current.has(key) ? current : new Set([key]);
}

type Box = { x: number; y: number; w: number; h: number };

/**
 * Boxes the multi-select bar sits over (T-245, legacy `Kanvas.tsx:1475`): the bar
 * stays while a card is dragged, and the dragged card counts at its live position.
 */
export function selectionBarBoxes(
  cards: ReadonlyArray<Box & { key: string }>,
  preview: { key: string; box: Box } | null,
): Box[] {
  return cards.map((card) => {
    const box = preview && preview.key === card.key ? preview.box : card;
    return { x: box.x, y: box.y, w: box.w, h: box.h };
  });
}
