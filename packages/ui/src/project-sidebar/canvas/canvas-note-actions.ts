/**
 * Fungu: catatan kanvas (docs/fungu/catatan-kanvas.md) — state milik kanvas + aksi edit/hapus.
 *
 * Dipisah dari CanvasView supaya view tetap di bawah batas file dan semua aturan catatan
 * (buat, edit inline, hapus + Urungkan) ada di satu tempat. Catatan tidak pernah menyentuh Host,
 * CLI, mesin luar, atau draf prompt: hanya store lokal di laptop ini.
 */
import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { toast } from "@/components/ui/toast.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { RecordCanvasUndo } from "@/project-sidebar/canvas/canvas-history.js";
import {
  CANVAS_SIZES,
  type CanvasNode,
  type CanvasPoint,
} from "@/project-sidebar/canvas/canvas-model.js";
import { useCanvasNoteStore, type CanvasNote } from "@/project-sidebar/canvas/canvas-note-store.js";
import { useCanvasTreeStore } from "@/project-sidebar/canvas/canvas-tree-store.js";

export interface CanvasNoteActionsOptions {
  /** Scope kanvas = Host, nilai yang sama dengan kunci tata letak. */
  storageScope: string;
  /** Membuka lipatan induk supaya catatan baru langsung terlihat. */
  expand(keys: readonly string[]): void;
  /** Menggeser kamera seperlunya begitu node digambar. */
  reveal(key: string): void;
  setSelectedKey: Dispatch<SetStateAction<string | null>>;
  /** Menjaga catatan tanpa induk tetap terlihat di tampilan gabungan. */
  keepShown(key: string, parent: string | null, world?: CanvasPoint): void;
  record: RecordCanvasUndo;
}

export interface CanvasNoteActions {
  notes: CanvasNote[];
  /** Catatan yang sedang diedit inline; node-nya dirender sebagai textarea. */
  editingNoteId: string | null;
  /** Catatan hilang dari model (project lepas fokus/dilipat, atau dihapus): keluar dari mode edit. */
  clearEditingNote(): void;
  /** Dengan `world` catatan berada di titik kursor; tanpa itu mengikuti susunan induknya. */
  createNote(parent: CanvasNode | null, world?: CanvasPoint): void;
  /** Catatan berisi teks tempelan: terpilih tanpa mode edit, satu langkah Urungkan. */
  pasteNote(parent: CanvasNode | null, world: CanvasPoint, text: string, height: number): void;
  startNoteEdit(note: CanvasNote): void;
  commitNoteEdit(note: CanvasNote, text: string): void;
  deleteNote(note: CanvasNote): void;
}

/** Pembaru pilihan: hanya melepas kunci node catatan yang dimaksud. */
function releaseSelection(key: string) {
  return (current: string | null) => (current === key ? null : current);
}

export function useCanvasNoteActions({
  storageScope,
  expand,
  reveal,
  setSelectedKey,
  keepShown,
  record,
}: CanvasNoteActionsOptions): CanvasNoteActions {
  const { intl } = useZCodeIntl();
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const storedNotes = useCanvasNoteStore((state) => state.notes);
  const addNote = useCanvasNoteStore((state) => state.addNote);
  const updateNoteText = useCanvasNoteStore((state) => state.updateText);
  const removeNote = useCanvasNoteStore((state) => state.removeNote);
  const restoreNote = useCanvasNoteStore((state) => state.restoreNote);

  // Kanvas menampilkan catatan milik scope ini saja; scope lain dibiarkan utuh di store.
  const notes = useMemo(
    () => storedNotes.filter((note) => note.scope === storageScope),
    [storedNotes, storageScope],
  );

  /** Menyimpan catatan di induknya lalu memilih dan memperlihatkannya. */
  const placeNote = useCallback(
    (parent: CanvasNode | null, world: CanvasPoint | undefined, text: string, height: number) => {
      const projectId = parent?.kind === "project" ? (parent.project?.id ?? null) : null;
      const note = addNote({
        scope: storageScope,
        projectId,
        text,
        x: world?.x ?? 0,
        y: world?.y ?? 0,
        width: CANVAS_SIZES.noteWidth,
        height,
        auto: !world,
      });
      const key = `note:${note.id}`;
      // Project adalah induk bawaan lewat projectId; induk lain disimpan di store pohon.
      if (parent && projectId === null) {
        useCanvasTreeStore.getState().setParent(storageScope, key, parent.key);
      }
      if (parent) expand([parent.key]);
      keepShown(key, parent?.key ?? null, world);
      setSelectedKey(key);
      reveal(key);
      return note.id;
    },
    [addNote, expand, keepShown, reveal, setSelectedKey, storageScope],
  );

  const createNote = useCallback(
    (parent: CanvasNode | null, world?: CanvasPoint) => {
      setEditingNoteId(placeNote(parent, world, "", CANVAS_SIZES.noteHeight));
    },
    [placeNote],
  );

  const pasteNote = useCallback(
    (parent: CanvasNode | null, world: CanvasPoint, text: string, height: number) => {
      const id = placeNote(parent, world, text, height);
      record(() => {
        if (!removeNote(id)) return;
        setEditingNoteId((current) => (current === id ? null : current));
        setSelectedKey(releaseSelection(`note:${id}`));
      });
    },
    [placeNote, record, removeNote, setSelectedKey],
  );

  const startNoteEdit = useCallback(
    (note: CanvasNote) => {
      setSelectedKey(`note:${note.id}`);
      setEditingNoteId(note.id);
    },
    [setSelectedKey],
  );

  const commitNoteEdit = useCallback(
    (note: CanvasNote, text: string) => {
      setEditingNoteId((current) => (current === note.id ? null : current));
      const trimmed = text.replace(/\s+$/, "");
      // Isi kosong saat keluar edit = catatan dihapus tanpa toast: tidak ada isi yang hilang.
      if (!trimmed.trim()) {
        removeNote(note.id);
        setSelectedKey(releaseSelection(`note:${note.id}`));
        return;
      }
      updateNoteText(note.id, trimmed);
    },
    [removeNote, setSelectedKey, updateNoteText],
  );

  const deleteNote = useCallback(
    (note: CanvasNote) => {
      const removed = removeNote(note.id);
      if (!removed) return;
      setEditingNoteId((current) => (current === note.id ? null : current));
      setSelectedKey(releaseSelection(`note:${note.id}`));
      // variant "success" wajib: toast default upstream hanya merender teks, tombol aksi
      // (Urungkan) baru muncul di layout notice — sama dengan Selesaikan chat.
      toast(intl.formatMessage({ id: "project.canvasNoteDeleted" }), {
        variant: "success",
        actionLabel: intl.formatMessage({ id: "project.canvasUndo" }),
        onAction: record(() => restoreNote(removed)),
        durationMs: 7000,
        dedupeKey: `fungu-canvas-note:${removed.scope}:${removed.id}`,
      });
    },
    [intl, record, removeNote, restoreNote, setSelectedKey],
  );

  const clearEditingNote = useCallback(() => setEditingNoteId(null), []);

  return {
    notes,
    editingNoteId,
    clearEditingNote,
    createNote,
    pasteNote,
    startNoteEdit,
    commitNoteEdit,
    deleteNote,
  };
}
