/**
 * Fungu: aksi pohon kanvas — kelompok, pindah induk, dan cabang (docs/fungu/pohon-kanvas.md).
 *
 * Data dimiliki `canvas-tree-store.ts`; posisi node tetap milik CanvasView. Hook ini satu-satunya
 * jalur yang menggabungkan keduanya, supaya Urungkan selalu mengembalikan induk dan posisi bersama.
 */
import { useCallback, useMemo, useRef, useState, type RefObject } from "react";
import { toast } from "@/components/ui/toast.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { VirtualProject } from "@/project-sidebar/contract.js";
import type { RecordCanvasUndo } from "@/project-sidebar/canvas/canvas-history.js";
import type {
  CanvasGroupNode,
  CanvasModel,
  CanvasNode,
  CanvasPoint,
} from "@/project-sidebar/canvas/canvas-model.js";
import {
  useCanvasNoteStore,
  type CanvasNoteGeometry,
} from "@/project-sidebar/canvas/canvas-note-store.js";
import { sharedCanvasParent, topCanvasKeys } from "@/project-sidebar/canvas/canvas-grouping.js";
import {
  canvasBranchKeys,
  combinedPositionKey,
  isCombinedCanvasBranch,
  isInCanvasBranch,
  toCanvasBranch,
} from "@/project-sidebar/canvas/canvas-combined.js";
import { canMoveCanvasNode, canvasPath } from "@/project-sidebar/canvas/canvas-tree.js";
import {
  canvasGroupKey,
  selectCanvasParents,
  useCanvasTreeStore,
} from "@/project-sidebar/canvas/canvas-tree-store.js";

/** Letak node sebelum dipindah; `point` undefined = mengikuti tata letak pohon. */
export interface CanvasPlacement {
  point: CanvasPoint | undefined;
}

/** Letak sebelum diubah, termasuk turunan yang ikut terseret; dipakai Urungkan. */
export type CanvasPlacements = ReadonlyMap<string, CanvasPlacement>;

interface FreshCanvasGroup {
  id: string;
  /** Hanya untuk kelompok yang lahir berisi node: Esc saat memberi nama membatalkan semuanya. */
  filled?: { count: number; undo(): void };
}

export interface CanvasTreeActionsOptions {
  storageScope: string;
  modelRef: RefObject<CanvasModel | null>;
  positionsRef: RefObject<Record<string, CanvasPoint>>;
  /** Menulis satu posisi tersimpan; undefined menghapusnya. */
  setPosition(key: string, point: CanvasPoint | undefined): void;
  expand(keys: readonly string[]): void;
  /** Memilih node (atau melepas pilihan dengan null). */
  select(key: string | null): void;
  /** Menggeser kamera seperlunya begitu node ini digambar. */
  reveal(key: string): void;
  /** Mengembalikan fokus keyboard ke node setelah editor nama ditutup. */
  focusNode(key: string): void;
  onCreateTaskInProject?: ((project: VirtualProject | null) => void) | undefined;
  record: RecordCanvasUndo;
}

function noteIdOf(key: string): string | null {
  return key.startsWith("note:") ? key.slice("note:".length) : null;
}

