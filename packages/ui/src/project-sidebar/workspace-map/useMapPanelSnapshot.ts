import { useEffect, useState } from "react";
import type { MapChatRow, MapProject } from "./model.js";
import type { MapChatTab } from "./chat-list.js";
import { useMapPanelWidth } from "./useMapPanelWidth.js";
import type { MapPanelTarget } from "./useMapNodeActions.js";

/**
 * Everything the "Semua chat" column needs (T-184/T-195).
 *
 * The panel points at a project branch; its rows come from `panelRows` (the tree's
 * tasks of that project, archived ones included). The panel column closes with the
 * legacy 0.4 s slide, so the content outlives the `panel` state: the last open panel
 * is remembered and dropped only once the column has finished collapsing.
 */
export function useMapPanelSnapshot({
  panel,
  panelRows,
  projects,
  t,
}: {
  panel: MapPanelTarget | null;
  panelRows: MapChatRow[];
  projects: readonly MapProject[];
  t(id: string, values?: Record<string, string | number>): string;
}) {
  const panelProject = panel
    ? (projects.find((project) => project.key === panel.key) ?? null)
    : null;
  const panelTitle = t("panel.title", {
    name: panelProject?.unassigned ? t("unassigned") : (panelProject?.name || t("unassigned")),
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
      // The effective folder: the node's own root, else the inherited one (K-97).
      ...(panelProject?.folder ? { path: panelProject.folder } : {}),
      rows: panelRows,
    });
  }, [panel, panelTitle, panelProject, panelRows]);
  useEffect(() => {
    if (!panelPresence.mounted) setPanelSnapshot(null);
  }, [panelPresence.mounted]);

  return {
    panelOpen,
    panelPresence,
    panelSnapshot,
  };
}
