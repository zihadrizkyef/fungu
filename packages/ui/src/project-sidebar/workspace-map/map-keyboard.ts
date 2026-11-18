import type { MapBranch } from "./map-forest.js";
import { taskKey, type MapNodeKind } from "./model.js";

/**
 * Pure rules of the map keyboard (T-242, legacy `Kanvas.tsx` "Pintasan keyboard").
 *
 * The hook (`useMapKeyboard.ts`) only gathers the state and runs the decision; every
 * rule about which key does what lives here so it can be tested without a DOM.
 */

/** What a selected card is, as far as the keyboard cares. */
export interface MapKeyTarget {
  key: string;
  kind: MapNodeKind;
  /** The "Tanpa proyek" placeholder: no upstream project to rename. */
  unassigned?: boolean;
}

export interface MapKeyState {
  menuOpen: boolean;
  panelOpen: boolean;
  renamingKey: string | null;
  /** A dialog, the palette or another modal layer was open when the key went down. */
  modalOpen: boolean;
  selected: readonly MapKeyTarget[];
}

export type MapKeyDecision =
  | { kind: "none" }
  | { kind: "close-menu" }
  | { kind: "close-panel" }
  | { kind: "cancel-rename" }
  | { kind: "clear-selection" }
  | { kind: "rename"; key: string }
  | { kind: "archive"; keys: string[] };

const NONE: MapKeyDecision = { kind: "none" };

/**
 * Decide what Esc, F2 and Del do on the map.
 *
 * - A modal layer (dialog, palette, confirm) owns every key: the map stays silent,
 *   like legacy `if (edit || menu || dialog || cariBuka) return` (R3).
 * - Esc closes the innermost map layer first: menu, panel, rename, then the selection.
 * - F2 renames inline every card that has a name to change: chats, groups and real
 *   projects (upstream `saveProject({ name })`). Root and "Tanpa proyek" do nothing.
 * - Del archives the selection, cards with content included (R4): the caller expands
 *   projects and groups into their chats. The root card never archives.
 */
export function mapKeyDecision(key: string, state: MapKeyState): MapKeyDecision {
  if (key !== "Escape" && key !== "F2" && key !== "Delete") return NONE;
  if (state.modalOpen) return NONE;
  if (key === "Escape") {
    if (state.menuOpen) return { kind: "close-menu" };
    if (state.panelOpen) return { kind: "close-panel" };
    if (state.renamingKey) return { kind: "cancel-rename" };
    return state.selected.length ? { kind: "clear-selection" } : NONE;
  }
  if (state.menuOpen || state.panelOpen || state.renamingKey) return NONE;
  if (key === "Delete") {
    const keys = state.selected
      .filter((target) => target.kind !== "root")
      .map((target) => target.key);
    return keys.length ? { kind: "archive", keys } : NONE;
  }
  // F2 acts on a single card, like legacy `terpilihId`.
  if (state.selected.length !== 1) return NONE;
  const target = state.selected[0]!;
  if (target.kind === "task" || target.kind === "group") return { kind: "rename", key: target.key };
  if (target.kind === "project" && !target.unassigned) return { kind: "rename", key: target.key };
  return NONE;
}

/**
 * Chat keys an archive of `keys` covers (R4): a chat key stays itself, a project or
 * group key expands to every chat in its branch (nested groups included). Keys
 * without a branch (root, stale keys) contribute nothing. Order follows the input,
 * duplicates are dropped, so selecting a group and one of its chats archives it once.
 */
export function archiveChatKeys(
  keys: readonly string[],
  byKey: ReadonlyMap<string, MapBranch>,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (key: string) => {
    if (seen.has(key)) return;
    seen.add(key);
    out.push(key);
  };
  const walk = (branch: MapBranch) => {
    for (const child of branch.children) walk(child);
    for (const chat of branch.chats) push(taskKey(chat.id));
  };
  for (const key of keys) {
    if (key.startsWith("task:")) {
      push(key);
      continue;
    }
    const branch = byKey.get(key);
    if (branch) walk(branch);
  }
  return out;
}

/**
 * True when a modal layer sits above the map: an open dialog or alert dialog (the
 * palette and every confirm/move/folder dialog render one). The map's own chat panel
 * and menu are not modal and are handled through their own state.
 */
export function hasOpenModal(root: ParentNode | null | undefined): boolean {
  if (!root) return false;
  return Boolean(root.querySelector('[role="dialog"], [role="alertdialog"]'));
}
