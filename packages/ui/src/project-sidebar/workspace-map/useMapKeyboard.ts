import { useEffect } from "react";
import { isPaletteToggle } from "./map-interactions.js";
import type { MapNode } from "./model.js";

/**
 * Map keyboard (T-184/T-185/T-194): Ctrl/⌘+K toggles the palette, Esc clears, F2
 * renames a chat (or opens the project editor), Del archives. While a menu, the panel
 * or an inline rename is open, those keys belong to it instead of the canvas.
 */
export function useMapKeyboard({
  menuOpen,
  panelOpen,
  renamingKey,
  selectedKeys,
  displayNodeByKey,
  togglePalette,
  closeMenu,
  closePanel,
  cancelRename,
  clearSelection,
  archive,
  startRename,
  openEdit,
  deleteGroup,
}: {
  menuOpen: boolean;
  panelOpen: boolean;
  renamingKey: string | null;
  selectedKeys: ReadonlySet<string>;
  displayNodeByKey: ReadonlyMap<string, MapNode>;
  togglePalette(): void;
  closeMenu(): void;
  closePanel(): void;
  cancelRename(): void;
  clearSelection(): void;
  archive(keys: string[]): void;
  startRename(key: string): void;
  openEdit(key: string): void;
  /** Confirmed dissolve of a group card (T-174). */
  deleteGroup?(key: string): void;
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

  useEffect(() => {
    const selectedKey = selectedKeys.size === 1 ? [...selectedKeys][0]! : null;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable]")) return;
      if (event.key === "Escape") {
        if (menuOpen) return closeMenu();
        if (panelOpen) return closePanel();
        if (renamingKey) return cancelRename();
        clearSelection();
        return;
      }
      if (menuOpen || panelOpen || renamingKey) return;
      if (selectedKeys.size >= 2 && event.key === "Delete") {
        event.preventDefault();
        archive([...selectedKeys]);
        return;
      }
      if (!selectedKey) return;
      const node = displayNodeByKey.get(selectedKey);
      if (event.key === "F2") {
        event.preventDefault();
        if (node?.task || node?.kind === "group") startRename(selectedKey);
        else if (node?.project && !node.project.unassigned) openEdit(selectedKey);
        return;
      }
      if (event.key === "Delete") {
        event.preventDefault();
        // A group dissolves through its own confirmed path (T-174); chats archive.
        if (node?.kind === "group") {
          deleteGroup?.(selectedKey);
          return;
        }
        archive([selectedKey]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    menuOpen,
    panelOpen,
    renamingKey,
    selectedKeys,
    displayNodeByKey,
    togglePalette,
    closeMenu,
    closePanel,
    cancelRename,
    clearSelection,
    archive,
    startRename,
    openEdit,
    deleteGroup,
  ]);
}
