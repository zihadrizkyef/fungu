/**
 * Fungu: hubungan draf prompt dengan kanvas (docs/fungu/draft-prompt.md §Mengirim): penanda node
 * draf yang terbuka di composer, dan pewarisan tempat `draft:<id>` ke chat hasil kirimnya.
 */
import { useEffect, useLayoutEffect, type Dispatch, type SetStateAction } from "react";
import { useComposerClientNamespace } from "@/hooks/useServices.js";
import {
  canvasBranchKeys,
  combinedPositionKey,
  isCombinedCanvasBranch,
  toCanvasBranch,
} from "@/project-sidebar/canvas/canvas-combined.js";
import type { CanvasPositions, CanvasSizes } from "@/project-sidebar/canvas/canvas-model.js";
import { useCanvasTreeStore } from "@/project-sidebar/canvas/canvas-tree-store.js";
import { usePromptDraftStore } from "@/store/promptDraftStore.js";
import { useZCodeSessionStore } from "@/store/zcodeSessionStore.js";
import { composerScopeKey, resolveComposerScope } from "@/v4/composer/composerDraftStore.js";

/** `[kunci draf, kunci chat]`; keduanya kunci node kanvas. */
export type CanvasDraftHeir = readonly [draftKey: string, taskKey: string];

/** Memindahkan entri draf ke chat tanpa menimpa milik chat; referensi tetap bila tidak berubah. */
export function inheritCanvasKeys<V>(
  map: Readonly<Record<string, V>>,
  heirs: readonly CanvasDraftHeir[],
): Readonly<Record<string, V>> {
  let next: Record<string, V> | null = null;
  for (const [draftKey, taskKey] of heirs) {
    for (const [from, to] of [
      [draftKey, taskKey],
      [combinedPositionKey(draftKey), combinedPositionKey(taskKey)],
    ] as const) {
      if (!Object.hasOwn(next ?? map, from)) continue;
      next ??= { ...map };
      if (!Object.hasOwn(next, to)) next[to] = next[from]!;
      delete next[from];
    }
  }
  return next ?? map;
}

/** Tampilan gabungan menyebut node per kunci, jadi kunci drafnya diganti kunci chat. */
export function inheritCanvasBranch(
  branch: string | null,
  heirs: readonly CanvasDraftHeir[],
): string | null {
  if (!isCombinedCanvasBranch(branch)) return branch;
  return toCanvasBranch(
    canvasBranchKeys(branch).map((key) => heirs.find(([draftKey]) => draftKey === key)?.[1] ?? key),
  );
}

/** Menuliskan induk dan cabang warisan ke semua scope. */
export function inheritCanvasTreePlaces(heirs: readonly CanvasDraftHeir[]): void {
  const { parents, branches, setParents, setBranch } = useCanvasTreeStore.getState();
  for (const [scope, map] of Object.entries(parents)) {
    const next = inheritCanvasKeys(map, heirs);
    if (next === map) continue;
    setParents(
      scope,
      Object.fromEntries(heirs.flatMap((keys) => keys.map((key) => [key, next[key]]))),
    );
  }
  for (const [scope, branch] of Object.entries(branches)) {
    setBranch(scope, inheritCanvasBranch(branch, heirs));
  }
}

type HeirListener = (heirs: readonly CanvasDraftHeir[]) => void;
const listeners = new Set<HeirListener>();

/** Kanvas yang ter-mount menyimpan tata letak di state-nya sendiri, jadi harus diberi tahu. */
export function announceCanvasDraftHeirs(heirs: readonly CanvasDraftHeir[]): void {
  for (const listener of listeners) listener(heirs);
}

export function useCanvasDraftHeirs({
  heirs,
  positionsRef,
  sizesRef,
  setPositions,
  setSizes,
}: {
  /** Chat yang sudah tampil tetapi drafnya belum di-settle (`CanvasModel.heirs`). */
  heirs: readonly CanvasDraftHeir[];
  positionsRef: { current: CanvasPositions };
  sizesRef: { current: CanvasSizes };
  setPositions: Dispatch<SetStateAction<CanvasPositions>>;
  setSizes: Dispatch<SetStateAction<CanvasSizes>>;
}): void {
  useEffect(() => {
    const apply: HeirListener = (next) => {
      positionsRef.current = inheritCanvasKeys(positionsRef.current, next);
      sizesRef.current = inheritCanvasKeys(sizesRef.current, next);
      setPositions(positionsRef.current);
      setSizes(sizesRef.current);
    };
    listeners.add(apply);
    return () => void listeners.delete(apply);
  }, [positionsRef, setPositions, setSizes, sizesRef]);
  // Sebelum paint, supaya settle (effect biasa) tidak sempat menggambar chat di posisi bawaan.
  useLayoutEffect(() => {
    if (heirs.length > 0) announceCanvasDraftHeirs(heirs);
  }, [heirs]);
}

/** Node draf yang sedang menjadi isi composer yang tampil; null bila composer menampilkan chat. */
export function useActiveCanvasDraftKey(
  workspaceKey: string,
  workspaceIdentity: string | undefined,
  chatPanelHidden: boolean,
): string | null {
  const clientNamespace = useComposerClientNamespace();
  const showsDraft = useZCodeSessionStore((state) => !state.workspaces[workspaceKey]?.activeTaskId);
  const projectId = useZCodeSessionStore(
    (state) => state.workspaces[workspaceKey]?.draftProjectId ?? null,
  );
  const scopeKey = composerScopeKey(
    resolveComposerScope(projectId, workspaceIdentity, clientNamespace),
  );
  const draftId = usePromptDraftStore((state) => state.activeByScope[scopeKey]);
  return !chatPanelHidden && showsDraft && draftId ? `draft:${draftId}` : null;
}
