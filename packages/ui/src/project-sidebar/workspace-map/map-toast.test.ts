import { describe, expect, it } from "vitest";
import { TOAST_TITLE_MAX, archiveScope, archiveToastMessage, toastTitle } from "./map-toast.js";
import type { MapBranch } from "./map-forest.js";
import type { MapGroupView, MapProject, MapTask } from "./model.js";

const labels = { unassigned: "Tanpa proyek", untitled: "Chat baru" };

const chat = (id: string): MapTask => ({
  id,
  title: id,
  status: "idle",
  projectKey: "p",
  hostId: "local",
  workspacePath: "/w",
  lastActivityAt: 0,
  updatedAt: 0,
  pinned: false,
  unread: false,
});

const project = (overrides: Partial<MapProject> = {}): MapProject => ({
  key: "p",
  id: "p",
  hostId: "local",
  name: "Zenwel",
  pinned: false,
  online: true,
  totalChats: 0,
  doneCount: 0,
  tasks: [],
  ...overrides,
});

const group = (name: string): MapGroupView =>
  ({
    id: "g",
    key: "group:g",
    name,
    scope: null,
    chats: [],
    subtreeChats: [],
    totalChats: 0,
  }) as unknown as MapGroupView;

describe("archiveToastMessage (T-246 B11)", () => {
  it("names a single chat", () => {
    expect(archiveToastMessage({ count: 1, chatTitle: "Perbaiki login", labels })).toEqual({
      id: "toast.archivedOne",
      values: { name: "Perbaiki login" },
    });
  });

  it("reads a placeholder title as the untitled label", () => {
    expect(archiveToastMessage({ count: 1, chatTitle: "New chat", labels }).values).toEqual({
      name: "Chat baru",
    });
  });

  it("names the project or group card and counts its chats", () => {
    expect(
      archiveToastMessage({ count: 3, branch: { name: "Printer", unassigned: false }, labels }),
    ).toEqual({ id: "toast.archivedBranch", values: { count: 3, name: "Printer" } });
    expect(
      archiveToastMessage({ count: 2, branch: { name: "", unassigned: true }, labels }).values,
    ).toEqual({ count: 2, name: "Tanpa proyek" });
  });

  it("counts a mixed selection and keeps the automatic line", () => {
    expect(archiveToastMessage({ count: 4, labels }).id).toBe("toast.archived");
    expect(archiveToastMessage({ count: 2, chatTitle: "x", labels }).id).toBe("toast.archived");
    const auto = archiveToastMessage({
      count: 5,
      auto: true,
      branch: { name: "A", unassigned: false },
      labels,
    });
    expect(auto.id).toBe("toast.autoArchived");
  });
});

describe("toastTitle", () => {
  it("keeps short titles and squeezes spaces", () => {
    expect(toastTitle("  halo   dunia ")).toBe("halo dunia");
  });

  it("cuts long titles with an ellipsis", () => {
    const cut = toastTitle("a".repeat(80));
    expect(cut.length).toBe(TOAST_TITLE_MAX);
    expect(cut.endsWith("…")).toBe(true);
  });
});

describe("archiveScope", () => {
  const zenwel: MapBranch = {
    card: { kind: "project", project: project() },
    children: [],
    chats: [chat("a")],
  };
  const printer: MapBranch = {
    card: { kind: "group", group: group("Printer") },
    children: [],
    chats: [chat("b"), chat("c")],
  };
  const byKey = new Map<string, MapBranch>([
    ["p", zenwel],
    ["group:g", printer],
  ]);

  it("keeps the card of a single project or group", () => {
    expect(archiveScope(["group:g"], byKey)).toEqual({
      keys: ["task:b", "task:c"],
      branch: { name: "Printer", unassigned: false },
    });
    expect(archiveScope(["p"], byKey).branch).toEqual({ name: "Zenwel", unassigned: false });
  });

  it("has no card for chats or a multi-select", () => {
    expect(archiveScope(["task:a"], byKey)).toEqual({ keys: ["task:a"] });
    expect(archiveScope(["p", "group:g"], byKey).branch).toBeUndefined();
  });
});
