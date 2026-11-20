import { useEffect, useMemo, useRef } from "react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  MAP_CHAT_LIMIT,
  type MapEdge,
  type MapNode,
  type MapProject,
  type MapTask,
} from "./model.js";
import type { MapPreview } from "./useMapPointer.js";
import type { MapHoverLink, MapLinkView } from "./useMapPointer.js";
import type { MapLinkPortPair } from "./map-links.js";
import { detailFlags, detailLevel, type MapDetail } from "./detail-level.js";
import { mapCullRect, visibleCards, visibleWires } from "./viewport.js";
import type { MapGroupActions, MapProjectActions, MapTaskActions } from "./card-parts.js";
import { GroupNode } from "./GroupNode.js";
import { MapWires, MoreNode, ProjectNode, TaskNode } from "./WorkspaceNodes.js";
import { MapLinkLayer } from "./MapLinkLayer.js";

/**
 * The laid-out cards of the map, inside the panned/zoomed world layer (T-195 split
 * out of `WorkspaceMap.tsx` to stay under the 800-line gate).
 *
 * Pure rendering: every rule that decides what a card says lives in the node
 * components and `model.ts`; this file only walks the layout, swaps in the previewed
 * box while a card is dragged, and forwards the callbacks.
 *
 * Large maps (T-186): only the cards inside the viewport (plus a margin, see
 * `viewport.ts`) are mounted, and a zoomed-out map drops the costly detail of each
 * card (`detail-level.ts`). Card actions travel as one stable bundle per kind, so a
 * camera move never re-renders a card whose box did not change.
 */

