import type { ProjectAvailability, ProjectTask, ProjectTree } from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";
import { getTaskListAttention, getTaskListRowActivity } from "@/v4/taskListRowActivity.js";

/**
 * Layout model for the project map (K-70).
 *
 * The map replaces the Projects/Tasks lists in the left sidebar: one node per
 * project, one node per task, laid out as a tree that flows downwards. Positions
 * are computed once per render from fixed node sizes, so the map can be drawn with
 * plain absolutely-positioned boxes and a single SVG wire layer.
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

/** Statuses worth drawing a badge or pill for, most urgent first. */
export const MAP_BADGED_STATUSES: readonly MapTaskStatus[] = ["attention", "failed", "running"];

/**
 * Statuses that get a text pill on the task row.
 *
 * Everything else keeps only its colored dot: with 150+ chats in one sidebar a pill
 * on every row turns the map into noise, and "done"/"idle" need no action anyway.
 */
export const MAP_PILLED_STATUSES: readonly MapTaskStatus[] = [
  "attention",
  "failed",
  "running",
  "waiting",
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
  tasks: MapTask[];
}

export interface MapNode {
  /** Stable key: the project key, or `task:<taskId>`. */
  key: string;
  kind: "project" | "task";
  x: number;
  y: number;
  w: number;
  h: number;
  /** Parent node key, null for project rows. */
  parent: string | null;
  project?: MapProject;
  task?: MapTask;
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
  /** Hide tasks that already finished. */
  hideDone: boolean;
}

export const MAP_PROJECT_ROW = { w: 224, h: 58 } as const;
export const MAP_TASK_ROW = { w: 208, h: 34 } as const;
export const MAP_TASK_INDENT = 14;
export const MAP_TASK_GAP = 3;
export const MAP_PROJECT_GAP = 10;
export const MAP_PAD = 8;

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
  return {
    id: task.taskId,
    title: task.title.trim() || "New chat",
    status: taskStatusOf(task),
    projectKey: task.projectId ? projectKey({ id: task.projectId, hostId: task.hostId }) : null,
    hostId: task.hostId,
    workspacePath: task.workspacePath,
    workspaceIdentity: task.workspaceIdentity,
    lastActivityAt: taskActivityAt(task),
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
      return {
        key,
        id: project.id,
        hostId: project.hostId,
        name: project.name,
        pinned: project.pinned,
        online: availability?.get(key)?.online !== false,
        tasks: list.map(toMapTask).sort(compareTasks),
      };
    });

  if (unassigned.length) {
    projects.push({
      key: MAP_UNASSIGNED_KEY,
      id: MAP_UNASSIGNED_KEY,
      hostId: unassigned[0]?.hostId ?? "local",
      name: "No project",
      pinned: false,
      online: true,
      tasks: unassigned.map(toMapTask).sort(compareTasks),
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
 * A project with no task left keeps its row as a placeholder rather than dropping
 * out of the map: a branch that jumps between "visible" and "gone" while the agent
 * works is worse than an empty row. Only projects the filters hide on purpose leave.
 */
export function applyFilters(projects: readonly MapProject[], filters: MapFilters): MapProject[] {
  const visible = projects.map((project) => {
    const tasks = sortTasks(
      project.tasks.filter((task) => {
        if (filters.attentionOnly && task.status !== "attention") return false;
        if (filters.hideDone && task.status === "done") return false;
        return true;
      }),
    );
    return { project: { ...project, tasks }, hidden: tasks.length < project.tasks.length };
  });

  // "Only what needs me" is a working view: empty branches get out of the way.
  // "Hide finished" only trims lists, so projects stay put.
  return visible
    .filter(
      ({ project, hidden }) => !(filters.attentionOnly && hidden && project.tasks.length === 0),
    )
    .map(({ project }) => project);
}

/**
 * Lay the map out as a downward tree.
 *
 * Every project is a row; its tasks hang below it, indented. Children always start
 * below their parent, so the wire path is a short vertical elbow that never crosses
 * another node.
 */
export function layoutMap(
  projects: readonly MapProject[],
  collapsed: ReadonlySet<string>,
): MapLayout {
  const nodes: MapNode[] = [];
  const edges: MapEdge[] = [];
  let cursorY = MAP_PAD;
  let maxWidth = 0;

  for (const project of projects) {
    nodes.push({
      key: project.key,
      kind: "project",
      x: MAP_PAD,
      y: cursorY,
      w: MAP_PROJECT_ROW.w,
      h: MAP_PROJECT_ROW.h,
      parent: null,
      project,
      counts: countStatuses(project.tasks),
    });
    maxWidth = Math.max(maxWidth, MAP_PAD + MAP_PROJECT_ROW.w);
    cursorY += MAP_PROJECT_ROW.h + MAP_TASK_GAP;

    if (!collapsed.has(project.key)) {
      const taskX = MAP_PAD + MAP_TASK_INDENT;
      for (const task of project.tasks) {
        const key = taskKey(task.id);
        nodes.push({
          key,
          kind: "task",
          x: taskX,
          y: cursorY,
          w: MAP_TASK_ROW.w,
          h: MAP_TASK_ROW.h,
          parent: project.key,
          task,
          counts: {},
        });
        edges.push({ from: project.key, to: key });
        maxWidth = Math.max(maxWidth, taskX + MAP_TASK_ROW.w);
        cursorY += MAP_TASK_ROW.h + MAP_TASK_GAP;
      }
    }

    cursorY += MAP_PROJECT_GAP;
  }

  return {
    nodes,
    edges,
    width: maxWidth + MAP_PAD,
    height: Math.max(
      0,
      nodes.length ? cursorY - MAP_TASK_GAP - MAP_PROJECT_GAP + MAP_PAD : MAP_PAD * 2,
    ),
  };
}

export function taskKey(taskId: string): string {
  return `task:${taskId}`;
}

/**
 * Elbow wire from a project row down to a task: straight down, one rounded corner
 * across the indentation, then straight down again. Looks like a sidebar tree.
 */
export function wirePath(
  parent: Pick<MapNode, "x" | "y" | "w" | "h">,
  child: Pick<MapNode, "x" | "y">,
  radius = 5,
): string {
  const startX = parent.x + MAP_TASK_INDENT;
  const startY = parent.y + parent.h;
  const endX = child.x + MAP_TASK_INDENT;
  const endY = child.y;
  if (endY <= startY) return `M${startX},${startY} L${endX},${startY}`;
  if (Math.abs(endX - startX) < 0.5) return `M${startX},${startY} L${endX},${endY}`;
  const dir = Math.sign(endX - startX);
  const r = Math.min(radius, Math.abs(endX - startX), (endY - startY) / 2);
  return [
    `M${startX},${startY}`,
    `L${startX},${endY - r}`,
    `Q${startX},${endY} ${startX + dir * r},${endY}`,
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
  const padding = options.padding ?? 10;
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

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}
