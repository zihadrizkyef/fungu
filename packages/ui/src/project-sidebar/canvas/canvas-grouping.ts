/**
 * Fungu: aturan mengelompokkan node lewat seret, kotak, dan centang (docs/fungu/pohon-kanvas.md
 * §Mengelompokkan tanpa hafalan). Fungsi murni: label di layar dan hasil saat dilepas memakai
 * rencana yang sama, sehingga keduanya tidak mungkin berbeda.
 */
import { promptDraftTitle } from "@/store/promptDraftStore.js";
import { readableTitleText } from "@zcode/shared/session-title-text";
import {
  firstPromptLine,
  type CanvasModel,
  type CanvasNode,
  type CanvasPoint,
} from "@/project-sidebar/canvas/canvas-model.js";
import {
  canMoveCanvasNode,
  canvasPath,
  type CanvasTree,
} from "@/project-sidebar/canvas/canvas-tree.js";

export type CanvasDropZone = "group" | "out";

export type CanvasDropPlan =
  /** `stay`: sudah anak target; node hanya kembali ke susunannya. */
  | { type: "into" | "stay" | "join"; target: string }
  | { type: "out"; keys: readonly string[] }
  | { type: "top" }
  | { type: "zone"; zone: CanvasDropZone };

type GroupingModel = Pick<CanvasModel, "tree" | "branch">;

/** Bila induk dan turunannya sama-sama dipilih, cukup induknya. Cabang aktif tidak bisa dipindah. */
export function topCanvasKeys({ tree, branch }: GroupingModel, keys: Iterable<string>): string[] {
  const chosen = new Set(keys);
  if (branch !== null) chosen.delete(branch);
  return [...chosen].filter((key) => {
    const path = canvasPath(tree, key);
    return path.length > 0 && !path.slice(0, -1).some((ancestor) => chosen.has(ancestor));
  });
}

/** Induk terdekat yang memuat semua node; null = akar. */
export function sharedCanvasParent(
  tree: Pick<CanvasTree, "parentOf">,
  keys: readonly string[],
): string | null {
  const [first = [], ...rest] = keys.map((key) => canvasPath(tree, key).slice(0, -1));
  return first.findLast((key) => rest.every((path) => path.includes(key))) ?? null;
}

/** Node yang masih punya induk untuk ditinggalkan. */
export function removableCanvasKeys(
  { tree, branch }: GroupingModel,
  keys: readonly string[],
): string[] {
  return keys.filter((key) => key !== branch && (tree.parentOf.get(key) ?? null) !== null);
}

/** Induk bersama langsung dari semua node, untuk menamai "Keluarkan dari …"; null bila campur. */
export function commonDirectParent(model: CanvasModel, keys: readonly string[]): CanvasNode | null {
  const parents = new Set(keys.map((key) => model.tree.parentOf.get(key) ?? null));
  const [only] = parents;
  return parents.size === 1 && only ? (model.allNodes.get(only) ?? null) : null;
}

export function planCanvasDrop(
  model: CanvasModel,
  keys: readonly string[],
  /** Node di bawah kursor, dari yang paling depan. */
  under: readonly string[],
  ctrl: boolean,
): CanvasDropPlan | null {
  const holdsChildren = (key: string) => {
    const kind = model.allNodes.get(key)?.kind;
    return kind === "group" || kind === "project";
  };
  const over = under.filter(
    (key) => !canvasPath(model.tree, key).some((ancestor) => keys.includes(ancestor)),
  );
  for (const key of over) {
    const kind = model.nodeByKey.get(key)?.kind;
    if (!kind || kind === "unassigned") continue;
    if (holdsChildren(key)) {
      if (!keys.every((item) => canMoveCanvasNode(model.tree, item, key))) continue;
      const stays = keys.every((item) => model.tree.parentOf.get(item) === key);
      return { type: stays ? "stay" : "into", target: key };
    }
    // Menaruh chat tepat di atas chat lain tidak punya arti lain, jadi langsung berarti kelompok.
    // Kelompok/project yang besar mudah lewat di atas chat saat digeser; itu butuh Ctrl.
    if (keys.includes(model.branch ?? "") || (!ctrl && keys.some(holdsChildren))) continue;
    return { type: "join", target: key };
  }
  if (!ctrl || over.length > 0 || keys.includes(model.branch ?? "")) return null;
  const removable = removableCanvasKeys(model, keys);
  return removable.length > 0 ? { type: "out", keys: removable } : { type: "top" };
}

/** Node yang titik tengahnya ada di dalam kotak (koordinat kanvas). */
export function canvasNodesInBox(model: CanvasModel, a: CanvasPoint, b: CanvasPoint): string[] {
  const inside = model.nodes.filter((node) => {
    const x = node.x + node.width / 2;
    const y = node.y + node.height / 2;
    return (
      x >= Math.min(a.x, b.x) &&
      x <= Math.max(a.x, b.x) &&
      y >= Math.min(a.y, b.y) &&
      y <= Math.max(a.y, b.y)
    );
  });
  return topCanvasKeys(
    model,
    inside.map((node) => node.key),
  );
}

export function canvasNodeLabel(
  node: CanvasNode | null | undefined,
  labels: { untitled: string; noProject: string },
): string {
  switch (node?.kind) {
    case undefined:
      return "";
    case "unassigned":
      return labels.noProject;
    case "group":
    case "project":
      return node.name;
    case "task":
      return node.task.title.trim() || labels.untitled;
    case "draft":
      return readableTitleText(firstPromptLine(promptDraftTitle(node.draft))) || labels.untitled;
    case "note":
      return readableTitleText(firstPromptLine(node.note.text)) || labels.untitled;
  }
}
