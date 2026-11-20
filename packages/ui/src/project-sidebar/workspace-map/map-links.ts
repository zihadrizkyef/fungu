import { MAP_UNASSIGNED_KEY } from "./model.js";
import {
  groupById,
  scopeOfGroup,
  subtreeGroupIds,
  type MapGroupState,
} from "./group-store.js";

/**
 * Free-form links of the map (T-261).
 *
 * The map organises cards as a forest: a group/project holds groups, projects and
 * chats. This module owns the *display* side of that forest that the wire drag
 * needs: which edge of each card a wire attaches to, and which node may become the
 * child of which. Mutating the forest itself still goes through the pure helpers of
 * `group-store.ts`; this module only answers "boleh tidak, dan di sisi mana".
 *
 * Positions are never part of a link: connecting two cards must not move either of
 * them, so links carry no coordinates at all.
 *
 * Pure module apart from the guarded localStorage helpers; everything else is
 * unit-tested.
 */

export type MapLinkSide = "top" | "right" | "bottom" | "left";

/** An attachment point on one card: an edge plus a position along it (0..1). */
export interface MapLinkPort {
  side: MapLinkSide;
  /** 0 = top/left corner, 1 = bottom/right corner. */
  t: number;
}

/** The two ends of one wire: the parent's port and the child's port. */
export interface MapLinkPortPair {
  from: MapLinkPort;
  to: MapLinkPort;
}

/** Old links have no stored ports; they keep the legacy right → left look. */
export const DEFAULT_LINK_PORTS: MapLinkPortPair = {
  from: { side: "right", t: 0.5 },
  to: { side: "left", t: 0.5 },
};

/**
 * Tidy "bagan" shape (T-262): the parent sits above its children, so the default wire
 * drops out of the parent's bottom edge into the child's top edge.
 */
export const BAGAN_LINK_PORTS: MapLinkPortPair = {
  from: { side: "bottom", t: 0.5 },
  to: { side: "top", t: 0.5 },
};

/** Keep a dot out of the rounded corners of a card. */
export const LINK_PORT_T_MIN = 0.08;
export const LINK_PORT_T_MAX = 0.92;

/** Arrowheads stop this far from the child's edge so they do not sink into the card. */
export const LINK_ARROW_GAP = 6;

/**
 * How far *inside* the card an edge still counts as hovered (px). The dot sits on
 * the border; deeper inside the card the title/content takes over (select, rename).
 * The whole edge counts, not just a middle circle (revision 2026-11-20).
 */
export const LINK_EDGE_INSIDE_BAND = 8;

/**
 * How far *outside* the border the edge still counts as hovered (px). Covers the
 * outer half of the dot plus a little approach room, so the dot stays reachable
 * from outside the card.
 */
export const LINK_EDGE_OUTSIDE_BAND = 10;

/**
 * How far *outside* a card the pointer may be and still count as over it while a
 * wire is being dragged (px). The target ring appears at that distance already, so
 * dropping just beside a card still attaches to it.
 */
export const LINK_TARGET_MARGIN = 16;

export const LINK_PORTS_STORAGE_KEY = "fungu:project-map:links";

const MAX_PORTS = 2_000;
const MAX_KEY_LENGTH = 400;

const SIDES: ReadonlySet<string> = new Set(["top", "right", "bottom", "left"]);

export function clampPortT(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(Math.max(value, LINK_PORT_T_MIN), LINK_PORT_T_MAX);
}

function cleanPort(value: unknown): MapLinkPort | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const side = record.side;
  if (typeof side !== "string" || !SIDES.has(side)) return null;
  if (typeof record.t !== "number" || !Number.isFinite(record.t)) return null;
  return { side: side as MapLinkSide, t: clampPortT(record.t) };
}

export interface MapLinkPortsState {
  /** Child card key → the ports of the single wire that points at it. */
  ports: Record<string, MapLinkPortPair>;
}

export const EMPTY_LINK_PORTS: MapLinkPortsState = { ports: {} };

function cleanKey(value: string): boolean {
  return value.length > 0 && value.length <= MAX_KEY_LENGTH;
}

