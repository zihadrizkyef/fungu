import { useEffect, useState } from "react";
import { forestChats, type MapBranch } from "./map-forest.js";
import type { MapChatRow, MapGroupView, MapProject } from "./model.js";
import type { MapChatTab } from "./chat-list.js";
import { useMapPanelWidth } from "./useMapPanelWidth.js";
import type { MapPanelTarget } from "./useMapNodeActions.js";

/**
 * Everything the "Semua chat" column needs (T-184/T-195, extended in T-174).
 *
 * The panel can point at a project or at a synthetic group: a group's rows are the
 * chats of its whole subtree (read from the forest, not from one project). The
 * panel column closes with the legacy 0.4 s slide, so the content outlives the
 * `panel` state: the last open panel is remembered and dropped only once the
 * column has finished collapsing.
 */
export function useMapPanelSnapshot({
  panel,
  panelRows,
  forest,
  projects,
  t,
}: {
  panel: MapPanelTarget | null;
  panelRows: MapChatRow[];
  /** The display forest; a group key resolves to its subtree. */
  forest: { byKey: Map<string, MapBranch> };
  projects: readonly MapProject[];
  t(id: string, values?: Record<string, string | number>): string;
}) {
  const panelBranch = panel ? (forest.byKey.get(panel.key) ?? null) : null;
  const panelGroup = panelBranch?.card.kind === "group" ? panelBranch.card.group : null;
  const panelProject = panel
    ? (projects.find((project) => project.key === panel.key) ?? null)
    : null;
  const panelRowsEffective = (() => {
    if (!panel || !panelGroup) return panelRows;
    return forestChats([panelBranch!]).map((task) => ({
      id: task.id,
      title: task.title.trim() || t("untitled"),
      status: task.status,
      archived: false,
      updatedAt: task.updatedAt,
      workspacePath: task.workspacePath,
      ...(task.workspaceIdentity ? { workspaceIdentity: task.workspaceIdentity } : {}),
    }));
  })();
  const panelTitle = t("panel.title", {
    name: panelGroup
      ? panelGroup.name
      : panelProject?.unassigned
        ? t("unassigned")
        : panelProject?.name || t("unassigned"),
  });

  const panelOpen = Boolean(panel);
  const panelPresence = useMapPanelWidth(panelOpen);
  const [panelSnapshot, setPanelSnapshot] = useState<{
    key: string;
    tab: MapChatTab;
    title: string;
    path?: string;
    rows: MapChatRow[];
  } | null>(null);
  useEffect(() => {
    if (!panel) return;
    setPanelSnapshot({
      key: panel.key,
      tab: panel.tab,
      title: panelTitle,
      ...(panelGroup?.folder
        ? { path: panelGroup.folder }
        : panelProject?.primaryPath
          ? { path: panelProject.primaryPath }
          : {}),
      rows: panelRowsEffective,
    });
  }, [panel, panelTitle, panelGroup, panelProject, panelRowsEffective]);
  useEffect(() => {
    if (!panelPresence.mounted) setPanelSnapshot(null);
  }, [panelPresence.mounted]);

  return {
    panelGroup: panelGroup as MapGroupView | null,
    panelOpen,
    panelPresence,
    panelSnapshot,
  };
}
