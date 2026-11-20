import { branchKey, type MapBranch } from "./map-forest.js";
import { taskKey } from "./model.js";

/**
 * Tidy shape and sibling order of the map (T-262).
 *
 * "Rapikan posisi" used to reset every drag offset, which put the cards back in data
 * order. The user's concept is the opposite: tidy only moves x/y, the order the cards
 * were left in must survive. So the map remembers a shape plus, per parent card, the
 * order of its children read off the canvas when the shape was applied. `layoutMap`
 * lays the forest out with that order; new cards simply join the end of their group.
 *
 * Stored in `localStorage` under `fungu:project-map:arrange`, display state only.
 */

export type MapTidyShape = "rapi" | "bagan" | "akar";

export interface MapArrange {
  shape: MapTidyShape;
  /** Sibling order per parent key; `""` is the top level (the root cards). */
  order: ReadonlyMap<string, readonly string[]>;
}

export const ARRANGE_STORAGE_KEY = "fungu:project-map:arrange";

const SHAPES: readonly MapTidyShape[] = ["rapi", "bagan", "akar"];
const MAX_KEYS = 2000;
const MAX_ORDER = 400;
const MAX_KEY_LENGTH = 400;

export function defaultArrange(): MapArrange {
  return { shape: "rapi", order: new Map() };
}

export function isTidyShape(value: unknown): value is MapTidyShape {
  return typeof value === "string" && SHAPES.includes(value as MapTidyShape);
}

function validKey(value: string): boolean {
  return value.length > 0 && value.length <= MAX_KEY_LENGTH;
}

/** Parent keys may be the empty string: that is the top level of the map. */
function validParentKey(value: string): boolean {
  return value.length <= MAX_KEY_LENGTH;
}

/** Parse the stored arrangement; corrupt text or bad entries fall back to defaults. */
export function parseArrange(raw: string | null): MapArrange {
  if (raw === null || raw.trim() === "") return defaultArrange();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return defaultArrange();
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return defaultArrange();
  const record = parsed as Record<string, unknown>;
  const shape = isTidyShape(record.shape) ? record.shape : "rapi";
  const order = new Map<string, readonly string[]>();
  const stored = record.order;
  if (typeof stored === "object" && stored !== null && !Array.isArray(stored)) {
    let keys = 0;
    for (const [parentKey, value] of Object.entries(stored as Record<string, unknown>)) {
      if (keys >= MAX_KEYS) break;
      if (!validParentKey(parentKey) || !Array.isArray(value)) continue;
      const keysOfParent: string[] = [];
      for (const entry of value) {
        if (typeof entry !== "string" || !validKey(entry)) continue;
        if (!keysOfParent.includes(entry)) keysOfParent.push(entry);
        if (keysOfParent.length >= MAX_ORDER) break;
      }
      if (keysOfParent.length) order.set(parentKey, keysOfParent);
      keys += 1;
    }
  }
  return { shape, order };
}

export function serializeArrange(arrange: MapArrange): string {
  const order: Record<string, readonly string[]> = {};
  for (const [key, value] of arrange.order) {
    if (value.length) order[key] = value;
  }
  return JSON.stringify({ shape: arrange.shape, order });
}

export function readArrange(): MapArrange {
  try {
    if (typeof window === "undefined") return defaultArrange();
    return parseArrange(window.localStorage.getItem(ARRANGE_STORAGE_KEY));
  } catch {
    return defaultArrange();
  }
}

export function writeArrange(arrange: MapArrange): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(ARRANGE_STORAGE_KEY, serializeArrange(arrange));
  } catch {
    // Storage is blocked: the map simply falls back to data order next session.
  }
}

/** What the order needs from a card: its box on the canvas. */
interface ArrangeBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Boxes = ReadonlyMap<string, ArrangeBox>;

function centreOf(box: ArrangeBox): { x: number; y: number } {
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

/**
 * Order sibling keys the way they sit on the canvas now.
 *
 * The axis follows the shape being applied: "bagan" reads left to right (x), the two
 * sideways shapes read top to bottom (y). The other axis breaks ties, so switching
 * between a row and a column keeps the order the previous shape had. Keys without a
 * box (folded or hidden cards) stay at the end in forest order.
 */
export function sortByPosition(
  keys: readonly string[],
  boxes: Boxes,
  shape: MapTidyShape,
): string[] {
  const sideways = shape !== "bagan";
  return keys
    .map((key, index) => {
      const box = boxes.get(key);
      const centre = box ? centreOf(box) : null;
      return {
        key,
        index,
        primary: centre ? (sideways ? centre.y : centre.x) : Number.POSITIVE_INFINITY,
        secondary: centre ? (sideways ? centre.x : centre.y) : Number.POSITIVE_INFINITY,
      };
    })
    .sort((left, right) => {
      if (left.primary !== right.primary) {
        return left.primary === Number.POSITIVE_INFINITY
          ? 1
          : right.primary === Number.POSITIVE_INFINITY
            ? -1
            : left.primary - right.primary;
      }
      if (left.secondary !== right.secondary) {
        return left.secondary === Number.POSITIVE_INFINITY
          ? 1
          : right.secondary === Number.POSITIVE_INFINITY
            ? -1
            : left.secondary - right.secondary;
      }
      return left.index - right.index;
    })
    .map((entry) => entry.key);
}

/**
 * Read the sibling order of the whole forest off the current canvas boxes: the
 * top level under `""`, then every card with its subgroups and chats.
 */
export function positionOrder(
  roots: readonly MapBranch[],
  boxes: Boxes,
  shape: MapTidyShape,
): Map<string, readonly string[]> {
  const order = new Map<string, readonly string[]>();
  order.set(
    "",
    sortByPosition(
      roots.map((branch) => branchKey(branch)),
      boxes,
      shape,
    ),
  );
  const walk = (branch: MapBranch) => {
    order.set(
      branchKey(branch),
      sortByPosition(
        [
          ...branch.children.map((child) => branchKey(child)),
          ...branch.chats.map((task) => taskKey(task.id)),
        ],
        boxes,
        shape,
      ),
    );
    branch.children.forEach(walk);
  };
  roots.forEach(walk);
  return order;
}
