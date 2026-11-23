import { describe, expect, it } from "vitest";
import { MAP_COLUMN_GAP, MAP_PAD, MAP_TASK_GAP, type MapProject, type MapTask } from "./model.js";
import { buildMapForest, layoutMap, type MapBranch } from "./map-forest.js";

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

describe("buildMapForest from parentId (K-97, T-267)", () => {
  it("puts parentless nodes at the top level", () => {
    const projects = [mapProject("a", []), mapProject("b", [])];
    const forest = buildMapForest(projects);
    expect(forest.roots.map(branchKeyOf)).toEqual(["a", "b"]);
    expect(forest.parentByKey.get("a")).toBe(null);
    expect(forest.parentByKey.get("b")).toBe(null);
  });

  it("nests a node under the node its parentId names, keeping its chats on the branch", () => {
    const child = mapProject("api", [mapTask({ id: "a1", projectKey: "api" })], {
      id: "api",
      parentId: "bara",
    });
    const parent = mapProject("bara", [mapTask({ id: "b1", projectKey: "bara" })]);
    const forest = buildMapForest([parent, child]);
    expect(forest.roots.map(branchKeyOf)).toEqual(["bara"]);
    const branch = forest.roots[0]!;
    expect(branch.children).toHaveLength(1);
    expect(branchKeyOf(branch.children[0]!)).toBe("api");
    // Chats hang directly under the node that owns them.
    expect(branch.chats.map((task) => task.id)).toEqual(["b1"]);
    expect(branch.children[0]!.chats.map((task) => task.id)).toEqual(["a1"]);
    expect(forest.parentByKey.get("api")).toBe("bara");
  });

  it("orders siblings by position (K-97 model 8)", () => {
    const first = mapProject("first", [], { id: "first", parentId: "p", position: 1 });
    const second = mapProject("second", [], { id: "second", parentId: "p", position: 0 });
    const parent = mapProject("p", []);
    const forest = buildMapForest([parent, first, second]);
    const children = forest.byKey.get("p")!.children;
    expect(children.map((branch) => branchKeyOf(branch))).toEqual(["second", "first"]);
  });

  it("promotes a node whose parent is missing to the top level", () => {
    const orphan = mapProject("api", [], { id: "api", parentId: "gone" });
    const forest = buildMapForest([orphan]);
    expect(forest.roots.map(branchKeyOf)).toEqual(["api"]);
    expect(forest.parentByKey.get("api")).toBe(null);
  });

  it("attaches a node to the nearest visible ancestor when a filter hides the parent", () => {
    const root = mapProject("root", []);
    const middle = mapProject("middle", [], { id: "middle", parentId: "root" });
    const leaf = mapProject("leaf", [], { id: "leaf", parentId: "middle" });
    // The filtered list hides "middle": the leaf climbs to the root.
    const forest = buildMapForest([root, leaf], [root, middle, leaf]);
    expect(forest.parentByKey.get("leaf")).toBe("root");
    expect(forest.roots.map(branchKeyOf)).toEqual(["root"]);
    // The full list keeps the direct chain.
    const full = buildMapForest([root, middle, leaf]);
    expect(full.parentByKey.get("leaf")).toBe("middle");
  });

  it("survives a corrupted cyclic parent chain", () => {
    const a = mapProject("a", [], { id: "a", parentId: "b" });
    const b = mapProject("b", [], { id: "b", parentId: "a" });
    const forest = buildMapForest([a, b]);
    expect(forest.roots.map(branchKeyOf).sort()).toEqual(["a", "b"]);
  });
});

describe("layoutMap over the project tree", () => {
  it("lays a nested node one column to the right of its parent", () => {
    const child = mapProject("api", [mapTask({ id: "a1", projectKey: "api" })], {
      id: "api",
      parentId: "bara",
    });
    const parent = mapProject("bara", []);
    const forest = buildMapForest([parent, child]);
    const expanded = new Set(["bara", "api"]);
    const layout = layoutMap(forest.roots, expanded);
    const parentNode = layout.nodes.find((node) => node.key === "bara");
    const childNode = layout.nodes.find((node) => node.key === "api");
    const chatNode = layout.nodes.find((node) => node.key === "task:a1");
    expect(childNode?.kind).toBe("project");
    expect(childNode?.x).toBe((parentNode?.x ?? 0) + (parentNode?.w ?? 0) + MAP_COLUMN_GAP);
    // The child's chat hangs one column further right.
    expect(chatNode?.x).toBe((childNode?.x ?? 0) + (childNode?.w ?? 0) + MAP_COLUMN_GAP);
    // Node → node is the upstream fact and can be pulled off (T-270); node → chat
    // stays fixed because a chat has no "no project" state upstream (K-97 model 9).
    expect(layout.edges).toContainEqual({ from: "bara", to: "api", removable: true });
    expect(layout.edges).toContainEqual({ from: "api", to: "task:a1", removable: false });
  });

  it("spaces sibling nodes like leaves, 18 px (legacy JARAK_Y, T-257)", () => {
    const first = mapProject("satu", [], { id: "satu", parentId: "p", position: 0 });
    const second = mapProject("dua", [], { id: "dua", parentId: "p", position: 1 });
    const parent = mapProject("p", []);
    const forest = buildMapForest([parent, first, second]);
    const layout = layoutMap(forest.roots, new Set(["p"]));
    const firstNode = layout.nodes.find((node) => node.key === "satu");
    const secondNode = layout.nodes.find((node) => node.key === "dua");
    expect(secondNode?.y).toBe((firstNode?.y ?? 0) + (firstNode?.h ?? 0) + MAP_TASK_GAP);
    expect(layout.nodes.find((node) => node.key === "p")?.parent).toBe(null);
  });

  it("keeps the entered node as the only root branch of its view", () => {
    const child = mapProject("api", [mapTask({ id: "a1" })], { id: "api", parentId: "bara" });
    const parent = mapProject("bara", []);
    const forest = buildMapForest([parent, child]);
    const viewBranch = forest.byKey.get("bara");
    expect(viewBranch).toBeTruthy();
    const layout = layoutMap([viewBranch!], new Set(["bara"]));
    expect(layout.nodes.some((node) => node.kind === "root")).toBe(false);
    const node = layout.nodes.find((item) => item.key === "bara");
    expect(node?.x).toBe(MAP_PAD);
  });

  it("counts child branches on the fold pill and keeps chats inside the cap", () => {
    const child = mapProject("api", [], { id: "api", parentId: "bara" });
    const chats = Array.from({ length: 9 }, (_, index) =>
      mapTask({ id: `t${index}`, projectKey: "bara" }),
    );
    const parent = mapProject("bara", chats);
    const forest = buildMapForest([parent, child]);
    const layout = layoutMap(forest.roots, new Set(["bara"]));
    const node = layout.nodes.find((item) => item.key === "bara");
    expect(node?.childCount).toBe(1);
    // The pill counts every card directly inside (child node + chats, T-244).
    expect(node?.innerCount).toBe(10);
    expect(layout.nodes.filter((item) => item.kind === "task")).toHaveLength(8);
    expect(layout.nodes.find((item) => item.kind === "more")?.more).toBe(1);
  });
});

/** Key of a branch's card, for the order assertions above. */
function branchKeyOf(branch: MapBranch): string {
  return branch.card.project.key;
}
