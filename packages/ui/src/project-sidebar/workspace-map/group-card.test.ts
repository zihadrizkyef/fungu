import { describe, expect, it } from "vitest";
import {
  applyFilters,
  doneChipShown,
  type MapPreviewNode,
  type MapProject,
  type MapTask,
} from "./model.js";
import { branchPreviewTree, buildMapForest, layoutMap, starredBranches } from "./map-forest.js";
import {
  EMPTY_GROUP_STATE,
  claimChat,
  createGroup,
  moveProjectToGroup,
  parseGroupState,
  serializeGroupState,
  setGroupPinned,
} from "./group-store.js";
import { previewTreeLayout, PREVIEW_MAX_HEIGHT, PREVIEW_MAX_WIDTH } from "./preview.js";
import { mapMenuEntries, selectionCanFold } from "./node-actions.js";
import { doubleClickIntent } from "./map-interactions.js";

/** T-244: group cards and folding (PETA.md §12 R6–R8, B7–B10). */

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

const NO_FILTERS = { attentionOnly: false, showDone: false, pinnedOnly: false };

/** Project `a` with a scoped group `g` (subgroup `s` inside) holding claimed chats. */
function nestedState() {
  let state = createGroup(EMPTY_GROUP_STATE, {
    id: "g",
    name: "Printer",
    parent: { kind: "project", projectKey: "a" },
  });
  state = createGroup(state, { id: "s", name: "Driver", parent: { kind: "group", id: "g" } });
  state = claimChat(state, "c1", "g");
  state = claimChat(state, "c2", "s");
  return state;
}

describe("group done count (R6)", () => {
  it("counts claimed finished chats the filter hides", () => {
    const all = [mapProject("a", [mapTask({ id: "c1", status: "done" }), mapTask({ id: "c2" })])];
    const visible = applyFilters(all, NO_FILTERS);
    const forest = buildMapForest(visible, all, nestedState());
    const branch = forest.byKey.get("group:g")!;
    expect(branch.card.kind === "group" && branch.card.group.doneCount).toBe(1);
    expect(branch.card.kind === "group" && branch.card.group.totalChats).toBe(2);
    // The finished chat itself is not drawn.
    expect(branch.chats).toEqual([]);
  });
});

describe("doneChipShown (R6)", () => {
  it("shows the chip only while finished chats are hidden and the card is open", () => {
    expect(doneChipShown(3, { showDone: false, folded: false })).toBe(true);
    expect(doneChipShown(3, { showDone: true, folded: false })).toBe(false);
    expect(doneChipShown(3, { showDone: false, folded: true })).toBe(false);
    expect(doneChipShown(0, { showDone: false, folded: false })).toBe(false);
  });
});

describe("previewTreeLayout (B10)", () => {
  const tree: MapPreviewNode = {
    key: "group:g",
    status: null,
    children: [
      { key: "group:s", status: null, children: [{ key: "c2", status: "running", children: [] }] },
      { key: "c1", status: "failed", children: [] },
    ],
  };

  it("draws nothing for a branch without content", () => {
    expect(previewTreeLayout({ key: "x", status: null, children: [] }).bars).toEqual([]);
  });

  it("draws subgroups as their own column with their chats to the right", () => {
    const layout = previewTreeLayout(tree);
    expect(layout.bars.map((bar) => bar.key)).toEqual(["group:g", "group:s", "c2", "c1"]);
    const byKey = new Map(layout.bars.map((bar) => [bar.key, bar]));
    expect(byKey.get("c2")!.x).toBeGreaterThan(byKey.get("group:s")!.x);
    expect(byKey.get("group:s")!.x).toBe(byKey.get("c1")!.x);
    expect(layout.wires.map((wire) => wire.key)).toContain("group:s>c2");
    expect(layout.wires).toHaveLength(3);
  });

  it("centres every parent on its children and fits the 212×70 box", () => {
    const layout = previewTreeLayout(tree);
    const byKey = new Map(layout.bars.map((bar) => [bar.key, bar]));
    const sub = byKey.get("group:s")!;
    const chat = byKey.get("c2")!;
    expect(sub.y + sub.h / 2).toBeCloseTo(chat.y + chat.h / 2);
    expect(layout.width).toBeLessThanOrEqual(PREVIEW_MAX_WIDTH + 0.001);
    expect(layout.height).toBeLessThanOrEqual(PREVIEW_MAX_HEIGHT + 0.001);
  });
});

