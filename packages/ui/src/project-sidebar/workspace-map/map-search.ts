import type { ProjectTask, ProjectTree } from "@/project-sidebar/contract.js";
import { taskProjectKey, type MapProject } from "./model.js";

/**
 * Search rules of the map palette (T-185).
 *
 * Two sources feed one result list:
 * - the project tree, which already holds every chat — archived ones included — so a
 *   project or chat can be reached without a query;
 * - the upstream task list (`useGlobalTaskList`), which is the only place that can
 *   search **inside** conversations and return snippets.
 *
 * Pure module: no React, no storage, no DOM. The palette renders what this returns.
 */

export type MapSearchKind = "project" | "chat";

export interface MapSearchHit {
  kind: MapSearchKind;
  /** Project key for a project, task id for a chat. */
  id: string;
  title: string;
  /** Project the chat lives in; empty for chats without a project. */
  projectName?: string;
  archived?: boolean;
  pinned?: boolean;
  updatedAt?: number;
  workspacePath?: string;
  workspaceIdentity?: string;
  /** Conversation text from the upstream search (the palette highlights it). */
  snippet?: string;
  /** True when only the conversation content matched, not the title. */
  contentOnly?: boolean;
  score: number;
}

/** One chat the map can jump to, archived ones included. */
export interface MapSearchChat {
  id: string;
  title: string;
  projectKey: string;
  projectName: string;
  archived: boolean;
  pinned: boolean;
  updatedAt: number;
  workspacePath: string;
  workspaceIdentity?: string;
}

/** Upstream task item, reduced to what the palette needs. */
export interface MapRemoteChatHit {
  taskId: string;
  title: string;
  snippet?: string;
  updatedAt?: number;
  archived?: boolean;
  workspacePath: string;
  workspaceIdentity?: string;
}

/** Results kept per kind; the palette scrolls, it does not paginate. */
export const MAP_SEARCH_PROJECT_LIMIT = 6;
export const MAP_SEARCH_CHAT_LIMIT = 20;

/** Every chat of the tree, flattened with its project name. */
export function searchChatsFromTree(
  tree: ProjectTree,
  projects: readonly MapProject[],
): MapSearchChat[] {
  const nameByKey = new Map(projects.map((project) => [project.key, project.name]));
  return tree.tasks.map((task: ProjectTask) => {
    const projectKey = taskProjectKey(task);
    return {
      id: task.taskId,
      title: task.title.trim(),
      projectKey,
      projectName: nameByKey.get(projectKey) ?? "",
      archived: Boolean(task.archived),
      pinned: Boolean(task.pinned),
      updatedAt: task.updatedAt ?? 0,
      workspacePath: task.workspacePath,
      ...(task.workspaceIdentity ? { workspaceIdentity: task.workspaceIdentity } : {}),
    };
  });
}

function normalize(text: string): string {
  return text.trim().toLocaleLowerCase();
}

/** Query split on whitespace; every part must match, like the upstream palette. */
export function queryParts(query: string): string[] {
  return normalize(query).split(/\s+/).filter(Boolean);
}

/**
 * Match strength of `query` inside `text`.
 *
 * 100 = the text is the query, 80 = the text starts with it, 60 = a word starts with
 * it, 40 = it appears somewhere. `null` = no match. Every query part must match, and
 * the weakest part decides, so "peta kartu" ranks a title with both words highest.
 */
export function matchScore(text: string, query: string): number | null {
  const parts = queryParts(query);
  if (!parts.length) return null;
  const haystack = normalize(text);
  if (!haystack) return null;
  let weakest = Number.POSITIVE_INFINITY;
  for (const part of parts) {
    let score = 0;
    if (haystack === part) score = 100;
    else if (haystack.startsWith(part)) score = 80;
    else if (haystack.includes(` ${part}`)) score = 60;
    else if (haystack.includes(part)) score = 40;
    if (score === 0) return null;
    weakest = Math.min(weakest, score);
  }
  return weakest;
}

function compareHits(left: MapSearchHit, right: MapSearchHit): number {
  if (left.score !== right.score) return right.score - left.score;
  // Archived chats are reachable, but the live map comes first.
  if (Boolean(left.archived) !== Boolean(right.archived)) return left.archived ? 1 : -1;
  const byTime = (right.updatedAt ?? 0) - (left.updatedAt ?? 0);
  if (byTime !== 0) return byTime;
  return left.title.localeCompare(right.title);
}

