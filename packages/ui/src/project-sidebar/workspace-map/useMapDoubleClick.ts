import { useCallback, type MouseEvent as ReactMouseEvent, type RefObject } from "react";
import { doubleClickIntent, type MapDoubleClickTarget } from "./map-interactions.js";
import type { MapMenuAction } from "./node-actions.js";
import type { MapMenuTarget } from "./useMapNodeActions.js";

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
  onToggleGroup,
  groupScoped,
}: {
  canCreateChat: boolean;
  /** The group holds chats (project scope), so a double click creates one (T-244). */
  groupScoped(key: string): boolean;
  onCreateChat(key: string): void;
  onRenameChat(key: string): void;
  /**
   * Create a free node in the current container (T-238, legacy T-073). `px`/`py` is
   * the click point inside the canvas, so the new card can show up under it (T-245).
   */
  onCreateNode(px: number, py: number): void;
  /** Fold or open a group card (T-174). */
  onToggleGroup(key: string): void;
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
      else if (node && kind === "group") where = "group";
      else if (node && kind === "task") {
        where = target.closest("[data-map-title]") ? "taskTitle" : "task";
      }

      const intent = doubleClickIntent(where, canCreateChat, {
        groupScoped: where === "group" && key ? groupScoped(key) : false,
      });
      if (intent === "create-chat" && key) {
        onCreateChat(key);
        return;
      }
      if (intent === "rename-chat" && key) {
        onRenameChat(key);
        return;
      }
      if (intent === "toggle-fold" && key) {
        onToggleGroup(key);
        return;
      }
      if (intent === "create-node") {
        const rect = event.currentTarget.getBoundingClientRect();
        onCreateNode(event.clientX - rect.left, event.clientY - rect.top);
      }
    },
    [canCreateChat, onCreateChat, onCreateNode, onRenameChat, onToggleGroup, groupScoped],
  );
}

/**
 * Canvas menu (right click on the background, T-257): "Node baru" lands under the
 * click exactly like a double click; every other entry keeps the regular dispatch.
 */
export function useCanvasMenuSelect({
  menu,
  canvasRef,
  closeMenu,
  onCreateNode,
  runMenuAction,
}: {
  menu: MapMenuTarget | null;
  canvasRef: RefObject<HTMLDivElement | null>;
  closeMenu(): void;
  onCreateNode(px: number, py: number): void;
  runMenuAction(action: MapMenuAction): void;
}) {
  return useCallback(
    (action: MapMenuAction) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (menu?.kind === "root" && action === "add-group" && rect) {
        closeMenu();
        onCreateNode(menu.x - rect.left, menu.y - rect.top);
        return;
      }
      runMenuAction(action);
    },
    [menu, canvasRef, closeMenu, onCreateNode, runMenuAction],
  );
}
