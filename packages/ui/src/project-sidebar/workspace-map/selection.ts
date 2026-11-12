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
