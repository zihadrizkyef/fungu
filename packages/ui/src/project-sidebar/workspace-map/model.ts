import type { ProjectAvailability, ProjectTask, ProjectTree } from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";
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

/** Statuses that get a text pill on the chat card; the rest keep only their dot. */
export const MAP_PILLED_STATUSES: readonly MapTaskStatus[] = [
  "attention",
  "failed",
  "running",
  "waiting",
  "draft",
];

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
export const MAP_ROOT_CARD = { w: 190, h: 64 } as const;
export const MAP_PROJECT_CARD = { w: 230, h: 56 } as const;
/** A folded project grows to fit the mini preview of its chats (like the legacy group card). */
export const MAP_PROJECT_CARD_FOLDED = { w: 230, h: 118 } as const;
export const MAP_TASK_CARD = { w: 280, h: 52 } as const;
/** The `+N chat lainnya` card uses the chat column width. */
export const MAP_MORE_CARD = { w: 280, h: 34 } as const;
/** Chats drawn per project before the rest fold into one `+N` card. */
export const MAP_CHAT_LIMIT = 8;
/** Horizontal gap between the root, the project column and the chat column. */
export const MAP_COLUMN_GAP = 42;
export const MAP_PROJECT_GAP = 14;
export const MAP_TASK_GAP = 8;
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

/**
 * Lay the map out as a rightward tree: root -> projects -> chats.
 *
 * Every project is a card in the middle column; its chats hang to the right,
 * starting at the project's top edge. The next project starts below the taller of
 * its own card and its chat column, so wires never cross another node.
 *
 * `sizes` carries the explicit card sizes from the Fungu layout store (T-173); a
 * project that was made wider pushes its own chat column right. Without `sizes`
 * the fixed defaults below are used, so the map looks exactly like T-179.
 */
