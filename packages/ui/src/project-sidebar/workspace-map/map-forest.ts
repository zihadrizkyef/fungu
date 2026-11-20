import {
  MAP_CHAT_LIMIT,
  MAP_COLUMN_GAP,
  MAP_PAD,
  MAP_PROJECT_GAP,
  MAP_TASK_GAP,
  MAP_UNASSIGNED_KEY,
  countStatuses,
  doneChipShown,
  moreKey,
  sortTasks,
  taskKey,
  type MapCardSize,
  type MapEdge,
  type MapGroupView,
  type MapLayout,
  type MapNode,
  type MapFoldPreview,
  type MapPreviewNode,
  type MapProject,
  type MapStarredBranches,
  type MapTask,
} from "./model.js";
import {
  MAP_CARD_WIDTH,
  MIN_CARD_HEIGHT,
  MIN_CARD_WIDTH,
  cardContentHeight,
  type CardContent,
} from "./card-size.js";
import { scopeOfGroup, type MapGroup, type MapGroupState } from "./group-store.js";
import type { MapLayoutOptions } from "./map-layout-options.js";

export type { MapLayoutOptions } from "./map-layout-options.js";

/**
 * The display forest of the map (T-174): synthetic groups organised above/inside the
 * upstream projects, plus the recursive layout that walks it. Split out of
 * `model.ts` (architecture line cap); the types here flow back into `MapNode`
 * through a type-only import, so there is no runtime cycle.
 *
 * Pure module: no React, no DOM. Everything here is unit-tested.
 */

/** Stable card key of a synthetic group (`group:<id>`). */
export function groupKey(id: string): string {
  return `group:${id}`;
}

/**
 * Reshape a group view into the card-size shape: the fields only differ by name
 * (`subtreeChats` vs `tasks`), and a group is never pinned (T-174).
 */
export function groupCardContent(group: MapGroupView, folded: boolean): CardContent {
  return {
    kind: "group",
    group: {
      name: group.name,
      pinned: false,
      doneCount: group.doneCount,
      tasks: group.subtreeChats,
    },
    folded,
  };
}

/**
 * One display branch of the map forest (T-174): a project or a synthetic group card
 * with its nested branches and its directly drawn chats. A project holds its
 * project-scoped groups; a map-level group holds groups then projects; a
 * project-scoped group holds chats and subgroups.
 */
export interface MapBranch {
  card: { kind: "project"; project: MapProject } | { kind: "group"; group: MapGroupView };
  children: MapBranch[];
  /** Chats drawn directly under this card, after the child branches. */
  chats: MapTask[];
}

/** Key of a branch's card, matching the layout node keys. */
export function branchKey(branch: MapBranch): string {
  return branch.card.kind === "project" ? branch.card.project.key : branch.card.group.key;
}

/**
 * The display forest (T-174): turn filtered projects plus the Fungu group state into
 * the branch tree the layout walks.
 *
 * `projects` are the filtered ones (what gets drawn); `allProjects` the unfiltered
 * ones, because the group captions and the `✓ N` chips keep counting chats the
 * canvas hides (same rule as the project cards). Chat claims are honoured only
 * while the claimed group's scope still matches the chat's own project — a stale
 * claim falls back to the plain project column silently.
 */
