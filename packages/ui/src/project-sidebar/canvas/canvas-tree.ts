/**
 * Fungu: aturan pohon kanvas sebagai fungsi murni (docs/fungu/pohon-kanvas.md §Aturan pohon).
 * Tidak mengenal posisi, store, atau React; `canvas-model.ts` memakainya sebelum tata letak.
 */
import type { CanvasParents } from "@/project-sidebar/canvas/canvas-tree-store.js";

export interface CanvasTreeEntry {
  key: string;
  /** Kelompok, project, dan Tanpa proyek bisa punya anak; chat, draf, dan catatan selalu daun. */
  holdsChildren: boolean;
  /** Induk bila user belum memindahkan node ini. */
  defaultParent: string | null;
}

export interface CanvasTree {
  /** Urutan anak mengikuti urutan entri; kunci `null` = akar. */
  childrenOf: ReadonlyMap<string | null, readonly string[]>;
  parentOf: ReadonlyMap<string, string | null>;
}

/**
 * Menyusun pohon dari node yang ada. `isHiddenParent` membedakan induk yang hanya lepas fokus
 * (turunannya ikut hilang) dari induk yang datanya sudah tidak ada (anaknya naik ke akar, supaya
 * tidak hilang diam-diam).
 */
export function buildCanvasTree(
  entries: readonly CanvasTreeEntry[],
  parents: CanvasParents,
  isHiddenParent: (key: string) => boolean,
): CanvasTree {
  const byKey = new Map(entries.map((entry) => [entry.key, entry]));
  const wanted = (entry: CanvasTreeEntry): string | null => {
    const stored = parents[entry.key];
    return stored === undefined ? entry.defaultParent : stored;
  };

  const parentOf = new Map<string, string | null>();
  for (const entry of entries) {
    const parent = wanted(entry);
    if (parent === null || byKey.get(parent)?.holdsChildren) parentOf.set(entry.key, parent);
    else if (!isHiddenParent(parent)) parentOf.set(entry.key, null);
  }

  // Dua jendela bisa saling memindahkan kelompok sehingga data tersimpan membentuk lingkaran.
  // Putuskan di node pertama yang ditemui supaya isinya tetap bisa dijangkau dari akar.
  for (const entry of entries) {
    const seen = new Set<string>([entry.key]);
    let parent = parentOf.get(entry.key) ?? null;
    while (parent !== null) {
      if (seen.has(parent)) {
        parentOf.set(entry.key, null);
        break;
      }
      seen.add(parent);
      parent = parentOf.get(parent) ?? null;
    }
  }

  const childrenOf = new Map<string | null, string[]>();
  for (const entry of entries) {
    const parent = parentOf.get(entry.key);
    if (parent === undefined) continue;
    const siblings = childrenOf.get(parent);
    if (siblings) siblings.push(entry.key);
    else childrenOf.set(parent, [entry.key]);
  }

  // Node di bawah induk tersembunyi tidak terjangkau dari akar; buang supaya parentOf hanya berisi
  // node yang benar-benar ada di pohon.
  const reachable = new Set(canvasDescendants({ childrenOf }, null));
  for (const key of parentOf.keys()) if (!reachable.has(key)) parentOf.delete(key);
  for (const key of childrenOf.keys()) {
    if (key !== null && !reachable.has(key)) childrenOf.delete(key);
  }
  return { childrenOf, parentOf };
}

/** Semua turunan `key` (tanpa `key`), urut dari atas ke bawah. `null` = seluruh pohon. */
export function canvasDescendants(
  tree: Pick<CanvasTree, "childrenOf">,
  key: string | null,
): string[] {
  const result: string[] = [];
  const visit = (parent: string | null) => {
    for (const child of tree.childrenOf.get(parent) ?? []) {
      result.push(child);
      visit(child);
    }
  };
  visit(key);
  return result;
}

/** Jalur dari akar sampai `key` (termasuk `key`); kosong bila node tidak ada di pohon. */
export function canvasPath(tree: Pick<CanvasTree, "parentOf">, key: string | null): string[] {
  const path: string[] = [];
  let current = key;
  while (current !== null) {
    const parent = tree.parentOf.get(current);
    if (parent === undefined) return [];
    path.unshift(current);
    current = parent;
  }
  return path;
}

/** Tujuan yang sah: bukan dirinya sendiri dan bukan turunannya. */
export function canMoveCanvasNode(
  tree: Pick<CanvasTree, "parentOf">,
  key: string,
  target: string | null,
): boolean {
  return target === null || (tree.parentOf.has(target) && !canvasPath(tree, target).includes(key));
}
