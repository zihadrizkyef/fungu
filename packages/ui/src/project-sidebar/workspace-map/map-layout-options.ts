import type { MapProject } from "./model.js";

/**
 * Options of `layoutMap` beyond the forest itself.
 *
 * Split out of `map-forest.ts` (T-262) to keep that file under the architecture line
 * cap. The branch type is a parameter so this module never imports `map-forest.ts`
 * back (the architecture check counts even type-only cycles).
 */
export interface MapLayoutOptions<Branch = unknown> {
  tokens?: ReadonlyMap<string, number>;
  /** Chats with an unsent composer draft: the extra row makes their card taller. */
  drafts?: ReadonlyMap<string, number>;
  /** Owning project of every drawn chat, for the folder chip (groups nest chats). */
  projects?: ReadonlyMap<string, MapProject>;
  /**
   * The same branches with finished chats kept (T-244 R8): a folded card draws them
   * in its mini tree, so a project holding only finished chats still folds.
   */
  previewBranches?: ReadonlyMap<string, Branch>;
  /** Finished chats are on the canvas: the `✓ N` chip is gone from the title row. */
  showDone?: boolean;
  /**
   * Where the children of a card are drawn: to its right (default, the sideways tree)
   * or under it (the "bagan" shape).
   */
  direction?: "right" | "down";
  /**
   * Sideways tree only: the child column is centred on the card (default) or starts
   * under the card's bottom edge, which gives the "akar pohon" cascade.
   */
  childAnchor?: "center" | "after";
  /**
   * Sibling order per parent key, the top level under `""` (T-262). Entries are card
   * keys and chat ids; keys the list does not name keep their forest order after the
   * listed ones.
   */
  childOrder?: ReadonlyMap<string, readonly string[]>;
}