export function buildMapForest(
  projects: readonly MapProject[],
  allProjects: readonly MapProject[],
  state: MapGroupState,
): { roots: MapBranch[]; byKey: Map<string, MapBranch>; parentByKey: Map<string, string | null> } {
  const byKey = new Map<string, MapBranch>();
  const parentByKey = new Map<string, string | null>();

  // Groups bucketed by container: a parent group id, or (for parentId === null) the
  // owning project scope; `null` itself means the map top level.
  const groupsUnderParent = new Map<string, MapGroup[]>();
  const groupsUnderProject = new Map<string, MapGroup[]>();
  const topGroups: MapGroup[] = [];
  for (const group of [...state.groups].sort((left, right) => left.position - right.position)) {
    if (group.parentId) {
      const list = groupsUnderParent.get(group.parentId);
      if (list) list.push(group);
      else groupsUnderParent.set(group.parentId, [group]);
    } else if (group.projectKey) {
      const list = groupsUnderProject.get(group.projectKey);
      if (list) list.push(group);
      else groupsUnderProject.set(group.projectKey, [group]);
    } else topGroups.push(group);
  }

  // Chats claimed into groups, honoured only when the scope still matches (K-79).
  const claimsOf = (list: readonly MapProject[]) => {
    const byGroup = new Map<string, MapTask[]>();
    for (const project of list) {
      for (const task of project.tasks) {
        const groupId = state.chatGroup[task.id];
        if (!groupId) continue;
        if (scopeOfGroup(state, groupId) !== (task.projectKey ?? MAP_UNASSIGNED_KEY)) continue;
        const bucket = byGroup.get(groupId);
        if (bucket) bucket.push(task);
        else byGroup.set(groupId, [task]);
      }
    }
    return byGroup;
  };
  const claimed = claimsOf(projects);
  const claimedAway = new Set<string>();
  for (const list of claimed.values()) for (const task of list) claimedAway.add(task.id);
  // The caption and the `✓ N` chip count claimed chats the filters hide (T-244 R6).
  const claimedAll = projects === allProjects ? claimed : claimsOf(allProjects);

  // Projects living inside map-level groups; everything else stays at its level.
  const projectsUnderGroup = new Map<string, MapProject[]>();
  const groupedProjectKeys = new Set<string>();
  for (const project of projects) {
    const groupId = state.projectGroup[project.key];
    if (!groupId || scopeOfGroup(state, groupId) !== null) continue;
    const list = projectsUnderGroup.get(groupId);
    if (list) list.push(project);
    else projectsUnderGroup.set(groupId, [project]);
    groupedProjectKeys.add(project.key);
  }

  const buildGroup = (group: MapGroup, depth: number, inherited?: string): MapBranch => {
    const view: MapGroupView = {
      id: group.id,
      key: groupKey(group.id),
      name: group.name,
      scope: scopeOfGroup(state, group.id),
      ...(group.folder ? { folder: group.folder } : {}),
      ...(!group.folder && inherited ? { inheritedFolder: inherited } : {}),
      ...(group.pinned ? { pinned: true } : {}),
      chats: claimed.get(group.id) ?? [],
      subtreeChats: [],
      totalChats: 0,
      doneCount: 0,
    };
    const children: MapBranch[] = [];
    if (depth < 32) {
      for (const child of groupsUnderParent.get(group.id) ?? []) {
        children.push(buildGroup(child, depth + 1, group.folder ?? inherited));
      }
      for (const project of projectsUnderGroup.get(group.id) ?? []) {
        children.push(buildProject(project, depth + 1));
      }
    }
    let subtreeChats = [...view.chats];
    for (const child of children) {
      const childChats =
        child.card.kind === "group" ? child.card.group.subtreeChats : child.card.project.tasks;
      subtreeChats = subtreeChats.concat(childChats);
      const childTotal =
        child.card.kind === "group" ? child.card.group.totalChats : child.card.project.totalChats;
      const childDone =
        child.card.kind === "group" ? child.card.group.doneCount : child.card.project.doneCount;
      view.totalChats += childTotal;
      view.doneCount += childDone;
    }
    // Claimed chats count unfiltered too, like the project totals: a finished chat
    // the canvas hides still shows up in the caption and the `✓ N` chip (T-244 R6).
    const own = claimedAll.get(group.id) ?? view.chats;
    view.totalChats += own.length;
    view.doneCount += own.filter((task) => task.status === "done").length;
    view.subtreeChats = sortTasks(subtreeChats);
    return { card: { kind: "group", group: view }, children, chats: view.chats };
  };

  const buildProject = (project: MapProject, depth: number): MapBranch => ({
    card: { kind: "project", project },
    children: (groupsUnderProject.get(project.key) ?? []).map((group) =>
      buildGroup(group, depth + 1, project.unassigned ? undefined : project.primaryPath),
    ),
    chats: project.tasks.filter((task) => !claimedAway.has(task.id)),
  });

  const register = (branch: MapBranch, parent: string | null) => {
    const key = branchKey(branch);
    byKey.set(key, branch);
    parentByKey.set(key, parent);
    for (const child of branch.children) register(child, key);
  };

  const roots: MapBranch[] = [];
  for (const group of topGroups) roots.push(buildGroup(group, 0));
  for (const project of projects) {
    if (groupedProjectKeys.has(project.key)) continue;
    roots.push(buildProject(project, 0));
  }
  for (const branch of roots) register(branch, null);
  return { roots, byKey, parentByKey };
}

