import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { ProjectAvailability, ProjectTree } from "@/project-sidebar/contract.js";
import { mapProjectsFromTree, type MapProject } from "./model.js";

/**
 * The map's own undo toast (T-246 B11), a port of the legacy `ToastUrungkan`: an ink
 * pill 22 px above the bottom edge that rises in 0.3 s, holds for 6 s and carries one
 * "Urungkan" button. The upstream panel toast stays for errors and other notices.
 *
 * It also keeps the chats being archived out of the map until the tree refresh drops
 * them, so a card disappears the moment it is archived instead of after the server
 * round trip (legacy `setNodeSemua` before the toast).
 */

const TOAST_MS = 6000;

interface MapToastItem {
  id: number;
  text: string;
  onUndo?: () => void;
}

let toastItem: MapToastItem | null = null;
let hiddenTaskIds: ReadonlySet<string> = new Set();
let nextId = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Show the map toast, replacing the previous one (a newer archive wins). */
export function showMapToast(text: string, onUndo?: () => void) {
  toastItem = { id: ++nextId, text, ...(onUndo ? { onUndo } : {}) };
  emit();
}

function closeMapToast(id: number) {
  if (toastItem?.id !== id) return;
  toastItem = null;
  emit();
}

/** Hide chats from the map right away (archive in flight). */
export function hideMapTasks(taskIds: readonly string[]) {
  hiddenTaskIds = new Set([...hiddenTaskIds, ...taskIds]);
  emit();
}

/** Let the chats show again: the tree refreshed without them, or the archive failed. */
export function revealMapTasks(taskIds: readonly string[]) {
  const next = new Set(hiddenTaskIds);
  for (const id of taskIds) next.delete(id);
  hiddenTaskIds = next;
  emit();
}

/** Map projects from the tree, minus the chats being archived this moment. */
export function useMapProjects(
  tree: ProjectTree,
  availability: ReadonlyMap<string, ProjectAvailability> | undefined,
): MapProject[] {
  const hidden = useSyncExternalStore(subscribe, () => hiddenTaskIds);
  return useMemo(() => {
    const visible =
      hidden.size === 0
        ? tree
        : { ...tree, tasks: tree.tasks.filter((task) => !hidden.has(task.taskId)) };
    return mapProjectsFromTree(visible, availability);
  }, [tree, availability, hidden]);
}

export function MapToast() {
  const { intl } = useZCodeIntl();
  const item = useSyncExternalStore(subscribe, () => toastItem);
  useEffect(() => {
    if (!item) return;
    const timer = setTimeout(() => closeMapToast(item.id), TOAST_MS);
    return () => clearTimeout(timer);
  }, [item]);
  // Leaving the map (a chat opens) drops the toast, like the legacy canvas unmounting.
  useEffect(() => () => void (toastItem = null), []);
  if (!item) return null;
  return (
    <div key={item.id} className="fungu-toast" role="status" data-testid="project-map-toast">
      <span>{item.text}</span>
      {item.onUndo ? (
        <button
          type="button"
          onClick={() => {
            item.onUndo?.();
            closeMapToast(item.id);
          }}
        >
          {intl.formatMessage({ id: "map.toast.undo" })}
        </button>
      ) : null}
    </div>
  );
}
