import { describe, expect, it } from "vitest";
import type { ProjectTask, ProjectTree } from "@/project-sidebar/contract.js";
import { attachTaskListRowActivity } from "@/v4/taskListRowActivity.js";
import {
  MAP_CHAT_LIMIT,
  MAP_COLUMN_GAP,
  MAP_PAD,
  MAP_PROJECT_CARD,
  MAP_PROJECT_GAP,
  MAP_TASK_GAP,
  MAP_UNASSIGNED_KEY,
  applyFilters,
  countStatuses,
  fitTransform,
  mapBounds,
  mapProjectsFromTree,
  projectForFolder,
  projectPrimaryRootPath,
  sameFolderPath,
  sortTasks,
  taskStatusOf,
  type MapProject,
  type MapTask,
} from "./model.js";
import { layoutMap as layoutForest, type MapBranch } from "./map-forest.js";

let seq = 0;

function task(overrides: Partial<ProjectTask> = {}): ProjectTask {
  seq += 1;
  return {
    taskId: `t${seq}`,
    traceId: `trace-${seq}`,
    title: `Task ${seq}`,
    workspacePath: "/w",
    createdAt: 0,
    updatedAt: 0,
    mode: "agent",
    status: "completed",
    projectId: "p1",
    hostId: "local",
    pinned: false,
    archived: false,
    ...overrides,
  } as ProjectTask;
}

function withActivity(
  base: ProjectTask,
  activity: Partial<Parameters<typeof attachTaskListRowActivity>[1]>,
): ProjectTask {
  return attachTaskListRowActivity(base, {
    phase: "completedSuccess",
    lastActivityAt: 0,
    hasBackgroundWork: false,
    ...activity,
  } as Parameters<typeof attachTaskListRowActivity>[1]) as ProjectTask;
}

