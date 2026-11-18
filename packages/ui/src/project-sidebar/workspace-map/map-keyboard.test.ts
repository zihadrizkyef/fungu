import { describe, expect, it } from "vitest";
import type { MapBranch } from "./map-forest.js";
import { archiveChatKeys, hasOpenModal, mapKeyDecision, type MapKeyState } from "./map-keyboard.js";
import type { MapGroupView, MapProject, MapTask } from "./model.js";

const chat = (id: string): MapTask => ({
  id,
  title: id,
  status: "idle",
  projectKey: null,
  hostId: "local",
  workspacePath: "/w",
  lastActivityAt: 0,
  updatedAt: 0,
  pinned: false,
  unread: false,
});

const project = (key: string): MapProject => ({
  key,
  id: key,
  hostId: "local",
  name: key,
  pinned: false,
  online: true,
  totalChats: 0,
  doneCount: 0,
  tasks: [],
});

const projectBranch = (key: string, chats: MapTask[], children: MapBranch[] = []): MapBranch => ({
  card: { kind: "project", project: project(key) },
  children,
  chats,
});

const groupBranch = (key: string, chats: MapTask[], children: MapBranch[] = []): MapBranch => ({
  card: { kind: "group", group: { key } as MapGroupView },
  children,
  chats,
});

const idle = (overrides: Partial<MapKeyState> = {}): MapKeyState => ({
  menuOpen: false,
  panelOpen: false,
  renamingKey: null,
  modalOpen: false,
  selected: [],
  ...overrides,
});

describe("mapKeyDecision", () => {
  it("stays silent for every key while a modal layer is open (R3)", () => {
    const state = idle({ modalOpen: true, selected: [{ key: "task:a", kind: "task" }] });
    expect(mapKeyDecision("Delete", state)).toEqual({ kind: "none" });
    expect(mapKeyDecision("F2", state)).toEqual({ kind: "none" });
    expect(mapKeyDecision("Escape", state)).toEqual({ kind: "none" });
  });

  it("closes the innermost layer first on Esc", () => {
    const selected = [{ key: "task:a", kind: "task" as const }];
    expect(mapKeyDecision("Escape", idle({ menuOpen: true, panelOpen: true, selected }))).toEqual({
      kind: "close-menu",
    });
    expect(mapKeyDecision("Escape", idle({ panelOpen: true, selected }))).toEqual({
      kind: "close-panel",
    });
    expect(mapKeyDecision("Escape", idle({ renamingKey: "task:a", selected }))).toEqual({
      kind: "cancel-rename",
    });
    expect(mapKeyDecision("Escape", idle({ selected }))).toEqual({ kind: "clear-selection" });
    expect(mapKeyDecision("Escape", idle())).toEqual({ kind: "none" });
  });

  it("ignores Del and F2 while a menu, the panel or a rename is open", () => {
    const selected = [{ key: "task:a", kind: "task" as const }];
    for (const layer of [{ menuOpen: true }, { panelOpen: true }, { renamingKey: "task:b" }]) {
      expect(mapKeyDecision("Delete", idle({ ...layer, selected }))).toEqual({ kind: "none" });
      expect(mapKeyDecision("F2", idle({ ...layer, selected }))).toEqual({ kind: "none" });
    }
  });

  it("archives projects, groups and chats on Del, never the root (R4)", () => {
    expect(
      mapKeyDecision(
        "Delete",
        idle({
          selected: [
            { key: "root", kind: "root" },
            { key: "p1", kind: "project" },
            { key: "group:g", kind: "group" },
            { key: "task:a", kind: "task" },
          ],
        }),
      ),
    ).toEqual({ kind: "archive", keys: ["p1", "group:g", "task:a"] });
    expect(mapKeyDecision("Delete", idle({ selected: [{ key: "root", kind: "root" }] }))).toEqual({
      kind: "none",
    });
  });

  it("renames chats, groups and real projects inline on F2 (R4)", () => {
    for (const kind of ["task", "group", "project"] as const) {
      expect(mapKeyDecision("F2", idle({ selected: [{ key: "k", kind }] }))).toEqual({
        kind: "rename",
        key: "k",
      });
    }
  });

  it("does not rename the root, the unassigned card or a multi-selection", () => {
    expect(mapKeyDecision("F2", idle({ selected: [{ key: "root", kind: "root" }] }))).toEqual({
      kind: "none",
    });
    expect(
      mapKeyDecision(
        "F2",
        idle({ selected: [{ key: "unassigned", kind: "project", unassigned: true }] }),
      ),
    ).toEqual({ kind: "none" });
    expect(
      mapKeyDecision(
        "F2",
        idle({
          selected: [
            { key: "task:a", kind: "task" },
            { key: "task:b", kind: "task" },
          ],
        }),
      ),
    ).toEqual({ kind: "none" });
  });

  it("ignores other keys", () => {
    expect(mapKeyDecision("a", idle({ selected: [{ key: "task:a", kind: "task" }] }))).toEqual({
      kind: "none",
    });
  });
});

describe("archiveChatKeys", () => {
  const nested = groupBranch("group:inner", [chat("c3")]);
  const p1 = projectBranch("p1", [chat("c1"), chat("c2")], [nested]);
  const empty = projectBranch("p2", []);
  const outer = groupBranch("group:outer", [], [p1]);
  const byKey = new Map<string, MapBranch>([
    ["p1", p1],
    ["p2", empty],
    ["group:inner", nested],
    ["group:outer", outer],
  ]);

  it("expands a project into every chat of its branch, nested groups included", () => {
    expect(archiveChatKeys(["p1"], byKey)).toEqual(["task:c3", "task:c1", "task:c2"]);
  });

  it("expands a map-level group through the projects it holds", () => {
    expect(archiveChatKeys(["group:outer"], byKey)).toEqual(["task:c3", "task:c1", "task:c2"]);
  });

  it("keeps chat keys and drops duplicates", () => {
    expect(archiveChatKeys(["task:c1", "group:inner", "p1"], byKey)).toEqual([
      "task:c1",
      "task:c3",
      "task:c2",
    ]);
  });

  it("returns nothing for empty branches, the root and unknown keys", () => {
    expect(archiveChatKeys(["p2", "root", "group:gone"], byKey)).toEqual([]);
  });
});

describe("hasOpenModal", () => {
  const root = (selector: string | null): ParentNode =>
    ({
      querySelector: (query: string) => (selector && query.includes(selector) ? {} : null),
    }) as unknown as ParentNode;

  it("detects a dialog or alert dialog", () => {
    expect(hasOpenModal(root('role="dialog"'))).toBe(true);
    expect(hasOpenModal(root('role="alertdialog"'))).toBe(true);
  });

  it("is false without a document or without a modal", () => {
    expect(hasOpenModal(null)).toBe(false);
    expect(hasOpenModal(undefined)).toBe(false);
    expect(hasOpenModal({ querySelector: () => null } as unknown as ParentNode)).toBe(false);
  });
});
