import type {
  ProjectAvailability,
  ProjectTask,
  ProjectTree,
  VirtualProject,
} from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";
import {
  MAP_CARD_WIDTH,
  MIN_CARD_HEIGHT,
  MORE_CARD_HEIGHT,
  FOLDED_PROJECT_MIN_HEIGHT,
} from "./card-size.js";
import { getTaskListAttention, getTaskListRowActivity } from "@/v4/taskListRowActivity.js";

/**
 * Layout model for the project map (K-72, T-179).
 *
 * The map is the main view of the window: a root node on the left, one card per
 * project in the middle column and one card per chat on the right. Positions are
 * computed once per render from fixed card sizes, so the map is drawn with plain
 * absolutely-positioned boxes and a single SVG wire layer.
 *
 * Pure module: no React, no DOM. Everything here is unit-tested.
 */

/** Visual state of a task node. Derived from upstream activity, never persisted. */
export type MapTaskStatus =
  | "attention"
  | "running"
  | "failed"
  | "waiting"
  | "idle"
  | "done"
  | "draft";

/** Statuses worth drawing a count on the project card, most urgent first. */
export const MAP_BADGED_STATUSES: readonly MapTaskStatus[] = ["attention", "failed", "running"];

/** Rendering order inside a project. Drafts sit right under the actionable states. */
const STATUS_ORDER: readonly MapTaskStatus[] = [
  "attention",
  "failed",
  "running",
  "waiting",
  "draft",
  "idle",
  "done",
];

export interface MapTask {
  /** Upstream task id, also the ZCode agent session id. */
  id: string;
  title: string;
  status: MapTaskStatus;
  /** Owning project key, null when the task has no project. */
  projectKey: string | null;
  hostId: string;
  workspacePath: string;
  workspaceIdentity?: string;
  lastActivityAt: number;
  /** Upstream `updatedAt`; the token cache key (`useTaskTokens`). */
  updatedAt: number;
  pinned: boolean;
  /** Unread marker from upstream (`unreadAt`), used as a quiet dot on the card. */
  unread: boolean;
  /** Persisted reason of the last failed turn (T-183), when upstream has one. */
  lastError?: string;
  /** `/goal` objective or its short title; the closest thing to a last-turn summary. */
  goalTitle?: string;
  /** Tokens spent by the goal; upstream only persists usage for goal sessions. */
  goalTokens?: number;
}

/**
 * One row of the "Semua chat di proyek" panel (T-184).
 *
 * The canvas hides archived chats, so the panel reads them straight from
 * `tree.tasks` through `chatRowsForProject()` instead of `MapProject.tasks`.
 */
export interface MapChatRow {
  id: string;
  title: string;
  status: MapTaskStatus;
  archived: boolean;
  /** Upstream `updatedAt`; the panel sorts newest first. */
  updatedAt: number;
  workspacePath: string;
  workspaceIdentity?: string;
}

export interface MapProject {
  /** Upstream project key (`projectKey()`), or `MAP_UNASSIGNED_KEY`. */
  key: string;
  id: string;
  hostId: string;
  name: string;
  pinned: boolean;
  /** False when the owning device is offline or faded out of the project list. */
  online: boolean;
  /** Every non-archived chat, including ones hidden by filters or the card cap. */
  totalChats: number;
  /** Chats that already finished, counted before filters (the `✓ N` chip). */
  doneCount: number;
  /** First project root; chats in another folder get a folder chip on their card. */
  primaryPath?: string;
  /** Upstream says the primary root is gone from disk (stale project). */
  rootMissing?: boolean;
  /** Placeholder branch for chats without a project; the UI supplies its name. */
  unassigned?: boolean;
  tasks: MapTask[];
}

/**
 * One synthetic group on the canvas (T-174): what the group card shows, plus the
 * subtree facts the badges and the folded preview need. Defined here (not in
 * `map-forest.ts`) because `MapNode` carries it and the module graph must stay
 * one-directional: map-forest -> model.
 */
