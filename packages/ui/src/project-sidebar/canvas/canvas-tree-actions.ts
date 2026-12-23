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
  /** Kelompok yang belum pernah diberi nama: dibuang bila editor ditutup tanpa isi. */
  const freshGroupRef = useRef<string | null>(null);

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

  const enterBranch = useCallback(
    (key: string | null) => {
      select(null);
      if (key !== null) expand([key]);
      useCanvasTreeStore.getState().setBranch(storageScope, key);
    },
    [expand, select, storageScope],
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
      if (model.branch !== null && !path.includes(model.branch)) {
        enterBranch(ancestors.at(-1) ?? null);
      }
      expand(ancestors);
      select(key);
      reveal(key);
    },
    [enterBranch, expand, modelRef, reveal, select],
  );

  const createGroup = useCallback(
    (parent: string | null, world?: CanvasPoint) => {
      const group = useCanvasTreeStore.getState().addGroup(storageScope, "", parent);
      const key = canvasGroupKey(group.id);
      if (world) setPosition(key, world);
      if (parent !== null) expand([parent]);
      freshGroupRef.current = group.id;
      select(key);
      setEditingGroupId(group.id);
      reveal(key);
    },
    [expand, reveal, select, setPosition, storageScope],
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
      const fresh = freshGroupRef.current === id;
      if (fresh) freshGroupRef.current = null;
      if (trimmed) useCanvasTreeStore.getState().renameGroup(id, trimmed);
      else if (fresh) {
        useCanvasTreeStore.getState().removeGroup(id);
        setPosition(node.key, undefined);
        select(null);
        return;
      }
      focusNode(node.key);
    },
    [focusNode, select, setPosition],
  );

  const moveNode = useCallback(
    (key: string, target: string | null, before: CanvasPlacement = placementOf(key)) => {
      const model = modelRef.current;
      if (!model || !canMoveCanvasNode(model.tree, key, target)) return;
      // Masuk ke susunan induk; di akar, catatan tetap di tempatnya karena tidak punya kolom.
      if (target !== null || noteIdOf(key) === null) place(key, { point: undefined });
      if (model.tree.parentOf.get(key) === target) return;
      const store = useCanvasTreeStore.getState();
      const previous = selectCanvasParents(store, storageScope)[key];
      store.setParent(storageScope, key, target);
      if (target !== null) expand([target]);
      const holder = target === null ? undefined : model.allNodes.get(target);
      const name =
        holder?.kind === "group" || holder?.kind === "project"
          ? holder.name
          : intl.formatMessage({ id: "project.canvasMoveRoot" });
      toast(intl.formatMessage({ id: "project.canvasMoved" }, { name }), {
        variant: "success",
        actionLabel: intl.formatMessage({ id: "project.canvasUndo" }),
        onAction: () => {
          useCanvasTreeStore.getState().setParent(storageScope, key, previous);
          place(key, before);
        },
        durationMs: 7000,
        dedupeKey: `fungu-canvas-move:${key}`,
      });
    },
    [expand, intl, modelRef, place, placementOf, storageScope],
  );

  const deleteGroup = useCallback(
    (node: CanvasGroupNode) => {
      const wasBranch = modelRef.current?.branch === node.key;
      if (wasBranch) leaveBranch();
      const removed = useCanvasTreeStore.getState().removeGroup(node.group.id);
      if (!removed) return;
      select(null);
      toast(intl.formatMessage({ id: "project.canvasGroupDeleted" }, { name: node.name }), {
        variant: "success",
        actionLabel: intl.formatMessage({ id: "project.canvasUndo" }),
        onAction: () => {
          useCanvasTreeStore.getState().restoreGroup(removed);
          if (wasBranch) enterBranch(node.key);
        },
        durationMs: 7000,
        dedupeKey: `fungu-canvas-group:${node.group.id}`,
      });
    },
    [enterBranch, intl, leaveBranch, modelRef, select],
  );

  /** Chat baru di kelompok/project ini; project-nya adalah project terdekat di atasnya. */
  const createChatIn = useCallback(
    (node: CanvasNode) => {
      const model = modelRef.current;
      if (!model || !onCreateTaskInProject) return;
      const owner = canvasPath(model.tree, node.key)
        .map((key) => model.allNodes.get(key))
        .findLast((item) => item?.kind === "project");
      useCanvasTreeStore
        .getState()
        .setPendingChat(
          node.kind === "group" ? { parent: node.key, projectKey: owner?.key ?? null } : null,
        );
      onCreateTaskInProject(owner?.kind === "project" ? owner.project : null);
    },
    [modelRef, onCreateTaskInProject],
  );

  return {
    groups,
    parents,
    branch,
    editingGroupId,
    placementOf,
    enterBranch,
    leaveBranch,
    showNode,
    createGroup,
    renameGroup,
    commitGroupName,
    moveNode,
    deleteGroup,
    createChatIn,
  };
}

export type CanvasTreeActions = ReturnType<typeof useCanvasTreeActions>;
