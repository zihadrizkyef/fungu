import type { ProjectTask, ProjectTree, VirtualProject } from "@/project-sidebar/contract.js";
import { taskFocusKey } from "@/project-sidebar/focus.js";
import { compareProjectTaskRows, projectKey } from "@/project-sidebar/view.js";
import { getTaskListAttention, isTaskListRowActive } from "@/v4/taskListRowActivity.js";

/** Synthetic nodes; their keys never collide with project/task storage keys. */
export const CANVAS_ROOT_KEY = "__fungu_canvas_root__";
export const CANVAS_UNASSIGNED_KEY = "__fungu_canvas_unassigned__";

export const CANVAS_SIZES = {
  rootWidth: 176,
  rootHeight: 56,
  projectWidth: 170,
  projectHeight: 48,
  taskWidth: 236,
  taskHeight: 44,
  taskGap: 6,
  blockGap: 40,
  rootX: 20,
  projectX: 252,
  taskX: 476,
} as const;

export type CanvasTaskStatus = "idle" | "running" | "attention" | "error";

export interface CanvasPoint {
  x: number;
  y: number;
}

export type CanvasPositions = Record<string, CanvasPoint>;

export interface CanvasNodeSize {
  width: number;
  height: number;
}

/** Ukuran node yang diatur user; key sama dengan posisi (projectKey/taskFocusKey). */
export type CanvasSizes = Record<string, CanvasNodeSize>;

/** Batas ukuran node saat ditarik lewat handel resize. */
export const CANVAS_NODE_MIN_WIDTH = 120;
export const CANVAS_NODE_MIN_HEIGHT = 36;
export const CANVAS_NODE_MAX_WIDTH = 640;
export const CANVAS_NODE_MAX_HEIGHT = 360;

export function clampCanvasNodeSize(width: number, height: number): CanvasNodeSize {
  return {
    width: Math.max(CANVAS_NODE_MIN_WIDTH, Math.min(CANVAS_NODE_MAX_WIDTH, width)),
    height: Math.max(CANVAS_NODE_MIN_HEIGHT, Math.min(CANVAS_NODE_MAX_HEIGHT, height)),
  };
}