/** Parse stored ports; corrupt entries are dropped, never fatal. */
export function parseLinkPorts(raw: string | null): MapLinkPortsState {
  if (raw === null || raw.trim() === "") return EMPTY_LINK_PORTS;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return EMPTY_LINK_PORTS;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return EMPTY_LINK_PORTS;
  }
  const ports = (parsed as Record<string, unknown>).ports;
  if (typeof ports !== "object" || ports === null || Array.isArray(ports)) {
    return EMPTY_LINK_PORTS;
  }
  const out: Record<string, MapLinkPortPair> = {};
  for (const [key, value] of Object.entries(ports as Record<string, unknown>)) {
    if (!cleanKey(key)) continue;
    if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
    const record = value as Record<string, unknown>;
    const from = cleanPort(record.from);
    const to = cleanPort(record.to);
    if (from && to) out[key] = { from, to };
  }
  const entries = Object.entries(out);
  return {
    ports:
      entries.length <= MAX_PORTS ? out : Object.fromEntries(entries.slice(entries.length - MAX_PORTS)),
  };
}

export function serializeLinkPorts(state: MapLinkPortsState): string {
  return JSON.stringify(state);
}

export function readLinkPorts(): MapLinkPortsState {
  try {
    if (typeof window === "undefined") return EMPTY_LINK_PORTS;
    return parseLinkPorts(window.localStorage.getItem(LINK_PORTS_STORAGE_KEY));
  } catch {
    return EMPTY_LINK_PORTS;
  }
}

export function writeLinkPorts(state: MapLinkPortsState): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(LINK_PORTS_STORAGE_KEY, serializeLinkPorts(state));
  } catch {
    // Storage is blocked: every wire falls back to the default ports next session.
  }
}

export function portsFor(state: MapLinkPortsState, childKey: string): MapLinkPortPair {
  return state.ports[childKey] ?? DEFAULT_LINK_PORTS;
}

export function setLinkPorts(
  state: MapLinkPortsState,
  childKey: string,
  pair: MapLinkPortPair,
): MapLinkPortsState {
  if (!cleanKey(childKey)) return state;
  const next: MapLinkPortPair = {
    from: { side: pair.from.side, t: clampPortT(pair.from.t) },
    to: { side: pair.to.side, t: clampPortT(pair.to.t) },
  };
  const entry: Record<string, MapLinkPortPair> = { [childKey]: next };
  const merged = { ...state.ports, ...entry };
  const entries = Object.entries(merged);
  return {
    ports:
      entries.length <= MAX_PORTS ? merged : Object.fromEntries(entries.slice(entries.length - MAX_PORTS)),
  };
}

export function clearLinkPorts(state: MapLinkPortsState, childKey: string): MapLinkPortsState {
  if (!(childKey in state.ports)) return state;
  const ports = { ...state.ports };
  delete ports[childKey];
  return { ports };
}

/** Ports as a Map for the wire layer; rebuilt when the store changes. */
export function linkPortsMap(state: MapLinkPortsState): Map<string, MapLinkPortPair> {
  return new Map(Object.entries(state.ports));
}

/* ------------------------------------------------------------------ */
/* Link rules                                                          */
/* ------------------------------------------------------------------ */

export type MapLinkNodeKind = "group" | "project" | "task" | "other";

/** What the rules need to know about one card; built from the map layout. */
export interface MapLinkNode {
  key: string;
  kind: MapLinkNodeKind;
  /** Group id, for `kind === "group"`. */
  groupId?: string;
  /** Project key, for a project or the owning project of a chat. */
  projectKey?: string;
  /** Upstream task id, for `kind === "task"`. */
  taskId?: string;
}

export type MapLinkRefusal =
  | "same"
  | "source-not-parent"
  | "target-not-child"
  | "unknown"
  | "cycle"
  | "group-holds-project"
  | "project-in-project"
  | "chat-scope"
  | "chat-under-project"
  | "already-root";

export type MapLinkPlan =
  | {
      ok: true;
      /** The target group becomes a child of the source group. */
      kind: "group-under-group";
      childGroupId: string;
      parentGroupId: string;
      childKey: string;
      parentKey: string;
    }
  | {
      ok: true;
      /** The target project becomes a child of the source group. */
      kind: "project-under-group";
      /** Project being moved (the target card). */
      projectKey: string;
      /** Group receiving it (the source card). */
      groupId: string;
      childKey: string;
      parentKey: string;
    }
  | {
      ok: true;
      /** The target group becomes a child of the source project's scope. */
      kind: "group-under-project";
      /** Group being moved (the target card). */
      groupId: string;
      /** Project receiving it (the source card). */
      projectKey: string;
      childKey: string;
      parentKey: string;
    }
  | {
      ok: true;
      /** The target chat is displayed inside the source group. */
      kind: "chat-in-group";
      taskId: string;
      groupId: string;
      childKey: string;
      parentKey: string;
    }
  | { ok: false; reason: MapLinkRefusal };