describe("branchPreviewTree (R8, B10)", () => {
  it("keeps subgroups nested and counts every chat of the branch", () => {
    const projects = [
      mapProject("a", [mapTask({ id: "c1" }), mapTask({ id: "c2" }), mapTask({ id: "c3" })]),
    ];
    const forest = buildMapForest(projects, projects, nestedState());
    const preview = branchPreviewTree(forest.byKey.get("group:g")!);
    expect(preview.tree.children.map((node) => node.key)).toEqual(["group:s", "c1"]);
    expect(preview.tree.children[0]!.children.map((node) => node.key)).toEqual(["c2"]);
    expect([...preview.chatIds].sort()).toEqual(["c1", "c2"]);
  });

  it("collapses chats past the limit into one +N bar", () => {
    const tasks = Array.from({ length: 9 }, (_, index) => mapTask({ id: `t${index}` }));
    const projects = [mapProject("a", tasks)];
    const forest = buildMapForest(projects, projects, EMPTY_GROUP_STATE);
    const preview = branchPreviewTree(forest.byKey.get("a")!);
    expect(preview.tree.children).toHaveLength(7);
    expect(preview.tree.children[6]!.key).toBe("more:a");
    expect(preview.chatIds).toHaveLength(9);
  });
});

describe("folded card with only finished chats (R8)", () => {
  const done = [mapTask({ id: "d1", status: "done" }), mapTask({ id: "d2", status: "done" })];
  const projects = [mapProject("a", done)];
  // Top-level cards never fold (legacy root, T-257): nest the project in a group.
  const wrapped = moveProjectToGroup(
    createGroup(EMPTY_GROUP_STATE, { id: "w", name: "Wadah", parent: { kind: "root" } }),
    "a",
    "w",
  );

  it("still folds and draws the finished chats, so bars match the caption", () => {
    const forest = buildMapForest(applyFilters(projects, NO_FILTERS), projects, wrapped);
    const withDone = buildMapForest(
      applyFilters(projects, { ...NO_FILTERS, showDone: true }),
      projects,
      wrapped,
    );
    const layout = layoutMap(forest.roots, new Set(["group:w"]), undefined, {
      previewBranches: withDone.byKey,
    });
    const card = layout.nodes.find((node) => node.key === "a")!;
    expect(card.folded).toBe(true);
    expect(card.preview?.chatIds).toEqual(["d1", "d2"]);
    expect(card.preview?.tree.children.map((node) => node.status)).toEqual(["done", "done"]);
  });

  it("stays unfolded without the preview forest (nothing to draw)", () => {
    const forest = buildMapForest(applyFilters(projects, NO_FILTERS), projects, EMPTY_GROUP_STATE);
    const card = layoutMap(forest.roots, new Set()).nodes.find((node) => node.key === "a")!;
    expect(card.folded).toBe(false);
    expect(card.preview).toBeUndefined();
  });
});

describe("starred groups (B8)", () => {
  it("round-trips the star through the store and drops it when unstarred", () => {
    const starred = setGroupPinned(nestedState(), "g", true);
    expect(parseGroupState(serializeGroupState(starred)).groups[0]?.pinned).toBe(true);
    const cleared = setGroupPinned(starred, "g", false);
    expect("pinned" in cleared.groups[0]!).toBe(false);
    expect(setGroupPinned(starred, "missing", true)).toBe(starred);
  });

  it("keeps the chats of a starred group in Fokus hari ini", () => {
    const projects = [
      mapProject("a", [mapTask({ id: "c1" }), mapTask({ id: "c2" }), mapTask({ id: "c3" })]),
    ];
    const state = setGroupPinned(nestedState(), "g", true);
    const starred = starredBranches(buildMapForest(projects, projects, state).roots);
    expect([...starred.taskIds].sort()).toEqual(["c1", "c2"]);
    const visible = applyFilters(projects, { ...NO_FILTERS, pinnedOnly: true }, starred);
    expect(visible[0]?.tasks.map((task) => task.id).sort()).toEqual(["c1", "c2"]);
    // Without a star the unpinned project leaves the focus view.
    expect(applyFilters(projects, { ...NO_FILTERS, pinnedOnly: true })).toEqual([]);
  });

  it("offers star and archive in the group menu", () => {
    const ids = mapMenuEntries("group", { groupScoped: true }).map((entry) => entry.id);
    expect(ids).toContain("pin");
    expect(ids.indexOf("archive")).toBe(ids.indexOf("delete") - 1);
  });
});

describe("group interactions (R7, B7)", () => {
  it("folds a selection of groups", () => {
    expect(selectionCanFold(["group", "group"])).toBe(true);
    expect(selectionCanFold(["project"])).toBe(true);
    expect(selectionCanFold(["task"])).toBe(false);
  });

  it("creates a chat on double click of a scoped group, folds a map-level one", () => {
    expect(doubleClickIntent("group", true, { groupScoped: true })).toBe("create-chat");
    expect(doubleClickIntent("group", true, { groupScoped: false })).toBe("toggle-fold");
    expect(doubleClickIntent("group", false, { groupScoped: true })).toBe("toggle-fold");
  });
});
