import type { MapProject, MapTask } from "./model.js";

/**
 * Pure presentation helpers for the map cards (T-183).
 *
 * Everything here is derived from the upstream task meta the project tree already
 * carries, so a card never invents information. Data that upstream does not persist
 * per task (token/cost for plain chats, last assistant line) is deliberately absent
 * and documented in `docs/PETA.md`.
 */

/**
 * Second line of a chat card: the most useful persisted prose we have.
 *
 * Order matters: a failed turn's reason is what the user must read first, and a goal
 * objective is the closest upstream equivalent of the legacy "last line" summary.
 */
export interface TaskDetail {
  kind: "error" | "goal" | "none";
  text: string;
}

export function taskDetailOf(task: MapTask): TaskDetail {
  const error = task.lastError?.trim();
  if (error) return { kind: "error", text: error };
  const goal = task.goalTitle?.trim();
  if (goal) return { kind: "goal", text: goal };
  return { kind: "none", text: "" };
}

/** Last path segment, tolerant of Windows separators and trailing slashes. */
export function basenameOfPath(path: string): string {
  const cleaned = path.trim().replace(/[\\/]+$/, "");
  if (!cleaned) return "";
  const index = Math.max(cleaned.lastIndexOf("/"), cleaned.lastIndexOf("\\"));
  return index >= 0 ? cleaned.slice(index + 1) : cleaned;
}

/**
 * Folder chip of a chat: only shown when the chat actually runs somewhere else than
 * the project's primary root, mirroring the legacy chip that skipped inherited folders.
 */
export function folderChipOf(task: MapTask, project: MapProject | null): string | null {
  if (!project || project.unassigned || !project.primaryPath) return null;
  if (normalizePath(task.workspacePath) === normalizePath(project.primaryPath)) return null;
  return basenameOfPath(task.workspacePath) || null;
}

/**
 * Folder chip of a project or group card (T-246 P10): the folder name, but only when
 * it says something the card name does not ("Fungu" in a card named "Fungu" is noise).
 */
export function cardFolderChip(name: string, path: string | undefined): string | null {
  const folder = path ? basenameOfPath(path) : "";
  if (!folder) return null;
  return folder.trim().toLowerCase() === name.trim().toLowerCase() ? null : folder;
}

/**
 * The bottom row of a project card has something to show: a missing-folder warning, a
 * folder chip or the offline label. Without it the card is compact (T-246 P9).
 */
export function projectHasInfoRow(project: MapProject): boolean {
  if (!project.online) return true;
  if (project.rootMissing) return true;
  return !project.unassigned && cardFolderChip(project.name, project.primaryPath) !== null;
}

function normalizePath(path: string): string {
  return path
    .trim()
    .replace(/[\\/]+$/, "")
    .replace(/\\/g, "/")
    .toLowerCase();
}

/** `850`, `12,4rb`, `124rb`, `1,2jt` — the compact style the legacy card used. */
export function formatTokenCount(tokens: number): string {
  if (!Number.isFinite(tokens) || tokens <= 0) return "0";
  if (tokens < 1000) return String(Math.round(tokens));
  if (tokens < 1_000_000) {
    const thousands = tokens / 1000;
    return `${formatDecimal(thousands, thousands >= 100 ? 0 : 1)}rb`;
  }
  return `${formatDecimal(tokens / 1_000_000, 1)}jt`;
}

function formatDecimal(value: number, digits: number): string {
  return value.toLocaleString("id-ID", { maximumFractionDigits: digits });
}

/**
 * Titles that mean "no title yet": the model fills in "New chat" for an empty title and
 * upstream's own placeholder is "New session". Such a chat is drawn dim and italic until
 * the real title arrives (legacy `namaMasihBawaan`, T-193).
 */
export function isPlaceholderTitle(title: string): boolean {
  const normalized = title.trim().toLocaleLowerCase();
  return normalized === "" || normalized === "new chat" || normalized === "new session";
}

/**
 * True when a chat title just moved from the placeholder to a real name, which is the
 * moment the new title fades in (legacy `judulBaruDatang`). Pure so the rule is tested.
 */
export function titleRevealOn(previous: string, next: string): boolean {
  return previous !== next && isPlaceholderTitle(previous) && !isPlaceholderTitle(next);
}
