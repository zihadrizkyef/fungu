import { useCallback, type MouseEvent as ReactMouseEvent } from "react";
import { doubleClickIntent, type MapDoubleClickTarget } from "./map-interactions.js";

/**
 * Double click on the canvas (T-194, legacy `saatKlikDua`).
 *
 * The canvas uses event delegation: the handler resolves the target into one of the
 * legacy intents (`doubleClickIntent`), then calls the matching action. Kept out of
 * `useMapPointer` so the pointer hook stays about press/move/release and this rule
 * has one obvious home.
 */
export function useMapDoubleClick({
  canCreateChat,
  onCreateChat,
  onRenameChat,
  onCreateNode,
}: {
  canCreateChat: boolean;
  onCreateChat(key: string): void;
  onRenameChat(key: string): void;
  /**
   * Create a node at the pointer (T-238, legacy T-073). Absent since T-267: the
   * handler went away with the synthetic groups and returns in T-268, wired to
   * `saveProject({ parentId: null })` at the click point (K-91).
   */
  onCreateNode?: (px: number, py: number) => void;
}) {
  return useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement;
      // Controls inside a card (chevron, menu, hover icons, resize handle) and form
      // fields keep their own behaviour.
      if (target.closest("[data-no-drag]") || target.closest("[data-resize-side]")) return;

      const node = target.closest<HTMLElement>("[data-map-node]");
      const key = node?.dataset.mapKey;
      const kind = node?.dataset.kind;
      const background = target === event.currentTarget || target.dataset.mapWorld === "true";

      let where: MapDoubleClickTarget = "other";
      if (background) where = "background";
      else if (node && kind === "project") where = "project";
      else if (node && kind === "task") {
        where = target.closest("[data-map-title]") ? "taskTitle" : "task";
      }

      const intent = doubleClickIntent(where, canCreateChat);
      if (intent === "create-chat" && key) {
        onCreateChat(key);
        return;
      }
      if (intent === "rename-chat" && key) {
        onRenameChat(key);
        return;
      }
      if (intent === "create-node" && onCreateNode) {
        const rect = event.currentTarget.getBoundingClientRect();
        onCreateNode(event.clientX - rect.left, event.clientY - rect.top);
      }
    },
    [canCreateChat, onCreateChat, onCreateNode, onRenameChat],
  );
}
