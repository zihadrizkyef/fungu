import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  MAP_CHAT_LIMIT,
  type MapEdge,
  type MapNode,
  type MapProject,
  type MapTask,
} from "./model.js";
import type { MapPreview } from "./useMapPointer.js";
import { MapWires, MoreNode, ProjectNode, RootNode, TaskNode } from "./WorkspaceNodes.js";

/**
 * The laid-out cards of the map, inside the panned/zoomed world layer (T-195 split
 * out of `WorkspaceMap.tsx` to stay under the 800-line gate).
 *
 * Pure rendering: every rule that decides what a card says lives in the node
 * components and `model.ts`; this file only walks the layout, swaps in the previewed
 * box while a card is dragged, and forwards the callbacks.
 */

export interface MapWorldActions {
  toggle(key: string): void;
  doneChip(key: string): void;
  menu(key: string, kind: "project" | "task", x: number, y: number): void;
  addChat(key: string): void;
  enter(key: string): void;
  /** `+N` card: open the panel on the tab that actually holds the folded chats. */
  openFolded(key: string, tab: "active" | "done" | "archived"): void;
  open(task: MapTask): void;
  archive(key: string): void;
  delete(key: string): void;
  rename(key: string, title: string): void;
  renameCancel(): void;
}

export function MapWorld({
  camera,
  width,
  height,
  edges,
  nodes,
  boxes,
  preview,
  selectedKeys,
  expanded,
  drafts,
  tokens,
  activeTaskId,
  renamingKey,
  showDone,
  canCreateChat,
  counts,
  visibleProjects,
  actions,
}: {
  camera: { x: number; y: number; k: number };
  width: number;
  height: number;
  edges: readonly MapEdge[];
  nodes: readonly MapNode[];
  /** Boxes for the wires; the previewed card follows the pointer while dragging. */
  boxes: ReadonlyMap<string, MapNode>;
  preview: MapPreview | null;
  selectedKeys: ReadonlySet<string>;
  expanded: ReadonlySet<string>;
  drafts: ReadonlyMap<string, number>;
  tokens: ReadonlyMap<string, number>;
  activeTaskId: string | null;
  renamingKey: string | null;
  showDone: boolean;
  canCreateChat: boolean;
  counts: { projects: number; tasks: number };
  visibleProjects: readonly MapProject[];
  actions: MapWorldActions;
}) {
  const { intl } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `map.${id}` }, values);

  return (
    <div
      data-map-world="true"
      className="absolute left-0 top-0 origin-top-left will-change-transform"
      style={{
        transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.k})`,
        width,
        height,
      }}
    >
      <MapWires edges={edges} boxes={boxes} />
      {nodes.map((node) => {
        const box = preview?.key === node.key ? preview.box : node;
        const selected = selectedKeys.has(node.key);
        return node.kind === "root" ? (
          <RootNode
            key={node.key}
            nodeKey={node.key}
            x={box.x}
            y={box.y}
            w={box.w}
            h={box.h}
            title={t("root")}
            summary={t("rootSummary", { projects: counts.projects, tasks: counts.tasks })}
            selected={selected}
          />
        ) : node.kind === "project" && node.project ? (
          <ProjectNode
            key={node.key}
            nodeKey={node.key}
            project={node.project}
            draftCount={node.project.tasks.filter((task) => drafts.has(task.id)).length}
            canCreateChat={canCreateChat}
            x={box.x}
            y={box.y}
            w={box.w}
            h={box.h}
            expanded={expanded.has(node.key)}
            selected={selected}
            showDone={showDone}
            toggleLabel={t("toggleProject", {
              name: node.project.unassigned ? t("unassigned") : node.project.name,
            })}
            menuLabel={t("cardMenu", {
              name: node.project.unassigned ? t("unassigned") : node.project.name,
            })}
            onToggle={() => actions.toggle(node.key)}
            onDoneChip={() => actions.doneChip(node.key)}
            onMenu={(x, y) => actions.menu(node.key, "project", x, y)}
            onAddChat={() => actions.addChat(node.key)}
            onEnter={() => actions.enter(node.key)}
          />
        ) : node.kind === "more" ? (
          <MoreNode
            key={node.key}
            nodeKey={node.key}
            x={box.x}
            y={box.y}
            w={box.w}
            h={box.h}
            count={node.more ?? 0}
            hint={t("moreHint")}
            openLabel={t("moreOpen")}
            onOpen={() => {
              // The folded chats are the ones past the card cap; tasks are sorted with
              // finished ones last, so open the tab that actually holds them.
              const key = node.key.slice("more:".length);
              const project = visibleProjects.find((item) => item.key === key);
              const hidden = project?.tasks.slice(MAP_CHAT_LIMIT) ?? [];
              actions.openFolded(
                key,
                hidden.length > 0 && hidden.every((task) => task.status === "done")
                  ? "done"
                  : "active",
              );
            }}
          />
        ) : node.task ? (
          <TaskNode
            key={node.key}
            nodeKey={node.key}
            task={node.task}
            project={node.project ?? null}
            draftAt={drafts.get(node.task.id) ?? null}
            tokens={tokens.get(node.task.id) ?? node.task.goalTokens}
            x={box.x}
            y={box.y}
            w={box.w}
            h={box.h}
            active={activeTaskId === node.task.id}
            selected={selected}
            renaming={renamingKey === node.key}
            menuLabel={t("cardMenu", { name: node.task.title })}
            onOpen={actions.open}
            onMenu={(x, y) => actions.menu(node.key, "task", x, y)}
            onArchive={() => actions.archive(node.key)}
            onDelete={() => actions.delete(node.key)}
            onRename={(title) => actions.rename(node.key, title)}
            onRenameCancel={actions.renameCancel}
          />
        ) : null;
      })}
    </div>
  );
}