export function useCanvasTreeActions({
  storageScope,
  modelRef,
  positionsRef,
  setPosition,
  expand,
  select,
  reveal,
  focusNode,
  onCreateTaskInProject,
  record,
}: CanvasTreeActionsOptions) {
  const { intl } = useZCodeIntl();
  const allGroups = useCanvasTreeStore((state) => state.groups);
  const parents = useCanvasTreeStore((state) => selectCanvasParents(state, storageScope));
  const branch = useCanvasTreeStore((state) => state.branches[storageScope] ?? null);
  const groups = useMemo(
    () => allGroups.filter((group) => group.scope === storageScope),
    [allGroups, storageScope],
  );
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  /** Kelompok yang belum pernah diberi nama: yang kosong dibuang bila editor ditutup tanpa isi. */
  const freshGroupRef = useRef<FreshCanvasGroup | null>(null);

  const placementOf = useCallback(
    (key: string): CanvasPlacement => {
      const noteId = noteIdOf(key);
      if (noteId === null) return { point: positionsRef.current[key] };
      const note = useCanvasNoteStore.getState().notes.find((item) => item.id === noteId);
      return { point: note && !note.auto ? { x: note.x, y: note.y } : undefined };
    },
    [positionsRef],
  );

  const place = useCallback(
    (key: string, { point }: CanvasPlacement) => {
      const noteId = noteIdOf(key);
      if (noteId === null) {
        setPosition(key, point);
        return;
      }
      const geometry: CanvasNoteGeometry = point ? { ...point, auto: false } : { auto: true };
      useCanvasNoteStore.getState().updateGeometry(noteId, geometry);
    },
    [setPosition],
  );

  const placementsOf = useCallback(
    (keys: readonly string[]): CanvasPlacements =>
      new Map(keys.map((key) => [key, placementOf(key)])),
    [placementOf],
  );

  const restorePlacements = useCallback(
    (placements: CanvasPlacements) => {
      for (const [key, placement] of placements) place(key, placement);
    },
    [place],
  );

  /** Satu langkah geser bila letaknya benar-benar berubah dari `before`. */
  const recordPlacements = useCallback(
    (before: CanvasPlacements): boolean => {
      const changed = [...before].some(([key, { point }]) => {
        const now = placementOf(key).point;
        return now?.x !== point?.x || now?.y !== point?.y;
      });
      if (changed) record(() => restorePlacements(before));
      return changed;
    },
    [placementOf, record, restorePlacements],
  );

  /** Masuk ke susunan induk; di akar, catatan tetap di tempatnya karena tidak punya kolom. */
  const settle = useCallback(
    (key: string, parent: string | null) => {
      if (parent !== null || noteIdOf(key) === null) place(key, { point: undefined });
    },
    [place],
  );

  /** Induk tersimpan (bukan induk bawaan) supaya Urungkan mengembalikan data persis semula. */
  const storedParents = useCallback(
    (keys: readonly string[]) => {
      const current = selectCanvasParents(useCanvasTreeStore.getState(), storageScope);
      return Object.fromEntries(keys.map((key) => [key, current[key]]));
    },
    [storageScope],
  );

  const undoToast = useCallback(
    (message: string, dedupeKey: string, undo: () => void) =>
      toast(message, {
        variant: "success",
        actionLabel: intl.formatMessage({ id: "project.canvasUndo" }),
        onAction: record(undo),
        durationMs: 7000,
        dedupeKey,
      }),
    [intl, record],
  );

  const movedMessage = useCallback(
    (count: number, name: string) =>
      count === 1
        ? intl.formatMessage({ id: "project.canvasMoved" }, { name })
        : intl.formatMessage({ id: "project.canvasMovedMany" }, { count: String(count), name }),
    [intl],
  );

  const enterBranch = useCallback(
    (key: string | null) => {
      select(null);
      if (key !== null) expand([key]);
      useCanvasTreeStore.getState().setBranch(storageScope, key);
    },
    [expand, select, storageScope],
  );

  /** Hanya node ini yang digambar; susunannya selalu mulai rapat. Induknya tidak diubah. */
  const showOnly = useCallback(
    (keys: readonly string[]) => {
      for (const key of keys) setPosition(combinedPositionKey(key), undefined);
      select(null);
      expand(keys);
      useCanvasTreeStore.getState().setBranch(storageScope, toCanvasBranch(keys));
    },
    [expand, select, setPosition, storageScope],
  );

  /** Menambah node ke cabang/tampilan gabungan yang sedang dibuka. */
  const showAlso = useCallback(
    (key: string, world?: CanvasPoint) => {
      const current = useCanvasTreeStore.getState().branches[storageScope] ?? null;
      const keys = canvasBranchKeys(current);
      if (current === null || keys.includes(key)) return;
      if (!isCombinedCanvasBranch(current)) setPosition(combinedPositionKey(current), undefined);
      setPosition(combinedPositionKey(key), world);
      expand([key]);
      useCanvasTreeStore.getState().setBranch(storageScope, toCanvasBranch([...keys, key]));
    },
    [expand, setPosition, storageScope],
  );

  /**
   * Mengganti node pilihan tampilan gabungan. Kembaliannya mengurungkan, kecuali user sudah
   * berpindah tampilan sejak itu.
   */
  const replaceShown = useCallback(
    (removed: readonly string[], added: readonly string[]): (() => void) => {
      const before = useCanvasTreeStore.getState().branches[storageScope] ?? null;
      const keys = canvasBranchKeys(before).filter((key) => !removed.includes(key));
      const after = toCanvasBranch([...keys, ...added]);
      useCanvasTreeStore.getState().setBranch(storageScope, after);
      return () => {
        const store = useCanvasTreeStore.getState();
        if ((store.branches[storageScope] ?? null) === after) store.setBranch(storageScope, before);
      };
    },
    [storageScope],
  );

  /** Node baru yang induknya di luar tampilan gabungan tetap harus terlihat di sana. */
  const keepShown = useCallback(
    (key: string, parent: string | null, world?: CanvasPoint) => {
      const model = modelRef.current;
      if (!model || !isCombinedCanvasBranch(model.branch) || isInCanvasBranch(model, parent))
        return;
      showAlso(key, world);
    },
    [modelRef, showAlso],
  );

  const leaveBranch = useCallback(() => {
    const model = modelRef.current;
    if (!model || model.branch === null) return false;
    enterBranch(model.tree.parentOf.get(model.branch) ?? null);
    return true;
  }, [enterBranch, modelRef]);

  /** Membuat node terlihat: berpindah ke cabang induknya dan membuka lipatan bila perlu. */
  const showNode = useCallback(
    (key: string) => {
      const model = modelRef.current;
      if (!model) return;
      const path = canvasPath(model.tree, key);
      if (path.length === 0) return;
      const ancestors = path.slice(0, -1);
      if (!isInCanvasBranch(model, key)) {
        enterBranch(ancestors.at(-1) ?? null);
      }
      expand(ancestors);
      select(key);
      reveal(key);
    },
    [enterBranch, expand, modelRef, reveal, select],
  );

  const createGroup = useCallback(
    (holder: string | null, world?: CanvasPoint) => {
      // Tampilan gabungan bukan node, jadi tidak bisa menjadi induk.
      const parent = isCombinedCanvasBranch(holder) ? null : holder;
      const group = useCanvasTreeStore.getState().addGroup(storageScope, "", parent);
      const key = canvasGroupKey(group.id);
      if (world) setPosition(key, world);
      if (parent !== null) expand([parent]);
      keepShown(key, parent, world);
      freshGroupRef.current = { id: group.id };
      select(key);
      setEditingGroupId(group.id);
      reveal(key);
    },
    [expand, keepShown, reveal, select, setPosition, storageScope],
  );

  /**
   * Kelompok baru berisi `keys`; `onto` = node yang dijatuhi, ikut masuk dan menentukan tempatnya.
   * true = kelompok dibuat; langkah Urungkannya didaftarkan saat nama selesai.
   */
  const groupNodes = useCallback(
    (keys: readonly string[], before?: CanvasPlacements, onto?: string): boolean => {
      const model = modelRef.current;
      if (!model) return false;
      const members = topCanvasKeys(model, onto === undefined ? keys : [onto, ...keys]);
      const [first] = members;
      if (first === undefined) return false;
      const parent = sharedCanvasParent(model.tree, members);
      const home = onto === undefined ? parent : (model.tree.parentOf.get(onto) ?? null);
      const placements: CanvasPlacements = new Map([
        ...placementsOf(members),
        ...(before ?? new Map<string, CanvasPlacement>()),
      ]);
      const previous = storedParents(members);
      const name = intl.formatMessage({ id: "project.canvasNewGroup" });
      const group = useCanvasTreeStore.getState().addGroup(storageScope, name, home, members);
      const key = canvasGroupKey(group.id);
      for (const member of members) place(member, { point: undefined });
      if (model.tree.parentOf.get(first) === home) setPosition(key, placements.get(first)?.point);
      if (home !== null) expand([home]);
      const restoreShown =
        isCombinedCanvasBranch(model.branch) && !isInCanvasBranch(model, home)
          ? replaceShown(members, [key])
          : null;
      freshGroupRef.current = {
        id: group.id,
        filled: {
          count: members.length,
          undo: () => {
            useCanvasTreeStore.getState().removeGroup(group.id);
            useCanvasTreeStore.getState().setParents(storageScope, previous);
            setPosition(key, undefined);
            restorePlacements(placements);
            restoreShown?.();
          },
        },
      };
      select(key);
      setEditingGroupId(group.id);
      reveal(key);
      return true;
    },
    [
      expand,
      intl,
      modelRef,
      place,
      placementsOf,
      replaceShown,
      restorePlacements,
      reveal,
      select,
      setPosition,
      storageScope,
      storedParents,
    ],
  );

  const renameGroup = useCallback(
    (node: CanvasGroupNode) => {
      select(node.key);
      setEditingGroupId(node.group.id);
    },
    [select],
  );

  const commitGroupName = useCallback(
    (node: CanvasGroupNode, name: string | null) => {
      const { id } = node.group;
      const trimmed = name?.trim() ?? "";
      setEditingGroupId((current) => (current === id ? null : current));
      const fresh = freshGroupRef.current?.id === id ? freshGroupRef.current : null;
      if (fresh) freshGroupRef.current = null;
      if (fresh?.filled && name === null) {
        fresh.filled.undo();
        select(null);
        return;
      }
      if (trimmed) useCanvasTreeStore.getState().renameGroup(id, trimmed);
      else if (fresh && !fresh.filled) {
        useCanvasTreeStore.getState().removeGroup(id);
        setPosition(node.key, undefined);
        select(null);
        return;
      }
      // Kelompok kosong yang baru diberi nama: satu langkah, Urungkan = hapus kelompok.
      if (fresh && !fresh.filled) {
        record(() => {
          useCanvasTreeStore.getState().removeGroup(id);
          setPosition(node.key, undefined);
        });
      }
      if (fresh?.filled) {
        const { count, undo } = fresh.filled;
        select(null);
        undoToast(movedMessage(count, trimmed || node.name), `fungu-canvas-group:${id}`, undo);
      }
      focusNode(node.key);
    },
    [focusNode, movedMessage, record, select, setPosition, undoToast],
  );

  const moveNodes = useCallback(
    (
      keys: readonly string[],
      target: string | null,
      before: CanvasPlacements = placementsOf(keys),
    ): boolean => {
      const model = modelRef.current;
      if (!model) return false;
      const moving = topCanvasKeys(model, keys).filter((key) =>
        canMoveCanvasNode(model.tree, key, target),
      );
      for (const key of moving) settle(key, target);
      const changed = moving.filter((key) => model.tree.parentOf.get(key) !== target);
      // Induk tetap tetapi node kembali ke susunannya: tetap satu langkah geser.
      if (changed.length === 0) return recordPlacements(before);
      const previous = storedParents(changed);
      useCanvasTreeStore
        .getState()
        .setParents(storageScope, Object.fromEntries(changed.map((key) => [key, target])));
      if (target !== null) expand([target]);
      const holder = target === null ? undefined : model.allNodes.get(target);
      const name =
        holder?.kind === "group" || holder?.kind === "project"
          ? holder.name
          : intl.formatMessage({ id: "project.canvasMoveRoot" });
      undoToast(movedMessage(changed.length, name), `fungu-canvas-move:${changed.join()}`, () => {
        useCanvasTreeStore.getState().setParents(storageScope, previous);
        restorePlacements(before);
      });
      return true;
    },
    [
      expand,
      intl,
      modelRef,
      movedMessage,
      placementsOf,
      recordPlacements,
      restorePlacements,
      settle,
      storageScope,
      storedParents,
      undoToast,
    ],
  );

  /** Naik satu tingkat. `tidy` = masuk susunan induk baru; tanpa itu tetap di titik lepas. */
  const takeOutNodes = useCallback(
    (keys: readonly string[], before: CanvasPlacements, tidy: boolean): boolean => {
      const model = modelRef.current;
      if (!model) return false;
      const { parentOf } = model.tree;
      const targets = new Map<string, string | null>();
      for (const key of keys) {
        const parent = parentOf.get(key) ?? null;
        if (parent !== null) targets.set(key, parentOf.get(parent) ?? null);
      }
      if (targets.size === 0) return false;
      const previous = storedParents([...targets.keys()]);
      useCanvasTreeStore.getState().setParents(storageScope, Object.fromEntries(targets));
      if (tidy) {
        for (const [key, target] of targets) settle(key, target);
        const [entry] = targets;
        // Keluar dari cabang aktif berarti node tidak tampil lagi; jangan ikut berpindah cabang.
        if (entry && (isInCanvasBranch(model, entry[1]) || model.roots.includes(entry[0])))
          reveal(entry[0]);
      }
      undoToast(
        intl.formatMessage({ id: "project.canvasTakenOut" }, { count: String(targets.size) }),
        `fungu-canvas-move:${[...targets.keys()].join()}`,
        () => {
          useCanvasTreeStore.getState().setParents(storageScope, previous);
          restorePlacements(before);
        },
      );
      return true;
    },
    [intl, modelRef, restorePlacements, reveal, settle, storageScope, storedParents, undoToast],
  );

  const deleteGroup = useCallback(
    (node: CanvasGroupNode) => {
      const model = modelRef.current;
      const wasBranch = model?.branch === node.key;
      if (wasBranch) leaveBranch();
      // Isi kelompok pilihan naik ke induknya, yang tidak digambar; tampilkan isinya langsung.
      const restoreShown =
        model && isCombinedCanvasBranch(model.branch) && model.roots.includes(node.key)
          ? replaceShown([node.key], model.tree.childrenOf.get(node.key) ?? [])
          : null;
      const removed = useCanvasTreeStore.getState().removeGroup(node.group.id);
      if (!removed) return;
      select(null);
      toast(intl.formatMessage({ id: "project.canvasGroupDeleted" }, { name: node.name }), {
        variant: "success",
        actionLabel: intl.formatMessage({ id: "project.canvasUndo" }),
        onAction: record(() => {
          useCanvasTreeStore.getState().restoreGroup(removed);
          if (wasBranch) enterBranch(node.key);
          restoreShown?.();
        }),
        durationMs: 7000,
        dedupeKey: `fungu-canvas-group:${node.group.id}`,
      });
    },
    [enterBranch, intl, leaveBranch, modelRef, record, replaceShown, select],
  );

  /** Chat baru di kelompok/project ini; project-nya adalah project terdekat di atasnya. */
  const createChatIn = useCallback(
    (node: CanvasNode) => {
      const model = modelRef.current;
      if (!model || !onCreateTaskInProject) return;
      const path = canvasPath(model.tree, node.key);
      // Lipatan yang tercatat (termasuk pada project kosong) tidak boleh menyembunyikan chat baru.
      expand(path);
      const owner = path
        .map((key) => model.allNodes.get(key))
        .findLast((item) => item?.kind === "project");
      useCanvasTreeStore
        .getState()
        .setPendingChat(
          node.kind === "group" ? { parent: node.key, projectKey: owner?.key ?? null } : null,
        );
      onCreateTaskInProject(owner?.kind === "project" ? owner.project : null);
    },
    [expand, modelRef, onCreateTaskInProject],
  );

  return {
    groups,
    parents,
    branch,
    editingGroupId,
    placementOf,
    enterBranch,
    leaveBranch,
    showOnly,
    showAlso,
    replaceShown,
    keepShown,
    showNode,
    createGroup,
    renameGroup,
    commitGroupName,
    moveNodes,
    groupNodes,
    takeOutNodes,
    restorePlacements,
    recordPlacements,
    deleteGroup,
    createChatIn,
  };
}

export type CanvasTreeActions = ReturnType<typeof useCanvasTreeActions>;
