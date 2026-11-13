import { sortTasks, type MapProject, type MapProjectView } from "./model.js";

/**
 * What the map draws (K-16, ported from the legacy `aturan-tampil.ts`).
 *
 * The legacy canvas learned that a busy branch drowns the user: finished chats are
 * not drawn (they only leave a `✓ N` chip on the project card), and a branch never
 * shows more than eight chats — the rest collapse into one `+N chat lainnya` card.
 * This module keeps that behaviour pure so it can be tested without a DOM.
 */

/** Chats drawn per project before the `+N` card takes over. */
export const MAP_CHAT_LIMIT = 8;

export interface DisplayOptions {
  /** Draw finished chats instead of counting them. */
  showDone: boolean;
  /** Only branches that contain a chat waiting for the user. */
  attentionOnly: boolean;
  /** Override the per-project chat limit (tests, future settings). */
  limit?: number;
  /** Projects whose chats are all drawn: the user asked for them (`+N` card). */
  revealAll?: ReadonlySet<string>;
}

/**
 * Trim the map to what should be drawn.
 *
 * A project with no chat left keeps its card as a placeholder rather than dropping
 * out of the map: a branch that jumps between "visible" and "gone" while the agent
 * works is worse than an empty card. Only the "needs me" view hides branches.
 */
export function applyDisplayRules(
  projects: readonly MapProject[],
  options: DisplayOptions,
): MapProjectView[] {
  const limit = Math.max(1, options.limit ?? MAP_CHAT_LIMIT);
  const views: MapProjectView[] = [];

  for (const project of projects) {
    let tasks = sortTasks(project.tasks);
    if (options.attentionOnly) {
      tasks = tasks.filter((task) => task.status === "attention");
    }

    // Done chats are hidden unless the toolbar asked for them; the card still says
    // how many are hidden so the user can bring them back with one click.
    const doneCount = options.showDone ? 0 : tasks.filter((task) => task.status === "done").length;
    let drawn = options.showDone ? tasks : tasks.filter((task) => task.status !== "done");

    let overflow = 0;
    const revealed = options.revealAll?.has(project.key) ?? false;
    if (!revealed && drawn.length > limit) {
      overflow = drawn.length - limit;
      drawn = drawn.slice(0, limit);
    }

    // "Needs me" is a working view: a branch with nothing to act on gets out of the way.
    if (options.attentionOnly && drawn.length === 0) continue;

    views.push({ ...project, tasks: drawn, doneCount, overflow });
  }

  return views;
}