export interface CanvasTaskNode {
  kind: "task";
  key: string;
  task: ProjectTask;
  status: CanvasTaskStatus;
  unread: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasProjectNode {
  kind: "project" | "unassigned";
  key: string;
  name: string;
  project: VirtualProject | null;
  /** Visible tasks only; a collapsed project keeps them in totalTaskCount. */
  tasks: CanvasTaskNode[];
  totalTaskCount: number;
  hasRunning: boolean;
  hasAttention: boolean;
  hasUnread: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasRootNode {
  kind: "root";
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type CanvasNode = CanvasRootNode | CanvasProjectNode | CanvasTaskNode;

export interface CanvasModel {
  root: CanvasRootNode;
  projects: CanvasProjectNode[];
  /** Visible task nodes, in render order. */
  tasks: CanvasTaskNode[];
  totalTaskCount: number;
  nodeByKey: Map<string, CanvasNode>;
}

export interface CanvasBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function canvasTaskStatus(task: ProjectTask): CanvasTaskStatus {
  if (task.pendingInteraction || getTaskListAttention(task)) return "attention";
  if (isTaskListRowActive(task)) return "running";
  if (task.status === "error") return "error";
  return "idle";
}

function groupTasks(
  tree: ProjectTree,
  projectNodes: CanvasProjectNode[],
): { byProject: Map<string, ProjectTask[]>; unassigned: ProjectTask[] } {
  const projectKeys = new Set(projectNodes.map((node) => node.key));
  const byProject = new Map<string, ProjectTask[]>();
  const unassigned: ProjectTask[] = [];
  for (const task of tree.tasks) {
    if (task.archived) continue;
    if (task.projectId === null) {
      unassigned.push(task);
      continue;
    }
    const key = projectKey({ id: task.projectId, hostId: task.hostId });
    if (!projectKeys.has(key)) {
      // A focused task whose project row is gone (removed project, stale focus) still
      // stays reachable on the canvas instead of silently disappearing.
      unassigned.push(task);
      continue;
    }
    const current = byProject.get(key);
    if (current) current.push(task);
    else byProject.set(key, [task]);
  }
  for (const tasks of byProject.values()) {
    tasks.sort((left, right) => compareProjectTaskRows(left, right, "project"));
  }
  unassigned.sort((left, right) => compareProjectTaskRows(left, right, "project"));
  return { byProject, unassigned };
}

function createTaskNode(task: ProjectTask, x: number, y: number): CanvasTaskNode {
  return {
    kind: "task",
    key: taskFocusKey(task),
    task,
    status: canvasTaskStatus(task),
    unread: Boolean(task.unreadAt),
    x,
    y,
    width: CANVAS_SIZES.taskWidth,
    height: CANVAS_SIZES.taskHeight,
  };
}

function applyLayout(node: CanvasNode, positions: CanvasPositions, sizes: CanvasSizes): void {
  const stored = positions[node.key];
  if (stored) {
    node.x = stored.x;
    node.y = stored.y;
  }
  const storedSize = sizes[node.key];
  if (storedSize) {
    // Ukuran dari storage divalidasi ulang: data lama/rusak tidak boleh membuat node
    // tak terlihat atau menutupi seluruh kanvas.
    const size = clampCanvasNodeSize(storedSize.width, storedSize.height);
    node.width = size.width;
    node.height = size.height;
  }
}

/**
 * Builds the canvas projection from the focus-filtered sidebar tree.
 *
 * Layout is a horizontal tree: root → project column → chat column. Stored drag
 * positions are applied on top; they never change focus, ownership, or order.
 */
export function buildCanvasModel(
  tree: ProjectTree,
  projects: readonly VirtualProject[],
  collapsed: ReadonlySet<string>,
  positions: CanvasPositions,
  sizes: CanvasSizes,
): CanvasModel {
  const projectNodes: CanvasProjectNode[] = projects.map((project) => ({
    kind: "project",
    key: projectKey(project),
    name: project.name,
    project,
    tasks: [],
    totalTaskCount: 0,
    hasRunning: false,
    hasAttention: false,
    hasUnread: false,
    x: 0,
    y: 0,
    width: CANVAS_SIZES.projectWidth,
    height: CANVAS_SIZES.projectHeight,
  }));

  const { byProject, unassigned } = groupTasks(tree, projectNodes);
  const groups: Array<{
    node: CanvasProjectNode;
    tasks: ProjectTask[];
    kind: CanvasProjectNode["kind"];
    name: string;
  }> = projectNodes.map((node) => ({
    node,
    tasks: byProject.get(node.key) ?? [],
    kind: node.kind,
    name: node.name,
  }));
  if (unassigned.length > 0) {
    groups.push({
      node: {
        kind: "unassigned",
        key: CANVAS_UNASSIGNED_KEY,
        name: "",
        project: null,
        tasks: [],
        totalTaskCount: 0,
        hasRunning: false,
        hasAttention: false,
        hasUnread: false,
        x: 0,
        y: 0,
        width: CANVAS_SIZES.projectWidth,
        height: CANVAS_SIZES.projectHeight,
      },
      tasks: unassigned,
      kind: "unassigned",
      name: "",
    });
  }

  const taskNodes: CanvasTaskNode[] = [];
  let y = 0;
  for (const group of groups) {
    const { node, tasks } = group;
    node.kind = group.kind;
    node.name = group.name;
    node.totalTaskCount = tasks.length;
    node.hasAttention = tasks.some((task) => canvasTaskStatus(task) === "attention");
    node.hasRunning = tasks.some((task) => canvasTaskStatus(task) === "running");
    node.hasUnread = tasks.some((task) => Boolean(task.unreadAt));
    node.x = CANVAS_SIZES.projectX;
    node.y = y;

    const visibleTasks = collapsed.has(node.key) ? [] : tasks;
    node.tasks = visibleTasks.map((task, index) => {
      const taskNode = createTaskNode(
        task,
        CANVAS_SIZES.taskX,
        y + index * (CANVAS_SIZES.taskHeight + CANVAS_SIZES.taskGap),
      );
      taskNodes.push(taskNode);
      return taskNode;
    });

    const taskColumnHeight = visibleTasks.length
      ? visibleTasks.length * (CANVAS_SIZES.taskHeight + CANVAS_SIZES.taskGap) -
        CANVAS_SIZES.taskGap
      : 0;
    const blockHeight = Math.max(CANVAS_SIZES.projectHeight, taskColumnHeight);
    y += blockHeight + CANVAS_SIZES.blockGap;
  }

  const root: CanvasRootNode = {
    kind: "root",
    key: CANVAS_ROOT_KEY,
    x: CANVAS_SIZES.rootX,
    y: 0,
    width: CANVAS_SIZES.rootWidth,
    height: CANVAS_SIZES.rootHeight,
  };

  for (const node of [root, ...groups.map((group) => group.node), ...taskNodes]) {
    applyLayout(node, positions, sizes);
  }

  const nodeByKey = new Map<string, CanvasNode>();
  nodeByKey.set(root.key, root);
  for (const group of groups) nodeByKey.set(group.node.key, group.node);
  for (const task of taskNodes) nodeByKey.set(task.key, task);

  return {
    root,
    projects: groups.map((group) => group.node),
    tasks: taskNodes,
    totalTaskCount: groups.reduce((total, group) => total + group.node.totalTaskCount, 0),
    nodeByKey,
  };
}

export function canvasBounds(model: CanvasModel): CanvasBounds {
  const nodes: CanvasNode[] = [model.root, ...model.projects, ...model.tasks];
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const node of nodes) {
    minX = Math.min(minX, node.x);
    minY = Math.min(minY, node.y);
    maxX = Math.max(maxX, node.x + node.width);
    maxY = Math.max(maxY, node.y + node.height);
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, width: 0, height: 0 };
  return { x: minX, y: minY, width: Math.max(0, maxX - minX), height: Math.max(0, maxY - minY) };
}

export function canvasEdgePath(
  from: Pick<CanvasNode, "x" | "y" | "width" | "height">,
  to: Pick<CanvasNode, "x" | "y" | "width" | "height">,
): string {
  const x1 = from.x + from.width;
  const y1 = from.y + from.height / 2;
  const x2 = to.x;
  const y2 = to.y + to.height / 2;
  const curve = Math.max(36, (x2 - x1) * 0.45);
  return `M ${x1} ${y1} C ${x1 + curve} ${y1}, ${x2 - curve} ${y2}, ${x2 - 1.5} ${y2}`;
}
