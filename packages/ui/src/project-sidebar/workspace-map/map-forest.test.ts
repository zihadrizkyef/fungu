import { describe, expect, it } from "vitest";
import { MAP_COLUMN_GAP, MAP_PAD, MAP_TASK_GAP, type MapProject, type MapTask } from "./model.js";
import { buildMapForest, layoutMap, type MapBranch } from "./map-forest.js";
import { claimChat, createGroup, EMPTY_GROUP_STATE, moveProjectToGroup } from "./group-store.js";

function mapTask(overrides: Partial<MapTask> = {}): MapTask {
  return {
    id: "t",
    title: "Task",
    status: "idle",
    projectKey: "a",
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

describe("buildMapForest + nested layout (T-174)", () => {
  const groupState = (build: (state: typeof EMPTY_GROUP_STATE) => typeof EMPTY_GROUP_STATE) =>
    build(EMPTY_GROUP_STATE);

  it("puts top-level groups before the projects at the root", () => {
    const state = groupState((current) =>
      createGroup(current, { id: "g1", name: "Kerjaan", parent: { kind: "root" } }),
    );
    const projects = [mapProject("a", []), mapProject("b", [])];
    const forest = buildMapForest(projects, projects, state);
    expect(forest.roots.map(branchKeyOf)).toEqual(["group:g1", "a", "b"]);
    const group = forest.roots[0]!;
    expect(group.card.kind).toBe("group");
    expect(group.card.kind === "group" && group.card.group.name).toBe("Kerjaan");
  });

  it("nests a project inside a group and keeps its chats on the project branch", () => {
    let state = groupState((current) =>
      createGroup(current, { id: "g1", name: "Kerjaan", parent: { kind: "root" } }),
    );
    state = moveProjectToGroup(state, "a", "g1");
    const projects = [mapProject("a", [mapTask({ id: "a1" })]), mapProject("b", [])];
    const forest = buildMapForest(projects, projects, state);
    const group = forest.roots[0]!;
    expect(group.children).toHaveLength(1);
    expect(group.children[0]?.card.kind).toBe("project");
    expect(group.children[0]?.card.kind === "project" && group.children[0]?.card.project.key).toBe(
      "a",
    );
    // The ungrouped project stays at the top level.
    expect(forest.roots[1]?.card.kind).toBe("project");
  });

  it("moves claimed chats of a project into a scoped group, and only while the scope matches", () => {
    let state = groupState((current) =>
      createGroup(current, {
        id: "g1",
        name: "Rapat",
        parent: { kind: "project", projectKey: "a" },
      }),
    );
    state = claimChat(state, "a1", "g1");
    const projects = [
      mapProject("a", [
        mapTask({ id: "a1", projectKey: "a" }),
        mapTask({ id: "a2", projectKey: "a" }),
      ]),
    ];
    const forest = buildMapForest(projects, projects, state);
    const projectBranch = forest.roots[0]!;
    // The claimed chat left the project column…
    expect(projectBranch.chats.map((task) => task.id)).toEqual(["a2"]);
    // …and shows up inside the group nested under the project.
    const group = projectBranch.children[0]!;
    expect(group.card.kind).toBe("group");
    expect(group.card.kind === "group" && group.card.group.chats.map((task) => task.id)).toEqual([
      "a1",
    ]);

    // A claim from another project's group is ignored (stale link).
    const foreign = buildMapForest(projects, projects, moveClaim(state, "a1", "other"));
    expect(foreign.roots[0]?.chats.map((task) => task.id)).toEqual(["a1", "a2"]);
  });

  it("lays a nested group out one column to the right of its project", () => {
    let state = groupState((current) =>
      createGroup(current, {
        id: "g1",
        name: "Rapat",
        parent: { kind: "project", projectKey: "a" },
      }),
    );
    state = claimChat(state, "a1", "g1");
    const projects = [mapProject("a", [mapTask({ id: "a1", projectKey: "a" })])];
    const forest = buildMapForest(projects, projects, state);
    const expanded = new Set(["a", "group:g1"]);
    const layout = layoutMap(forest.roots, expanded);
    const projectNode = layout.nodes.find((node) => node.key === "a");
    const groupNode = layout.nodes.find((node) => node.key === "group:g1");
    const chatNode = layout.nodes.find((node) => node.key === "task:a1");
    expect(groupNode?.kind).toBe("group");
    expect(groupNode?.x).toBe((projectNode?.x ?? 0) + (projectNode?.w ?? 0) + MAP_COLUMN_GAP);
    // The claimed chat hangs under the group, one column further right.
    expect(chatNode?.x).toBe((groupNode?.x ?? 0) + (groupNode?.w ?? 0) + MAP_COLUMN_GAP);
    expect(layout.edges).toContainEqual({ from: "a", to: "group:g1", removable: true });
    expect(layout.edges).toContainEqual({ from: "group:g1", to: "task:a1", removable: true });
  });

  it("spaces nested sibling branches like leaves, 18 px (legacy JARAK_Y, T-257)", () => {
    let state = groupState((current) =>
      createGroup(current, {
        id: "g1",
        name: "Satu",
        parent: { kind: "project", projectKey: "a" },
      }),
    );
    state = createGroup(state, {
      id: "g2",
      name: "Dua",
      parent: { kind: "project", projectKey: "a" },
    });
    const projects = [mapProject("a", [])];
    const forest = buildMapForest(projects, projects, state);
    const layout = layoutMap(forest.roots, new Set(["a"]));
    const first = layout.nodes.find((node) => node.key === "group:g1");
    const second = layout.nodes.find((node) => node.key === "group:g2");
    expect(second?.y).toBe((first?.y ?? 0) + (first?.h ?? 0) + MAP_TASK_GAP);
    expect(layout.nodes.find((node) => node.key === "a")?.parent).toBe(null);
  });

  it("lets a group without a folder inherit its project's root (legacy warisan, T-257)", () => {
    let state = groupState((current) =>
      createGroup(current, {
        id: "g1",
        name: "Satu",
        parent: { kind: "project", projectKey: "a" },
      }),
    );
    state = createGroup(state, { id: "g2", name: "Dua", parent: { kind: "group", id: "g1" } });
    const projects = [mapProject("a", [], { primaryPath: "C:/kerja/app" })];
    const forest = buildMapForest(projects, projects, state);
    const outer = forest.byKey.get("group:g1");
    const inner = forest.byKey.get("group:g2");
    expect(outer?.card.kind === "group" && outer.card.group.inheritedFolder).toBe("C:/kerja/app");
    expect(inner?.card.kind === "group" && inner.card.group.inheritedFolder).toBe("C:/kerja/app");
  });

  it("counts the subtree on the group card, including nested projects", () => {
    let state = groupState((current) =>
      createGroup(current, { id: "g1", name: "Kerjaan", parent: { kind: "root" } }),
    );
    state = moveProjectToGroup(state, "a", "g1");
    const tasks = [mapTask({ id: "a1" }), mapTask({ id: "a2", status: "done" })];
    const projects = [mapProject("a", tasks, { totalChats: 2, doneCount: 1 })];
    const forest = buildMapForest(projects, projects, state);
    const group = forest.roots[0]!;
    expect(group.card.kind === "group" && group.card.group.totalChats).toBe(2);
    expect(group.card.kind === "group" && group.card.group.doneCount).toBe(1);
    // The subtree chats drive the folded preview.
    expect(group.card.kind === "group" && group.card.group.subtreeChats).toHaveLength(2);
  });

  it("keeps the entered group as the only root branch of its view", () => {
    let state = groupState((current) =>
      createGroup(current, { id: "g1", name: "Kerjaan", parent: { kind: "root" } }),
    );
    state = moveProjectToGroup(state, "a", "g1");
    const projects = [mapProject("a", [mapTask({ id: "a1" })])];
    const forest = buildMapForest(projects, projects, state);
    const viewBranch = forest.byKey.get("group:g1");
    expect(viewBranch).toBeTruthy();
    const layout = layoutMap([viewBranch!], new Set(["group:g1"]));
    expect(layout.nodes.some((node) => node.kind === "root")).toBe(false);
    const groupNode = layout.nodes.find((node) => node.key === "group:g1");
    expect(groupNode?.x).toBe(MAP_PAD);
  });
});

/** Key of a branch's card, for the order assertions above. */
function branchKeyOf(branch: MapBranch): string {
  return branch.card.kind === "project" ? branch.card.project.key : branch.card.group.key;
}

describe("layoutMap tidy shapes (T-262)", () => {
  const threeProjects = () => [
    mapProject("a", [mapTask({ id: "a1" }), mapTask({ id: "a2" })]),
    mapProject("b", []),
    mapProject("c", []),
  ];

  it("keeps the top-level order from childOrder instead of the forest order", () => {
    const projects = threeProjects();
    const forest = buildMapForest(projects, projects, EMPTY_GROUP_STATE);
    const layout = layoutMap(forest.roots, new Set(), undefined, {
      childOrder: new Map([["", ["c", "a", "b"]]]),
    });
    const yOf = (key: string) => layout.nodes.find((node) => node.key === key)?.y ?? -1;
    expect(yOf("c")).toBeLessThan(yOf("a"));
    expect(yOf("a")).toBeLessThan(yOf("b"));
  });

  it("keeps the chat order from childOrder", () => {
    const projects = threeProjects();
    const forest = buildMapForest(projects, projects, EMPTY_GROUP_STATE);
    const layout = layoutMap(forest.roots, new Set(["a"]), undefined, {
      childOrder: new Map([["a", ["task:a2", "task:a1"]]]),
    });
    const node = (key: string) => layout.nodes.find((item) => item.key === key);
    expect(node("task:a2")?.y).toBeLessThan(node("task:a1")?.y ?? 0);
  });

  it("draws children under the card in the bagan direction", () => {
    const projects = threeProjects();
    const forest = buildMapForest(projects, projects, EMPTY_GROUP_STATE);
    const layout = layoutMap(forest.roots, new Set(["a"]), undefined, {
      direction: "down",
      childOrder: new Map([
        ["", ["c", "a", "b"]],
        ["a", ["task:a2", "task:a1"]],
      ]),
    });
    const node = (key: string) => layout.nodes.find((item) => item.key === key);
    const project = node("a");
    const first = node("task:a2");
    const second = node("task:a1");
    expect(first?.y).toBe((project?.y ?? 0) + (project?.h ?? 0) + MAP_COLUMN_GAP);
    expect(first?.x).toBeLessThan(second?.x ?? 0);
    expect(project?.foldSide).toBe("bottom");
    expect(layout.edges).toContainEqual({
      from: "a",
      to: "task:a2",
      removable: false,
      side: "v",
    });
    // The root row follows the same stored order: c left of a, a left of b.
    expect(node("c")?.x).toBeLessThan(project?.x ?? 0);
    expect(project?.x).toBeLessThan(node("b")?.x ?? 0);
  });

  it("starts the child column under the card in the akar pohon anchor", () => {
    const projects = threeProjects();
    const forest = buildMapForest(projects, projects, EMPTY_GROUP_STATE);
    const layout = layoutMap(forest.roots, new Set(["a"]), undefined, {
      childAnchor: "after",
    });
    const node = (key: string) => layout.nodes.find((item) => item.key === key);
    const project = node("a");
    const chat = node("task:a1");
    // The card sits on the very top of its subtree…
    expect(project?.y).toBe(MAP_PAD);
    // …and the first chat starts under its bottom edge, one column right.
    expect(chat?.y).toBe((project?.y ?? 0) + (project?.h ?? 0) + MAP_TASK_GAP);
    expect(chat?.x).toBe((project?.x ?? 0) + (project?.w ?? 0) + MAP_COLUMN_GAP);
  });
});

/** Re-point a chat claim at another group id (used for the stale-claim case). */
function moveClaim(
  state: ReturnType<typeof createGroup>,
  taskId: string,
  groupId: string,
): typeof state {
  const chatGroup = { ...state.chatGroup, [taskId]: groupId };
  return { ...state, chatGroup };
}
