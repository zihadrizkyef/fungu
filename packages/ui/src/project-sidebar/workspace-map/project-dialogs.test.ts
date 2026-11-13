import { describe, expect, it } from "vitest";
import type {
  ProjectAvailability,
  ProjectTree,
  VirtualProject,
} from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";
import { findEditableProject, projectParentOptions } from "./project-dialogs.js";

/**
 * Tests for the two lookups that back the map's project dialogs (T-181): the card key
 * must resolve back to the upstream project exactly once, and the parent list must not
 * offer projects the editor cannot actually attach.
 */

function project(id: string, overrides: Partial<VirtualProject> = {}): VirtualProject {
  return {
    id,
    hostId: "local",
    name: `Project ${id}`,
    nameOverridden: false,
    roots: [],
    position: 0,
    pinned: false,
    deleted: false,
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  } as VirtualProject;
}

function tree(projects: VirtualProject[]): ProjectTree {
  return { projects, tasks: [] } as unknown as ProjectTree;
}

function availability(entries: Record<string, Partial<ProjectAvailability>>) {
  const map = new Map<string, ProjectAvailability>();
  for (const [key, value] of Object.entries(entries)) {
    map.set(key, { online: true, ...value });
  }
  return map;
}

describe("findEditableProject", () => {
  it("resolves a map card key back to its upstream project", () => {
    const target = project("p2");
    const found = findEditableProject(tree([project("p1"), target]), projectKey(target));

    expect(found).toBe(target);
  });

  it("keeps hosts apart, so equal ids do not collide", () => {
    const local = project("p1");
    const remote = project("p1", { hostId: "host-a" });

    expect(findEditableProject(tree([local, remote]), projectKey(remote))).toBe(remote);
    expect(findEditableProject(tree([local, remote]), projectKey(local))).toBe(local);
  });

  it("never opens a deleted project", () => {
    const removed = project("p1", { deleted: true });

    expect(findEditableProject(tree([removed]), projectKey(removed))).toBeNull();
  });

  it("returns null for unknown or empty keys", () => {
    expect(findEditableProject(tree([project("p1")]), "")).toBeNull();
    expect(findEditableProject(tree([project("p1")]), projectKey(project("p9")))).toBeNull();
  });
});

describe("projectParentOptions", () => {
  it("keeps projects that are not attached to an open workspace", () => {
    const free = project("p1");
    const attached = project("p2");
    const options = projectParentOptions(
      tree([free, attached]),
      availability({ [projectKey(attached)]: { entryId: "entry-2" } }),
    );

    expect(options).toEqual([free]);
  });

  it("skips deleted projects and works without an availability map", () => {
    const free = project("p1");
    const removed = project("p2", { deleted: true });

    expect(projectParentOptions(tree([free, removed]))).toEqual([free]);
  });
});