/**
 * The breadcrumb trail (T-174/T-185): names from the root-most card down to the
 * entered one. Middle crumbs jump back to their card.
 */
export function branchTrail(
  byKey: ReadonlyMap<string, MapBranch>,
  parentByKey: ReadonlyMap<string, string | null>,
  key: string,
  nameOf: (branch: MapBranch) => string,
): Array<{ key: string; name: string }> {
  const trail: Array<{ key: string; name: string }> = [];
  let cursor: string | null = key;
  while (cursor && trail.length < 32) {
    const branch = byKey.get(cursor);
    if (!branch) break;
    trail.unshift({ key: cursor, name: nameOf(branch) });
    cursor = parentByKey.get(cursor) ?? null;
  }
  return trail;
}

/** Every chat the forest would draw, without the per-project card cap. */
export function forestChats(roots: readonly MapBranch[]): MapTask[] {
  const out: MapTask[] = [];
  const walk = (branch: MapBranch) => {
    out.push(...branch.chats);
    for (const child of branch.children) walk(child);
  };
  for (const root of roots) walk(root);
  return out;
}

/**
 * What starred groups cover (T-244 B8, legacy `adaBintang`): every chat and every
 * project inside a starred group's branch, so "Fokus hari ini" keeps the branch.
 * Walk an unfiltered forest, or the filter would hide what decides the filter.
 */
export function starredBranches(roots: readonly MapBranch[]): MapStarredBranches {
  const taskIds = new Set<string>();
  const projectKeys = new Set<string>();
  const collect = (branch: MapBranch) => {
    if (branch.card.kind === "project") projectKeys.add(branch.card.project.key);
    for (const task of branch.chats) taskIds.add(task.id);
    branch.children.forEach(collect);
  };
  const walk = (branch: MapBranch) => {
    if (branch.card.kind === "group" && branch.card.group.pinned) collect(branch);
    else branch.children.forEach(walk);
  };
  roots.forEach(walk);
  return { taskIds, projectKeys };
}

/** Chats the canvas actually mounts, per project capped like the layout does. */
export function forestDrawnChats(roots: readonly MapBranch[]): MapTask[] {
  const out: MapTask[] = [];
  const walk = (branch: MapBranch) => {
    if (branch.card.kind === "project") out.push(...branch.chats.slice(0, MAP_CHAT_LIMIT));
    else out.push(...branch.chats);
    for (const child of branch.children) walk(child);
  };
  for (const root of roots) walk(root);
  return out;
}

/**
 * Card keys from the top level down to the branch that directly holds the chat —
 * every key the reveal effect must expand to make the chat visible.
 */
export function branchChainOfTask(roots: readonly MapBranch[], taskId: string): string[] | null {
  const walk = (branch: MapBranch, trail: string[]): string[] | null => {
    const key = branchKey(branch);
    if (branch.chats.some((task) => task.id === taskId)) return [...trail, key];
    for (const child of branch.children) {
      const found = walk(child, [...trail, key]);
      if (found) return found;
    }
    return null;
  };
  for (const root of roots) {
    const found = walk(root, []);
    if (found) return found;
  }
  return null;
}

/** Chat bars per branch in the folded mini tree before the rest become one `+N` bar. */
export const PREVIEW_BRANCH_CHATS = 6;

/**
 * The mini tree a folded card draws (T-244, legacy `pratinjau`): child branches
 * first (neutral bars with their own children), then the chats of this card, then
 * a `+N` bar for the chats past the limit. `chatIds` lists every chat of the branch
 * so the caption and the draft count match what the card stands for.
 */
export function branchPreviewTree(branch: MapBranch): MapFoldPreview {
  const build = (current: MapBranch): MapPreviewNode => {
    const chats = sortTasks(current.chats);
    const shown = chats.slice(0, PREVIEW_BRANCH_CHATS);
    const children: MapPreviewNode[] = [
      ...current.children.map(build),
      ...shown.map((task) => ({ key: task.id, status: task.status, children: [] })),
    ];
    const key = branchKey(current);
    if (chats.length > shown.length)
      children.push({ key: moreKey(key), status: null, children: [] });
    return { key, status: null, children };
  };
  return { tree: build(branch), chatIds: forestChats([branch]).map((task) => task.id) };
}

