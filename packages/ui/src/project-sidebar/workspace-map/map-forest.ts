import {
  MAP_CHAT_LIMIT,
  MAP_COLUMN_GAP,
  MAP_PAD,
  MAP_PROJECT_GAP,
  MAP_ROOT_KEY,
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
import { cardFolderChip, projectHasInfoRow } from "./cards.js";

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
    // Compact without a folder chip (T-246 P9): chat, node, folder and focus icons go up.
    infoRow: cardFolderChip(group.name, group.folder) !== null,
    titleIcons: 4,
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

  const buildGroup = (group: MapGroup, depth: number): MapBranch => {
    const view: MapGroupView = {
      id: group.id,
      key: groupKey(group.id),
      name: group.name,
      scope: scopeOfGroup(state, group.id),
      ...(group.folder ? { folder: group.folder } : {}),
      ...(group.pinned ? { pinned: true } : {}),
      chats: claimed.get(group.id) ?? [],
      subtreeChats: [],
      totalChats: 0,
      doneCount: 0,
    };
    const children: MapBranch[] = [];
    if (depth < 32) {
      for (const child of groupsUnderParent.get(group.id) ?? []) {
        children.push(buildGroup(child, depth + 1));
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
      buildGroup(group, depth + 1),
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

/**
 * Lay the map out as a rightward tree: root -> groups/projects -> … -> chats.
 *
 * Same rule as the legacy canvas (`susunTataLetak`, T-192), generalised to the
 * nested branches of T-174: the children of a card (subgroups, projects, chats)
 * stack in the column to its right and the card is centred on their span; a card
 * taller than its children pushes them apart instead. Child branches use the
 * branch gap, chats the tighter chat gap, and the root is centred on its
 * top-level branches. Cards are as tall as their content needs
 * (`cardContentHeight`), so wrapped chat names make the column grow.
 *
 * `roots` comes from `buildMapForest`; `expanded` is the open set (a branch that is
 * not open is folded, like the legacy semantics of `fungu:project-map:expanded`).
 * `sizes` carries the explicit card sizes from the Fungu layout store (T-173): a
 * width replaces the default, a height can only grow a card past its content. A
 * card that was made wider pushes its own child column right.
 */
export function layoutMap(
  roots: readonly MapBranch[],
  expanded: ReadonlySet<string>,
  sizes?: ReadonlyMap<string, MapCardSize>,
  options: {
    root?: boolean;
    tokens?: ReadonlyMap<string, number>;
    /** Chats with an unsent composer draft: the extra row makes their card taller. */
    drafts?: ReadonlyMap<string, number>;
    /** Owning project of every drawn chat, for the folder chip (groups nest chats). */
    projects?: ReadonlyMap<string, MapProject>;
    /**
     * The same branches with finished chats kept (T-244 R8): a folded card draws them
     * in its mini tree, so a project holding only finished chats still folds.
     */
    previewBranches?: ReadonlyMap<string, MapBranch>;
    /** Finished chats are on the canvas: the `✓ N` chip is gone from the title row. */
    showDone?: boolean;
  } = {},
): MapLayout {
  const nodes: MapNode[] = [];
  const edges: MapEdge[] = [];
  // "Enter project" (T-185) turns the entered branch into the left anchor of its own
  // view: no root card, and its children start right where it sits.
  const showRoot = options.root !== false;
  const sizeOf = (key: string, card: CardContent): { w: number; h: number } => {
    const stored = sizes?.get(key);
    const w = Math.max(MIN_CARD_WIDTH, stored?.w ?? MAP_CARD_WIDTH);
    return { w, h: Math.max(stored?.h ?? 0, cardContentHeight(card, w)) };
  };
  const rootSize = sizeOf(MAP_ROOT_KEY, { kind: "root" });

  interface BranchLayout {
    nodes: MapNode[];
    edges: MapEdge[];
    /** Height of the whole subtree (card centred inside it). */
    span: number;
    maxX: number;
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
    const isProject = branch.card.kind === "project";
    const key = branchKey(branch);
    const source = options.previewBranches?.get(key) ?? branch;
    const hasContent =
      branch.chats.length > 0 ||
      branch.children.length > 0 ||
      source.chats.length > 0 ||
      source.children.length > 0;
    // Folded = the user closed it (open-set semantics); an empty card never folds.
    const folded = !expanded.has(key) && hasContent;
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
            hasPreview: folded,
            infoRow: projectHasInfoRow(project),
            titleIcons: 2,
          }
        : {
            ...groupCardContent(
              {
                ...group!,
                doneCount: doneChipShown(group!.doneCount, chip) ? group!.doneCount : 0,
              },
              folded,
            ),
            hasPreview: folded,
          },
    );

    const childX = x + size.w + MAP_COLUMN_GAP;
    const childNodes: MapNode[] = [];
    const childEdges: MapEdge[] = [];
    let cursor = 0;
    let lastGap = 0;
    let maxX = x + size.w;

    // Nested branches first (subgroups, then projects), using the branch gap.
    if (!folded && depth < 32) {
      for (const child of branch.children) {
        const sub = buildBranch(child, childX, key, depth + 1);
        for (const node of sub.nodes) childNodes.push({ ...node, y: node.y + cursor });
        childEdges.push(...sub.edges);
        cursor += sub.span + MAP_PROJECT_GAP;
        lastGap = MAP_PROJECT_GAP;
        maxX = Math.max(maxX, sub.maxX);
      }
      // Then the chats of this card, then the `+N` card (projects only).
      const chats = project ? branch.chats.slice(0, MAP_CHAT_LIMIT) : branch.chats;
      for (const task of chats) {
        const id = taskKey(task.id);
        const hasTokens = Boolean(options.tokens?.has(task.id)) || task.goalTokens !== undefined;
        const hasDraft = Boolean(options.drafts?.has(task.id));
        const hasDetail = Boolean(task.lastError?.trim() || task.goalTitle?.trim());
        const taskSize = sizeOf(id, { kind: "task", task, hasDraft, hasDetail });
        childNodes.push({
          key: id,
          kind: "task",
          x: childX,
          y: cursor,
          ...taskSize,
          parent: key,
          // Chats of a project branch borrow it directly; chats inside a group
          // look their owning project up (the folder chip needs it, T-174).
          project: project ?? options.projects?.get(task.projectKey ?? ""),
          task,
          hasTokens,
          counts: {},
        });
        childEdges.push({ from: key, to: id });
        cursor += taskSize.h + MAP_TASK_GAP;
        lastGap = MAP_TASK_GAP;
        maxX = Math.max(maxX, childX + taskSize.w);
      }
      if (project) {
        const hidden = branch.chats.length - chats.length;
        if (hidden > 0) {
          const moreId = moreKey(key);
          const moreSize = sizeOf(moreId, { kind: "more" });
          childNodes.push({
            key: moreId,
            kind: "more",
            x: childX,
            y: cursor,
            ...moreSize,
            parent: key,
            project,
            more: hidden,
            counts: {},
          });
          childEdges.push({ from: key, to: moreId });
          cursor += moreSize.h + MAP_TASK_GAP;
          lastGap = MAP_TASK_GAP;
          maxX = Math.max(maxX, childX + moreSize.w);
        }
      }
    }

    // Centre the shorter of (card, child column span) against the taller one.
    const columnSpan = cursor > 0 ? cursor - lastGap : 0;
    const span = Math.max(columnSpan, size.h);
    const childShift = Math.round((span - columnSpan) / 2);
    const cardNode: MapNode = {
      key,
      kind: isProject ? "project" : "group",
      x,
      y: Math.round((span - size.h) / 2),
      w: size.w,
      h: size.h,
      parent: parentKey,
      ...(project ? { project } : { group: group! }),
      ...(branch.children.length ? { childCount: branch.children.length } : {}),
      folded,
      ...(preview ? { preview } : {}),
      counts: countStatuses(project ? project.tasks : group!.subtreeChats),
    };
    return {
      nodes: [cardNode, ...childNodes.map((node) => ({ ...node, y: node.y + childShift }))],
      // Top-level branches get their incoming edge from the root block below, so
      // only nested branches draw their own.
      edges: parentKey && depth > 0 ? [{ from: parentKey, to: key }, ...childEdges] : childEdges,
      span,
      maxX,
    };
  };

  const projectX = showRoot ? MAP_PAD + rootSize.w + MAP_COLUMN_GAP : MAP_PAD;
  let cursorY = MAP_PAD;
  let maxX = MAP_PAD + (showRoot ? rootSize.w : 0);
  const topCards: MapNode[] = [];
  const branchEdges: MapEdge[] = [];

  for (const branch of roots) {
    const sub = buildBranch(branch, projectX, showRoot ? MAP_ROOT_KEY : null, 0);
    const card = sub.nodes[0]!;
    for (const node of sub.nodes) {
      nodes.push({ ...node, y: node.y + cursorY });
    }
    branchEdges.push(...sub.edges);
    topCards.push({ ...card, y: card.y + cursorY });
    cursorY += sub.span + MAP_PROJECT_GAP;
    maxX = Math.max(maxX, sub.maxX);
  }

  const height = roots.length
    ? cursorY - MAP_PROJECT_GAP + MAP_PAD
    : MAP_PAD * 2 + (showRoot ? rootSize.h : MIN_CARD_HEIGHT);

  const firstCard = topCards[0];
  const lastCard = topCards[topCards.length - 1];
  if (firstCard && lastCard && showRoot) {
    // The root sits in the middle of the top-level branches' span, like every
    // legacy parent. Its edges come first, matching the legacy order.
    const centre = (firstCard.y + firstCard.h / 2 + lastCard.y + lastCard.h / 2) / 2;
    nodes.unshift({
      key: MAP_ROOT_KEY,
      kind: "root",
      x: MAP_PAD,
      y: Math.round(centre - rootSize.h / 2),
      w: rootSize.w,
      h: rootSize.h,
      parent: null,
      counts: countStatuses(forestChats(roots)),
    });
    edges.push(...topCards.map((card) => ({ from: MAP_ROOT_KEY, to: card.key })));
  }
  edges.push(...branchEdges);

  return {
    nodes,
    edges,
    width: roots.length ? maxX + MAP_PAD : MAP_PAD * 2 + (showRoot ? rootSize.w : MAP_CARD_WIDTH),
    height,
  };
}
