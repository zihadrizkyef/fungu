/**
 * Fungu: store pohon kanvas (docs/fungu/pohon-kanvas.md §Pemilik state).
 *
 * Satu-satunya penulis kelompok, induk node, dan cabang aktif. Hanya localStorage perangkat ini;
 * tidak menyentuh Host, DB, protokol, atau daftar fokus. Memindahkan chat di sini tidak mengubah
 * project aslinya.
 */
import { create } from "zustand";
import { getSafeLocalStorage } from "@/lib/browserEnvironment.js";
import { withCanvasColor, type CanvasColor } from "@/project-sidebar/canvas/canvas-color.js";

export interface CanvasGroup {
  id: string;
  /** Scope kanvas = Host; nilainya sama dengan `storageScope` tata letak kanvas. */
  scope: string;
  name: string;
  /** Fungu: tidak ada = blok netral bawaan. */
  color?: CanvasColor;
  createdAt: number;
}

/** Kunci node → kunci induk. `null` = sengaja di akar; tidak ada entri = induk bawaan. */
export type CanvasParents = Readonly<Record<string, string | null>>;

const STORAGE_KEY = "fungu-canvas-tree";
const NO_PARENTS: CanvasParents = {};

interface CanvasTreeData {
  groups: CanvasGroup[];
  /** Per scope. */
  parents: Record<string, CanvasParents>;
  /** Cabang aktif per scope; `null`/tidak ada = Semua. */
  branches: Record<string, string | null>;
}

/** Yang dibutuhkan untuk mengurungkan hapus kelompok: kelompok dan induk lama semua yang berubah. */
export interface RemovedCanvasGroup {
  group: CanvasGroup;
  parents: Record<string, string | null | undefined>;
}

/** Kelompok tujuan "Chat baru di sini"; kunci chat baru ada setelah pesan pertama dikirim. */
export interface PendingCanvasChat {
  parent: string;
  projectKey: string | null;
}

export interface CanvasTreeState extends CanvasTreeData {
  /** Permintaan sesi ini, tidak dipersist: node yang harus ditampilkan kanvas. */
  revealRequest: string | null;
  requestReveal: (key: string | null) => void;
  /** Tidak dipersist; satu slot, permintaan terakhir menang. */
  pendingChat: PendingCanvasChat | null;
  setPendingChat: (pending: PendingCanvasChat | null) => void;
  takePendingChat: () => PendingCanvasChat | null;
  /** `members` langsung menjadi isi kelompok dalam satu penulisan. */
  addGroup: (
    scope: string,
    name: string,
    parent: string | null,
    members?: readonly string[],
  ) => CanvasGroup;
  renameGroup: (id: string, name: string) => void;
  /** `undefined` = warna bawaan. */
  setGroupColor: (id: string, color: CanvasColor | undefined) => void;
  /** Isi kelompok naik ke induk kelompok; tidak ada isi yang dihapus. */
  removeGroup: (id: string) => RemovedCanvasGroup | null;
  restoreGroup: (removed: RemovedCanvasGroup) => void;
  /** `undefined` = kembali ke induk bawaan. Pemanggil wajib menolak siklus lebih dulu. */
  setParent: (scope: string, key: string, parent: string | null | undefined) => void;
  /** Sama dengan `setParent` untuk beberapa node dalam satu penulisan. */
  setParents: (scope: string, changes: Record<string, string | null | undefined>) => void;
  setBranch: (scope: string, branch: string | null) => void;
}

export function canvasGroupKey(id: string): string {
  return `group:${id}`;
}

export function selectCanvasParents(state: CanvasTreeState, scope: string): CanvasParents {
  return state.parents[scope] ?? NO_PARENTS;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCanvasGroup(value: unknown): value is CanvasGroup {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.scope === "string" &&
    typeof value.name === "string" &&
    typeof value.createdAt === "number" &&
    Number.isFinite(value.createdAt)
  );
}

function readKeyMap(value: unknown): Record<string, string | null> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string | null] =>
        entry[1] === null || typeof entry[1] === "string",
    ),
  );
}

/** Entri rusak dibuang satu per satu supaya satu data buruk tidak mengosongkan seluruh pohon. */
function parseTree(raw: string | null | undefined): CanvasTreeData {
  const empty: CanvasTreeData = { groups: [], parents: {}, branches: {} };
  if (!raw) return empty;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return empty;
    return {
      groups: Array.isArray(parsed.groups)
        ? parsed.groups.filter(isCanvasGroup).map((group) => withCanvasColor(group, group.color))
        : [],
      parents: isRecord(parsed.parents)
        ? Object.fromEntries(
            Object.entries(parsed.parents).map(([scope, map]) => [scope, readKeyMap(map)]),
          )
        : {},
      branches: readKeyMap(parsed.branches),
    };
  } catch {
    return empty;
  }
}

