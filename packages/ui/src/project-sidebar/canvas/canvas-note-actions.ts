/**
 * Fungu: catatan kanvas (docs/fungu/catatan-kanvas.md) — state milik kanvas + aksi edit/hapus.
 *
 * Dipisah dari CanvasView supaya view tetap di bawah batas file dan semua aturan catatan
 * (buat, edit inline, hapus + Urungkan) ada di satu tempat. Catatan tidak pernah menyentuh Host,
 * CLI, mesin luar, atau draf prompt: hanya store lokal di laptop ini.
 */
import { useCallback, useMemo, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import { toast } from "@/components/ui/toast.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  CANVAS_NOTE_LEFT_GAP,
  CANVAS_NOTE_STACK_GAP,
  CANVAS_SIZES,
  type CanvasPoint,
  type CanvasProjectNode,
} from "@/project-sidebar/canvas/canvas-model.js";
import type { CanvasCamera } from "@/project-sidebar/canvas/canvas-storage.js";
import {
  useCanvasNoteStore,
  type CanvasNote,
} from "@/project-sidebar/canvas/canvas-note-store.js";
import { CANVAS_VIEW_PADDING_PX } from "@/project-sidebar/canvas/canvas-view-config.js";

export interface CanvasNoteActionsOptions {
  /** Scope kanvas = Host, nilai yang sama dengan kunci tata letak. */
  storageScope: string;
  containerRef: RefObject<HTMLDivElement | null>;
  /** Dibaca lewat ref supaya callback konstan; kamera berubah tanpa memicu render ulang aksi. */
  cameraRef: RefObject<CanvasCamera>;
  commitCamera(next: CanvasCamera): void;
  /** Menandai kamera sudah diatur user supaya fit otomatis tidak menimpa geseran kamera. */
  markUserAdjusted(): void;
  markSceneMoving(): void;
  collapsedRef: RefObject<Set<string>>;
  setCollapsed: Dispatch<SetStateAction<Set<string>>>;
  setSelectedKey: Dispatch<SetStateAction<string | null>>;
  setSelectedProjectKey: Dispatch<SetStateAction<string | null>>;
}

export interface CanvasNoteActions {
  notes: CanvasNote[];
  /** Catatan yang sedang diedit inline; node-nya dirender sebagai textarea. */
  editingNoteId: string | null;
  /** Catatan hilang dari model (project lepas fokus/dilipat, atau dihapus): keluar dari mode edit. */
  clearEditingNote(): void;
  /** Catatan bebas memakai `world` (titik kursor); catatan project ditaruh di kiri node project. */
  createNote(projectNode: CanvasProjectNode | null, world?: CanvasPoint): void;
  startNoteEdit(note: CanvasNote): void;
  commitNoteEdit(note: CanvasNote, text: string): void;
  /** Lepas (`null`) atau tempel catatan ke project; posisi catatan tidak dipindah. */
  setNoteProject(note: CanvasNote, projectId: string | null): void;
  deleteNote(note: CanvasNote): void;
}

/** Pembaru pilihan: hanya melepas kunci node catatan yang dimaksud. */
function releaseSelection(key: string) {
  return (current: string | null) => (current === key ? null : current);
}