export interface MapWorldActions {
  toggle(key: string): void;
  doneChip(key: string): void;
  menu(key: string, kind: "project" | "task" | "group", x: number, y: number): void;
  addChat(key: string): void;
  enter(key: string): void;
  /** Leave the entered branch, like the "Semua" crumb (T-245). */
  exit(): void;
  /** Group hover icons (T-244 B9): a subgroup inside, the group folder. */
  addNode(key: string): void;
  setFolder(key: string): void;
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
  viewport,
  width,
  height,
  edges,
  nodes,
  boxes,
  preview,
  link,
  hoverLink,
  ports,
  selectedKeys,
  expanded,
  drafts,
  tokens,
  activeTaskId,
  renamingKey,
  renamingFresh = false,
  /** Key of the entered branch; its card offers "leave" instead of "focus". */
  enteredKey,
  showDone,
  canCreateChat,
  visibleProjects,
  actions,
}: {
  camera: { x: number; y: number; k: number };
  /** Canvas size in screen pixels; 0×0 before the first measure (nothing is culled). */
  viewport: { w: number; h: number };
  width: number;
  height: number;
  edges: readonly MapEdge[];
  nodes: readonly MapNode[];
  /** Boxes for the wires; the previewed card follows the pointer while dragging. */
  boxes: ReadonlyMap<string, MapNode>;
  preview: MapPreview | null;
  /** Wire being dragged (T-261); the wire layer draws it and hides the old one. */
  link: MapLinkView | null;
  /** Edge dot under the pointer while no wire is being dragged. */
  hoverLink: MapHoverLink | null;
  /** Stored edges of the wires (T-261). */
  ports: ReadonlyMap<string, MapLinkPortPair>;
  selectedKeys: ReadonlySet<string>;
  expanded: ReadonlySet<string>;
  drafts: ReadonlyMap<string, number>;
  tokens: ReadonlyMap<string, number>;
  activeTaskId: string | null;
  renamingKey: string | null;
  /** The renamed card was created a moment ago (its hint says "Esc batal", T-246). */
  renamingFresh?: boolean;
  /** The entered branch (project or group), null on the whole map. */
  enteredKey?: string | null;
  showDone: boolean;
  canCreateChat: boolean;
  visibleProjects: readonly MapProject[];
  actions: MapWorldActions;
}) {
  const { intl } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `map.${id}` }, values);

  // One stable bundle per card kind: the cards are memoised, so handing them fresh
  // closures on every camera frame would re-render all of them. The ref keeps the
  // bundle calling the current handlers without changing its identity.
  const actionsRef = useRef(actions);
  useEffect(() => {
    actionsRef.current = actions;
  }, [actions]);
  const projectActions = useMemo<MapProjectActions>(
    () => ({
      toggle: (key) => actionsRef.current.toggle(key),
      doneChip: (key) => actionsRef.current.doneChip(key),
      menu: (key, x, y) => actionsRef.current.menu(key, "project", x, y),
      addChat: (key) => actionsRef.current.addChat(key),
      addNode: (key) => actionsRef.current.addNode(key),
      setFolder: (key) => actionsRef.current.setFolder(key),
      enter: (key) => actionsRef.current.enter(key),
      rename: (key, title) => actionsRef.current.rename(key, title),
      renameCancel: () => actionsRef.current.renameCancel(),
    }),
    [],
  );
  const taskActions = useMemo<MapTaskActions>(
    () => ({
      open: (task) => actionsRef.current.open(task),
      menu: (key, x, y) => actionsRef.current.menu(key, "task", x, y),
      archive: (key) => actionsRef.current.archive(key),
      delete: (key) => actionsRef.current.delete(key),
      rename: (key, title) => actionsRef.current.rename(key, title),
      renameCancel: () => actionsRef.current.renameCancel(),
    }),
    [],
  );
  const groupActions = useMemo<MapGroupActions>(
    () => ({
      toggle: (key) => actionsRef.current.toggle(key),
      doneChip: (key) => actionsRef.current.doneChip(key),
      addNode: (key) => actionsRef.current.addNode(key),
      setFolder: (key) => actionsRef.current.setFolder(key),
      menu: (key, x, y) => actionsRef.current.menu(key, "group", x, y),
      enter: (key) => actionsRef.current.enter(key),
      exit: () => actionsRef.current.exit(),
      addChat: (key) => actionsRef.current.addChat(key),
      rename: (key, title) => actionsRef.current.rename(key, title),
      renameCancel: () => actionsRef.current.renameCancel(),
    }),
    [],
  );

  const level = detailLevel(camera.k);
  const detail = useMemo<MapDetail>(() => detailFlags(level), [level]);

  // Culling: the visible world rectangle, plus anything that must stay on screen for
  // interaction (selection, an in-progress rename, the card being dragged).
  const rect = useMemo(() => mapCullRect(camera, viewport), [camera, viewport]);
  const keep = useMemo(() => {
    const keys = new Set(selectedKeys);
    if (renamingKey) keys.add(renamingKey);
    if (preview) keys.add(preview.key);
    return keys;
  }, [selectedKeys, renamingKey, preview]);
  const drawn = useMemo(() => visibleCards(nodes, rect, keep), [nodes, rect, keep]);
  const dots = useMemo(() => {
    const map = new Map<string, "right" | "bottom">();
    for (const node of drawn) {
      if (node.foldable === false || (node.innerCount ?? 0) <= 0) continue;
      map.set(node.key, node.foldSide ?? "right");
    }
    return map;
  }, [drawn]);
  const wires = useMemo(() => visibleWires(edges, boxes, rect), [edges, boxes, rect]);

  // Cards that were never drawn before fade in; a card that merely re-enters the
  // cull margin must not replay the animation, or panning would blink at the edge.
  const knownRef = useRef(new Set<string>());
  const entering = useMemo(() => {
    const fresh = new Set<string>();
    for (const node of drawn) if (!knownRef.current.has(node.key)) fresh.add(node.key);
    return fresh;
  }, [drawn]);
  useEffect(() => {
    for (const node of drawn) knownRef.current.add(node.key);
  }, [drawn]);

  // Light telemetry (T-186): the counts are always readable from the DOM
  // (`[data-map-world]`), so a CDP session can check culling without the UI.
  // A dev-only console line marks when the drawn set changes.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    console.debug(
      `[map] cards ${drawn.length}/${nodes.length}, wires ${wires.length}/${edges.length}`,
    );
  }, [drawn.length, wires.length, nodes.length, edges.length]);

  return (
    <div
      data-map-world="true"
      data-map-drawn={drawn.length}
      data-map-total={nodes.length}
      data-map-wires={wires.length}
      data-map-wires-total={edges.length}
      data-map-detail={level}
      className="absolute left-0 top-0 origin-top-left will-change-transform"
      style={{
        transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.k})`,
        width,
        height,
      }}
    >
      <MapWires edges={wires} boxes={boxes} dots={dots} ports={ports} link={link} />
      {drawn.map((node) => {
        const box = preview?.key === node.key ? preview.box : node;
        const selected = selectedKeys.has(node.key);
        const isEntering = entering.has(node.key);
        return node.kind === "group" && node.group ? (
          <GroupNode
            key={node.key}
            nodeKey={node.key}
            group={node.group}
            preview={node.preview}
            drafts={drafts}
            showDone={showDone}
            hasChildren={(node.childCount ?? 0) > 0}
            innerCount={node.innerCount ?? 0}
            foldable={node.foldable !== false}
            canAddChat={node.group.scope !== null && canCreateChat}
            detail={detail}
            x={box.x}
            y={box.y}
            w={box.w}
            h={box.h}
            expanded={expanded.has(node.key)}
            selected={selected}
            focused={node.key === enteredKey}
            renaming={renamingKey === node.key}
            renameFresh={renamingFresh}
            entering={isEntering}
            foldSide={node.foldSide}
            actions={groupActions}
          />
        ) : node.kind === "project" && node.project ? (
          <ProjectNode
            key={node.key}
            nodeKey={node.key}
            project={node.project}
            preview={node.preview}
            drafts={drafts}
            hasChildren={(node.childCount ?? 0) > 0}
            innerCount={node.innerCount ?? 0}
            foldable={node.foldable !== false}
            canCreateChat={canCreateChat}
            detail={detail}
            x={box.x}
            y={box.y}
            w={box.w}
            h={box.h}
            expanded={expanded.has(node.key)}
            selected={selected}
            showDone={showDone}
            renaming={renamingKey === node.key}
            entering={isEntering}
            foldSide={node.foldSide}
            actions={projectActions}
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
            entering={isEntering}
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
            detail={detail}
            x={box.x}
            y={box.y}
            w={box.w}
            h={box.h}
            active={activeTaskId === node.task.id}
            selected={selected}
            renaming={renamingKey === node.key}
            entering={isEntering}
            actions={taskActions}
          />
        ) : null;
      })}
      {/* Connect affectations live above the cards, in world coordinates (T-261). */}
      <MapLinkLayer
        boxes={boxes}
        hover={
          link
            ? link.mode === "new"
              ? { key: link.sourceKey, port: link.fromPort }
              : link.childKey && link.childPort
                ? { key: link.childKey, port: link.childPort }
                : null
            : hoverLink
        }
        target={
          link?.targetKey && link.targetPort
            ? { key: link.targetKey, port: link.targetPort, valid: link.valid }
            : null
        }
      />
    </div>
  );
}
