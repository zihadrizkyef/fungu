import { describe, expect, it } from "vitest";
import type { ProjectTask, ProjectTree } from "@/project-sidebar/contract.js";
import { attachTaskListRowActivity } from "@/v4/taskListRowActivity.js";
import {
  MAP_TASK_INDENT,
  MAP_UNASSIGNED_KEY,
  applyFilters,
  countStatuses,
  fitTransform,
  layoutMap,
  mapProjectsFromTree,
  sortTasks,
  taskStatusOf,
  wirePath,
  type MapProject,
  type MapTask,
} from "@/project-sidebar/peta/model.js";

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
    tasks,
    ...overrides,
  };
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

  it("hides finished tasks but keeps the branch placeholder", () => {
    const filtered = applyFilters(projects, { attentionOnly: false, hideDone: true });
    expect(filtered.map((item) => item.key)).toEqual(["a", "b", "c"]);
    expect(filtered.find((item) => item.key === "a")?.tasks.map((item) => item.id)).toEqual(["a1"]);
    expect(filtered.find((item) => item.key === "c")?.tasks).toEqual([]);
  });

  it("drops branches without attention when only attention is asked", () => {
    const filtered = applyFilters(projects, { attentionOnly: true, hideDone: false });
    expect(filtered.map((item) => item.key)).toEqual(["a"]);
  });
});

describe("layoutMap", () => {
  it("stacks projects downwards and indents their tasks", () => {
    const layout = layoutMap(
      [mapProject("a", [mapTask({ id: "a1" }), mapTask({ id: "a2" })]), mapProject("b", [])],
      new Set(),
    );
    const [headA, taskA1, taskA2, headB] = layout.nodes;
    expect(layout.nodes.map((node) => node.key)).toEqual(["a", "task:a1", "task:a2", "b"]);
    expect(headA?.parent).toBe(null);
    expect(taskA1?.parent).toBe("a");
    expect(taskA1?.x).toBe((headA?.x ?? 0) + MAP_TASK_INDENT);
    expect(taskA1?.y).toBeGreaterThan((headA?.y ?? 0) + (headA?.h ?? 0) - 1);
    expect(taskA2?.y).toBeGreaterThan(taskA1?.y ?? 0);
    expect(headB?.y).toBeGreaterThan(taskA2?.y ?? 0);
    expect(layout.edges).toEqual([
      { from: "a", to: "task:a1" },
      { from: "a", to: "task:a2" },
    ]);
  });

  it("hides the tasks of a collapsed project", () => {
    const layout = layoutMap([mapProject("a", [mapTask({ id: "a1" })])], new Set(["a"]));
    expect(layout.nodes.map((node) => node.kind)).toEqual(["project"]);
    expect(layout.edges).toEqual([]);
  });

  it("reports counts on the project row", () => {
    const layout = layoutMap(
      [mapProject("a", [mapTask({ status: "attention" }), mapTask({ status: "running" })])],
      new Set(),
    );
    expect(layout.nodes[0]?.counts).toEqual({ attention: 1, running: 1 });
  });

  it("returns an empty layout for an empty map", () => {
    const layout = layoutMap([], new Set());
    expect(layout.nodes).toEqual([]);
    expect(layout.height).toBeGreaterThan(0);
  });
});

describe("wirePath", () => {
  it("draws a straight line when parent and child share the indentation", () => {
    const path = wirePath({ x: 0, y: 0, w: 200, h: 40 }, { x: MAP_TASK_INDENT, y: 60 });
    expect(path.startsWith("M")).toBe(true);
  });

  it("draws one rounded elbow across the indent", () => {
    // Child indented by 10 more than the wire start (14 -> 24), so a corner is needed.
    const path = wirePath({ x: 0, y: 0, w: 200, h: 40 }, { x: 10, y: 60 });
    // start -> corner start -> horizontal -> child y: three straight pieces and one curve.
    expect(path).toBe("M14,40 L14,55 Q14,60 19,60 L24,60");
  });

  it("never draws upwards", () => {
    const path = wirePath({ x: 0, y: 100, w: 200, h: 40 }, { x: 20, y: 0 });
    expect(path).not.toContain("Q");
  });
});

describe("fitTransform", () => {
  it("keeps scale 1 when the map already fits", () => {
    const view = fitTransform({ width: 200, height: 200 }, { w: 400, h: 400 });
    expect(view.scale).toBe(1);
  });

  it("centres a small map horizontally and pads the top", () => {
    const view = fitTransform({ width: 200, height: 200 }, { w: 400, h: 400 }, { padding: 10 });
    expect(view.x).toBe(100);
    expect(view.y).toBe(10);
  });

  it("zooms out but refuses to shrink below minScale", () => {
    const view = fitTransform({ width: 4000, height: 100 }, { w: 320, h: 400 }, { minScale: 0.5 });
    expect(view.scale).toBe(0.5);
    // The map is wider than the viewport at that scale, so it starts at the padding.
    expect(view.x).toBe(10);
  });

  it("falls back to the padding when the viewport is not measured yet", () => {
    expect(fitTransform({ width: 300, height: 300 }, { w: 0, h: 0 })).toEqual({
      scale: 1,
      x: 10,
      y: 10,
    });
  });
});
