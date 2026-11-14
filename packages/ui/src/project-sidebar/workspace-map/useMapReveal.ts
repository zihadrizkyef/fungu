import { useEffect, useRef } from "react";
import { MAP_PAD, type MapLayout } from "./model.js";
import { branchChainOfTask, type MapBranch } from "./map-forest.js";
import type { Camera } from "./gesture.js";

/**
 * Reveal the active chat on the map (T-179, reworked in T-174): expand the branch
 * chain that holds it first, then pan the card into view. The chain matters now
 * that chats can sit inside nested groups — expanding only the owning project is
 * not enough when a group between the root and the chat is still folded.
 *
 * The very first run only expands the branch: the map opens at the top instead of
 * jumping to one chat.
 */
export function useMapReveal({
  activeTaskId,
  layoutRoots,
  displayLayout,
  viewport,
  cameraRef,
  animate,
  expandKeys,
}: {
  activeTaskId: string | null;
  /** The branches the layout was built from (whole forest, or the entered one). */
  layoutRoots: readonly MapBranch[];
  displayLayout: MapLayout;
  viewport: { w: number; h: number };
  cameraRef: React.RefObject<Camera>;
  animate(camera: Camera): void;
  /** Open every card key of a chain (persisted expanded set). */
  expandKeys(keys: readonly string[]): void;
}) {
  const pendingReveal = useRef<string | null>(null);
  const initialRevealDone = useRef(false);

  useEffect(() => {
    pendingReveal.current = activeTaskId ?? null;
  }, [activeTaskId]);

  useEffect(() => {
    const taskId = pendingReveal.current;
    if (!taskId || !viewport.w || !viewport.h) return;
    const firstRun = !initialRevealDone.current;
    initialRevealDone.current = true;
    const node = displayLayout.nodes.find((item) => item.task?.id === taskId);
    if (!node) {
      const chain = branchChainOfTask(layoutRoots, taskId);
      if (chain) expandKeys(chain);
      return;
    }
    pendingReveal.current = null;
    if (firstRun) return;
    const current = cameraRef.current;
    const left = current.x + node.x * current.k;
    const top = current.y + node.y * current.k;
    const right = left + node.w * current.k;
    const bottom = top + node.h * current.k;
    if (left >= 0 && top >= 0 && right <= viewport.w && bottom <= viewport.h) return;
    const minX = Math.min(MAP_PAD, viewport.w - displayLayout.width * current.k - MAP_PAD);
    const minY = Math.min(MAP_PAD, viewport.h - displayLayout.height * current.k - MAP_PAD);
    animate({
      ...current,
      x: Math.min(MAP_PAD, Math.max(minX, viewport.w / 3 - node.x * current.k)),
      y: Math.min(MAP_PAD, Math.max(minY, viewport.h / 3 - node.y * current.k)),
    });
  }, [layoutRoots, displayLayout, viewport.h, viewport.w, animate, cameraRef, expandKeys]);
}
