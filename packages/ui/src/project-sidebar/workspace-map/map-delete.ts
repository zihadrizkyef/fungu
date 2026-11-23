import type { ProjectTask, VirtualProject } from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";
import { MAP_UNASSIGNED_KEY } from "./model.js";

/**
 * Pure rules for the map's "Hapus selamanya" prompt (T-195, T-260).
 *
 * A project card is a folder, not a chat, so deleting it takes the chats inside it
 * along — the legacy group node behaves the same way. A chat selection stays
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
  projects: MapDeleteProject[];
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
 * chats still go when they are selected themselves. Deleting a node subtree itself
 * (`deleteProject`) is the repository's job (K-97 model 10) — T-268 wires it up.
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
  for (const project of projects) {
    for (const key of chatKeysInProject(input.tasks, projectKey(project))) chats.add(key);
  }
  if (!chats.size && !projects.length) return null;
  return {
    keys: [...chats],
    count: chats.size,
    projects: projects.map((project) => ({
      id: project.id,
      hostId: project.hostId,
      name: project.name,
    })),
  };
}