export interface MapGroupView {
  id: string;
  key: string;
  name: string;
  /**
   * Project scope of the group (its own or the nearest ancestor): a project key,
   * the unassigned placeholder, or null for a map-level group. Only scoped groups
   * offer "Tambah chat", because a chat needs a project to live in (or none).
   */
  scope: string | null;
  /** Working directory of the group; shown as a chip and inherited by new chats. */
  folder?: string;
  /**
   * Folder the group inherits when it has none of its own: the nearest ancestor group's
   * folder or the owning project's root. Shown as the chip like the legacy `warisan`
   * folder (`pohon.ts:71-80`, T-257).
   */
  inheritedFolder?: string;
  /** Starred for "Fokus hari ini" (T-244). */
  pinned?: boolean;
  /** Chats displayed directly under this card (after the filters and the claims). */
  chats: MapTask[];
  /** Every filtered chat of the subtree; drives the folded mini preview. */
  subtreeChats: MapTask[];
  /** Unfiltered subtree chat count (the folded caption). */
  totalChats: number;
  /** Unfiltered subtree done count (the `✓ N` chip). */
  doneCount: number;
}

/**
 * One bar of a folded card's mini tree (T-244, legacy `PratinjauMini`): a branch bar
 * (subgroup or project, neutral) with its own children, a chat bar coloured by
 * status, or a `+N` bar for chats past the per-branch limit.
 */
export interface MapPreviewNode {
  key: string;
  /** Chat status; null for a branch bar or a `+N` bar. */
  status: MapTaskStatus | null;
  children: MapPreviewNode[];
}

/** What a folded card draws inside: the mini tree and the chats it stands for. */
export interface MapFoldPreview {
  tree: MapPreviewNode;
  /** Every chat of the folded branch (the caption count), past the bar limit too. */
  chatIds: string[];
}

export type MapNodeKind = "root" | "project" | "task" | "more" | "group";

export interface MapNode {
  /** Stable key: `root`, the project key, `task:<taskId>`, `group:<id>` or `more:…`. */
  key: string;
  kind: MapNodeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Parent node key, null for a top-level card (T-257: no synthetic root card). */
  parent: string | null;
  project?: MapProject;
  task?: MapTask;
  /** Synthetic group card (T-174); only set for `kind === "group"`. */
  group?: MapGroupView;
  /** Nested branches under this card (T-174); the fold toggle needs them. */
  childCount?: number;
  /** Cards directly inside (subgroups + chats, finished ones included): the fold pill number. */
  innerCount?: number;
  /** Chats folded into this `+N` card; only set for `kind === "more"`. */
  more?: number;
  /** Project drawn folded (mini preview inside); sets the card's content height. */
  folded?: boolean;
  /**
   * False for a top-level card: like a legacy root (`parent_id` NULL, `KartuNode.tsx:367`)
   * it never folds and has no ▾/▸ (T-257).
   */
  foldable?: boolean;
  /** Folded project or group: the nested mini tree and its caption facts (T-244). */
  preview?: MapFoldPreview;
  /** Chat card shows a token chip next to its name; sets the card's content height. */
  hasTokens?: boolean;
  /** Where the fold dot sits: beside the card (default) or under it in the "bagan" shape. */
  foldSide?: "right" | "bottom";
  counts: Partial<Record<MapTaskStatus, number>>;
}

export interface MapEdge {
  from: string;
  to: string;
  /**
   * The wire can be pulled off the child (T-261): the child is drawn here by the
   * Fungu group store (a synthetic group, or a chat/project inside one), not by an
   * upstream project → chat relation that has no meaningful "detach".
   */
  removable?: boolean;
  /** Wire route: sideways out of the parent's right edge (default) or down from its bottom. */
  side?: "h" | "v";
}

export interface MapLayout {
  nodes: MapNode[];
  edges: MapEdge[];
  width: number;
  height: number;
}

export interface MapFilters {
  /** Only tasks that wait for the user (permission or question). */
  attentionOnly: boolean;
  /** Chats that already finished stay off the canvas unless asked for (K-16). */
  showDone: boolean;
  /**
   * "Fokus hari ini" (T-185): only the branches the user starred. A pinned project
   * keeps every chat; an unpinned project only keeps its pinned chats.
   */
  pinnedOnly: boolean;
}

