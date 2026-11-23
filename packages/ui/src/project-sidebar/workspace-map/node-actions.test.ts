import { describe, expect, it } from "vitest";
import {
  MAP_NAME_MAX,
  MAP_SELECTION_ACTIONS,
  liveSelection,
  mapMenuEntries,
  selectionPinState,
  taskForAgentText,
  taskIdText,
  validMapName,
  type MapMenuEntry,
} from "./node-actions.js";

const ids = (entries: readonly MapMenuEntry[]) => entries.map((entry) => entry.id);

describe("validMapName", () => {
  it("trims and accepts a normal title", () => {
    expect(validMapName("  Rapikan peta  ")).toBe("Rapikan peta");
  });

  it("refuses an empty title", () => {
    expect(validMapName("   ")).toBeNull();
  });

  it("refuses a title past the legacy limit", () => {
    expect(validMapName("a".repeat(MAP_NAME_MAX + 1))).toBeNull();
    expect(validMapName("a".repeat(MAP_NAME_MAX))).toHaveLength(MAP_NAME_MAX);
  });
});

describe("mapMenuEntries", () => {
  it("gives a chat the full management set", () => {
    expect(ids(mapMenuEntries("task", { canReset: true }))).toEqual([
      "rename",
      "pin",
      "move",
      "reset-position",
      "copy-id",
      "copy-for-agent",
      "archive",
      "delete",
    ]);
  });

  it("gives a node the unified set, folder editor only with its own folder (T-268)", () => {
    const entries = mapMenuEntries("node", {
      canCreateChat: true,
      canManageNode: true,
      canReset: true,
      hasOwnFolder: true,
    });
    expect(ids(entries)).toEqual([
      "enter-project",
      "add-chat",
      "add-node",
      "rename",
      "set-folder",
      "edit-project",
      "pin",
      "move",
      "reset-position",
      "all-chats",
      "delete",
    ]);
    const noFolder = mapMenuEntries("node", { canCreateChat: true, canManageNode: true });
    expect(ids(noFolder)).not.toContain("edit-project");
  });

  it("offers deleting a node below a rule, and never the placeholder branch", () => {
    const entries = mapMenuEntries("node", { canCreateChat: true });
    const remove = entries.find((entry) => entry.id === "delete");
    expect(remove?.separatorBefore).toBe(true);
    // The placeholder branch is not an upstream project, so it has nothing to delete.
    expect(ids(mapMenuEntries("node", { unassigned: true }))).not.toContain("delete");
  });

  it("gives the root canvas menu a new project and a free node (T-238, K-91)", () => {
    expect(ids(mapMenuEntries("root"))).toEqual(["new-project", "add-node"]);
  });

  it("offers entering the node unless the map turned the view off (T-185)", () => {
    const defaultEntries = mapMenuEntries("node", { canCreateChat: true });
    expect(defaultEntries.find((entry) => entry.id === "enter-project")?.disabled).toBeUndefined();
    const withoutView = mapMenuEntries("node", { canEnterProject: false });
    expect(withoutView.find((entry) => entry.id === "enter-project")?.disabled).toBe("unavailable");
  });

  it("disables new chats when the shell gave no handler", () => {
    const entries = mapMenuEntries("node", {});
    expect(entries.find((entry) => entry.id === "add-chat")?.disabled).toBe("unavailable");
  });

  it("disables node writes when the shell gave no project service", () => {
    const entries = mapMenuEntries("node", { canManageNode: false });
    for (const id of ["add-node", "set-folder", "move"] as const) {
      expect(entries.find((entry) => entry.id === id)?.disabled).toBe("unavailable");
    }
  });

  it("disables reset when the card carries no manual offset", () => {
    const entries = mapMenuEntries("task", { canReset: false });
    expect(entries.find((entry) => entry.id === "reset-position")?.disabled).toBe("unavailable");
    const withoutOffset = mapMenuEntries("task", { canReset: true });
    expect(withoutOffset.find((entry) => entry.id === "reset-position")?.disabled).toBeUndefined();
  });

  it("offers chats for the branch without a project (T-174)", () => {
    expect(ids(mapMenuEntries("node", { unassigned: true, canCreateChat: true }))).toEqual([
      "add-chat",
      "all-chats",
    ]);
  });

  it("groups the destructive chat actions below a rule", () => {
    const entries = mapMenuEntries("task", { canReset: true });
    expect(entries.find((entry) => entry.id === "archive")?.separatorBefore).toBe(true);
    expect(ids(entries).slice(-2)).toEqual(["archive", "delete"]);
  });
});

describe("selectionPinState", () => {
  it("pins when at least one card is not pinned", () => {
    expect(selectionPinState([true, false])).toBe("pin");
    expect(selectionPinState([])).toBe("pin");
  });

  it("unpins when every card is already pinned", () => {
    expect(selectionPinState([true, true])).toBe("unpin");
  });
});

describe("liveSelection", () => {
  it("drops keys whose node disappeared from the refreshed tree", () => {
    const known = new Map<string, { task?: unknown }>([
      ["task:a", { task: {} }],
      ["p", {}],
    ]);
    expect(liveSelection(new Set(["task:a", "p", "task:gone"]), known)).toEqual(["task:a"]);
  });
});

describe("clipboard texts", () => {
  const task = { id: "task-1", title: "  Rapikan   peta ", workspacePath: "C:/kerja" };

  it("copies the bare id upstream APIs take", () => {
    expect(taskIdText(task)).toBe("task-1");
  });

  it("gives an agent the id and the folder", () => {
    expect(taskForAgentText(task)).toBe(
      "Chat Fungu “Rapikan peta” · task task-1 · folder C:/kerja",
    );
  });

  it("falls back to a placeholder title", () => {
    expect(taskForAgentText({ ...task, title: "   " })).toContain("“tanpa nama”");
  });
});

describe("MAP_SELECTION_ACTIONS", () => {
  it("covers pin, move, archive, delete, fold and clearing", () => {
    expect([...MAP_SELECTION_ACTIONS]).toEqual([
      "pin",
      "move",
      "archive",
      "delete",
      "fold",
      "clear",
    ]);
  });
});