export function layoutMap(
  projects: readonly MapProject[],
  collapsed: ReadonlySet<string>,
  sizes?: ReadonlyMap<string, { w: number; h: number }>,
  options: { root?: boolean } = {},
): MapLayout {
  const nodes: MapNode[] = [];
  const edges: MapEdge[] = [];
  // "Enter project" (T-185) turns the project card into the left anchor of its own
  // view: no root card, and the chats start right where the project sits.
  const showRoot = options.root !== false;
  const rootSize = sizes?.get(MAP_ROOT_KEY) ?? MAP_ROOT_CARD;
  const projectX = showRoot ? MAP_PAD + rootSize.w + MAP_COLUMN_GAP : MAP_PAD;
  let cursorY = MAP_PAD;
  let maxX = MAP_PAD + (showRoot ? rootSize.w : 0);

  for (const project of projects) {
    const folded = collapsed.has(project.key);
    const stored = sizes?.get(project.key);
    // A folded card carries the mini preview, so it is taller than the plain card; an
    // explicit size from the layout store can only grow it further. A folded project
    // with nothing visible (all chats finished, filter on) stays compact.
    const fallback = folded && project.tasks.length ? MAP_PROJECT_CARD_FOLDED : MAP_PROJECT_CARD;
    const projectSize = {
      w: stored?.w ?? fallback.w,
      h: Math.max(stored?.h ?? 0, fallback.h),
    };
    nodes.push({
      key: project.key,
      kind: "project",
      x: projectX,
      y: cursorY,
      w: projectSize.w,
      h: projectSize.h,
      parent: MAP_ROOT_KEY,
      project,
      counts: countStatuses(project.tasks),
    });
    maxX = Math.max(maxX, projectX + projectSize.w);

    let columnBottom = cursorY + projectSize.h;
    if (!folded) {
      const taskX = projectX + projectSize.w + MAP_COLUMN_GAP;
      let taskY = cursorY;
      const chats = project.tasks.slice(0, MAP_CHAT_LIMIT);
      for (const task of chats) {
        const key = taskKey(task.id);
        const taskSize = sizes?.get(key) ?? MAP_TASK_CARD;
        nodes.push({
          key,
          kind: "task",
          x: taskX,
          y: taskY,
          w: taskSize.w,
          h: taskSize.h,
          parent: project.key,
          // The card borrows the project for its folder chip; the canvas uses `kind`.
          project,
          task,
          counts: {},
        });
        edges.push({ from: project.key, to: key });
        maxX = Math.max(maxX, taskX + taskSize.w);
        taskY += taskSize.h + MAP_TASK_GAP;
      }
      const hidden = project.tasks.length - chats.length;
      if (hidden > 0) {
        const key = moreKey(project.key);
        const moreSize = sizes?.get(key) ?? MAP_MORE_CARD;
        nodes.push({
          key,
          kind: "more",
          x: taskX,
          y: taskY,
          w: moreSize.w,
          h: moreSize.h,
          parent: project.key,
          project,
          more: hidden,
          counts: {},
        });
        edges.push({ from: project.key, to: key });
        maxX = Math.max(maxX, taskX + moreSize.w);
        taskY += moreSize.h + MAP_TASK_GAP;
      }
      if (project.tasks.length) {
        columnBottom = Math.max(columnBottom, taskY - MAP_TASK_GAP);
      }
    }

    cursorY = columnBottom + MAP_PROJECT_GAP;
  }

  const height = projects.length
    ? cursorY - MAP_PROJECT_GAP + MAP_PAD
    : MAP_PAD * 2 + (showRoot ? rootSize.h : MAP_PROJECT_CARD.h);

  if (projects.length && showRoot) {
    // The root sits at the top, its centre on the first project's centre: the wires fan
    // out from there and the top-left of the canvas is not wasted on empty space.
    const firstProject = nodes[0];
    const firstProjectY = firstProject?.kind === "project" ? firstProject.y : MAP_PAD;
    const firstProjectH = firstProject?.kind === "project" ? firstProject.h : MAP_PROJECT_CARD.h;
    const rootY = Math.round(firstProjectY + (firstProjectH - rootSize.h) / 2);
    nodes.unshift({
      key: MAP_ROOT_KEY,
      kind: "root",
      x: MAP_PAD,
      y: rootY,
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
      : MAP_PAD * 2 + (showRoot ? rootSize.w : MAP_PROJECT_CARD.w),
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

/**
 * Wire from a card's right edge to the child's left edge, centred on both.
 *
 * Straight when both centres line up; otherwise one horizontal run, a vertical
 * run at the middle and another horizontal run, with rounded corners.
 */
export function wirePath(
  parent: Pick<MapNode, "x" | "y" | "w" | "h">,
  child: Pick<MapNode, "x" | "y" | "h">,
  radius = 6,
): string {
  const startX = parent.x + parent.w;
  const startY = parent.y + parent.h / 2;
  const endX = child.x;
  const endY = child.y + child.h / 2;
  if (endX <= startX) return `M${startX},${startY} L${startX},${endY}`;
  if (Math.abs(endY - startY) < 0.5) return `M${startX},${startY} L${endX},${endY}`;

  const midX = Math.round(startX + Math.min(MAP_COLUMN_GAP / 2, (endX - startX) / 2));
  const dir = Math.sign(endY - startY);
  const r = Math.min(radius, Math.abs(endY - startY) / 2, Math.abs(midX - startX));
  return [
    `M${startX},${startY}`,
    `L${midX - r},${startY}`,
    `Q${midX},${startY} ${midX},${startY + dir * r}`,
    `L${midX},${endY - dir * r}`,
    `Q${midX},${endY} ${midX + r},${endY}`,
    `L${endX},${endY}`,
  ].join(" ");
}

/**
 * Scale and offset that fit the whole map inside the viewport.
 *
 * Zooming out below `minScale` is refused: on a busy map the cards would become
 * unreadable, and a tiny map floating in a sea of empty canvas reads as broken.
 * The offset clamps at the padding so the map never scrolls out of reach.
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
    1,
    (viewport.w - padding * 2) / layout.width,
    (viewport.h - padding * 2) / layout.height,
  );
  const scale = Math.max(minScale, fit);
  const maxX = Math.max(padding, viewport.w - layout.width * scale - padding);
  const maxY = Math.max(padding, viewport.h - layout.height * scale - padding);
  return {
    scale,
    x: clamp(
      viewport.w < layout.width * scale ? padding : (viewport.w - layout.width * scale) / 2,
      padding,
      maxX,
    ),
    y: clamp(padding, padding, maxY),
  };
}

/** Clamp a number, falling back to `min` for NaN/infinity. */
export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}
