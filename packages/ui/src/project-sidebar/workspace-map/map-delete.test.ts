import { describe, expect, it } from "vitest";
import type { ProjectTask, VirtualProject } from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";
import { MAP_UNASSIGNED_KEY } from "./model.js";
import {
  chatKeysInProject,
  chatKeysInSubtree,
  descendantProjectIds,
  mapDeleteRequest,
} from "./map-delete.js";

const project = (over: Partial<VirtualProject> = {}): VirtualProject => ({
  id: "p1",
  hostId: "local",
  name: "Fungu",
  nameOverridden: false,
  roots: [],
  position: 0,
  pinned: false,
  deleted: false,
  createdAt: 0,
  updatedAt: 0,
  ...over,
});

const task = (taskId: string, projectId: string | null, archived = false): ProjectTask =>
  ({ taskId, projectId, hostId: "local", archived }) as unknown as ProjectTask;

const fungu = project();
const zenwel = project({ id: "p2", name: "Zenwel" });

describe("chatKeysInProject", () => {
  it("collects the chats of one project, archived ones included", () => {
    const tasks = [task("a", "p1"), task("b", "p1", true), task("c", "p2"), task("d", null)];
    expect(chatKeysInProject(tasks, projectKey(fungu))).toEqual(["task:a", "task:b"]);
  });

  it("ignores chats of a project on another host", () => {
    const remote = { ...task("r", "p1"), hostId: "remote" } as unknown as ProjectTask;
    expect(chatKeysInProject([remote], projectKey(fungu))).toEqual([]);
  });
});

describe("mapDeleteRequest", () => {
  it("keeps a chat selection chat-only", () => {
    const request = mapDeleteRequest({
      keys: ["task:a"],
      projects: [fungu],
      tasks: [task("a", "p1"), task("b", "p1")],
    });
    expect(request).toEqual({ keys: ["task:a"], count: 1, subnodeCount: 0, projects: [] });
  });

  it("takes the chats of a project card along (T-260)", () => {
    const request = mapDeleteRequest({
      keys: [projectKey(fungu)],
      projects: [fungu, zenwel],
      tasks: [task("a", "p1"), task("b", "p1", true), task("c", "p2")],
    });
    expect(request?.count).toBe(2);
    expect(request?.keys.sort()).toEqual(["task:a", "task:b"]);
    expect(request?.projects).toEqual([{ id: "p1", hostId: "local", name: "Fungu" }]);
  });

  it("still opens for a project without chats", () => {
    expect(mapDeleteRequest({ keys: [projectKey(fungu)], projects: [fungu], tasks: [] })).toEqual({
      keys: [],
      count: 0,
      subnodeCount: 0,
      projects: [{ id: "p1", hostId: "local", name: "Fungu" }],
    });
  });

  it("drops stale keys and ignores the placeholder branch", () => {
    expect(
      mapDeleteRequest({
        keys: ["task:gone", MAP_UNASSIGNED_KEY],
        projects: [fungu],
        tasks: [task("a", "p1")],
      }),
    ).toBeNull();
  });

  it("never targets a project that is already deleted", () => {
    const deleted = project({ deleted: true });
    expect(
      mapDeleteRequest({ keys: [projectKey(deleted)], projects: [deleted], tasks: [] }),
    ).toBeNull();
  });

  it("merges selected chats with the chats of a selected project", () => {
    const request = mapDeleteRequest({
      keys: ["task:c", projectKey(fungu)],
      projects: [fungu],
      tasks: [task("a", "p1"), task("c", "p2")],
    });
    expect(request?.keys.sort()).toEqual(["task:a", "task:c"]);
    expect(request?.count).toBe(2);
    expect(request?.subnodeCount).toBe(0);
  });

  it("counts the subnodes and chats of the whole subtree (T-268)", () => {
    const root = project({ id: "p1", name: "Bara" });
    const child = project({ id: "p2", name: "api", parentId: "p1" });
    const grandchild = project({ id: "p3", name: "db", parentId: "p2" });
    const tasks = [task("a", "p1"), task("b", "p2"), task("c", "p3"), task("d", null)];
    expect([...descendantProjectIds([root, child, grandchild], "p1")].sort()).toEqual(["p2", "p3"]);
    expect(chatKeysInSubtree([root, child, grandchild], tasks, "p1").sort()).toEqual([
      "task:a",
      "task:b",
      "task:c",
    ]);
    const request = mapDeleteRequest({
      keys: [projectKey(root)],
      projects: [root, child, grandchild],
      tasks,
    });
    expect(request?.count).toBe(3);
    expect(request?.subnodeCount).toBe(2);
    expect(request?.projects).toEqual([{ id: "p1", hostId: "local", name: "Bara" }]);
  });

  it("does not loop on a corrupted parent cycle", () => {
    const a = project({ id: "p1", parentId: "p2" });
    const b = project({ id: "p2", parentId: "p1" });
    expect([...descendantProjectIds([a, b], "p1")].sort()).toEqual(["p2"]);
  });
});