/**
 * Local hits: projects and chats known by name.
 *
 * An empty query returns the most recent chats (no projects), so opening the palette
 * is also a "jump back into what I was doing" list, matching the upstream palette.
 */
export function searchMapHits(
  projects: readonly MapProject[],
  chats: readonly MapSearchChat[],
  query: string,
): MapSearchHit[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return [...chats]
      .filter((chat) => !chat.archived)
      .sort((left, right) => right.updatedAt - left.updatedAt)
      .slice(0, MAP_SEARCH_CHAT_LIMIT)
      .map((chat) => chatHit(chat, 10));
  }

  const projectHits: MapSearchHit[] = [];
  for (const project of projects) {
    const score = matchScore(project.name, trimmed);
    if (score === null) continue;
    projectHits.push({
      kind: "project",
      id: project.key,
      title: project.name,
      pinned: project.pinned,
      // A starred branch outranks an equally named result.
      score: score + (project.pinned ? 5 : 0),
    });
  }

  const chatHits: MapSearchHit[] = [];
  for (const chat of chats) {
    const titleScore = matchScore(chat.title, trimmed);
    const projectScore = matchScore(chat.projectName, trimmed);
    // Finding the project by name also surfaces its chats, but always below a chat
    // whose own title matched (the weakest title match scores 40).
    const score = titleScore ?? (projectScore === null ? null : Math.max(1, projectScore - 70));
    if (score === null) continue;
    chatHits.push(chatHit(chat, score));
  }

  return [
    ...projectHits.sort(compareHits).slice(0, MAP_SEARCH_PROJECT_LIMIT),
    ...chatHits.sort(compareHits).slice(0, MAP_SEARCH_CHAT_LIMIT),
  ];
}

function chatHit(chat: MapSearchChat, score: number): MapSearchHit {
  return {
    kind: "chat",
    id: chat.id,
    title: chat.title,
    ...(chat.projectName ? { projectName: chat.projectName } : {}),
    archived: chat.archived,
    pinned: chat.pinned,
    updatedAt: chat.updatedAt,
    workspacePath: chat.workspacePath,
    ...(chat.workspaceIdentity ? { workspaceIdentity: chat.workspaceIdentity } : {}),
    score,
  };
}

/**
 * Hits that only the upstream search knows: chats of another workspace, chats whose
 * **content** matched, and chats the local tree does not carry.
 *
 * Chats already found locally are skipped so one chat never shows twice; the caller
 * keeps the local hit because it knows the project name and the open target.
 */
export function remoteSearchHits(
  items: readonly MapRemoteChatHit[],
  local: readonly MapSearchHit[],
  query: string,
  limit = MAP_SEARCH_CHAT_LIMIT,
): MapSearchHit[] {
  const known = new Set(local.filter((hit) => hit.kind === "chat").map((hit) => hit.id));
  const hits: MapSearchHit[] = [];
  for (const item of items) {
    if (known.has(item.taskId)) continue;
    const titleScore = matchScore(item.title, query);
    const snippetScore = item.snippet ? matchScore(item.snippet, query) : null;
    if (titleScore === null && snippetScore === null) continue;
    hits.push({
      kind: "chat",
      id: item.taskId,
      title: item.title.trim(),
      archived: item.archived,
      updatedAt: item.updatedAt ?? 0,
      workspacePath: item.workspacePath,
      ...(item.workspaceIdentity ? { workspaceIdentity: item.workspaceIdentity } : {}),
      ...(item.snippet ? { snippet: item.snippet } : {}),
      ...(titleScore === null ? { contentOnly: true } : {}),
      // Content-only matches rank below a title match, above a stale chat.
      score: titleScore ?? (snippetScore ?? 0) - 20,
    });
  }
  return hits.sort(compareHits).slice(0, limit);
}

/** Chat hits split out, for the "recent chats" section of an empty query. */
export function groupHits(hits: readonly MapSearchHit[]): {
  projects: MapSearchHit[];
  chats: MapSearchHit[];
} {
  return {
    projects: hits.filter((hit) => hit.kind === "project"),
    chats: hits.filter((hit) => hit.kind === "chat"),
  };
}
