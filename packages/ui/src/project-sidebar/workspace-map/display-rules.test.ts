import { describe, expect, it } from "vitest";
import { MAP_CHAT_LIMIT, applyDisplayRules } from "./display-rules.js";
import type { MapProject, MapTask, MapTaskStatus } from "./model.js";

function task(id: string, status: MapTaskStatus): MapTask {
  return {
    id,
    title: id,
    status,
    projectKey: "p",
    hostId: "local",
    workspacePath: "/w",
    lastActivityAt: 0,
    pinned: false,
    updatedAt: 0,
    folder: "w",
    draftAt: null,
    tokens: null,
  };
}

function project(key: string, tasks: MapTask[]): MapProject {
  return {
    key,
    id: key,
    hostId: "local",
    name: key,
    pinned: false,
    online: true,
    roots: [],
    updatedAt: 0,
    tasks,
  };
}

function chats(count: number, status: MapTaskStatus = "idle"): MapTask[] {
  return Array.from({ length: count }, (_item, index) => task(`${status}${index}`, status));
}

describe("applyDisplayRules", () => {
  it("hides finished chats and reports how many are hidden", () => {
    const [view] = applyDisplayRules(
      [project("a", [task("x", "attention"), task("y", "done"), task("z", "done")])],
      { showDone: false, attentionOnly: false },
    );
    expect(view?.tasks.map((item) => item.id)).toEqual(["x"]);
    expect(view?.doneCount).toBe(2);
    expect(view?.overflow).toBe(0);
  });

  it("draws finished chats when asked, without a done chip", () => {
    const [view] = applyDisplayRules([project("a", [task("x", "done")])], {
      showDone: true,
      attentionOnly: false,
    });
    expect(view?.tasks.map((item) => item.id)).toEqual(["x"]);
    expect(view?.doneCount).toBe(0);
  });

  it("caps the drawn chats and reports the overflow", () => {
    const [view] = applyDisplayRules([project("a", chats(MAP_CHAT_LIMIT + 3))], {
      showDone: false,
      attentionOnly: false,
    });
    expect(view?.tasks).toHaveLength(MAP_CHAT_LIMIT);
    expect(view?.overflow).toBe(3);
  });

  it("draws every chat of a project the user revealed", () => {
    const [view] = applyDisplayRules([project("a", chats(MAP_CHAT_LIMIT + 3))], {
      showDone: false,
      attentionOnly: false,
      revealAll: new Set(["a"]),
    });
    expect(view?.tasks).toHaveLength(MAP_CHAT_LIMIT + 3);
    expect(view?.overflow).toBe(0);
  });

  it("honours a custom limit", () => {
    const [view] = applyDisplayRules([project("a", chats(5))], {
      showDone: false,
      attentionOnly: false,
      limit: 2,
    });
    expect(view?.tasks).toHaveLength(2);
    expect(view?.overflow).toBe(3);
  });

  it("drops branches without an attention chat in the needs-me view", () => {
    const views = applyDisplayRules(
      [project("a", [task("x", "attention"), task("y", "running")]), project("b", chats(1))],
      { showDone: false, attentionOnly: true },
    );
    expect(views.map((view) => view.key)).toEqual(["a"]);
    expect(views[0]?.tasks.map((item) => item.id)).toEqual(["x"]);
  });

  it("keeps an empty project as a placeholder in the normal view", () => {
    const views = applyDisplayRules([project("empty", [])], {
      showDone: false,
      attentionOnly: false,
    });
    expect(views).toHaveLength(1);
    expect(views[0]?.tasks).toEqual([]);
    expect(views[0]?.doneCount).toBe(0);
    expect(views[0]?.overflow).toBe(0);
  });

  it("keeps the upstream card fields while trimming chats", () => {
    const source = { ...project("a", chats(3)), pinned: true, roots: ["root"], updatedAt: 7 };
    const [view] = applyDisplayRules([source], { showDone: false, attentionOnly: false });
    expect(view).toMatchObject({ pinned: true, roots: ["root"], updatedAt: 7 });
  });
});