export const MAP_ROOT_KEY = "root";
/** Default card sizes (legacy `LEBAR_KARTU_BAWAAN` 300); the height is a floor, see `card-size.ts`. */
export const MAP_ROOT_CARD = { w: MAP_CARD_WIDTH, h: MIN_CARD_HEIGHT } as const;
export const MAP_PROJECT_CARD = { w: MAP_CARD_WIDTH, h: MIN_CARD_HEIGHT } as const;
/** A folded project grows to fit the mini preview of its chats (like the legacy group card). */
export const MAP_PROJECT_CARD_FOLDED = { w: MAP_CARD_WIDTH, h: FOLDED_PROJECT_MIN_HEIGHT } as const;
export const MAP_TASK_CARD = { w: MAP_CARD_WIDTH, h: MIN_CARD_HEIGHT } as const;
/** The `+N chat lainnya` card uses the chat column width. */
export const MAP_MORE_CARD = { w: MAP_CARD_WIDTH, h: MORE_CARD_HEIGHT } as const;
/** Chats drawn per project before the rest fold into one `+N` card. */
export const MAP_CHAT_LIMIT = 8;
/** Horizontal gap between the root, the project column and the chat column. */
export const MAP_COLUMN_GAP = 80;
/** Vertical gap between two project branches (legacy `JARAK_CABANG`). */
export const MAP_PROJECT_GAP = 24;
/** Vertical gap between two chats of one project (legacy `JARAK_Y`). */
export const MAP_TASK_GAP = 18;
export const MAP_PAD = 24;

/** Key used for tasks without a project, so they stay visible instead of vanishing. */
export const MAP_UNASSIGNED_KEY = "unassigned";

/**
 * Map upstream activity onto one visual state.
 *
 * Order matters: a pending permission or question outranks everything, because that
 * is the only state where the user has to act. A draft has no row yet, so it can
 * never be done. An errored turn stays failed even if background work still runs.
 */
export function taskStatusOf(task: ProjectTask): MapTaskStatus {
  if (getTaskListAttention(task)) return "attention";

  const activity = getTaskListRowActivity(task);
  // No live activity row: fall back to the persisted outcome of the last turn.
  // `status === "running"` is deliberately ignored — tasks-index keeps it after a crash
  // and upstream forbids trusting it ("残留 status=running 不能置顶历史任务").
  if (!activity) {
    if (task.status === "error") return "failed";
    if (task.status === "completed") return "done";
    return "idle";
  }

  const phase = activity.phase;
  // Upstream only has a phase after the first input; draft is the pre-turn state.
  if (phase === "draft") return "draft";
  if (phase === "prewarming" || phase === "running") return "running";
  if (phase === "error") return "failed";
  // `waiting` is not an upstream phase value; kept for protocol drift.
  if ((phase as string) === "waiting") return "waiting";
  if (activity.hasBackgroundWork) return "running";
  return "done";
}

/** Latest activity timestamp of a task, falling back to its update time. */
export function taskActivityAt(task: ProjectTask): number {
  return getTaskListRowActivity(task)?.lastActivityAt ?? task.updatedAt ?? 0;
}

function toMapTask(task: ProjectTask): MapTask {
  const goal = task.target;
  const goalTokens = goal && goal.tokensUsed > 0 ? goal.tokensUsed : undefined;
  const goalTitle = goal?.summaryTitle?.trim() || goal?.objective?.trim() || undefined;
  return {
    id: task.taskId,
    title: task.title.trim() || "New chat",
    status: taskStatusOf(task),
    projectKey: task.projectId ? projectKey({ id: task.projectId, hostId: task.hostId }) : null,
    hostId: task.hostId,
    workspacePath: task.workspacePath,
    workspaceIdentity: task.workspaceIdentity,
    lastActivityAt: taskActivityAt(task),
    updatedAt: task.updatedAt ?? 0,
    pinned: task.pinned,
    unread: typeof task.unreadAt === "number",
    ...(task.lastError?.message?.trim() ? { lastError: task.lastError.message.trim() } : {}),
    ...(goalTitle ? { goalTitle } : {}),
    ...(goalTokens !== undefined ? { goalTokens } : {}),
  };
}

/**
 * Adapter from the upstream project tree to the map model.
 *
 * Projects keep the upstream order unless a pinned state or a newer activity says
 * otherwise, so the map does not look like a different app than the task list it
 * replaced. Trailing pins from the sidebar are dropped: a "newest first" branch
 * that floats to the top after every turn is unreadable on a map.
 */
