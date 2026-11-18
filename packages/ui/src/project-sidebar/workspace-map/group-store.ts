/**
 * Fungu group tree for the map (T-174): synthetic, nested containers drawn above the
 * upstream projects. Stored in `localStorage` under `fungu:project-map:groups` — the
 * same Fungu display storage as the camera, layout and expanded sets (K-79). Upstream
 * keeps every task/project fact; this store only says "the user organised it like
 * this", so it does not sync across machines and upstream views never see it.
 *
 * A group is either map-level (holds groups and projects) or scoped to one project
 * branch (holds that project's chats and subgroups — the promise made by the
 * disabled "tambah subgrup" entry in T-184). The scope is inherited through the
 * parent chain, so moving a subtree rescopes it wholesale. A chat may only be
 * displayed inside a group whose scope matches the chat's own project; the claim is
 * dropped silently when it stops matching, never blocking the upstream truth.
 *
 * Pure parsing/normalising/CRUD, plus guarded read/write helpers. Nothing here
 * imports `model.ts` — the model imports this one.
 */

export const GROUPS_STORAGE_KEY = "fungu:project-map:groups";

/** One synthetic group card on the map. */
export interface MapGroup {
  id: string;
  name: string;
  /** Parent group, or null when the group sits directly in a container below. */
  parentId: string | null;
  /**
   * Project scope, set only when the group's parent container is a project branch
   * (or the unassigned placeholder). Subgroups inherit it through the parent chain.
   */
  projectKey?: string | null;
  /** Working directory of the group; new chats created inside inherit it (K-20). */
  folder?: string;
  /** Starred for "Fokus hari ini" (T-244, legacy node `bintang`); Fungu display data. */
  pinned?: boolean;
  /** Order among siblings; new siblings are appended. */
  position: number;
}

/** Everything the map stores about its synthetic groups. */
export interface MapGroupState {
  groups: MapGroup[];
  /** Chat id → group id; honoured only while the group scope still matches. */
  chatGroup: Record<string, string>;
  /** Project key → group id (map-level groups only). */
  projectGroup: Record<string, string>;
}

/** Where a new or moved group lands. */
export type MapGroupParent =
  | { kind: "root" }
  | { kind: "group"; id: string }
  | { kind: "project"; projectKey: string };

export const EMPTY_GROUP_STATE: MapGroupState = { groups: [], chatGroup: {}, projectGroup: {} };

const MAX_GROUPS = 200;
const MAX_LINKS = 2_000;
const MAX_NAME_LENGTH = 200;
const MAX_FOLDER_LENGTH = 1_000;

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const clean = value.trim();
  return clean.length > 0 && clean.length <= max ? clean : null;
}

function cleanRecord(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (
      typeof key === "string" &&
      key.length > 0 &&
      typeof entry === "string" &&
      entry.length > 0
    ) {
      out[key] = entry;
    }
  }
  return out;
}

function parseGroups(value: unknown): MapGroup[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const groups: MapGroup[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id : null;
    const name = cleanText(record.name, MAX_NAME_LENGTH);
    if (!id || id.length > 100 || seen.has(id) || !name) continue;
    const parentId =
      typeof record.parentId === "string" && record.parentId.length > 0 ? record.parentId : null;
    const projectKey =
      typeof record.projectKey === "string" && record.projectKey.length > 0
        ? record.projectKey
        : null;
    const position =
      typeof record.position === "number" && Number.isFinite(record.position)
        ? Math.max(0, Math.floor(record.position))
        : groups.length;
    const folder = cleanText(record.folder, MAX_FOLDER_LENGTH) ?? undefined;
    seen.add(id);
    groups.push({
      id,
      name,
      parentId,
      projectKey,
      position,
      ...(folder ? { folder } : {}),
      ...(record.pinned === true ? { pinned: true } : {}),
    });
  }
  return groups.slice(0, MAX_GROUPS);
}

/** Cut parent cycles (a group that contains itself would never render) and dead links. */
function untangle(groups: MapGroup[]): MapGroup[] {
  const byId = new Map(groups.map((group) => [group.id, group]));
  return groups.map((group) => {
    const seen = new Set<string>([group.id]);
    let cursor = group.parentId ? byId.get(group.parentId) : undefined;
    while (cursor) {
      if (seen.has(cursor.id)) return { ...group, parentId: null, projectKey: null };
      seen.add(cursor.id);
      cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
    }
    return group;
  });
}

function capLinks(links: Record<string, string>, valid: (groupId: string) => boolean) {
  const entries = Object.entries(links).filter(([, groupId]) => valid(groupId));
  if (entries.length <= MAX_LINKS) return entries;
  return entries.slice(entries.length - MAX_LINKS);
}

