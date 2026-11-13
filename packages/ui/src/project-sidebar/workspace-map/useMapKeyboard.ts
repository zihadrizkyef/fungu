import { useEffect } from "react";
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
}) {
  useEffect(() => {
    const selectedKey = selectedKeys.size === 1 ? [...selectedKeys][0]! : null;
    const onKeyDown = (event: KeyboardEvent) => {
      // Ctrl/⌘+K toggles the map palette (legacy T-052). The app-level Command Center
      // does not consume this key while the map is the main view (App.tsx), so it is
      // free here; a second press closes the palette again.
      if (
        !event.defaultPrevented &&
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        togglePalette();
        return;
      }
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
        if (node?.task) startRename(selectedKey);
        else if (node?.project && !node.project.unassigned) openEdit(selectedKey);
        return;
      }
      if (event.key === "Delete") {
        event.preventDefault();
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
  ]);
}
