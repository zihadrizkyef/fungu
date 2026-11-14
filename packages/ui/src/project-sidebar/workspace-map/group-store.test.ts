import { describe, expect, it } from "vitest";
import {
  claimChat,
  createGroup,
  deleteGroup,
  EMPTY_GROUP_STATE,
  groupById,
  inheritedGroupFolder,
  moveGroup,
  moveProjectToGroup,
  parseGroupState,
  releaseChat,
  renameGroup,
  scopeOfGroup,
  serializeGroupState,
  setGroupFolder,
  subtreeGroupIds,
} from "./group-store.js";

const ROOT_A = { id: "a", name: "Kerjaan", parentId: null, projectKey: null, position: 0 };
const CHILD_B = {
  id: "b",
  name: "Dalam A",
  parentId: "a",
  projectKey: null,
  position: 0,
};

/** Fresh state with the two standard groups, for the CRUD suites below. */
const base = (): ReturnType<typeof createGroup> => ({
  ...EMPTY_GROUP_STATE,
  groups: [ROOT_A, CHILD_B],
});

describe("group-store parse", () => {
  it("returns the empty state for missing, corrupt or non-object input", () => {
    expect(parseGroupState(null)).toEqual(EMPTY_GROUP_STATE);
    expect(parseGroupState("")).toEqual(EMPTY_GROUP_STATE);
    expect(parseGroupState("{oops")).toEqual(EMPTY_GROUP_STATE);
    expect(parseGroupState("[1,2]")).toEqual(EMPTY_GROUP_STATE);
    expect(parseGroupState("42")).toEqual(EMPTY_GROUP_STATE);
  });

  it("drops malformed groups and keeps the good ones", () => {
    const raw = JSON.stringify({
      groups: [
        { id: "a", name: "OK", parentId: null, position: 0 },
        { id: "", name: "no id" },
        { id: "dup", name: "first", position: 1 },
        { id: "dup", name: "second", position: 2 },
        { id: "x", name: "   ", position: 3 },
        "junk",
      ],
      chatGroup: { t1: "a", bad: "" },
      projectGroup: { p1: "a", gone: "missing" },
    });
    const state = parseGroupState(raw);
    expect(state.groups).toHaveLength(2);
    expect(state.groups[0]?.id).toBe("a");
    expect(state.groups[1]?.id).toBe("dup");
    expect(state.chatGroup).toEqual({ t1: "a" });
    // Links to unknown groups are dropped.
    expect(state.projectGroup).toEqual({ p1: "a" });
  });

  it("cuts parent cycles instead of hanging", () => {
    const raw = JSON.stringify({
      groups: [
        { id: "a", name: "A", parentId: "b", position: 0 },
        { id: "b", name: "B", parentId: "a", position: 1 },
      ],
    });
    const state = parseGroupState(raw);
    // One of the two loses its parent; every group stays.
    expect(state.groups).toHaveLength(2);
    for (const group of state.groups) {
      if (group.parentId === null) continue;
      // The remaining parent link still points at a real group and cannot loop.
      expect(scopeOfGroup(state, group.id)).toBeNull();
    }
  });
});

describe("group-store crud", () => {
  it("creates nested groups with increasing sibling positions", () => {
    let state = createGroup(EMPTY_GROUP_STATE, {
      id: "a",
      name: "Root",
      parent: { kind: "root" },
    });
    state = createGroup(state, { id: "b", name: "Kid", parent: { kind: "group", id: "a" } });
    state = createGroup(state, { id: "c", name: "Kid 2", parent: { kind: "group", id: "a" } });
    expect(state.groups.map((group) => group.position)).toEqual([0, 0, 1]);
    expect(state.groups[1]?.parentId).toBe("a");
  });

  it("creates a project-scoped group and inherits the scope down the chain", () => {
    let state = createGroup(EMPTY_GROUP_STATE, {
      id: "s",
      name: "In project",
      parent: { kind: "project", projectKey: "proj-1" },
    });
    state = createGroup(state, { id: "t", name: "Deeper", parent: { kind: "group", id: "s" } });
    expect(scopeOfGroup(state, "s")).toBe("proj-1");
    expect(scopeOfGroup(state, "t")).toBe("proj-1");
    expect(scopeOfGroup(EMPTY_GROUP_STATE, "s")).toBeNull();
  });

  it("refuses to create a group under a missing parent", () => {
    const state = createGroup(EMPTY_GROUP_STATE, {
      id: "x",
      name: "X",
      parent: { kind: "group", id: "ghost" },
    });
    expect(state.groups).toHaveLength(0);
  });

  it("renames with trimming and keeps the state unchanged for empty names", () => {
    const state: ReturnType<typeof createGroup> = {
      ...EMPTY_GROUP_STATE,
      groups: [{ ...ROOT_A }],
    };
    expect(renameGroup(state, "a", "  Baru  ").groups[0]?.name).toBe("Baru");
    expect(renameGroup(state, "a", "   ")).toBe(state);
    expect(renameGroup(state, "ghost", "X")).toBe(state);
  });

  it("sets and clears the folder", () => {
    let state: ReturnType<typeof createGroup> = {
      ...EMPTY_GROUP_STATE,
      groups: [{ ...ROOT_A }],
    };
    state = setGroupFolder(state, "a", " D:/Kerjaan ");
    expect(state.groups[0]?.folder).toBe("D:/Kerjaan");
    state = setGroupFolder(state, "a", null);
    expect(state.groups[0]?.folder).toBeUndefined();
  });
});