export function useCanvasNoteActions({
  storageScope,
  containerRef,
  cameraRef,
  commitCamera,
  markUserAdjusted,
  markSceneMoving,
  collapsedRef,
  setCollapsed,
  setSelectedKey,
  setSelectedProjectKey,
}: CanvasNoteActionsOptions): CanvasNoteActions {
  const { intl } = useZCodeIntl();
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const storedNotes = useCanvasNoteStore((state) => state.notes);
  const addNote = useCanvasNoteStore((state) => state.addNote);
  const updateNoteText = useCanvasNoteStore((state) => state.updateText);
  const setStoredNoteProject = useCanvasNoteStore((state) => state.setNoteProject);
  const removeNote = useCanvasNoteStore((state) => state.removeNote);
  const restoreNote = useCanvasNoteStore((state) => state.restoreNote);

  // Kanvas menampilkan catatan milik scope ini saja; scope lain dibiarkan utuh di store.
  const notes = useMemo(
    () => storedNotes.filter((note) => note.scope === storageScope),
    [storedNotes, storageScope],
  );

  const createNote = useCallback(
    (projectNode: CanvasProjectNode | null, world?: CanvasPoint) => {
      const project = projectNode?.project ?? null;
      const stack = project ? notes.filter((note) => note.projectId === project.id).length : 0;
      const x = projectNode
        ? projectNode.x - CANVAS_NOTE_LEFT_GAP - CANVAS_SIZES.noteWidth
        : (world?.x ?? 0);
      const y = projectNode
        ? projectNode.y + stack * (CANVAS_SIZES.noteHeight + CANVAS_NOTE_STACK_GAP)
        : (world?.y ?? 0);
      const note = addNote({
        scope: storageScope,
        projectId: project?.id ?? null,
        text: "",
        x,
        y,
        width: CANVAS_SIZES.noteWidth,
        height: CANVAS_SIZES.noteHeight,
      });
      setSelectedProjectKey(null);
      setSelectedKey(`note:${note.id}`);
      setEditingNoteId(note.id);

      // Catatan project diletakkan di kiri node; di kolom project paling kiri titik itu bisa berada
      // di luar viewport, jadi kanvas digeser seperlunya supaya node baru langsung terlihat.
      const element = containerRef.current;
      if (element) {
        const cam = cameraRef.current;
        const left = cam.x + x * cam.k;
        const top = cam.y + y * cam.k;
        const right = left + note.width * cam.k;
        const bottom = top + note.height * cam.k;
        const margin = CANVAS_VIEW_PADDING_PX;
        let dx = 0;
        let dy = 0;
        if (left < margin) dx = margin - left;
        else if (right > element.clientWidth - margin) dx = element.clientWidth - margin - right;
        if (top < margin) dy = margin - top;
        else if (bottom > element.clientHeight - margin) {
          dy = element.clientHeight - margin - bottom;
        }
        if (dx !== 0 || dy !== 0) {
          markUserAdjusted();
          commitCamera({ ...cam, x: cam.x + dx, y: cam.y + dy });
          markSceneMoving();
        }
      }

      // Catatan yang menempel pada project terlipat tidak akan tampil; buka lipatannya supaya
      // node baru langsung terlihat dan bisa diedit.
      if (projectNode) {
        setCollapsed((current) => {
          if (!current.has(projectNode.key)) return current;
          const next = new Set(current);
          next.delete(projectNode.key);
          collapsedRef.current = next;
          return next;
        });
      }
    },
    [
      addNote,
      cameraRef,
      collapsedRef,
      commitCamera,
      containerRef,
      markSceneMoving,
      markUserAdjusted,
      notes,
      setCollapsed,
      setSelectedKey,
      setSelectedProjectKey,
      storageScope,
    ],
  );

  const startNoteEdit = useCallback(
    (note: CanvasNote) => {
      setSelectedProjectKey(null);
      setSelectedKey(`note:${note.id}`);
      setEditingNoteId(note.id);
    },
    [setSelectedKey, setSelectedProjectKey],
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

  const setNoteProject = useCallback(
    (note: CanvasNote, projectId: string | null) => {
      // Posisi/ukuran/teks di record catatan tidak disentuh; store hanya mengganti projectId.
      setStoredNoteProject(note.id, projectId);
    },
    [setStoredNoteProject],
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
        onAction: () => restoreNote(removed),
        durationMs: 7000,
        dedupeKey: `fungu-canvas-note:${removed.scope}:${removed.id}`,
      });
    },
    [intl, removeNote, restoreNote, setSelectedKey],
  );

  const clearEditingNote = useCallback(() => setEditingNoteId(null), []);

  return {
    notes,
    editingNoteId,
    clearEditingNote,
    createNote,
    startNoteEdit,
    commitNoteEdit,
    setNoteProject,
    deleteNote,
  };
}