const refused = (reason: MapLinkRefusal): MapLinkPlan => ({ ok: false, reason });

/** True when the group subtree still holds a project (a project cannot go inside one). */
function subtreeHoldsProject(state: MapGroupState, groupId: string): boolean {
  const below = subtreeGroupIds(state, groupId);
  return Object.values(state.projectGroup).some((groupIdOfProject) =>
    below.has(groupIdOfProject),
  );
}

/**
 * Can `source` become the parent of `target`? One node has one parent, so the plan
 * is absolute: applying it re-parents `target` (and its subtree) under `source`.
 */
export function planLink(
  state: MapGroupState,
  source: MapLinkNode,
  target: MapLinkNode,
): MapLinkPlan {
  if (source.key === target.key) return refused("same");
  if (source.kind !== "group" && source.kind !== "project") return refused("source-not-parent");
  if (target.kind === "other") return refused("target-not-child");

  if (source.kind === "group" && target.kind === "group") {
    const parentGroupId = source.groupId;
    const childGroupId = target.groupId;
    if (!parentGroupId || !childGroupId || !groupById(state, childGroupId)) {
      return refused("unknown");
    }
    // The new parent sits inside the group being moved: that would be a cycle.
    if (subtreeGroupIds(state, childGroupId).has(parentGroupId)) return refused("cycle");
    return {
      ok: true,
      kind: "group-under-group",
      childGroupId,
      parentGroupId,
      childKey: target.key,
      parentKey: source.key,
    };
  }

  if (source.kind === "group" && target.kind === "project") {
    const groupId = source.groupId;
    const projectKey = target.projectKey;
    if (!groupId || !projectKey) return refused("unknown");
    // Projects only live in map-level groups; a scoped group is already in a project.
    if (scopeOfGroup(state, groupId) !== null) return refused("project-in-project");
    return {
      ok: true,
      kind: "project-under-group",
      projectKey,
      groupId,
      childKey: target.key,
      parentKey: source.key,
    };
  }

  if (source.kind === "project" && target.kind === "group") {
    const groupId = target.groupId;
    const projectKey = source.projectKey;
    if (!groupId || !projectKey || !groupById(state, groupId)) return refused("unknown");
    // A group that still holds a project would bring that project under a project.
    if (subtreeHoldsProject(state, groupId)) return refused("group-holds-project");
    return {
      ok: true,
      kind: "group-under-project",
      groupId,
      projectKey,
      childKey: target.key,
      parentKey: source.key,
    };
  }

  if (source.kind === "group" && target.kind === "task") {
    const groupId = source.groupId;
    const taskId = target.taskId;
    if (!groupId || !taskId) return refused("unknown");
    if (scopeOfGroup(state, groupId) !== (target.projectKey ?? MAP_UNASSIGNED_KEY)) {
      return refused("chat-scope");
    }
    return {
      ok: true,
      kind: "chat-in-group",
      taskId,
      groupId,
      childKey: target.key,
      parentKey: source.key,
    };
  }

  // Project → project, project → chat, chat → anything.
  return refused(target.kind === "task" ? "chat-under-project" : "project-in-project");
}

/** Can the wire that points at this node be pulled off? */
export type MapDetachPlan =
  | { ok: true; kind: "group-to-root"; groupId: string; childKey: string }
  | { ok: true; kind: "project-to-root"; projectKey: string; childKey: string }
  | { ok: true; kind: "chat-release"; taskId: string; childKey: string }
  | { ok: false; reason: MapLinkRefusal };

export function planDetach(state: MapGroupState, node: MapLinkNode): MapDetachPlan {
  if (node.kind === "group") {
    const group = node.groupId ? groupById(state, node.groupId) : undefined;
    if (!group) return { ok: false, reason: "unknown" };
    if (!group.parentId && !group.projectKey) return { ok: false, reason: "already-root" };
    return { ok: true, kind: "group-to-root", groupId: group.id, childKey: node.key };
  }
  if (node.kind === "project") {
    if (!node.projectKey || !state.projectGroup[node.projectKey]) {
      return { ok: false, reason: "already-root" };
    }
    return {
      ok: true,
      kind: "project-to-root",
      projectKey: node.projectKey,
      childKey: node.key,
    };
  }
  if (node.kind === "task") {
    const taskId = node.taskId;
    if (!taskId || !state.chatGroup[taskId]) return { ok: false, reason: "already-root" };
    return { ok: true, kind: "chat-release", taskId, childKey: node.key };
  }
  return { ok: false, reason: "target-not-child" };
}

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

