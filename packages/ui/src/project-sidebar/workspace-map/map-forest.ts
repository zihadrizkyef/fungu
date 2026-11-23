import {
  MAP_CHAT_LIMIT,
  MAP_COLUMN_GAP,
  MAP_PAD,
  MAP_PROJECT_GAP,
  MAP_TASK_GAP,
  countStatuses,
  doneChipShown,
  moreKey,
  sortTasks,
  taskKey,
  type MapCardSize,
  type MapEdge,
  type MapLayout,
  type MapNode,
  type MapFoldPreview,
  type MapPreviewNode,
  type MapProject,
  type MapTask,
} from "./model.js";
import {
  MAP_CARD_WIDTH,
  MIN_CARD_HEIGHT,
  MIN_CARD_WIDTH,
  cardContentHeight,
  type CardContent,
} from "./card-size.js";
import type { MapLayoutOptions } from "./map-layout-options.js";

export type { MapLayoutOptions } from "./map-layout-options.js";

/**
 * The display forest of the map (K-97, T-267): the upstream project tree built from
 * `projects.parentId`, plus the recursive layout that walks it. One node = one
 * `projects` row; a node's children are its child nodes (sorted by `position`) and
 * its own chats. Split out of `model.ts` (architecture line cap); the types here
 * flow back into `MapNode` through a type-only import, so there is no runtime cycle.
 *
 * Pure module: no React, no DOM. Everything here is unit-tested.
 */

/**
 * One display branch of the map forest: a project node with its nested child
 * branches and its directly drawn chats.
 */
export interface MapBranch {
  card: { kind: "project"; project: MapProject };
  children: MapBranch[];
  /** Chats drawn directly under this card, after the child branches. */
  chats: MapTask[];
}

/** Key of a branch's card, matching the layout node keys. */
export function branchKey(branch: MapBranch): string {
  return branch.card.project.key;
}

/** Depth guard for a corrupted `parent_id` chain (the repository already rejects cycles). */
const FOREST_MAX_DEPTH = 32;

/**
 * The display forest (K-97 model 2): turn projects into the branch tree the layout
 * walks. A node's children are its child nodes (sorted by `position`) followed by
 * its own chats. A node whose direct parent is not among `projects` (deleted,
 * filtered out by the view, or another host) hangs off the nearest ancestor that is
 * present — `allProjects` supplies the ancestry to climb through — or at the top
 * level when none is.
 */
export function buildMapForest(
  projects: readonly MapProject[],
  allProjects: readonly MapProject[] = projects,
): {
  roots: MapBranch[];
  byKey: Map<string, MapBranch>;
  parentByKey: Map<string, string | null>;
} {
  const byKey = new Map<string, MapBranch>();
  const parentByKey = new Map<string, string | null>();

  // Ancestor lookups by id (same host by repository rule, so the id resolves it).
  const ancestorById = new Map(allProjects.map((project) => [project.id, project]));
  const drawnKeys = new Set(projects.map((project) => project.key));

  /** Map key of the nearest drawn ancestor of `project`, or null for a top level. */
  const parentKeyOf = new Map<string, string | null>();
  for (const project of projects) {
    const seen = new Set<string>([project.id]);
    let parentId: string | null = project.parentId ?? null;
    let parentKey: string | null = null;
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId);
      const ancestor = ancestorById.get(parentId);
      if (!ancestor) break; // The chain ends: no known ancestor remains.
      if (drawnKeys.has(ancestor.key)) {
        parentKey = ancestor.key;
        break;
      }
      // The ancestor is hidden (filtered out) or gone: climb over it.
      parentId = ancestor.parentId ?? null;
    }
    parentKeyOf.set(project.key, parentKey);
  }

  // The repository rejects cycles, but a corrupted row must not hide cards: walk the
  // resolved parent links and promote every project on a loop to the top level.
  const cyclic = new Set<string>();
  for (const project of projects) {
    const seen = new Set<string>([project.key]);
    let cursor: string | null = parentKeyOf.get(project.key) ?? null;
    while (cursor) {
      if (seen.has(cursor)) {
        cyclic.add(project.key);
        break;
      }
      seen.add(cursor);
      cursor = parentKeyOf.get(cursor) ?? null;
    }
  }
  for (const key of cyclic) parentKeyOf.set(key, null);

  const childrenOf = new Map<string, MapProject[]>();
  const rootProjects: MapProject[] = [];
  for (const project of projects) {
    const parentKey = parentKeyOf.get(project.key) ?? null;
    if (!parentKey) {
      rootProjects.push(project);
      continue;
    }
    const bucket = childrenOf.get(parentKey);
    if (bucket) bucket.push(project);
    else childrenOf.set(parentKey, [project]);
  }
  for (const bucket of childrenOf.values()) {
    bucket.sort((left, right) => (left.position ?? 0) - (right.position ?? 0));
  }

  const buildBranch = (project: MapProject, depth: number): MapBranch => ({
    card: { kind: "project", project },
    children:
      depth < FOREST_MAX_DEPTH
        ? (childrenOf.get(project.key) ?? []).map((child) => buildBranch(child, depth + 1))
        : [],
    chats: project.tasks,
  });

  const register = (branch: MapBranch, parent: string | null) => {
    const key = branchKey(branch);
    byKey.set(key, branch);
    parentByKey.set(key, parent);
    for (const child of branch.children) register(child, key);
  };

  const roots: MapBranch[] = [];
  for (const project of rootProjects) roots.push(buildBranch(project, 0));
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