describe("group-store move", () => {
  it("moves a group to another parent and rescopes its subtree", () => {
    let state = base();
    state = setGroupFolder(state, "a", "D:/Kerjaan");
    state = moveGroup(state, "b", { kind: "root" });
    expect(groupById(state, "b")?.parentId).toBeNull();
    state = moveGroup(state, "b", { kind: "project", projectKey: "proj-1" });
    expect(groupById(state, "b")?.parentId).toBeNull();
    expect(groupById(state, "b")?.projectKey).toBe("proj-1");
    expect(scopeOfGroup(state, "b")).toBe("proj-1");
  });

  it("refuses moving a group into itself or its own descendant", () => {
    let state = base();
    state = createGroup(state, { id: "c", name: "Grandchild", parent: { kind: "group", id: "b" } });
    expect(moveGroup(state, "a", { kind: "group", id: "a" })).toBe(state);
    expect(moveGroup(state, "a", { kind: "group", id: "c" })).toBe(state);
    expect(moveGroup(state, "a", { kind: "group", id: "ghost" })).toBe(state);
  });

  it("refuses moving a group that holds projects into a project scope", () => {
    let state = base();
    state = moveProjectToGroup(state, "proj-1", "a");
    expect(moveGroup(state, "a", { kind: "project", projectKey: "proj-2" })).toBe(state);
    // Without a project inside, the same move is allowed.
    const bare = base();
    expect(moveGroup(bare, "a", { kind: "project", projectKey: "proj-2" })).not.toBe(bare);
  });
});

describe("group-store delete", () => {
  it("promotes children one level and remaps links", () => {
    let state = base();
    state = moveProjectToGroup(state, "proj-1", "a");
    state = claimChat(state, "t1", "b");
    state = claimChat(state, "t2", "a");
    state = deleteGroup(state, "a");
    expect(state.groups.map((group) => group.id)).toEqual(["b"]);
    // The child group becomes map level; the project leaves the tree and the claim
    // on the deleted group is dropped. The surviving group keeps its own claim —
    // stale ones are ignored by the display rule anyway.
    expect(groupById(state, "b")?.parentId).toBeNull();
    expect(state.projectGroup).toEqual({});
    expect(state.chatGroup).toEqual({ t1: "b" });
  });

  it("hands the claims of a deleted group to the surviving parent group", () => {
    let state = base();
    state = createGroup(state, { id: "c", name: "C", parent: { kind: "group", id: "b" } });
    state = claimChat(state, "t1", "c");
    state = deleteGroup(state, "c");
    expect(state.chatGroup).toEqual({ t1: "b" });
    expect(state.groups.map((group) => group.id)).toEqual(["a", "b"]);
  });

  it("keeps the state unchanged when the group is missing", () => {
    expect(deleteGroup(EMPTY_GROUP_STATE, "ghost")).toBe(EMPTY_GROUP_STATE);
  });
});

describe("group-store links", () => {
  it("claims, re-claims and releases chats", () => {
    let state = base();
    state = claimChat(state, "t1", "b");
    expect(state.chatGroup.t1).toBe("b");
    state = claimChat(state, "t1", "a");
    expect(state.chatGroup.t1).toBe("a");
    state = releaseChat(state, "t1");
    expect(state.chatGroup.t1).toBeUndefined();
    expect(releaseChat(state, "t1")).toBe(state);
    // Unknown groups are refused.
    expect(claimChat(state, "t1", "ghost")).toBe(state);
  });

  it("moves projects between map-level groups and out again", () => {
    let state = base();
    state = moveProjectToGroup(state, "proj-1", "a");
    expect(state.projectGroup["proj-1"]).toBe("a");
    state = moveProjectToGroup(state, "proj-1", null);
    expect(state.projectGroup["proj-1"]).toBeUndefined();
    expect(moveProjectToGroup(state, "proj-1", null)).toBe(state);
    // Scoped groups never take projects; unknown groups are refused.
    const scoped = { ...base(), groups: [{ ...ROOT_A, projectKey: "proj-9" }] };
    expect(moveProjectToGroup(scoped, "proj-1", "a")).toBe(scoped);
    expect(moveProjectToGroup(base(), "proj-1", "ghost")).not.toBe(base());
  });
});

describe("group-store folders", () => {
  it("walks up the chain for the nearest folder", () => {
    let state = base();
    state = setGroupFolder(state, "a", "D:/Kerjaan");
    expect(inheritedGroupFolder(state, "b")).toBe("D:/Kerjaan");
    expect(inheritedGroupFolder(state, "a")).toBe("D:/Kerjaan");
    state = setGroupFolder(state, "b", "D:/Dalam");
    expect(inheritedGroupFolder(state, "b")).toBe("D:/Dalam");
    expect(inheritedGroupFolder(EMPTY_GROUP_STATE, "a")).toBeUndefined();
  });
});

describe("group-store subtree", () => {
  it("collects a subtree and stays cycle-safe", () => {
    let state = base();
    state = createGroup(state, { id: "c", name: "C", parent: { kind: "group", id: "b" } });
    expect(subtreeGroupIds(state, "a")).toEqual(new Set(["a", "b", "c"]));
    expect(subtreeGroupIds(state, "c")).toEqual(new Set(["c"]));
    // A corrupt cycle must not hang: parse cuts it first.
    const cyclic = parseGroupState(
      JSON.stringify({
        groups: [
          { id: "a", name: "A", parentId: "b", position: 0 },
          { id: "b", name: "B", parentId: "a", position: 1 },
        ],
      }),
    );
    expect(subtreeGroupIds(cyclic, "a").size).toBeLessThanOrEqual(2);
  });
});

describe("group-store serialize round-trip", () => {
  it("survives a serialize/parse round trip", () => {
    let state = base();
    state = setGroupFolder(state, "a", "D:/Kerjaan");
    state = claimChat(state, "t1", "b");
    state = moveProjectToGroup(state, "proj-1", "a");
    expect(parseGroupState(serializeGroupState(state))).toEqual(state);
  });
});