export interface MapLinkBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MapPortAnchor {
  x: number;
  y: number;
  /** Outward normal of the edge, used for the bezier control points. */
  nx: number;
  ny: number;
}

/** Point on a card's edge, `gap` px outside it along the edge normal. */
export function portAnchor(box: MapLinkBox, port: MapLinkPort, gap = 0): MapPortAnchor {
  const t = clampPortT(port.t);
  switch (port.side) {
    case "top":
      return { x: box.x + box.w * t, y: box.y - gap, nx: 0, ny: -1 };
    case "bottom":
      return { x: box.x + box.w * t, y: box.y + box.h + gap, nx: 0, ny: 1 };
    case "left":
      return { x: box.x - gap, y: box.y + box.h * t, nx: -1, ny: 0 };
    default:
      return { x: box.x + box.w + gap, y: box.y + box.h * t, nx: 1, ny: 0 };
  }
}

/** Nearest edge of a card to a point, with the pointer's projection along it. */
export interface MapEdgeHit {
  side: MapLinkSide;
  /** Distance from the pointer to that edge, in world px. */
  distance: number;
  /** Length of the edge, in world px. */
  length: number;
  /** Pointer projection measured from the start (top/left) of the edge, in world px. */
  along: number;
}

export function nearestEdge(box: MapLinkBox, x: number, y: number): MapEdgeHit {
  const edges: Array<{ side: MapLinkSide; distance: number }> = [
    { side: "left", distance: x - box.x },
    { side: "right", distance: box.x + box.w - x },
    { side: "top", distance: y - box.y },
    { side: "bottom", distance: box.y + box.h - y },
  ];
  let best = edges[0]!;
  for (const edge of edges) if (edge.distance < best.distance) best = edge;
  const horizontal = best.side === "top" || best.side === "bottom";
  return {
    side: best.side,
    distance: best.distance,
    length: horizontal ? box.w : box.h,
    along: horizontal ? x - box.x : y - box.y,
  };
}

/** The single port of an edge: its midpoint. */
export function middlePort(side: MapLinkSide): MapLinkPort {
  return { side, t: 0.5 };
}

/**
 * Connect-dot hover by position: the pointer is near *any* point of an edge, not
 * only near the middle. The dot still sits at the middle of the edge; the rest of
 * the edge keeps its resize handle, and only the dot element starts a wire
 * (revised 2026-11-20, user: "hover edge → dot muncul, walau mouse tidak di atas
 * dot"). A band on both sides of the border keeps the dot reachable from outside;
 * deeper inside the card the title/content wins again.
 */
export function linkEdgeHover(
  box: MapLinkBox,
  x: number,
  y: number,
): { port: MapLinkPort; side: MapLinkSide } | null {
  const hit = nearestEdge(box, x, y);
  const band = hit.distance >= 0 ? LINK_EDGE_INSIDE_BAND : LINK_EDGE_OUTSIDE_BAND;
  if (Math.abs(hit.distance) > band) return null;
  return { port: middlePort(hit.side), side: hit.side };
}

/**
 * Wire between two arbitrary ports: a cubic bezier whose control points leave each
 * edge along its own normal, so any side pair (right → top, bottom → left, …) gets
 * a readable curve.
 *
 * `fromInset` pushes the start outward (a card with a fold dot starts its wires at
 * the dot, `MAP_FOLD_DOT_X`); `endGap` keeps the arrowhead off the child edge.
 */
export function linkWirePath(
  fromBox: MapLinkBox,
  fromPort: MapLinkPort,
  toBox: MapLinkBox,
  toPort: MapLinkPort,
  options: { fromInset?: number; endGap?: number } = {},
): string {
  const a = portAnchor(fromBox, fromPort, options.fromInset ?? 0);
  const b = portAnchor(toBox, toPort, options.endGap ?? LINK_ARROW_GAP);
  const distance = Math.hypot(b.x - a.x, b.y - a.y);
  const control = Math.max(28, Math.min(140, distance * 0.45));
  return [
    `M${a.x},${a.y}`,
    `C${a.x + a.nx * control},${a.y + a.ny * control}`,
    `${b.x + b.nx * control},${b.y + b.ny * control}`,
    `${b.x},${b.y}`,
  ].join(" ");
}
