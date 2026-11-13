import type { ProjectAvailability, ProjectTask, ProjectTree } from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";
import {
  MAP_CARD_WIDTH,
  MIN_CARD_HEIGHT,
  MIN_CARD_WIDTH,
  MORE_CARD_HEIGHT,
  type CardContent,
  FOLDED_PROJECT_MIN_HEIGHT,
  cardContentHeight,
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

export type MapNodeKind = "root" | "project" | "task" | "more";

export interface MapNode {
  /** Stable key: `root`, the project key, or `task:<taskId>`. */
  key: string;
  kind: MapNodeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Parent node key, null for the root node. */
  parent: string | null;
  project?: MapProject;
  task?: MapTask;
  /** Chats folded into this `+N` card; only set for `kind === "more"`. */
  more?: number;
  /** Project drawn folded (mini preview inside); sets the card's content height. */
  folded?: boolean;
  /** Chat card shows a token chip next to its name; sets the card's content height. */
  hasTokens?: boolean;
  counts: Partial<Record<MapTaskStatus, number>>;
}

export interface MapEdge {
  from: string;
  to: string;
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

/**
 * Apply the toolbar filters.
 *
 * A project with no task left keeps its card as a placeholder rather than dropping
 * out of the map: a branch that jumps between "visible" and "gone" while the agent
 * works is worse than an empty card. The two working views — "needs me" and "focus
 * today" — hide branches that have nothing left to show.
 */
export function applyFilters(projects: readonly MapProject[], filters: MapFilters): MapProject[] {
  const visible = projects
    .map((project) => {
      const tasks = sortTasks(
        project.tasks.filter((task) => {
          if (filters.attentionOnly && task.status !== "attention") return false;
          if (!filters.showDone && task.status === "done") return false;
          if (filters.pinnedOnly && !project.pinned && !task.pinned) return false;
          return true;
        }),
      );
      // A pinned project is a whole branch the user starred, so it always stays.
      if (filters.pinnedOnly && !project.pinned && tasks.length === 0) return null;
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

/**
 * Lay the map out as a rightward tree: root -> projects -> chats.
 *
 * Same rule as the legacy canvas (`susunTataLetak`, T-192): chats stack in the right
 * column and every parent card is centred on the span of its children. A project
 * taller than its chats pushes them apart instead, and the root is centred on its
 * projects. Cards are as tall as their content needs (`cardContentHeight`), so
 * wrapped chat names make the column grow.
 *
 * `sizes` carries the explicit card sizes from the Fungu layout store (T-173): a
 * width replaces the default, a height can only grow a card past its content. A
 * project that was made wider pushes its own chat column right.
 */
export function layoutMap(
  projects: readonly MapProject[],
  collapsed: ReadonlySet<string>,
  sizes?: ReadonlyMap<string, MapCardSize>,
  options: {
    root?: boolean;
    tokens?: ReadonlyMap<string, number>;
    /** Chats with an unsent composer draft: the extra row makes their card taller. */
    drafts?: ReadonlyMap<string, number>;
  } = {},
): MapLayout {
  const nodes: MapNode[] = [];
  const edges: MapEdge[] = [];
  // "Enter project" (T-185) turns the project card into the left anchor of its own
  // view: no root card, and the chats start right where the project sits.
  const showRoot = options.root !== false;
  const sizeOf = (key: string, card: CardContent): { w: number; h: number } => {
    const stored = sizes?.get(key);
    const w = Math.max(MIN_CARD_WIDTH, stored?.w ?? MAP_CARD_WIDTH);
    return { w, h: Math.max(stored?.h ?? 0, cardContentHeight(card, w)) };
  };
  const rootSize = sizeOf(MAP_ROOT_KEY, { kind: "root" });
  const projectX = showRoot ? MAP_PAD + rootSize.w + MAP_COLUMN_GAP : MAP_PAD;
  let cursorY = MAP_PAD;
  let maxX = MAP_PAD + (showRoot ? rootSize.w : 0);
  const projectNodes: MapNode[] = [];

  for (const project of projects) {
    const folded = collapsed.has(project.key);
    const foldedWithChats = folded && project.tasks.length > 0;
    const projectSize = sizeOf(project.key, { kind: "project", project, folded: foldedWithChats });
    maxX = Math.max(maxX, projectX + projectSize.w);

    // Children first, relative to the top of this branch.
    const taskX = projectX + projectSize.w + MAP_COLUMN_GAP;
    const children: MapNode[] = [];
    let childY = 0;
    const addChild = (node: Omit<MapNode, "x" | "y">) => {
      children.push({ ...node, x: taskX, y: childY });
      childY += node.h + MAP_TASK_GAP;
      maxX = Math.max(maxX, taskX + node.w);
    };
    if (!folded) {
      const chats = project.tasks.slice(0, MAP_CHAT_LIMIT);
      for (const task of chats) {
        const key = taskKey(task.id);
        const hasTokens = Boolean(options.tokens?.has(task.id)) || task.goalTokens !== undefined;
        const hasDraft = Boolean(options.drafts?.has(task.id));
        const hasDetail = Boolean(task.lastError?.trim() || task.goalTitle?.trim());
        const size = sizeOf(key, { kind: "task", task, hasDraft, hasDetail });
        // The card borrows the project for its folder chip; the canvas uses `kind`.
        addChild({
          key,
          kind: "task",
          ...size,
          parent: project.key,
          project,
          task,
          hasTokens,
          counts: {},
        });
      }
      const hidden = project.tasks.length - chats.length;
      if (hidden > 0) {
        const key = moreKey(project.key);
        const size = sizeOf(key, { kind: "more" });
        addChild({
          key,
          kind: "more",
          ...size,
          parent: project.key,
          project,
          more: hidden,
          counts: {},
        });
      }
    }

    // Centre the shorter of (project card, children span) against the taller one.
    const span = children.length ? childY - MAP_TASK_GAP : 0;
    const branchHeight = Math.max(span, projectSize.h);
    const childShift = Math.round((branchHeight - span) / 2);
    const projectNode: MapNode = {
      key: project.key,
      kind: "project",
      x: projectX,
      y: cursorY + Math.round((branchHeight - projectSize.h) / 2),
      w: projectSize.w,
      h: projectSize.h,
      parent: MAP_ROOT_KEY,
      project,
      folded: foldedWithChats,
      counts: countStatuses(project.tasks),
    };
    projectNodes.push(projectNode);
    nodes.push(projectNode);
    for (const child of children) {
      nodes.push({ ...child, y: cursorY + childShift + child.y });
      edges.push({ from: project.key, to: child.key });
    }
    cursorY += branchHeight + MAP_PROJECT_GAP;
  }

  const height = projects.length
    ? cursorY - MAP_PROJECT_GAP + MAP_PAD
    : MAP_PAD * 2 + (showRoot ? rootSize.h : MIN_CARD_HEIGHT);

  const firstProject = projectNodes[0];
  const lastProject = projectNodes[projectNodes.length - 1];
  if (firstProject && lastProject && showRoot) {
    // The root sits in the middle of the projects' span, like every legacy parent.
    const centre = (firstProject.y + firstProject.h / 2 + lastProject.y + lastProject.h / 2) / 2;
    nodes.unshift({
      key: MAP_ROOT_KEY,
      kind: "root",
      x: MAP_PAD,
      y: Math.round(centre - rootSize.h / 2),
      w: rootSize.w,
      h: rootSize.h,
      parent: null,
      counts: countStatuses(projects.flatMap((project) => project.tasks)),
    });
    edges.unshift(...projects.map((project) => ({ from: MAP_ROOT_KEY, to: project.key })));
  }

  return {
    nodes,
    edges,
    width: projects.length
      ? maxX + MAP_PAD
      : MAP_PAD * 2 + (showRoot ? rootSize.w : MAP_CARD_WIDTH),
    height,
  };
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
 * Wire from a card's right edge to the child's left edge, centred on both.
 *
 * Same curve as the legacy canvas (`jalurKurva`, T-189): a cubic Bézier whose
 * control points sit halfway between the two cards, so the wire leaves and
 * arrives horizontally however far apart the cards were dragged.
 */
export function wirePath(
  parent: Pick<MapNode, "x" | "y" | "w" | "h">,
  child: Pick<MapNode, "x" | "y" | "h">,
): string {
  const startX = parent.x + parent.w;
  const startY = parent.y + parent.h / 2;
  const endX = child.x - MAP_WIRE_ARROW_GAP;
  const endY = child.y + child.h / 2;
  const half = (endX - startX) / 2;
  return `M${startX},${startY} C${startX + half},${startY} ${endX - half},${endY} ${endX},${endY}`;
}

/** Largest zoom of "fit": a small map is shown a little bigger, never blown up (legacy `pasLayar`). */
export const FIT_MAX_SCALE = 1.1;
/** Free space kept around the map when fitting: 100 px in total sideways, 120 px vertically. */
export const FIT_MARGIN = { x: 100, y: 120 } as const;

/**
 * Scale and offset that fit the whole map inside the viewport.
 *
 * Port of the legacy `pasLayar`: the map is centred on both axes (nudged 10 px up for
 * the toolbar) and zoomed in at most to 1.1. Zooming out below `minScale` is refused:
 * on a busy map the cards would become unreadable. When the map still does not fit at
 * that scale it is anchored at the padding so its top-left stays reachable.
 */
export function fitTransform(
  layout: Pick<MapLayout, "width" | "height">,
  viewport: { w: number; h: number },
  options: { padding?: number; minScale?: number } = {},
): { scale: number; x: number; y: number } {
  const padding = options.padding ?? MAP_PAD;
  const minScale = options.minScale ?? 0.5;
  if (layout.width <= 0 || !viewport.w || !viewport.h) return { scale: 1, x: padding, y: padding };
  const fit = Math.min(
    FIT_MAX_SCALE,
    (viewport.w - FIT_MARGIN.x) / layout.width,
    (viewport.h - FIT_MARGIN.y) / layout.height,
  );
  const scale = Math.max(minScale, fit);
  return {
    scale,
    x: Math.max(padding, (viewport.w - layout.width * scale) / 2),
    y: Math.max(padding, (viewport.h - layout.height * scale) / 2 - 10),
  };
}

/** Clamp a number, falling back to `min` for NaN/infinity. */
export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}