function readStoredTree(): CanvasTreeData {
  try {
    return parseTree(getSafeLocalStorage()?.getItem(STORAGE_KEY));
  } catch {
    return parseTree(null);
  }
}

function persistTree({ groups, parents, branches }: CanvasTreeData): void {
  try {
    getSafeLocalStorage()?.setItem(STORAGE_KEY, JSON.stringify({ groups, parents, branches }));
  } catch {
    /* Mode privat atau storage penuh: pohon tetap hidup di memori jendela ini. */
  }
}

function withParents(
  current: CanvasParents | undefined,
  changes: Record<string, string | null | undefined>,
): CanvasParents {
  const next: Record<string, string | null> = { ...current };
  for (const [key, parent] of Object.entries(changes)) {
    if (parent === undefined) delete next[key];
    else next[key] = parent;
  }
  return next;
}

export const useCanvasTreeStore = create<CanvasTreeState>()((set, get) => {
  const commit = (changes: Partial<CanvasTreeData>) => {
    set(changes);
    persistTree(get());
  };
  return {
    ...readStoredTree(),
    revealRequest: null,
    requestReveal: (key) => set({ revealRequest: key }),
    pendingChat: null,
    setPendingChat: (pending) => set({ pendingChat: pending }),
    takePendingChat: () => {
      const pending = get().pendingChat;
      if (pending) set({ pendingChat: null });
      return pending;
    },
    addGroup: (scope, name, parent, members = []) => {
      const group: CanvasGroup = { id: crypto.randomUUID(), scope, name, createdAt: Date.now() };
      const { groups, parents } = get();
      const key = canvasGroupKey(group.id);
      commit({
        groups: [...groups, group],
        parents: {
          ...parents,
          [scope]: withParents(parents[scope], {
            ...Object.fromEntries(members.map((member) => [member, key])),
            [key]: parent,
          }),
        },
      });
      return group;
    },
    renameGroup: (id, name) => {
      const { groups } = get();
      if (!groups.some((group) => group.id === id && group.name !== name)) return;
      commit({ groups: groups.map((group) => (group.id === id ? { ...group, name } : group)) });
    },
    setGroupColor: (id, color) => {
      const { groups } = get();
      if (!groups.some((group) => group.id === id && group.color !== color)) return;
      commit({
        groups: groups.map((group) => (group.id === id ? withCanvasColor(group, color) : group)),
      });
    },
    removeGroup: (id) => {
      const { groups, parents } = get();
      const group = groups.find((item) => item.id === id);
      if (!group) return null;
      const key = canvasGroupKey(id);
      const scoped = parents[group.scope] ?? NO_PARENTS;
      const target = scoped[key] ?? null;
      const before: RemovedCanvasGroup["parents"] = { [key]: scoped[key] };
      const changes: RemovedCanvasGroup["parents"] = { [key]: undefined };
      for (const [child, parent] of Object.entries(scoped)) {
        if (parent !== key) continue;
        before[child] = parent;
        changes[child] = target;
      }
      commit({
        groups: groups.filter((item) => item.id !== id),
        parents: { ...parents, [group.scope]: withParents(scoped, changes) },
      });
      return { group, parents: before };
    },
    restoreGroup: ({ group, parents: before }) => {
      const { groups, parents } = get();
      if (groups.some((item) => item.id === group.id)) return;
      commit({
        groups: [...groups, group],
        parents: { ...parents, [group.scope]: withParents(parents[group.scope], before) },
      });
    },
    setParent: (scope, key, parent) => {
      const { parents } = get();
      if (parents[scope]?.[key] === parent) return;
      commit({ parents: { ...parents, [scope]: withParents(parents[scope], { [key]: parent }) } });
    },
    setParents: (scope, changes) => {
      const { parents } = get();
      commit({ parents: { ...parents, [scope]: withParents(parents[scope], changes) } });
    },
    setBranch: (scope, branch) => {
      const { branches } = get();
      if ((branches[scope] ?? null) === branch) return;
      commit({ branches: { ...branches, [scope]: branch } });
    },
  };
});

// Jendela lain menulis → jendela ini hanya mengganti state memori, tidak menulis balik. Cabang aktif
// sengaja tidak ikut: tiap jendela boleh berada di cabang berbeda (docs/fungu/pohon-kanvas.md).
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    const { groups, parents } = parseTree(event.newValue);
    useCanvasTreeStore.setState({ groups, parents });
  });
}