/** Chats the canvas actually mounts, per node capped like the layout does. */
export function forestDrawnChats(roots: readonly MapBranch[]): MapTask[] {
  const out: MapTask[] = [];
  const walk = (branch: MapBranch) => {
    out.push(...branch.chats.slice(0, MAP_CHAT_LIMIT));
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
type MapChildItem = { kind: "branch"; branch: MapBranch } | { kind: "chat"; task: MapTask };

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
 * Lay the map out as a tree: node → child nodes → … → chats.
 *
 * Same rule as the legacy canvas (`susunTataLetak`, T-192), generalised to the
 * nested branches of the project tree: the children of a card (child nodes, chats)
 * stack to its right and the card is centred on their span; a card taller than its
 * children pushes them apart instead. Child branches use the branch gap, chats the
 * tighter chat gap. Cards are as tall as their content needs (`cardContentHeight`),
 * so wrapped chat names make the column grow.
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
    source: MapBranch;
    /** Nested branches of the filtered forest (the fold toggle count, not the preview's). */
    childrenCount: number;
    project: MapProject;
    folded: boolean;
    foldable: boolean;
    preview?: MapFoldPreview;
    size: { w: number; h: number };
  }

  const prepare = (branch: MapBranch, depth: number): PreparedBranch => {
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
    const project = branch.card.project;
    const chip = { showDone: options.showDone ?? false, folded };
    const size = sizeOf(key, {
      kind: "project",
      project: {
        ...project,
        doneCount: doneChipShown(project.doneCount, chip) ? project.doneCount : 0,
      },
      folded,
      foldable,
      hasPreview: folded,
    });
    return {
      key,
      source,
      childrenCount: branch.children.length,
      project,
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
    const { key, source, childrenCount, project, folded, foldable, preview, size } = prepared;
    return {
      key,
      kind: "project",
      x,
      y,
      w: size.w,
      h: size.h,
      parent: parentKey,
      project,
      ...(childrenCount ? { childCount: childrenCount } : {}),
      innerCount: source.children.length + source.chats.length,
      folded,
      foldable,
      ...(preview ? { preview } : {}),
      ...(down ? { foldSide: "bottom" as const } : {}),
      counts: countStatuses(project.tasks),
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
      // Chats of a node borrow its project facts (the folder chip needs them).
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
    // stored one), then the `+N` card.
    if (!prepared.folded && depth < 32) {
      let drawnChats = 0;
      for (const item of itemsOf(branch)) {
        if (item.kind === "branch") {
          const sub = buildBranch(item.branch, childX, prepared.key, depth + 1);
          for (const node of sub.nodes) childNodes.push({ ...node, y: node.y + cursor });
          // A wire between nodes is the upstream `parentId` fact. It can be pulled
          // off (T-261/K-94, T-270): releasing it on empty space moves the child to
          // the root; releasing it on another node reparents it.
          childEdges.push({ from: prepared.key, to: branchKey(item.branch), removable: true });
          childEdges.push(...sub.edges);
          // Legacy spaces nested siblings like leaves (`JARAK_Y`); only top-level
          // branches get the extra `JARAK_CABANG` below.
          cursor += sub.span + MAP_TASK_GAP;
          lastGap = MAP_TASK_GAP;
          reach = Math.max(reach, sub.reach);
          continue;
        }
        if (drawnChats >= MAP_CHAT_LIMIT) continue;
        drawnChats += 1;
        const node = chatNodeOf(item.task, prepared.key, prepared.project, childX, cursor);
        childNodes.push(node);
        // A chat inside a node is an upstream fact (its `project_id`), so the wire
        // has no meaningful detach (T-261 rule, kept for the project tree).
        childEdges.push({ from: prepared.key, to: node.key, removable: false });
        cursor += node.h + MAP_TASK_GAP;
        lastGap = MAP_TASK_GAP;
        reach = Math.max(reach, childX + node.w);
      }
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
      // The incoming wire is added by the parent's loop; top-level branches have no
      // parent card (legacy forest).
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
          // Same wire rule as the sideways tree (detachable node→node); bagan wires
          // hang from the bottom edges (T-262).
          childEdges.push({
            from: prepared.key,
            to: branchKey(item.branch),
            side: "v",
            removable: true,
          });
          childEdges.push(...sub.edges);
          cursor += sub.span + MAP_TASK_GAP;
          lastGap = MAP_TASK_GAP;
          reach = Math.max(reach, sub.reach);
          continue;
        }
        if (drawnChats >= MAP_CHAT_LIMIT) continue;
        drawnChats += 1;
        const node = chatNodeOf(item.task, prepared.key, prepared.project, cursor, childY);
        childNodes.push(node);
        childEdges.push({ from: prepared.key, to: node.key, side: "v", removable: false });
        cursor += node.w + MAP_TASK_GAP;
        lastGap = MAP_TASK_GAP;
        reach = Math.max(reach, childY + node.h);
      }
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