export function mapProjectsFromTree(
  tree: ProjectTree,
  availability?: ReadonlyMap<string, ProjectAvailability>,
): MapProject[] {
  const tasksByProject = new Map<string, ProjectTask[]>();
  const unassigned: ProjectTask[] = [];
  for (const task of tree.tasks) {
    if (task.archived) continue;
    if (!task.projectId) {
      unassigned.push(task);
      continue;
    }
    const key = projectKey({ id: task.projectId, hostId: task.hostId });
    const bucket = tasksByProject.get(key);
    if (bucket) bucket.push(task);
    else tasksByProject.set(key, [task]);
  }

  const projects: MapProject[] = tree.projects
    .filter((project) => !project.deleted)
    .map((project) => {
      const key = projectKey(project);
      const list = tasksByProject.get(key) ?? [];
      const tasks = list.map(toMapTask).sort(compareTasks);
      const primary =
        project.roots.find((root) => root.isPrimary)?.rootPath ?? project.roots[0]?.rootPath;
      return {
        key,
        id: project.id,
        hostId: project.hostId,
        name: project.name,
        pinned: project.pinned,
        online: availability?.get(key)?.online !== false,
        totalChats: tasks.length,
        doneCount: tasks.filter((task) => task.status === "done").length,
        rootMissing: project.primaryRootStatus === "missing",
        ...(primary ? { primaryPath: primary } : {}),
        tasks,
      };
    });

  if (unassigned.length) {
    const tasks = unassigned.map(toMapTask).sort(compareTasks);
    projects.push({
      key: MAP_UNASSIGNED_KEY,
      id: MAP_UNASSIGNED_KEY,
      hostId: unassigned[0]?.hostId ?? "local",
      name: "",
      unassigned: true,
      pinned: false,
      online: true,
      totalChats: tasks.length,
      doneCount: tasks.filter((task) => task.status === "done").length,
      tasks,
    });
  }

  return projects.sort((left, right) => {
    if (left.pinned !== right.pinned) return left.pinned ? -1 : 1;
    const byActivity = latestActivity(right) - latestActivity(left);
    if (byActivity !== 0) return byActivity;
    return left.name.localeCompare(right.name);
  });
}

function latestActivity(project: MapProject): number {
  return project.tasks.reduce((max, task) => Math.max(max, task.lastActivityAt), 0);
}

/** Key of a task's project, or the placeholder branch, matching `mapProjectsFromTree`. */
export function taskProjectKey(task: ProjectTask): string {
  return task.projectId
    ? projectKey({ id: task.projectId, hostId: task.hostId })
    : MAP_UNASSIGNED_KEY;
}

/**
 * Folder equality that tolerates how Windows spells paths: `/` vs `\`, a trailing
 * separator and letter casing. Group folders come from the folder picker while
 * project roots come from the database, so the same directory can differ in all three.
 */
export function sameFolderPath(a: string, b: string): boolean {
  const canonical = (path: string) =>
    path.replace(/[\\/]+$/, "").replace(/[\\/]/g, "/").toLowerCase();
  return canonical(a) === canonical(b);
}

/** Primary root of an upstream project, falling back to its first root. */
export function projectPrimaryRootPath(project: VirtualProject): string | undefined {
  return project.roots.find((root) => root.isPrimary)?.rootPath ?? project.roots[0]?.rootPath;
}

/**
 * Registered local project whose root is exactly `folder`. A map group without its
 * own project scope uses it so a chat opened from the group still shows the project
 * as active in the composer instead of "Select project". The first match in tree
 * order wins; two local projects on one root are rare and the composer can always
 * switch the draft somewhere else.
 */
export function projectForFolder(
  projects: readonly VirtualProject[],
  folder: string,
): VirtualProject | undefined {
  return projects.find(
    (project) =>
      !project.deleted &&
      project.hostId === "local" &&
      project.roots.some((root) => sameFolderPath(root.rootPath, folder)),
  );
}

/**
 * Every chat row of one project, archived ones included (T-184 panel).
 *
 * `mapProjectsFromTree` drops archived chats so they never reach the canvas; the
 * "Semua chat" panel needs them, so it reads the tree directly with the same key
 * rule instead of keeping a second copy of the facts.
 */
export function chatRowsForProject(tree: ProjectTree, key: string): MapChatRow[] {
  return tree.tasks
    .filter((task) => taskProjectKey(task) === key)
    .map((task) => ({
      id: task.taskId,
      title: task.title.trim() || "New chat",
      status: taskStatusOf(task),
      archived: Boolean(task.archived),
      updatedAt: task.updatedAt ?? 0,
      workspacePath: task.workspacePath,
      ...(task.workspaceIdentity ? { workspaceIdentity: task.workspaceIdentity } : {}),
    }));
}