/** One child of a card as the layout draws it: a nested branch or a chat. */
type MapChildItem =
  | { kind: "branch"; branch: MapBranch }
  | { kind: "chat"; task: MapTask };

/** Sort the children of one card by a stored order, keeping forest order for unknowns. */
function orderItems(
  items: readonly MapChildItem[],
  order: readonly string[] | undefined,
): MapChildItem[] {
  if (!order || order.length === 0) return items.slice();
  const rank = new Map<string, number>();
  order.forEach((key, index) => {
    if (!rank.has(key)) rank.set(key, index);
  });
  return items
    .map((item, index) => ({
      item,
      index,
      rank:
        rank.get(item.kind === "branch" ? branchKey(item.branch) : taskKey(item.task.id)) ??
        Number.MAX_SAFE_INTEGER,
    }))
    .sort((left, right) => left.rank - right.rank || left.index - right.index)
    .map((entry) => entry.item);
}

/**
 * Lay the map out as a tree: root -> groups/projects -> … -> chats.
 *
 * Same rule as the legacy canvas (`susunTataLetak`, T-192), generalised to the
 * nested branches of T-174: the children of a card (subgroups, projects, chats)
 * stack to its right and the card is centred on their span; a card taller than its
 * children pushes them apart instead. Child branches use the branch gap, chats the
 * tighter chat gap, and the root is centred on its top-level branches. Cards are as
 * tall as their content needs (`cardContentHeight`), so wrapped chat names make the
 * column grow.
 *
 * `roots` comes from `buildMapForest`; `expanded` is the open set (a branch that is
 * not open is folded, like the legacy semantics of `fungu:project-map:expanded`).
 * `sizes` carries the explicit card sizes from the Fungu layout store (T-173): a
 * width replaces the default, a height can only grow a card past its content. A
 * card that was made wider pushes its own child column right.
 *
 * T-262 adds the tidy shapes: `direction: "down"` draws the children as a row under
 * the card ("bagan") and `childAnchor: "after"` starts the sideways column under the
 * card's bottom ("akar pohon"). `childOrder` keeps the sibling order the user left on
 * the canvas; without it the forest order is used, exactly as before.
 */
