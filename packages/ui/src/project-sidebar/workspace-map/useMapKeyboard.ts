import { useEffect, useRef } from "react";
import { isPaletteToggle } from "./map-interactions.js";
import { hasOpenModal, mapKeyDecision, type MapKeyTarget } from "./map-keyboard.js";
import type { MapNode } from "./model.js";

/**
 * Map keyboard (T-184/T-185/T-194/T-242): Ctrl/⌘+K toggles the palette, Esc clears, F2
 * renames inline, Del archives (projects and groups through their chats). While a menu,
 * the panel or an inline rename is open, those keys belong to it; while a dialog or
 * the palette is open, the map ignores them entirely (`map-keyboard.ts`).
 */
export function useMapKeyboard({
  menuOpen,
  panelOpen,
  renamingKey,
  modalOpen,
  selectedKeys,
  displayNodeByKey,
  togglePalette,
  closeMenu,
  closePanel,
  cancelRename,
  clearSelection,
  archive,
  startRename,
}: {
  menuOpen: boolean;
  panelOpen: boolean;
  renamingKey: string | null;
  /** Map-owned modal state (palette, delete/move dialogs); the DOM check covers the rest. */
  modalOpen: boolean;
  selectedKeys: ReadonlySet<string>;
  displayNodeByKey: ReadonlyMap<string, MapNode>;
  togglePalette(): void;
  closeMenu(): void;
  closePanel(): void;
  cancelRename(): void;
  clearSelection(): void;
  /** Archive the selection; project and group keys expand to their chats. */
  archive(keys: string[]): void;
  startRename(key: string): void;
}) {
  // Ctrl/⌘+K toggles the map palette (legacy T-052). It listens in the capture phase
  // because the palette's own dialog handles the key on the way up: once the palette is
  // open its handler calls `preventDefault()`, so a bubble-phase listener on `window`
  // never sees the second press and the palette could be opened but not closed.
  // The app-level Command Center does not consume this key while the map is the main
  // view (App.tsx), so it stays free here.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isPaletteToggle(event)) return;
      event.preventDefault();
      event.stopPropagation();
      togglePalette();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [togglePalette]);

  // Whether a modal layer was open when the key went down. Read in the window capture
  // phase, before Radix's own document listener closes the dialog on Esc: by the time
  // the bubble-phase handler runs the dialog may already be gone, and the same Esc
  // would then also clear the selection (T-240 R3).
  const modalAtKeyDown = useRef(false);
  useEffect(() => {
    const onKeyDownCapture = () => {
      modalAtKeyDown.current = hasOpenModal(document);
    };
    window.addEventListener("keydown", onKeyDownCapture, true);
    return () => window.removeEventListener("keydown", onKeyDownCapture, true);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable]")) return;
      const selected: MapKeyTarget[] = [];
      for (const key of selectedKeys) {
        const node = displayNodeByKey.get(key);
        if (!node) continue;
        selected.push({ key, kind: node.kind, unassigned: node.project?.unassigned === true });
      }
      const decision = mapKeyDecision(event.key, {
        menuOpen,
        panelOpen,
        renamingKey,
        modalOpen: modalOpen || modalAtKeyDown.current,
        selected,
      });
      switch (decision.kind) {
        case "none":
          return;
        case "close-menu":
          return closeMenu();
        case "close-panel":
          return closePanel();
        case "cancel-rename":
          return cancelRename();
        case "clear-selection":
          return clearSelection();
        case "rename":
          event.preventDefault();
          return startRename(decision.key);
        case "archive":
          event.preventDefault();
          return archive(decision.keys);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    menuOpen,
    panelOpen,
    renamingKey,
    modalOpen,
    selectedKeys,
    displayNodeByKey,
    closeMenu,
    closePanel,
    cancelRename,
    clearSelection,
    archive,
    startRename,
  ]);
}