/** Counts per status, used for the project badges and the status bar. */
export function countStatuses(tasks: readonly MapTask[]): Partial<Record<MapTaskStatus, number>> {
  const counts: Partial<Record<MapTaskStatus, number>> = {};
  for (const task of tasks) counts[task.status] = (counts[task.status] ?? 0) + 1;
  return counts;
}

/** Urgent first, then most recent activity, then id so the order never flickers. */
export function compareTasks(left: MapTask, right: MapTask): number {
  const byStatus = STATUS_ORDER.indexOf(left.status) - STATUS_ORDER.indexOf(right.status);
  if (byStatus !== 0) return byStatus;
  if (left.lastActivityAt !== right.lastActivityAt)
    return right.lastActivityAt - left.lastActivityAt;
  return left.id.localeCompare(right.id);
}

export function sortTasks(tasks: readonly MapTask[]): MapTask[] {
  return [...tasks].sort(compareTasks);
}

/** Branches a starred group covers (T-244); the "Fokus hari ini" filter keeps them. */
export interface MapStarredBranches {
  taskIds: ReadonlySet<string>;
  projectKeys: ReadonlySet<string>;
}

const NO_STARRED: MapStarredBranches = { taskIds: new Set(), projectKeys: new Set() };

/**
 * The `✓ N` chip of a project or group card (R6): only while finished chats are
 * hidden, and not on a folded card, whose mini tree already draws them (legacy
 * `beres: 0` on a folded group).
 */
export function doneChipShown(
  doneCount: number,
  options: { showDone: boolean; folded: boolean },
): boolean {
  return doneCount > 0 && !options.showDone && !options.folded;
}

/**
 * Apply the toolbar filters.
 *
 * A project with no task left keeps its card as a placeholder rather than dropping
 * out of the map: a branch that jumps between "visible" and "gone" while the agent
 * works is worse than an empty card. The two working views — "needs me" and "focus
 * today" — hide branches that have nothing left to show.
 */
export function applyFilters(
  projects: readonly MapProject[],
  filters: MapFilters,
  /** Chats and projects inside a starred group (T-244): "Fokus hari ini" keeps them. */
  starred: MapStarredBranches = NO_STARRED,
): MapProject[] {
  const visible = projects
    .map((project) => {
      const projectStarred = project.pinned || starred.projectKeys.has(project.key);
      const tasks = sortTasks(
        project.tasks.filter((task) => {
          if (filters.attentionOnly && task.status !== "attention") return false;
          if (!filters.showDone && task.status === "done") return false;
          if (
            filters.pinnedOnly &&
            !projectStarred &&
            !task.pinned &&
            !starred.taskIds.has(task.id)
          )
            return false;
          return true;
        }),
      );
      // A pinned project is a whole branch the user starred, so it always stays.
      if (filters.pinnedOnly && !projectStarred && tasks.length === 0) return null;
      return { project: { ...project, tasks }, hidden: tasks.length < project.tasks.length };
    })
    .filter((entry): entry is { project: MapProject; hidden: boolean } => entry !== null)
    // "Only what needs me" is a working view: empty branches get out of the way.
    // "Hide finished" only trims lists, so projects stay put.
    .filter(
      ({ project, hidden }) => !(filters.attentionOnly && hidden && project.tasks.length === 0),
    );

  return visible.map(({ project }) => project);
}

/** Explicit card size from the layout store; a missing side follows the default or the content. */
export interface MapCardSize {
  w?: number;
  h?: number;
}

export function taskKey(taskId: string): string {
  return `task:${taskId}`;
}

/** Stable key of the `+N chat lainnya` card that collects chats past the limit. */
export function moreKey(projectKey: string): string {
  return `more:${projectKey}`;
}

/** Gap left before the child's edge so the arrowhead does not sink into the card. */
export const MAP_WIRE_ARROW_GAP = 6;

/**
 * Wire from a parent card to a child card, centred on both.
 *
 * Sideways (default) leaves the parent's right edge for the child's left edge, the
 * same curve as the legacy canvas (`jalurKurva`, T-189): a cubic Bézier whose
 * control points sit halfway between the two cards, so the wire leaves and arrives
 * horizontally however far apart the cards were dragged. `side: "v"` is the top-down
 * "bagan" shape: down from the parent's bottom edge into the child's top edge.
 */
