/**
 * Fungu: jembatan palet Ctrl+K dengan kanvas (docs/fungu/catatan-kanvas.md §Interaksi).
 *
 * Dipisah dari CanvasView supaya view tetap di bawah batas file. Hook ini hanya membaca store
 * catatan dan meminta kanvas menampilkan node: pemilik state tetap store catatan (permintaan fokus) dan
 * model kanvas (catatan yang tampil).
 */
import { useEffect } from "react";
import type { CanvasModel } from "@/project-sidebar/canvas/canvas-model.js";
import { useCanvasNoteStore } from "@/project-sidebar/canvas/canvas-note-store.js";

export interface CanvasNotePaletteSyncOptions {
  model: CanvasModel;
  /** Berpindah cabang/membuka lipatan bila perlu, lalu memilih node dan menggeser kamera. */
  showNode(key: string): void;
}

export function useCanvasNotePaletteSync({ model, showNode }: CanvasNotePaletteSyncOptions): void {
  // Fungu: permintaan fokus dari palet perintah (Ctrl+K), dikonsumsi efek di bawah.
  const focusNoteRequest = useCanvasNoteStore((state) => state.focusRequest);
  const clearNoteFocus = useCanvasNoteStore((state) => state.clearNoteFocus);
  // Fungu: id catatan yang tampil dipublikasikan supaya palet tidak menawarkan catatan
  // tersembunyi (project tidak difokuskan/dilipat) yang tidak bisa disorot.
  const setVisibleNoteIds = useCanvasNoteStore((state) => state.setVisibleNoteIds);

  useEffect(() => {
    // Fungu: memilih catatan di palet Ctrl+K menyorot node-nya (docs/fungu/catatan-kanvas.md
    // §Interaksi). Bila node belum ada di pohon — kanvas belum tampil atau project pemempelnya
    // tidak difokuskan — permintaan menunggu sampai node-nya muncul, bukan dibuang.
    if (!focusNoteRequest) return;
    const key = `note:${focusNoteRequest.noteId}`;
    if (!model.tree.parentOf.has(key)) return;
    clearNoteFocus(focusNoteRequest.nonce);
    showNode(key);
  }, [clearNoteFocus, focusNoteRequest, model.tree, showNode]);

  useEffect(() => {
    // Fungu: palet hanya menawarkan catatan yang bisa ditampilkan. Catatan yang dilipat atau di luar
    // cabang ikut ditawarkan karena showNode bisa membukanya; project tidak-fokus tidak ikut.
    setVisibleNoteIds(
      [...model.tree.parentOf.keys()]
        .filter((key) => key.startsWith("note:"))
        .map((key) => key.slice("note:".length)),
    );
  }, [model.tree, setVisibleNoteIds]);

  useEffect(
    () => () => {
      // Kanvas unmount (mode non-kanvas): palet kembali menampilkan semua catatan Host.
      setVisibleNoteIds(null);
    },
    [setVisibleNoteIds],
  );
}