export function layoutMap(
  roots: readonly MapBranch[],
  expanded: ReadonlySet<string>,
  sizes?: ReadonlyMap<string, MapCardSize>,
  options: MapLayoutOptions<MapBranch> = {},
): MapLayout {
  const down = options.direction === "down";
  const after = !down && options.childAnchor === "after";
  const nodes: MapNode[] = [];
  const edges: MapEdge[] = [];
  // No synthetic root card (T-257): like the legacy forest (`susunTataLetak`), every
  // top-level card stands on its own at the left edge with no incoming wire.
  const sizeOf = (key: string, card: CardContent): { w: number; h: number } => {
    const stored = sizes?.get(key);
    const w = Math.max(MIN_CARD_WIDTH, stored?.w ?? MAP_CARD_WIDTH);
    return { w, h: Math.max(stored?.h ?? 0, cardContentHeight(card, w)) };
  };

  /** Children of a card in draw order: nested branches first, then chats. */
  const itemsOf = (branch: MapBranch) =>
    orderItems(
      [
        ...branch.children.map((child) => ({ kind: "branch" as const, branch: child })),
        ...branch.chats.map((task) => ({ kind: "chat" as const, task })),
      ],
      options.childOrder?.get(branchKey(branch)),
    );

  interface PreparedBranch {
    key: string;
    isProject: boolean;
    source: MapBranch;
    /** Nested branches of the filtered forest (the fold toggle count, not the preview's). */
    childrenCount: number;
    project?: MapProject;
    group?: MapGroupView;
    folded: boolean;
    foldable: boolean;
    preview?: MapFoldPreview;
    size: { w: number; h: number };
  }

  const prepare = (branch: MapBranch, depth: number): PreparedBranch => {
    const isProject = branch.card.kind === "project";
    const key = branchKey(branch);
    const source = options.previewBranches?.get(key) ?? branch;
    const hasContent =
      branch.chats.length > 0 ||
      branch.children.length > 0 ||
      source.chats.length > 0 ||
      source.children.length > 0;
    // Folded = the user closed it (open-set semantics); an empty card never folds, and
    // neither does a top-level card (legacy root, `KartuNode.tsx:367`, T-257).
    const foldable = depth > 0;
    const folded = foldable && !expanded.has(key) && hasContent;
    const preview = folded ? branchPreviewTree(source) : undefined;
    const project = branch.card.kind === "project" ? branch.card.project : undefined;
    const group = branch.card.kind === "group" ? branch.card.group : undefined;
    const chip = { showDone: options.showDone ?? false, folded };
    const size = sizeOf(
      key,
      project
        ? {
            kind: "project",
            project: {
              ...project,
              doneCount: doneChipShown(project.doneCount, chip) ? project.doneCount : 0,
            },
            folded,
            foldable,
            hasPreview: folded,
          }
        : {
            ...groupCardContent(
              {
                ...group!,
                doneCount: doneChipShown(group!.doneCount, chip) ? group!.doneCount : 0,
              },
              folded,
            ),
            foldable,
            hasPreview: folded,
          },
    );
    return {
      key,
      isProject,
      source,
      childrenCount: branch.children.length,
      project,
      group,
      folded,
      foldable,
      preview,
      size,
    };
  };

  const cardNodeOf = (
    prepared: PreparedBranch,
    x: number,
    y: number,
    parentKey: string | null,
  ): MapNode => {
    const {
      key,
      isProject,
      source,
      childrenCount,
      project,
      group,
      folded,
      foldable,
      preview,
      size,
    } = prepared;
    return {
      key,
      kind: isProject ? "project" : "group",
      x,
      y,
      w: size.w,
      h: size.h,
      parent: parentKey,
      ...(project ? { project } : { group: group! }),
      ...(childrenCount ? { childCount: childrenCount } : {}),
      innerCount: source.children.length + source.chats.length,
      folded,
      foldable,
      ...(preview ? { preview } : {}),
      ...(down ? { foldSide: "bottom" as const } : {}),
      counts: countStatuses(project ? project.tasks : group!.subtreeChats),
    };
  };

  const chatNodeOf = (
    task: MapTask,
    parentKey: string,
    project: MapProject | undefined,
    x: number,
    y: number,
  ): MapNode => {
    const id = taskKey(task.id);
    const hasTokens = Boolean(options.tokens?.has(task.id)) || task.goalTokens !== undefined;
    const hasDraft = Boolean(options.drafts?.has(task.id));
    const hasDetail = Boolean(task.lastError?.trim() || task.goalTitle?.trim());
    const size = sizeOf(id, { kind: "task", task, hasDraft, hasDetail });
    return {
      key: id,
      kind: "task",
      x,
      y,
      ...size,
      parent: parentKey,
      // Chats of a project branch borrow it directly; chats inside a group
      // look their owning project up (the folder chip needs it, T-174).
      project: project ?? options.projects?.get(task.projectKey ?? ""),
      task,
      hasTokens,
      counts: {},
    };
  };

  const moreNodeOf = (
    parentKey: string,
    hidden: number,
    project: MapProject,
    x: number,
    y: number,
  ): MapNode => {
    const id = moreKey(parentKey);
    const size = sizeOf(id, { kind: "more" });
    return {
      key: id,
      kind: "more",
      x,
      y,
      ...size,
      parent: parentKey,
      project,
      more: hidden,
      counts: {},
    };
  };

  interface BranchLayout {
    nodes: MapNode[];
    edges: MapEdge[];
    /** Cross-axis size of the whole subtree (height when sideways, width when down). */
    span: number;
    /** Far edge along the flow: `maxX` sideways, `maxY` down. */
    reach: number;
  }

  /**
   * Lay one branch with its card at (x, 0) and its child column starting at y 0;
   * the caller shifts the returned nodes into place. Local coordinates keep the
   * centring maths the same at every depth.
   */
  const buildBranch = (
    branch: MapBranch,
    x: number,
    parentKey: string | null,
    depth: number,
  ): BranchLayout => {
    const prepared = prepare(branch, depth);
    const size = prepared.size;
    const childX = x + size.w + MAP_COLUMN_GAP;
    const childNodes: MapNode[] = [];
    const childEdges: MapEdge[] = [];
    let cursor = 0;
    let lastGap = 0;
    let reach = x + size.w;

    // Nested branches and chats in draw order (forest order unless the tidy shapes
    // stored one), then the `+N` card (projects only).
    if (!prepared.folded && depth < 32) {
      let drawnChats = 0;
      for (const item of itemsOf(branch)) {
        if (item.kind === "branch") {
          const sub = buildBranch(item.branch, childX, prepared.key, depth + 1);
          for (const node of sub.nodes) childNodes.push({ ...node, y: node.y + cursor });
          // The wire into a nested branch belongs to the Fungu tree: a group can be
          // pulled back out, and a project can leave a map-level group (T-261).
          childEdges.push({
            from: prepared.key,
            to: branchKey(item.branch),
            removable: !prepared.isProject || item.branch.card.kind === "group",
          });
          childEdges.push(...sub.edges);
          // Legacy spaces nested siblings like leaves (`JARAK_Y`); only top-level
          // branches get the extra `JARAK_CABANG` below.
          cursor += sub.span + MAP_TASK_GAP;
          lastGap = MAP_TASK_GAP;
          reach = Math.max(reach, sub.reach);
          continue;
        }
        if (prepared.project && drawnChats >= MAP_CHAT_LIMIT) continue;
        drawnChats += 1;
        const node = chatNodeOf(item.task, prepared.key, prepared.project, childX, cursor);
        childNodes.push(node);
        // A chat inside a project is an upstream fact; inside a group it is a claim
        // the user made, so only that wire can be pulled off.
        childEdges.push({ from: prepared.key, to: node.key, removable: !prepared.isProject });
        cursor += node.h + MAP_TASK_GAP;
        lastGap = MAP_TASK_GAP;
        reach = Math.max(reach, childX + node.w);
      }
      if (prepared.project) {
        const hidden = branch.chats.length - drawnChats;
        if (hidden > 0) {
          const node = moreNodeOf(prepared.key, hidden, prepared.project, childX, cursor);
          childNodes.push(node);
          childEdges.push({ from: prepared.key, to: node.key });
          cursor += node.h + MAP_TASK_GAP;
          lastGap = MAP_TASK_GAP;
          reach = Math.max(reach, childX + node.w);
        }
      }
    }

    // Centre the shorter of (card, child column span) against the taller one. The
    // "akar pohon" anchor instead pins the card to the top and starts the column
    // under its bottom edge, so the whole tree cascades down-right.
    const columnSpan = cursor > 0 ? cursor - lastGap : 0;
    const span = after
      ? size.h + (columnSpan > 0 ? MAP_TASK_GAP + columnSpan : 0)
      : Math.max(columnSpan, size.h);
    const childShift = after ? size.h + MAP_TASK_GAP : Math.round((span - columnSpan) / 2);
    const cardY = after ? 0 : Math.round((span - size.h) / 2);
    return {
      nodes: [
        cardNodeOf(prepared, x, cardY, parentKey),
        ...childNodes.map((node) => ({ ...node, y: node.y + childShift })),
      ],
      // The incoming wire is added by the parent's loop (it knows whether it may be
      // pulled off); top-level branches have no parent card (legacy forest).
      edges: childEdges,
      span,
      reach,
    };
  };

  /**
   * Bagan shape: the card sits above a row of children. Siblings stand side by side
   * instead of stacked, the card is centred over its row, and wires leave the bottom
   * edge (the fold dot moves under the card too).
   */
  const buildBranchDown = (
    branch: MapBranch,
    x: number,
    y: number,
    parentKey: string | null,
    depth: number,
  ): BranchLayout => {
    const prepared = prepare(branch, depth);
    const size = prepared.size;
    const childY = y + size.h + MAP_COLUMN_GAP;
    const childNodes: MapNode[] = [];
    const childEdges: MapEdge[] = [];
    let cursor = x;
    let lastGap = 0;
    let reach = y + size.h;

    if (!prepared.folded && depth < 32) {
      let drawnChats = 0;
      for (const item of itemsOf(branch)) {
        if (item.kind === "branch") {
          const sub = buildBranchDown(item.branch, cursor, childY, prepared.key, depth + 1);
          childNodes.push(...sub.nodes);
          // Same removable rule as the sideways tree (T-261); bagan wires hang from
          // the bottom edges (T-262).
          childEdges.push({
            from: prepared.key,
            to: branchKey(item.branch),
            removable: !prepared.isProject || item.branch.card.kind === "group",
            side: "v",
          });
          childEdges.push(...sub.edges);
          cursor += sub.span + MAP_TASK_GAP;
          lastGap = MAP_TASK_GAP;
          reach = Math.max(reach, sub.reach);
          continue;
        }
        if (prepared.project && drawnChats >= MAP_CHAT_LIMIT) continue;
        drawnChats += 1;
        const node = chatNodeOf(item.task, prepared.key, prepared.project, cursor, childY);
        childNodes.push(node);
        childEdges.push({
          from: prepared.key,
          to: node.key,
          removable: !prepared.isProject,
          side: "v",
        });
        cursor += node.w + MAP_TASK_GAP;
        lastGap = MAP_TASK_GAP;
        reach = Math.max(reach, childY + node.h);
      }
      if (prepared.project) {
        const hidden = branch.chats.length - drawnChats;
        if (hidden > 0) {
          const node = moreNodeOf(prepared.key, hidden, prepared.project, cursor, childY);
          childNodes.push(node);
          childEdges.push({ from: prepared.key, to: node.key, side: "v" });
          cursor += node.w + MAP_TASK_GAP;
          lastGap = MAP_TASK_GAP;
          reach = Math.max(reach, childY + node.h);
        }
      }
    }

    const columnSpan = cursor > x ? cursor - lastGap - x : 0;
    const span = Math.max(columnSpan, size.w);
    const childShift = Math.round((span - columnSpan) / 2);
    const cardX = x + Math.round((span - size.w) / 2);
    return {
      nodes: [
        cardNodeOf(prepared, cardX, y, parentKey),
        ...childNodes.map((node) => ({ ...node, x: node.x + childShift })),
      ],
      // The incoming wire is added by the parent's loop (T-261 convention).
      edges: childEdges,
      span,
      reach,
    };
  };

  // Top levels are siblings too: the tidy shapes keep the order they were left in.
  const orderedRoots = orderItems(
    roots.map((branch) => ({ kind: "branch" as const, branch })),
    options.childOrder?.get(""),
  ).map((item) => (item as { kind: "branch"; branch: MapBranch }).branch);

  // Legacy: leaves add `JARAK_Y` (18) and every top-level branch adds `JARAK_CABANG` (24).
  const topGap = MAP_TASK_GAP + MAP_PROJECT_GAP;

  if (down) {
    let cursorX = MAP_PAD;
    let maxY = MAP_PAD;
    for (const branch of orderedRoots) {
      const sub = buildBranchDown(branch, cursorX, MAP_PAD, null, 0);
      nodes.push(...sub.nodes);
      edges.push(...sub.edges);
      cursorX += sub.span + topGap;
      maxY = Math.max(maxY, sub.reach);
    }
    return {
      nodes,
      edges,
      width: orderedRoots.length ? cursorX - topGap + MAP_PAD : MAP_PAD * 2 + MAP_CARD_WIDTH,
      height: orderedRoots.length ? maxY + MAP_PAD : MAP_PAD * 2 + MIN_CARD_HEIGHT,
    };
  }

  let cursorY = MAP_PAD;
  let maxX = MAP_PAD;
  for (const branch of orderedRoots) {
    const sub = buildBranch(branch, MAP_PAD, null, 0);
    for (const node of sub.nodes) nodes.push({ ...node, y: node.y + cursorY });
    edges.push(...sub.edges);
    cursorY += sub.span + topGap;
    maxX = Math.max(maxX, sub.reach);
  }

  return {
    nodes,
    edges,
    width: orderedRoots.length ? maxX + MAP_PAD : MAP_PAD * 2 + MAP_CARD_WIDTH,
    height: orderedRoots.length ? cursorY - topGap + MAP_PAD : MAP_PAD * 2 + MIN_CARD_HEIGHT,
  };
}