function project(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    hostId: "local",
    name: `Project ${id}`,
    nameOverridden: false,
    roots: [],
    position: 0,
    pinned: false,
    deleted: false,
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

function tree(tasks: ProjectTask[], projects = [project("p1")]): ProjectTree {
  return { projects, tasks } as ProjectTree;
}

function mapTask(overrides: Partial<MapTask> = {}): MapTask {
  return {
    id: "t",
    title: "Task",
    status: "idle",
    projectKey: JSON.stringify(["local", "p1"]),
    hostId: "local",
    workspacePath: "/w",
    lastActivityAt: 0,
    updatedAt: 0,
    pinned: false,
    unread: false,
    ...overrides,
  };
}

function mapProject(
  key: string,
  tasks: MapTask[],
  overrides: Partial<MapProject> = {},
): MapProject {
  return {
    key,
    id: key,
    hostId: "local",
    name: key,
    pinned: false,
    online: true,
    totalChats: tasks.length,
    doneCount: tasks.filter((task) => task.status === "done").length,
    tasks,
    ...overrides,
  };
}

/**
 * Adapter for the recursive `layoutMap` (T-174): the flat tests describe
 * root → projects → chats with the legacy "collapsed set" argument, so the
 * projects are wrapped into branches and the set is inverted into the open set.
 */
function layoutMap(
  projects: MapProject[],
  collapsed: ReadonlySet<string> = new Set(),
  sizes?: Parameters<typeof layoutForest>[2],
  options?: Parameters<typeof layoutForest>[3],
) {
  const expanded = new Set(projects.map((item) => item.key).filter((key) => !collapsed.has(key)));
  const branches: MapBranch[] = projects.map((project) => ({
    card: { kind: "project" as const, project },
    children: [],
    chats: project.tasks,
  }));
  return layoutForest(branches, expanded, sizes, options);
}

/**
 * The same projects nested under one parent node, open: top-level cards never fold
 * (legacy root, T-257), so folding is tested one level down.
 */
function layoutNested(projects: MapProject[], collapsed: ReadonlySet<string> = new Set()) {
  const expanded = new Set([
    "w",
    ...projects.map((item) => item.key).filter((key) => !collapsed.has(key)),
  ]);
  const wrapper: MapBranch = {
    card: { kind: "project", project: mapProject("w", []) },
    children: projects.map((project) => ({
      card: { kind: "project" as const, project },
      children: [],
      chats: project.tasks,
    })),
    chats: [],
  };
  return layoutForest([wrapper], expanded);
}

describe("taskStatusOf", () => {
  it("falls back to the persisted outcome when there is no activity row", () => {
    expect(taskStatusOf(task({ status: "completed" }))).toBe("done");
    expect(taskStatusOf(task({ status: "error" }))).toBe("failed");
    expect(taskStatusOf(task({ status: undefined }))).toBe("idle");
  });

  it("does not trust a stale persisted running status", () => {
    expect(taskStatusOf(task({ status: "running" }))).toBe("idle");
  });

  it("puts a pending question above every other state", () => {
    const pending = withActivity(task(), {
      phase: "running",
      pendingInteractions: { permissionCount: 0, userInputCount: 1 },
    });
    expect(taskStatusOf(pending)).toBe("attention");
  });

  it("counts a pending permission as attention", () => {
    const pending = withActivity(task(), {
      pendingInteractions: { permissionCount: 2, userInputCount: 0 },
    });
    expect(taskStatusOf(pending)).toBe("attention");
  });

  it("maps upstream phases to running, failed and done", () => {
    expect(taskStatusOf(withActivity(task(), { phase: "prewarming" }))).toBe("running");
    expect(taskStatusOf(withActivity(task(), { phase: "running" }))).toBe("running");
    expect(taskStatusOf(withActivity(task(), { phase: "error" }))).toBe("failed");
    expect(taskStatusOf(withActivity(task(), { phase: "completedSuccess" }))).toBe("done");
    expect(taskStatusOf(withActivity(task(), { phase: "completedInterrupted" }))).toBe("done");
  });

  it("keeps a draft a draft even with an empty activity row", () => {
    expect(taskStatusOf(withActivity(task(), { phase: "draft" }))).toBe("draft");
  });

  it("shows a finished turn as running while background work is alive", () => {
    expect(taskStatusOf(withActivity(task(), { hasBackgroundWork: true }))).toBe("running");
  });

  it("keeps a failed turn failed even with background work", () => {
    expect(taskStatusOf(withActivity(task(), { phase: "error", hasBackgroundWork: true }))).toBe(
      "failed",
    );
  });
});

describe("mapProjectsFromTree", () => {
  it("groups tasks under their project key and skips archived tasks", () => {
    const kept = task({ projectId: "p1" });
    const archived = task({ projectId: "p1", archived: true });
    const [mapped] = mapProjectsFromTree(tree([kept, archived]));
    expect(mapped?.key).toBe(JSON.stringify(["local", "p1"]));
    expect(mapped?.tasks.map((item) => item.id)).toEqual([kept.taskId]);
  });

  it("keeps tasks without a project under a placeholder branch", () => {
    const orphan = task({ projectId: null });
    const projects = mapProjectsFromTree(tree([orphan]));
    const unassigned = projects.find((item) => item.key === MAP_UNASSIGNED_KEY);
    expect(unassigned?.tasks.map((item) => item.id)).toEqual([orphan.taskId]);
    expect(unassigned?.unassigned).toBe(true);
    expect(unassigned?.name).toBe("");
    expect(unassigned?.totalChats).toBe(1);
  });

  it("carries the card fields upstream already persists (T-183)", () => {
    const base = task({
      projectId: "p1",
      pinned: true,
      unreadAt: 1_700,
      workspacePath: "C:/kerja/olsera",
      lastError: { message: "CLI berhenti" },
      target: {
        sessionID: "s1",
        targetID: "g1",
        objective: "Rapikan peta",
        summaryTitle: null,
        status: "active",
        tokenBudget: null,
        tokensUsed: 12_400,
        timeUsedSeconds: 30,
        time: { created: 0, updated: 0 },
      } as ProjectTask["target"],
    });
    const projects = mapProjectsFromTree(
      tree(
        [base],
        [
          project("p1", {
            roots: [{ rootPath: "C:/kerja/olsera", position: 0, isPrimary: true }],
          }),
        ],
      ),
    );
    expect(projects[0]).toMatchObject({
      primaryPath: "C:/kerja/olsera",
      totalChats: 1,
      doneCount: 1,
      online: true,
    });
    expect(projects[0]?.tasks[0]).toMatchObject({
      pinned: true,
      unread: true,
      lastError: "CLI berhenti",
      goalTitle: "Rapikan peta",
      goalTokens: 12_400,
    });
  });

  it("carries parentId and position for the map tree (K-97, T-267)", () => {
    const projects = mapProjectsFromTree(
      tree([], [
        project("p1", { parentId: "p2", position: 3 }),
        project("p2", { position: 0 }),
      ]),
    );
    const child = projects.find((item) => item.id === "p1");
    const parent = projects.find((item) => item.id === "p2");
    expect(child?.parentId).toBe("p2");
    expect(child?.position).toBe(3);
    expect(parent?.parentId).toBeUndefined();
    expect(parent?.position).toBe(0);
  });

  it("computes the effective folder: own root, else the nearest ancestor's (K-97 model 4)", () => {
    const projects = mapProjectsFromTree(
      tree([], [
        project("p1", {
          roots: [{ rootPath: "C:/kerja/bara", position: 0, isPrimary: true }],
        }),
        project("p2", { parentId: "p1" }),
        project("p3", { parentId: "p2" }),
        project("p4", { parentId: "gone" }),
      ]),
    );
    const parent = projects.find((item) => item.id === "p1");
    const child = projects.find((item) => item.id === "p2");
    const grandchild = projects.find((item) => item.id === "p3");
    const orphan = projects.find((item) => item.id === "p4");
    expect(parent?.folder).toBe("C:/kerja/bara");
    expect(parent?.folderInherited).toBeUndefined();
    // The child borrows the ancestor's folder and is marked inherited.
    expect(child?.folder).toBe("C:/kerja/bara");
    expect(child?.folderInherited).toBe(true);
    expect(grandchild?.folder).toBe("C:/kerja/bara");
    expect(grandchild?.folderInherited).toBe(true);
    // A missing parent ends the walk: no folder anywhere.
    expect(orphan?.folder).toBeUndefined();
    expect(orphan?.folderInherited).toBeUndefined();
  });

  it("prefers the node's own root over the inherited one for the folder", () => {
    const projects = mapProjectsFromTree(
      tree([], [
        project("p1", {
          roots: [{ rootPath: "C:/kerja/bara", position: 0, isPrimary: true }],
        }),
        project("p2", {
          parentId: "p1",
          roots: [{ rootPath: "C:/kerja/api", position: 0, isPrimary: true }],
        }),
      ]),
    );
    const child = projects.find((item) => item.id === "p2");
    expect(child?.primaryPath).toBe("C:/kerja/api");
    expect(child?.folder).toBe("C:/kerja/api");
    expect(child?.folderInherited).toBeUndefined();
  });

  it("marks a project whose primary root disappeared", () => {
    const projects = mapProjectsFromTree(
      tree([], [project("p1", { primaryRootStatus: "missing" })]),
    );
    expect(projects[0]?.rootMissing).toBe(true);
  });

  it("drops deleted projects but keeps their tasks out of the map", () => {
    const gone = task({ projectId: "p2" });
    const projects = mapProjectsFromTree(
      tree([gone], [project("p1"), project("p2", { deleted: true })]),
    );
    expect(projects.map((item) => item.id)).toEqual(["p1"]);
  });

  it("separates same project ids on different hosts", () => {
    const local = task({ projectId: "p1", hostId: "local" });
    const remote = task({ projectId: "p1", hostId: "ssh:box" });
    const projects = mapProjectsFromTree(
      tree([local, remote], [project("p1"), project("p1", { hostId: "ssh:box", name: "Remote" })]),
    );
    expect(projects).toHaveLength(2);
    expect(projects.every((item) => item.tasks.length === 1)).toBe(true);
  });

  it("marks a project offline only when availability says so", () => {
    const projects = mapProjectsFromTree(
      tree([]),
      new Map([[JSON.stringify(["local", "p1"]), { online: false }]]),
    );
    expect(projects[0]?.online).toBe(false);
  });

  it("puts pinned projects first, then the most recently active", () => {
    const quiet = task({ projectId: "p1", taskId: "a" });
    const busy = withActivity(task({ projectId: "p2" }), { lastActivityAt: 100 });
    const pinned = task({ projectId: "p3" });
    const projects = mapProjectsFromTree(
      tree([quiet, busy, pinned], [project("p1"), project("p2"), project("p3", { pinned: true })]),
    );
    expect(projects.map((item) => item.id)).toEqual(["p3", "p2", "p1"]);
  });
});

describe("sameFolderPath and projectForFolder", () => {
  it("compares folders ignoring separators, trailing slashes and casing", () => {
    expect(sameFolderPath("C:\\kerja\\SipilOne\\", "c:/kerja/SipilOne")).toBe(true);
    expect(sameFolderPath("C:\\kerja\\SipilOne", "C:\\kerja\\Bara")).toBe(false);
  });

  it("finds the local project that owns the folder", () => {
    const sipil = project("p1", { roots: [{ rootPath: "C:\\kerja\\SipilOne", position: 0, isPrimary: true }] });
    expect(projectForFolder([sipil], "c:/kerja/SipilOne")?.id).toBe("p1");
    expect(projectForFolder([sipil], "C:\\kerja\\Bara")).toBeUndefined();
  });

  it("skips deleted and remote projects — their roots are not local folders", () => {
    const deleted = project("p1", {
      deleted: true,
      roots: [{ rootPath: "C:\\kerja\\SipilOne", position: 0, isPrimary: true }],
    });
    const remote = project("p2", {
      hostId: "srv-1",
      roots: [{ rootPath: "C:\\kerja\\SipilOne", position: 0, isPrimary: true }],
    });
    expect(projectForFolder([deleted, remote], "C:\\kerja\\SipilOne")).toBeUndefined();
  });

  it("prefers the primary root when reading a project root path", () => {
    const sipil = project("p1", {
      roots: [
        { rootPath: "C:\\kerja\\cadangan", position: 0, isPrimary: false },
        { rootPath: "C:\\kerja\\SipilOne", position: 1, isPrimary: true },
      ],
    });
    expect(projectPrimaryRootPath(sipil)).toBe("C:\\kerja\\SipilOne");
  });
});

describe("countStatuses and sortTasks", () => {
  it("counts every status present", () => {
    const counts = countStatuses([
      mapTask({ status: "attention" }),
      mapTask({ status: "attention" }),
      mapTask({ status: "done" }),
    ]);
    expect(counts).toEqual({ attention: 2, done: 1 });
  });

  it("sorts urgent first, then newest activity, then id", () => {
    const sorted = sortTasks([
      mapTask({ id: "c", status: "done", lastActivityAt: 90 }),
      mapTask({ id: "b", status: "running", lastActivityAt: 10 }),
      mapTask({ id: "a", status: "attention", lastActivityAt: 5 }),
      mapTask({ id: "d", status: "done", lastActivityAt: 20 }),
    ]);
    expect(sorted.map((item) => item.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("breaks ties by id so the order never flickers", () => {
    const sorted = sortTasks([mapTask({ id: "z" }), mapTask({ id: "a" })]);
    expect(sorted.map((item) => item.id)).toEqual(["a", "z"]);
  });
});

describe("applyFilters", () => {
  const projects = [
    mapProject("a", [
      mapTask({ id: "a1", status: "attention" }),
      mapTask({ id: "a2", status: "done" }),
    ]),
    mapProject("b", [mapTask({ id: "b1", status: "running" })]),
    mapProject("c", [mapTask({ id: "c1", status: "done" })]),
  ];

  it("hides finished tasks by default but keeps the branch placeholder", () => {
    const filtered = applyFilters(projects, {
      attentionOnly: false,
      pinnedOnly: false,
      showDone: false,
    });
    expect(filtered.map((item) => item.key)).toEqual(["a", "b", "c"]);
    expect(filtered.find((item) => item.key === "a")?.tasks.map((item) => item.id)).toEqual(["a1"]);
    expect(filtered.find((item) => item.key === "c")?.tasks).toEqual([]);
  });

  it("shows finished tasks when the user asks for them", () => {
    const filtered = applyFilters(projects, {
      attentionOnly: false,
      pinnedOnly: false,
      showDone: true,
    });
    expect(filtered.find((item) => item.key === "a")?.tasks.map((item) => item.id)).toEqual([
      "a1",
      "a2",
    ]);
    expect(filtered.find((item) => item.key === "c")?.tasks.map((item) => item.id)).toEqual(["c1"]);
  });

  it("keeps the finished count after filtering, for the ✓ N chip", () => {
    const filtered = applyFilters(projects, {
      attentionOnly: false,
      pinnedOnly: false,
      showDone: false,
    });
    expect(filtered.find((item) => item.key === "a")?.doneCount).toBe(1);
    expect(filtered.find((item) => item.key === "c")?.doneCount).toBe(1);
  });

  it("drops branches without attention when only attention is asked", () => {
    const filtered = applyFilters(projects, {
      attentionOnly: true,
      pinnedOnly: false,
      showDone: false,
    });
    expect(filtered.map((item) => item.key)).toEqual(["a"]);
  });
});

describe("layoutMap", () => {
  it("lays top-level projects out as a forest, chats to the right (T-257)", () => {
    const layout = layoutMap(
      [mapProject("a", [mapTask({ id: "a1" }), mapTask({ id: "a2" })]), mapProject("b", [])],
      new Set(),
    );
    expect(layout.nodes.map((node) => node.key)).toEqual(["a", "task:a1", "task:a2", "b"]);
    const [headA, taskA1, taskA2, headB] = layout.nodes;
    // No synthetic root card: top-level cards stand alone at the left edge (legacy forest).
    expect(headA?.parent).toBe(null);
    expect(headA?.x).toBe(MAP_PAD);
    // Projects live in their own column, chats in the next one.
    expect(headB?.x).toBe(headA?.x);
    expect(taskA1?.x).toBe((headA?.x ?? 0) + MAP_PROJECT_CARD.w + MAP_COLUMN_GAP);
    expect(taskA2?.x).toBe(taskA1?.x);
    // Chats stack downwards with the legacy 18 px gap, and the project card is
    // centred on the span of its chats (T-192).
    expect(taskA2?.y).toBe((taskA1?.y ?? 0) + (taskA1?.h ?? 0) + MAP_TASK_GAP);
    const childCentre = ((taskA1?.y ?? 0) + (taskA2?.y ?? 0) + (taskA2?.h ?? 0)) / 2;
    expect(Math.abs((headA?.y ?? 0) + (headA?.h ?? 0) / 2 - childCentre)).toBeLessThanOrEqual(1);
    // The next top-level branch starts 18 + 24 px below (legacy JARAK_Y + JARAK_CABANG).
    expect(headB?.y).toBe((taskA2?.y ?? 0) + (taskA2?.h ?? 0) + MAP_TASK_GAP + MAP_PROJECT_GAP);
    // No incoming wire to a top-level card.
    expect(layout.edges).toEqual([
      { from: "a", to: "task:a1", removable: false },
      { from: "a", to: "task:a2", removable: false },
    ]);
  });

  it("stacks empty top-level cards with the legacy branch gap (T-257)", () => {
    const layout = layoutMap([mapProject("a", []), mapProject("b", [])], new Set());
    const [projectA, projectB] = layout.nodes;
    expect(layout.nodes.some((node) => node.kind === "root")).toBe(false);
    expect(projectA?.y).toBe(MAP_PAD);
    expect(projectB?.y).toBe(
      (projectA?.y ?? 0) + (projectA?.h ?? 0) + MAP_TASK_GAP + MAP_PROJECT_GAP,
    );
    expect(layout.edges).toEqual([]);
  });

  it("pushes the chats apart when the project card is taller than they are (T-192)", () => {
    const sizes = new Map([["a", { h: 400 }]]);
    const layout = layoutMap([mapProject("a", [mapTask({ id: "a1" })])], new Set(), sizes);
    const [project, task] = layout.nodes;
    expect(project?.h).toBe(400);
    expect(
      Math.abs((task?.y ?? 0) + (task?.h ?? 0) / 2 - ((project?.y ?? 0) + 200)),
    ).toBeLessThanOrEqual(1);
  });

  it("uses the 300 px default width and the 70 px floor (T-192)", () => {
    const layout = layoutMap([mapProject("a", [mapTask({ id: "a1", title: "Hi" })])], new Set());
    for (const node of layout.nodes.filter((item) => item.kind !== "more")) {
      expect(node.w).toBe(300);
      expect(node.h).toBeGreaterThanOrEqual(70);
    }
  });

  it("makes a card with a long, wrapping name taller (T-192)", () => {
    const long =
      "Perbaiki halaman login yang error ketika sesi habis dan pengguna menekan tombol kembali";
    const layout = layoutMap(
      [
        mapProject("a", [
          mapTask({ id: "short", title: "Hi" }),
          mapTask({ id: "long", title: long }),
        ]),
      ],
      new Set(),
    );
    const short = layout.nodes.find((node) => node.key === "task:short");
    const tall = layout.nodes.find((node) => node.key === "task:long");
    expect(tall?.h).toBeGreaterThan(short?.h ?? 0);
  });

  it("never folds a top-level card, like a legacy root (T-257)", () => {
    const layout = layoutMap([mapProject("a", [mapTask({ id: "a1" })])], new Set(["a"]));
    expect(layout.nodes.map((node) => node.kind)).toEqual(["project", "task"]);
    expect(layout.nodes[0]?.foldable).toBe(false);
    expect(layout.nodes[0]?.folded).toBe(false);
  });

  it("hides the chats of a collapsed nested project", () => {
    const layout = layoutNested([mapProject("a", [mapTask({ id: "a1" })])], new Set(["a"]));
    expect(layout.nodes.map((node) => node.kind)).toEqual(["project", "project"]);
    expect(layout.nodes[1]?.foldable).toBe(true);
    expect(layout.edges).toEqual([{ from: "w", to: "a", removable: false }]);
  });

  it("keeps a folded project the size of an empty one (no mini preview)", () => {
    const withChat = layoutNested([mapProject("a", [mapTask({ id: "a1" })])], new Set(["a"]));
    expect(withChat.nodes.find((node) => node.key === "a")?.h).toBe(72);
    const empty = layoutNested([mapProject("a", [])], new Set(["a"]));
    expect(empty.nodes.find((node) => node.key === "a")?.h).toBe(72);
  });

  it("makes a chat card taller when it has a draft (T-193)", () => {
    const projects = [mapProject("a", [mapTask({ id: "a1" }), mapTask({ id: "a2" })])];
    const plain = layoutMap(projects, new Set());
    const withDraft = layoutMap(projects, new Set(), undefined, { drafts: new Map([["a1", 1]]) });
    const height = (layout: typeof plain, key: string) =>
      layout.nodes.find((node) => node.key === key)?.h ?? 0;
    expect(height(withDraft, "task:a1")).toBeGreaterThan(height(plain, "task:a1"));
    expect(height(withDraft, "task:a2")).toBe(height(plain, "task:a2"));
  });

  it("folds chats past the limit into one +N card", () => {
    const tasks = Array.from({ length: MAP_CHAT_LIMIT + 2 }, (_, index) =>
      mapTask({ id: `t${index}` }),
    );
    const layout = layoutMap([mapProject("a", tasks)], new Set());
    expect(layout.nodes.filter((node) => node.kind === "task")).toHaveLength(MAP_CHAT_LIMIT);
    const more = layout.nodes.find((node) => node.kind === "more");
    expect(more).toMatchObject({ key: "more:a", more: 2, parent: "a" });
    expect(layout.edges).toContainEqual({ from: "a", to: "more:a" });
  });

  it("wires every task node to its project even with a +N card (T-183)", () => {
    const tasks = Array.from({ length: MAP_CHAT_LIMIT + 1 }, (_, index) =>
      mapTask({ id: `t${index}` }),
    );
    const layout = layoutMap([mapProject("a", tasks)], new Set());
    for (const node of layout.nodes.filter((item) => item.kind === "task")) {
      expect(node.project?.key).toBe("a");
      expect(layout.edges).toContainEqual({ from: "a", to: node.key, removable: false });
    }
  });

  it("reports counts on the project card", () => {
    const layout = layoutMap(
      [mapProject("a", [mapTask({ status: "attention" }), mapTask({ status: "running" })])],
      new Set(),
    );
    expect(layout.nodes[0]?.counts).toEqual({ attention: 1, running: 1 });
  });

  it("returns an empty layout without projects or a root card", () => {
    const layout = layoutMap([], new Set());
    expect(layout.nodes).toEqual([]);
    expect(layout.edges).toEqual([]);
    expect(layout.height).toBeGreaterThan(0);
  });

  it("uses explicit card sizes and pushes a wider project's chat column right (T-173)", () => {
    const sizes = new Map([
      ["a", { w: 320, h: 80 }],
      // A stored height below the content height is lifted to the content (T-192).
      ["task:a1", { w: 360, h: 40 }],
    ]);
    const layout = layoutMap([mapProject("a", [mapTask({ id: "a1" })])], new Set(), sizes);
    const project = layout.nodes[0];
    const task = layout.nodes[1];
    expect(project).toMatchObject({ w: 320, h: 80 });
    expect(task).toMatchObject({ w: 360, h: 72 });
    expect(task?.x).toBe((project?.x ?? 0) + 320 + MAP_COLUMN_GAP);
    expect(layout.width).toBe((task?.x ?? 0) + 360 + MAP_PAD);
  });
});

describe("fitTransform", () => {
  it("zooms a small map in to at most 1.1, like the legacy fit (T-192)", () => {
    const view = fitTransform({ width: 200, height: 200 }, { w: 400, h: 400 });
    expect(view.scale).toBe(1.1);
  });

  it("centres a small map on both axes, nudged 10 px up (T-192)", () => {
    const view = fitTransform({ width: 200, height: 200 }, { w: 400, h: 400 });
    expect(view.x).toBeCloseTo((400 - 220) / 2, 6);
    expect(view.y).toBeCloseTo((400 - 220) / 2 - 10, 6);
  });

  it("keeps 100 px sideways and 120 px vertically free around a big map", () => {
    const view = fitTransform({ width: 1000, height: 500 }, { w: 800, h: 700 });
    // Width limits: (800 - 100) / 1000.
    expect(view.scale).toBeCloseTo(0.7, 6);
    expect(view.x).toBeCloseTo(50, 6);
  });

  it("zooms out but refuses to shrink below minScale", () => {
    const view = fitTransform({ width: 4000, height: 100 }, { w: 320, h: 400 }, { minScale: 0.5 });
    expect(view.scale).toBe(0.5);
    // The map is wider than the viewport at that scale, so it starts at the padding.
    expect(view.x).toBe(24);
  });

  it("includes a card dragged outside the layout, so fit never cuts it off (T-243)", () => {
    // Root dragged 365 px left of the laid-out map, like the audit's cut-off root (B5).
    const layout = {
      width: 1000,
      height: 400,
      nodes: [
        { x: -341, y: 200, w: 391, h: 115 },
        { x: 500, y: 24, w: 300, h: 80 },
      ],
    };
    expect(mapBounds(layout)).toEqual({ x: -365, y: 0, width: 1365, height: 400 });
    const view = fitTransform(layout, { w: 1920, h: 1000 });
    // The dragged card's left edge lands inside the viewport, centred like the rest.
    const left = view.x + -341 * view.scale;
    const right = view.x + 1000 * view.scale;
    expect(left).toBeGreaterThan(0);
    expect(right).toBeLessThan(1920);
    expect(left - MAP_PAD * view.scale).toBeCloseTo(1920 - (view.x + 1000 * view.scale), 6);
  });

  it("keeps the old box when no card leaves the layout", () => {
    const layout = { width: 400, height: 300, nodes: [{ x: 24, y: 24, w: 200, h: 80 }] };
    expect(mapBounds(layout)).toEqual({ x: 0, y: 0, width: 400, height: 300 });
    expect(fitTransform(layout, { w: 800, h: 800 })).toEqual(
      fitTransform({ width: 400, height: 300 }, { w: 800, h: 800 }),
    );
  });

  it("falls back to the padding when the viewport is not measured yet", () => {
    expect(fitTransform({ width: 300, height: 300 }, { w: 0, h: 0 })).toEqual({
      scale: 1,
      x: 24,
      y: 24,
    });
  });
});

describe("applyFilters — focus today (T-185)", () => {
  const pinnedProject = mapProject("pinned", [mapTask({ id: "a" }), mapTask({ id: "b" })], {
    pinned: true,
  });
  const plainProject = mapProject(
    "plain",
    [mapTask({ id: "c" }), mapTask({ id: "d", pinned: true })],
    { name: "plain" },
  );
  const idleProject = mapProject("idle", [mapTask({ id: "e" })], { name: "idle" });

  it("keeps a starred branch whole", () => {
    const [project] = applyFilters([pinnedProject], {
      attentionOnly: false,
      pinnedOnly: true,
      showDone: false,
    });
    expect(project?.tasks.map((task) => task.id)).toEqual(["a", "b"]);
  });

  it("keeps only starred chats of an unstarred branch", () => {
    const projects = applyFilters([plainProject], {
      attentionOnly: false,
      pinnedOnly: true,
      showDone: false,
    });
    expect(projects[0]?.tasks.map((task) => task.id)).toEqual(["d"]);
  });

  it("drops a branch with nothing starred", () => {
    const projects = applyFilters([idleProject], {
      attentionOnly: false,
      pinnedOnly: true,
      showDone: false,
    });
    expect(projects).toEqual([]);
  });

  it("still applies the other filters inside the focus view", () => {
    const project = mapProject(
      "mixed",
      [mapTask({ id: "x", pinned: true, status: "attention" }), mapTask({ id: "y", pinned: true })],
      { pinned: false, name: "mixed" },
    );
    const projects = applyFilters([project], {
      attentionOnly: true,
      pinnedOnly: true,
      showDone: false,
    });
    expect(projects[0]?.tasks.map((task) => task.id)).toEqual(["x"]);
  });
});

describe("layoutMap — entered project view (T-185)", () => {
  it("lays out the entered project like any top-level card", () => {
    const layout = layoutMap(
      [mapProject("a", [mapTask({ id: "t1" }), mapTask({ id: "t2" })])],
      new Set(),
    );
    const project = layout.nodes.find((node) => node.kind === "project");
    expect(project?.x).toBe(MAP_PAD);
    const chats = layout.nodes.filter((node) => node.kind === "task");
    expect(chats).toHaveLength(2);
    expect(chats[0]?.x).toBe(MAP_PAD + MAP_PROJECT_CARD.w + MAP_COLUMN_GAP);
  });
});
