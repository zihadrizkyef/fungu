import { describe, expect, it } from "vitest";
import type { ProjectTask, ProjectTree } from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";
import {
  MAP_SEARCH_CHAT_LIMIT,
  groupHits,
  matchScore,
  queryParts,
  remoteSearchHits,
  searchChatsFromTree,
  searchMapHits,
  type MapSearchChat,
} from "./map-search.js";
import { MAP_UNASSIGNED_KEY, type MapProject } from "./model.js";

const P1 = projectKey({ id: "p1", hostId: "local" });

function project(name: string, overrides: Partial<MapProject> = {}): MapProject {
  return {
    key: P1,
    id: "p1",
    hostId: "local",
    name,
    pinned: false,
    online: true,
    totalChats: 0,
    doneCount: 0,
    tasks: [],
    ...overrides,
  };
}

function chat(overrides: Partial<MapSearchChat> = {}): MapSearchChat {
  return {
    id: "t1",
    title: "Chat",
    projectKey: P1,
    projectName: "Peta",
    archived: false,
    pinned: false,
    updatedAt: 1,
    workspacePath: "/w",
    ...overrides,
  };
}

function task(overrides: Partial<ProjectTask> = {}): ProjectTask {
  return {
    taskId: "t1",
    traceId: "trace",
    title: "Chat",
    workspacePath: "/w",
    createdAt: 0,
    updatedAt: 5,
    mode: "agent",
    status: "completed",
    projectId: "p1",
    hostId: "local",
    pinned: false,
    archived: false,
    ...overrides,
  } as ProjectTask;
}

describe("matchScore", () => {
  it("ranks exact over prefix over word start over substring", () => {
    expect(matchScore("peta", "peta")).toBe(100);
    expect(matchScore("Peta proyek", "peta")).toBe(80);
    expect(matchScore("Buka peta", "peta")).toBe(60);
    expect(matchScore("kompeta", "peta")).toBe(40);
    expect(matchScore("kanvas", "peta")).toBeNull();
  });

  it("requires every query part and takes the weakest match", () => {
    expect(matchScore("Peta proyek", "peta pro")).toBe(60);
    expect(matchScore("Peta proyek", "peta kanvas")).toBeNull();
    expect(matchScore("Peta", "   ")).toBeNull();
  });

  it("splits the query on whitespace", () => {
    expect(queryParts("  peta   kartu ")).toEqual(["peta", "kartu"]);
  });
});

describe("searchMapHits", () => {
  it("lists the most recent live chats when the query is empty", () => {
    const chats = [
      chat({ id: "old", updatedAt: 1 }),
      chat({ id: "new", updatedAt: 9 }),
      chat({ id: "archived", updatedAt: 20, archived: true }),
    ];
    const hits = searchMapHits([project("Peta")], chats, "  ");
    expect(hits.map((hit) => hit.id)).toEqual(["new", "old"]);
    expect(hits.every((hit) => hit.kind === "chat")).toBe(true);
  });

  it("finds a project by name before its chats", () => {
    const hits = searchMapHits(
      [project("Peta Fungu")],
      [chat({ id: "c1", title: "Peta besar" })],
      "peta",
    );
    expect(hits[0]).toMatchObject({ kind: "project", title: "Peta Fungu" });
    expect(hits[1]).toMatchObject({ kind: "chat", id: "c1" });
  });

  it("still finds a chat through its project name, ranked lower", () => {
    const hits = searchMapHits(
      [project("Olsera")],
      [chat({ id: "c1", title: "Laporan", projectName: "Olsera" })],
      "olsera",
    );
    const hit = hits.find((item) => item.kind === "chat");
    expect(hit?.id).toBe("c1");
    expect(hit?.score).toBeLessThan(40);
  });

  it("keeps archived chats reachable by name", () => {
    const hits = searchMapHits(
      [project("Peta")],
      [chat({ id: "a1", title: "Peta lama", archived: true })],
      "peta",
    );
    expect(hits.map((hit) => hit.id)).toContain("a1");
  });

  it("boosts a starred project over an equal name", () => {
    const plain = project("Peta", { key: "k1", id: "k1" });
    const starred = project("Peta", { key: "k2", id: "k2", pinned: true });
    const hits = searchMapHits([plain, starred], [], "peta");
    expect(hits[0]?.id).toBe("k2");
  });

  it("caps the result list", () => {
    const chats = Array.from({ length: MAP_SEARCH_CHAT_LIMIT + 5 }, (_, index) =>
      chat({ id: `c${index}`, title: `Peta ${index}`, updatedAt: index }),
    );
    expect(searchMapHits([], chats, "peta")).toHaveLength(MAP_SEARCH_CHAT_LIMIT);
  });
});

describe("remoteSearchHits", () => {
  it("skips chats the map already found", () => {
    const local = searchMapHits([project("Peta")], [chat({ id: "t1", title: "Peta" })], "peta");
    const hits = remoteSearchHits(
      [{ taskId: "t1", title: "Peta", workspacePath: "/w" }],
      local,
      "peta",
    );
    expect(hits).toEqual([]);
  });

  it("marks a content-only match and keeps its snippet", () => {
    const hits = remoteSearchHits(
      [
        {
          taskId: "t9",
          title: "Tanpa judul",
          snippet: "…kita bahas peta nanti…",
          workspacePath: "/w",
        },
      ],
      [],
      "peta",
    );
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({
      id: "t9",
      contentOnly: true,
      snippet: "…kita bahas peta nanti…",
    });
  });

  it("drops items that match neither title nor snippet", () => {
    expect(
      remoteSearchHits([{ taskId: "x", title: "Lain", workspacePath: "/w" }], [], "peta"),
    ).toEqual([]);
  });
});

describe("searchChatsFromTree", () => {
  it("flattens chats with project names, archives and the placeholder branch", () => {
    const tree = {
      projects: [{ id: "p1", hostId: "local", name: "Peta", deleted: false, roots: [] }],
      tasks: [
        task({ taskId: "a", title: "Satu", pinned: true }),
        task({ taskId: "b", title: "Dua", archived: true }),
        task({ taskId: "c", title: "Tanpa", projectId: null }),
      ],
    } as unknown as ProjectTree;
    const projects = [project("Peta")];
    const chats = searchChatsFromTree(tree, projects);
    expect(chats).toHaveLength(3);
    expect(chats[0]).toMatchObject({ id: "a", projectName: "Peta", pinned: true });
    expect(chats[1]).toMatchObject({ id: "b", archived: true, projectName: "Peta" });
    expect(chats[2]).toMatchObject({ id: "c", projectKey: MAP_UNASSIGNED_KEY, projectName: "" });
  });
});

describe("groupHits", () => {
  it("splits projects from chats, keeping order", () => {
    const hits = searchMapHits([project("Peta")], [chat({ title: "Peta" })], "peta");
    const groups = groupHits(hits);
    expect(groups.projects).toHaveLength(1);
    expect(groups.chats).toHaveLength(1);
  });
});
