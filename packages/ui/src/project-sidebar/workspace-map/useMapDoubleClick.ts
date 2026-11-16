import { useCallback, type MouseEvent as ReactMouseEvent } from "react";
import type { Camera } from "./gesture.js";
import {
  doubleClickIntent,
  worldPointAt,
  type MapDoubleClickTarget,
  type MapPoint,
} from "./map-interactions.js";

/**
 * Double click on the canvas (T-194, legacy `saatKlikDua`).
 *
 * The canvas uses event delegation: the handler resolves the target into one of the
 * legacy intents (`doubleClickIntent`), then calls the matching action. Kept out of
 * `useMapPointer` so the pointer hook stays about press/move/release and this rule
 * has one obvious home.
 */
export function useMapDoubleClick({
  cameraRef,
  canCreateChat,
  onCreateChat,
  onRenameChat,
  onCreateProject,
  onToggleGroup,
}: {
  cameraRef: React.RefObject<Camera>;
  canCreateChat: boolean;
  onCreateChat(key: string): void;
  onRenameChat(key: string): void;
  /** Open the "new project" dialog with the pointer's world point (T-073 trick). */
  onCreateProject(point: MapPoint, screen: { x: number; y: number }): void;
  /** Fold or open a group card (T-174). */
  onToggleGroup(key: string): void;
}) {
  return useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement;
      // Controls inside a card (chevron, menu, hover icons, resize handle) and form
      // fields keep their own behaviour.
      if (
        target.closest("[data-no-drag]") ||
        target.closest("[data-resize-side]")
      )
        return;

      const node = target.closest<HTMLElement>("[data-map-node]");
      const key = node?.dataset.mapKey;
      const kind = node?.dataset.kind;
      const background =
        target === event.currentTarget || target.dataset.mapWorld === "true";

      let where: MapDoubleClickTarget = "other";
      if (background) where = "background";
      else if (node && kind === "project") where = "project";
      else if (node && kind === "group") where = "group";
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
      if (intent === "toggle-fold" && key) {
        onToggleGroup(key);
        return;
      }
      if (intent === "create-project") {
        const rect = event.currentTarget.getBoundingClientRect();
        onCreateProject(
          worldPointAt(
            cameraRef.current,
            event.clientX - rect.left,
            event.clientY - rect.top,
          ),
          { x: event.clientX, y: event.clientY },
        );
      }
    },
    [
      cameraRef,
      canCreateChat,
      onCreateChat,
      onCreateProject,
      onRenameChat,
      onToggleGroup,
    ],
  );
}