export function wirePath(
  parent: Pick<MapNode, "x" | "y" | "w" | "h">,
  child: Pick<MapNode, "x" | "y" | "h"> & { w?: number },
  /** Wires of a card with a fold dot start at the dot, this far along the wire. */
  inset = 0,
  side: "h" | "v" = "h",
): string {
  if (side === "v") {
    const startX = parent.x + parent.w / 2;
    const startY = parent.y + parent.h + inset;
    const endX = child.x + (child.w ?? 0) / 2;
    const endY = child.y - MAP_WIRE_ARROW_GAP;
    const half = (endY - startY) / 2;
    return `M${startX},${startY} C${startX},${startY + half} ${endX},${endY - half} ${endX},${endY}`;
  }
  const startX = parent.x + parent.w + inset;
  const startY = parent.y + parent.h / 2;
  const endX = child.x - MAP_WIRE_ARROW_GAP;
  const endY = child.y + child.h / 2;
  const half = (endX - startX) / 2;
  return `M${startX},${startY} C${startX + half},${startY} ${endX - half},${endY} ${endX},${endY}`;
}

/** Distance from a card's right edge to the centre of its fold dot (the wires start there). */
export const MAP_FOLD_DOT_X = 34;

/** Largest zoom of "fit": a small map is shown a little bigger, never blown up (legacy `pasLayar`). */
export const FIT_MAX_SCALE = 1.1;
/** Free space kept around the map when fitting: 100 px in total sideways, 120 px vertically. */
export const FIT_MARGIN = { x: 100, y: 120 } as const;

/** Position and size of one card, all `mapBounds` needs. */
export type MapBox = Pick<MapNode, "x" | "y" | "w" | "h">;

/**
 * Box the fit has to show: the laid-out map plus every card the user dragged or
 * resized outside it (T-243, B5). Offsets are applied after `layoutMap`, so a card
 * dragged left of the map (the root, typically) has a negative x that the plain
 * `width`/`height` do not cover; fitting only those cut the card off at the edge.
 */
export function mapBounds(
  layout: Pick<MapLayout, "width" | "height"> & { nodes?: readonly MapBox[] },
): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  let minX = 0;
  let minY = 0;
  let maxX = layout.width;
  let maxY = layout.height;
  for (const node of layout.nodes ?? []) {
    minX = Math.min(minX, node.x - MAP_PAD);
    minY = Math.min(minY, node.y - MAP_PAD);
    maxX = Math.max(maxX, node.x + node.w + MAP_PAD);
    maxY = Math.max(maxY, node.y + node.h + MAP_PAD);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/**
 * Scale and offset that fit the whole map inside the viewport.
 *
 * Port of the legacy `pasLayar`: the map is centred on both axes (nudged 10 px up for
 * the toolbar) and zoomed in at most to 1.1. Zooming out below `minScale` is refused:
 * on a busy map the cards would become unreadable. When the map still does not fit at
 * that scale it is anchored at the padding so its top-left stays reachable. Cards
 * dragged outside the layout are included (`mapBounds`).
 */
export function fitTransform(
  layout: Pick<MapLayout, "width" | "height"> & { nodes?: readonly MapBox[] },
  viewport: { w: number; h: number },
  options: { padding?: number; minScale?: number } = {},
): { scale: number; x: number; y: number } {
  const padding = options.padding ?? MAP_PAD;
  const minScale = options.minScale ?? 0.5;
  if (layout.width <= 0 || !viewport.w || !viewport.h) return { scale: 1, x: padding, y: padding };
  const box = mapBounds(layout);
  const fit = Math.min(
    FIT_MAX_SCALE,
    (viewport.w - FIT_MARGIN.x) / box.width,
    (viewport.h - FIT_MARGIN.y) / box.height,
  );
  const scale = Math.max(minScale, fit);
  return {
    scale,
    x: Math.max(padding, (viewport.w - box.width * scale) / 2) - box.x * scale,
    y: Math.max(padding, (viewport.h - box.height * scale) / 2 - 10) - box.y * scale,
  };
}

/** Clamp a number, falling back to `min` for NaN/infinity. */
export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}