/** Parse stored state; corrupt text or bad entries are dropped, not fatal. */
export function parseGroupState(raw: string | null): MapGroupState {
  if (raw === null || raw.trim() === "") return EMPTY_GROUP_STATE;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return EMPTY_GROUP_STATE;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return EMPTY_GROUP_STATE;
  }
  const record = parsed as Record<string, unknown>;
  const groups = untangle(parseGroups(record.groups));
  const ids = new Set(groups.map((group) => group.id));
  return {
    groups,
    chatGroup: Object.fromEntries(capLinks(cleanRecord(record.chatGroup), (id) => ids.has(id))),
    projectGroup: Object.fromEntries(
      capLinks(cleanRecord(record.projectGroup), (id) => ids.has(id)),
    ),
  };
}

export function serializeGroupState(state: MapGroupState): string {
  return JSON.stringify(state);
}

export function readGroupState(): MapGroupState {
  try {
    if (typeof window === "undefined") return EMPTY_GROUP_STATE;
    return parseGroupState(window.localStorage.getItem(GROUPS_STORAGE_KEY));
  } catch {
    return EMPTY_GROUP_STATE;
  }
}

export function writeGroupState(state: MapGroupState): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(GROUPS_STORAGE_KEY, serializeGroupState(state));
  } catch {
    // Storage is blocked: the groups simply reset next session.
  }
}

export function groupById(state: MapGroupState, id: string): MapGroup | undefined {
  return state.groups.find((group) => group.id === id);
}

/** Project scope of a group, walking up the parent chain (null = map level). */
export function scopeOfGroup(state: MapGroupState, id: string): string | null {
  let cursor = groupById(state, id);
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    if (cursor.projectKey) return cursor.projectKey;
    cursor = cursor.parentId ? groupById(state, cursor.parentId) : undefined;
  }
  return null;
}

/** Every group below (and including) the given one; cycle-safe. */
export function subtreeGroupIds(state: MapGroupState, id: string): Set<string> {
  const children = new Map<string, string[]>();
  for (const group of state.groups) {
    if (!group.parentId) continue;
    const list = children.get(group.parentId);
    if (list) list.push(group.id);
    else children.set(group.parentId, [group.id]);
  }
  const out = new Set<string>();
  const walk = (current: string) => {
    if (out.has(current)) return;
    out.add(current);
    for (const child of children.get(current) ?? []) walk(child);
  };
  walk(id);
  return out;
}

function maxSiblingPosition(groups: MapGroup[], parentId: string | null): number {
  return groups.reduce(
    (max, group) => (group.parentId === parentId ? Math.max(max, group.position) : max),
    -1,
  );
}

function nextPosition(state: MapGroupState, parent: MapGroupParent): number {
  if (parent.kind === "group") return maxSiblingPosition(state.groups, parent.id) + 1;
  return maxSiblingPosition(state.groups, null) + 1;
}

function parentFields(parent: MapGroupParent): Pick<MapGroup, "parentId" | "projectKey"> {
  switch (parent.kind) {
    case "root":
      return { parentId: null, projectKey: null };
    case "group":
      return { parentId: parent.id, projectKey: null };
    case "project":
      return { parentId: null, projectKey: parent.projectKey };
  }
}

export function createGroup(
  state: MapGroupState,
  input: { id: string; name: string; parent: MapGroupParent },
): MapGroupState {
  if (state.groups.length >= MAX_GROUPS) return state;
  if (input.parent.kind === "group" && !groupById(state, input.parent.id)) return state;
  const group: MapGroup = {
    id: input.id,
    name: input.name,
    ...parentFields(input.parent),
    position: nextPosition(state, input.parent),
  };
  return { ...state, groups: [...state.groups, group] };
}

export function renameGroup(state: MapGroupState, id: string, name: string): MapGroupState {
  const clean = name.trim();
  if (!clean || clean.length > MAX_NAME_LENGTH) return state;
  if (!groupById(state, id)) return state;
  return {
    ...state,
    groups: state.groups.map((group) => (group.id === id ? { ...group, name: clean } : group)),
  };
}

export function setGroupFolder(
  state: MapGroupState,
  id: string,
  folder: string | null,
): MapGroupState {
  if (!groupById(state, id)) return state;
  const clean = folder?.trim() || null;
  return {
    ...state,
    groups: state.groups.map((group) =>
      group.id === id
        ? {
            ...group,
            folder: clean && clean.length <= MAX_FOLDER_LENGTH ? clean : undefined,
          }
        : group,
    ),
  };
}

