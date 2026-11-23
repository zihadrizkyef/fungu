import type { ProjectTask, VirtualProject } from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";
import { MAP_UNASSIGNED_KEY } from "./model.js";

/**
 * Pure rules for the map's "Hapus selamanya" prompt (T-195, T-260).
 *
 * A project card is a folder, not a chat, so deleting it takes the chats inside it
 * along — the legacy node behaved the same way. A chat selection stays
 * chat-only. This module decides *what* a prompt covers; the hook does the writes.
 */

/** A project record a delete prompt removes. */
export interface MapDeleteProject {
  id: string;
  hostId: string;
  name: string;
}

/** What one confirmation covers: the chats that go, plus the projects that leave. */
export interface MapDeletePrompt {
  /** Chat keys (`task:<id>`) deleted permanently. */
  keys: string[];
  /** How many chats `keys` holds, for the dialog copy. */
  count: number;
  /** Live subnodes below the selected projects: they leave with `deleteProject` (K-97). */
  subnodeCount: number;
  projects: MapDeleteProject[];
}

/**
 * Live descendants of one project (children, grandchildren, …), read from
 * `parentId`. The visited set keeps a corrupted cyclic chain safe.
 */
export function descendantProjectIds(projects: readonly VirtualProject[], id: string): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const project of projects) {
    if (project.deleted || !project.parentId) continue;
    const bucket = childrenByParent.get(project.parentId);
    if (bucket) bucket.push(project.id);
    else childrenByParent.set(project.parentId, [project.id]);
  }
  const out = new Set<string>();
  const queue = [...(childrenByParent.get(id) ?? [])];
  for (const child of queue) {
    if (out.has(child)) continue;
    out.add(child);
    queue.push(...(childrenByParent.get(child) ?? []));
  }
  // A corrupted cycle can walk back to the node itself; it is not its own descendant.
  out.delete(id);
  return out;
}

/** Chat keys whose project is `id` or one of its live descendants. */
export function chatKeysInSubtree(
  projects: readonly VirtualProject[],
  tasks: readonly ProjectTask[],
  id: string,
): string[] {
  const ids = new Set([id, ...descendantProjectIds(projects, id)]);
  return tasks
    .filter((task) => task.projectId !== null && ids.has(task.projectId))
    .map((task) => `task:${task.taskId}`);
}

/** Chat keys of one project, archived ones included: deleting the card takes them too. */
export function chatKeysInProject(tasks: readonly ProjectTask[], key: string): string[] {
  return tasks
    .filter((task) => {
      if (!task.projectId) return false;
      return projectKey({ id: task.projectId, hostId: task.hostId }) === key;
    })
    .map((task) => `task:${task.taskId}`);
}

/**
 * What a delete of these card keys covers.
 *
 * Cards can be chats (`task:` keys) or upstream projects (their `projectKey`).
 * The placeholder branch is not an upstream project, so it is never a target; its
 * chats still go when they are selected themselves. A node takes its whole subtree:
 * `deleteProject` soft-deletes every descendant row (K-97 model 10), and the chats
 * inside that subtree are deleted through the upstream chat path, so the dialog's
 * counts (subnodes and chats) are what actually leaves the map.
 */
export function mapDeleteRequest(input: {
  keys: readonly string[];
  projects: readonly VirtualProject[];
  tasks: readonly ProjectTask[];
}): MapDeletePrompt | null {
  const wanted = input.keys.filter((key) => key !== MAP_UNASSIGNED_KEY);
  const projects = input.projects.filter(
    (project) => !project.deleted && wanted.includes(projectKey(project)),
  );
  const knownChats = new Set(input.tasks.map((task) => `task:${task.taskId}`));
  const chats = new Set(wanted.filter((key) => knownChats.has(key)));
  const subnodes = new Set<string>();
  for (const project of projects) {
    for (const key of chatKeysInSubtree(input.projects, input.tasks, project.id)) chats.add(key);
    for (const id of descendantProjectIds(input.projects, project.id)) subnodes.add(id);
  }
  if (!chats.size && !projects.length) return null;
  return {
    keys: [...chats],
    count: chats.size,
    subnodeCount: subnodes.size,
    projects: projects.map((project) => ({
      id: project.id,
      hostId: project.hostId,
      name: project.name,
    })),
  };
}
