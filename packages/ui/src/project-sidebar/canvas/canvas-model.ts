import type { ProjectTask, ProjectTree, VirtualProject } from "@/project-sidebar/contract.js";
import { taskFocusKey } from "@/project-sidebar/focus.js";
import { compareProjectTaskRows, projectKey } from "@/project-sidebar/view.js";
import { getTaskListAttention, isTaskListRowActive } from "@/v4/taskListRowActivity.js";
import { draftProjectKey, type PromptDraft } from "@/store/promptDraftStore.js";

/** Synthetic node; its key never collides with project/task storage keys. */
export const CANVAS_UNASSIGNED_KEY = "__fungu_canvas_unassigned__";

export const CANVAS_SIZES = {
  projectWidth: 170,
  projectHeight: 48,
  taskWidth: 236,
  taskHeight: 44,
  taskGap: 6,
  blockGap: 40,
  projectX: 20,
  taskX: 244,
  /** Tinggi baris "Muat lagi" di mode Lihat semua. */
  moreHeight: 30,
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

/**
 * Fungu: draf prompt (docs/fungu/draft-prompt.md §2). Node ini hanya tampilan; klik = jalankan
 * draf lewat composer, klik kanan = Jalankan/Hapus. Tidak masuk hitungan chat.
 */
export interface CanvasDraftNode {
  kind: "draft";
  /** `draft:<id>`; kunci posisi/ukuran tersimpan memakai kunci ini juga. */
  key: string;
  draft: PromptDraft;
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
  /** Fungu: draf milik project ini, sesudah chat-nya; ikut disembunyikan saat dilipat. */
  drafts: CanvasDraftNode[];
  totalTaskCount: number;
  /** Fungu: chat yang belum dirender karena batas mode Lihat semua (docs/project-focus.md). */
  hiddenTaskCount: number;
  hasRunning: boolean;
  hasAttention: boolean;
  hasUnread: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type CanvasNode = CanvasProjectNode | CanvasTaskNode | CanvasDraftNode | CanvasMoreNode;

/**
 * Fungu: baris "Muat lagi" di bawah kolom chat saat mode Lihat semua membatasi jumlah node.
 * Bukan node selectable/draggable; hanya titik layout untuk tombol.
 */
export interface CanvasMoreNode {
  kind: "more";
  key: string;
  /** Kunci grup chat (projectKey atau CANVAS_UNASSIGNED_KEY). */
  groupKey: string;
  hiddenCount: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasModel {
  projects: CanvasProjectNode[];
  /** Visible task nodes, in render order. */
  tasks: CanvasTaskNode[];
  /** Fungu: visible draft nodes, in render order. */
  drafts: CanvasDraftNode[];
  /** Fungu: baris "Muat lagi" per grup yang masih punya chat tersembunyi. */
  more: CanvasMoreNode[];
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

/** Fungu: judul node draf = baris pertama prompt yang tidak kosong, dipotong agar node tetap ringkas. */
export function firstPromptLine(text: string, maxChars = 120): string {
  const line =
    text
      .split("\n")
      .find((part) => part.trim().length > 0)
      ?.trim() ?? "";
  return line.length > maxChars ? `${line.slice(0, maxChars - 1)}…` : line;
}

/** Fungu: kunci node project untuk draf; null (tanpa proyek) memakai node unassigned. */
export function canvasDraftGroupKey(draft: Pick<PromptDraft, "hostId" | "projectId">): string {
  return draft.projectId === null ? CANVAS_UNASSIGNED_KEY : draftProjectKey(draft);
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

function createDraftNode(draft: PromptDraft, x: number, y: number): CanvasDraftNode {
  return {
    kind: "draft",
    key: `draft:${draft.id}`,
    draft,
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
 * Layout is a horizontal tree: project column → chat column. Setiap project (dan node
 * Tanpa proyek) menjadi akar kolom chat-nya; tidak ada node akar sintetis. Stored drag
 * positions are applied on top; they never change focus, ownership, or order.
 *
 * Fungu: draf prompt (docs/fungu/draft-prompt.md §2) ikut di kolom chat, sesudah chat
 * project-nya. Draf untuk project yang tidak sedang difokuskan tidak ditampilkan.
 */
export function buildCanvasModel(
  tree: ProjectTree,
  projects: readonly VirtualProject[],
  collapsed: ReadonlySet<string>,
  positions: CanvasPositions,
  sizes: CanvasSizes,
  drafts: readonly PromptDraft[] = [],
  /** Fungu: jumlah chat tersembunyi per grup (mode Lihat semua); kosong di mode normal. */
  hiddenByGroup?: ReadonlyMap<string, number>,
): CanvasModel {
  const projectNodes: CanvasProjectNode[] = projects.map((project) => ({
    kind: "project",
    key: projectKey(project),
    name: project.name,
    project,
    tasks: [],
    drafts: [],
    totalTaskCount: 0,
    hiddenTaskCount: 0,
    hasRunning: false,
    hasAttention: false,
    hasUnread: false,
    x: 0,
    y: 0,
    width: CANVAS_SIZES.projectWidth,
    height: CANVAS_SIZES.projectHeight,
  }));

  const { byProject, unassigned } = groupTasks(tree, projectNodes);
  const projectKeys = new Set(projectNodes.map((node) => node.key));
  const draftsByGroup = new Map<string, PromptDraft[]>();
  for (const draft of drafts) {
    const key = canvasDraftGroupKey(draft);
    // Draf untuk project yang tidak ada di kanvas (tidak difokuskan) tidak ditampilkan.
    if (key !== CANVAS_UNASSIGNED_KEY && !projectKeys.has(key)) continue;
    const current = draftsByGroup.get(key);
    if (current) current.push(draft);
    else draftsByGroup.set(key, [draft]);
  }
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
  if (unassigned.length > 0 || draftsByGroup.has(CANVAS_UNASSIGNED_KEY)) {
    groups.push({
      node: {
        kind: "unassigned",
        key: CANVAS_UNASSIGNED_KEY,
        name: "",
        project: null,
        tasks: [],
        drafts: [],
        totalTaskCount: 0,
        hiddenTaskCount: 0,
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
  const draftNodes: CanvasDraftNode[] = [];
  const moreNodes: CanvasMoreNode[] = [];
  const stride = CANVAS_SIZES.taskHeight + CANVAS_SIZES.taskGap;
  let y = 0;
  for (const group of groups) {
    const { node, tasks } = group;
    node.kind = group.kind;
    node.name = group.name;
    // `tasks` sudah dibatasi oleh proyeksi Lihat semua; total tetap jumlah sebenarnya
    // supaya header bisa menampilkan "tampil / total".
    const hiddenTaskCount = hiddenByGroup?.get(node.key) ?? 0;
    node.hiddenTaskCount = hiddenTaskCount;
    node.totalTaskCount = tasks.length + hiddenTaskCount;
    node.hasAttention = tasks.some((task) => canvasTaskStatus(task) === "attention");
    node.hasRunning = tasks.some((task) => canvasTaskStatus(task) === "running");
    node.hasUnread = tasks.some((task) => Boolean(task.unreadAt));
    node.x = CANVAS_SIZES.projectX;
    node.y = y;

    const isCollapsed = collapsed.has(node.key);
    const visibleTasks = isCollapsed ? [] : tasks;
    node.tasks = visibleTasks.map((task, index) => {
      const taskNode = createTaskNode(task, CANVAS_SIZES.taskX, y + index * stride);
      taskNodes.push(taskNode);
      return taskNode;
    });

    // Fungu: draf dijajar sesudah chat dengan stride yang sama, jadi kolom tetap satu daftar.
    const visibleDrafts = isCollapsed ? [] : (draftsByGroup.get(node.key) ?? []);
    node.drafts = visibleDrafts.map((draft, index) => {
      const draftNode = createDraftNode(
        draft,
        CANVAS_SIZES.taskX,
        y + (visibleTasks.length + index) * stride,
      );
      draftNodes.push(draftNode);
      return draftNode;
    });

    const columnCount = visibleTasks.length + visibleDrafts.length;
    // Baris "Muat lagi" mengikuti kolom seperti satu baris chat lagi (docs/project-focus.md).
    const showMore = hiddenTaskCount > 0 && !isCollapsed;
    if (showMore) {
      moreNodes.push({
        kind: "more",
        key: `more:${node.key}`,
        groupKey: node.key,
        hiddenCount: hiddenTaskCount,
        x: CANVAS_SIZES.taskX,
        y: y + columnCount * stride,
        width: CANVAS_SIZES.taskWidth,
        height: CANVAS_SIZES.moreHeight,
      });
    }
    const taskColumnHeight = columnCount ? columnCount * stride - CANVAS_SIZES.taskGap : 0;
    const moreHeight = showMore ? CANVAS_SIZES.moreHeight + CANVAS_SIZES.taskGap : 0;
    const blockHeight = Math.max(CANVAS_SIZES.projectHeight, taskColumnHeight + moreHeight);
    y += blockHeight + CANVAS_SIZES.blockGap;
  }

  for (const node of [...groups.map((group) => group.node), ...taskNodes, ...draftNodes]) {
    applyLayout(node, positions, sizes);
  }

  const nodeByKey = new Map<string, CanvasNode>();
  for (const group of groups) nodeByKey.set(group.node.key, group.node);
  for (const task of taskNodes) nodeByKey.set(task.key, task);
  for (const draft of draftNodes) nodeByKey.set(draft.key, draft);

  return {
    projects: groups.map((group) => group.node),
    tasks: taskNodes,
    drafts: draftNodes,
    more: moreNodes,
    totalTaskCount: groups.reduce((total, group) => total + group.node.totalTaskCount, 0),
    nodeByKey,
  };
}

export function canvasBounds(model: CanvasModel): CanvasBounds {
  const nodes: CanvasNode[] = [...model.projects, ...model.tasks, ...model.drafts, ...model.more];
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
  return {
    x: minX,
    y: minY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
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