/** Star or unstar a group (T-244); an unstarred group drops the flag entirely. */
export function setGroupPinned(state: MapGroupState, id: string, pinned: boolean): MapGroupState {
  if (!groupById(state, id)) return state;
  return {
    ...state,
    groups: state.groups.map((group) => {
      if (group.id !== id) return group;
      const next: MapGroup = { ...group };
      if (pinned) next.pinned = true;
      else delete next.pinned;
      return next;
    }),
  };
}

/**
 * Move a group under a new parent. Refused when the target is inside the moved
 * subtree (a cycle) or when the group still holds projects and the target is a
 * project scope — projects never nest under projects.
 */
export function moveGroup(state: MapGroupState, id: string, parent: MapGroupParent): MapGroupState {
  const group = groupById(state, id);
  if (!group) return state;
  if (parent.kind === "group") {
    if (parent.id === id) return state;
    if (subtreeGroupIds(state, id).has(parent.id)) return state;
    if (!groupById(state, parent.id)) return state;
  }
  if (parent.kind === "project") {
    const holdsProject = Object.values(state.projectGroup).some((groupId) =>
      subtreeGroupIds(state, id).has(groupId),
    );
    if (holdsProject) return state;
  }
  return {
    ...state,
    groups: state.groups.map((item) =>
      item.id === id ? { ...item, ...parentFields(parent) } : item,
    ),
  };
}

/**
 * Delete a group: only the group itself is removed — its child groups move up one
 * level (inheriting the scope), and links that pointed at the deleted group fall
 * back to its parent group (or leave the tree when there is none). A stale link
 * that survives is ignored by the display rule, never blocking upstream truth.
 */
export function deleteGroup(state: MapGroupState, id: string): MapGroupState {
  const group = groupById(state, id);
  if (!group) return state;
  const parentId = group.parentId;
  const projectKey = group.projectKey ?? null;
  const groups = state.groups
    .filter((item) => item.id !== id)
    .map((item) =>
      item.parentId === id
        ? { ...item, parentId, projectKey: item.projectKey ?? projectKey }
        : item,
    );
  const remap = (links: Record<string, string>): Record<string, string> => {
    const next: Record<string, string> = {};
    for (const [key, groupId] of Object.entries(links)) {
      if (groupId === id) {
        if (parentId) next[key] = parentId;
      } else next[key] = groupId;
    }
    return next;
  };
  return {
    groups,
    chatGroup: remap(state.chatGroup),
    projectGroup: remap(state.projectGroup),
  };
}

/** Display a chat inside a group; the caller checked that the scope matches. */
export function claimChat(state: MapGroupState, taskId: string, groupId: string): MapGroupState {
  if (!groupById(state, groupId)) return state;
  if (state.chatGroup[taskId] === groupId) return state;
  return { ...state, chatGroup: { ...state.chatGroup, [taskId]: groupId } };
}

export function releaseChat(state: MapGroupState, taskId: string): MapGroupState {
  if (!(taskId in state.chatGroup)) return state;
  const chatGroup = { ...state.chatGroup };
  delete chatGroup[taskId];
  return { ...state, chatGroup };
}

export function moveProjectToGroup(
  state: MapGroupState,
  projectKey: string,
  groupId: string | null,
): MapGroupState {
  if (groupId === null) {
    if (!(projectKey in state.projectGroup)) return state;
    const projectGroup = { ...state.projectGroup };
    delete projectGroup[projectKey];
    return { ...state, projectGroup };
  }
  const target = groupById(state, groupId);
  if (!target || target.projectKey) return state; // map-level groups only
  if (state.projectGroup[projectKey] === groupId) return state;
  return { ...state, projectGroup: { ...state.projectGroup, [projectKey]: groupId } };
}

/**
 * Nearest working directory of a group chain: the group's own folder, else the
 * closest ancestor's. New chats created inside the group inherit it (legacy K-20).
 */
export function inheritedGroupFolder(state: MapGroupState, id: string): string | undefined {
  let cursor = groupById(state, id);
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    if (cursor.folder) return cursor.folder;
    cursor = cursor.parentId ? groupById(state, cursor.parentId) : undefined;
  }
  return undefined;
}

/** Nearest folder for a new chat inside a group, falling back to the project root. */
export function folderForNewChat(
  state: MapGroupState,
  groupId: string,
  projectPrimaryPath: string | undefined,
): string | undefined {
  return inheritedGroupFolder(state, groupId) ?? projectPrimaryPath;
}
