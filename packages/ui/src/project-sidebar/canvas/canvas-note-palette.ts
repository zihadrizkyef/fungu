/**
 * Fungu: jembatan palet Ctrl+K dengan kanvas (docs/fungu/catatan-kanvas.md §Interaksi).
 *
 * Dipisah dari CanvasView supaya view tetap di bawah batas file. Hook ini hanya membaca store
 * catatan dan menggerakkan kamera: pemilik state tetap store catatan (permintaan fokus) dan
 * model kanvas (catatan yang tampil).
 */
import { useEffect, type Dispatch, type RefObject, type SetStateAction } from "react";
import type { CanvasModel } from "@/project-sidebar/canvas/canvas-model.js";
import { useCanvasNoteStore } from "@/project-sidebar/canvas/canvas-note-store.js";
import type { CanvasCamera } from "@/project-sidebar/canvas/canvas-storage.js";

export interface CanvasNotePaletteSyncOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  /** Dibaca lewat ref supaya kamera terbaru dipakai tanpa memicu ulang efek. */
  cameraRef: RefObject<CanvasCamera>;
  /** Menandai kamera sudah diatur user supaya fit otomatis tidak menimpa geseran kamera. */
  userAdjustedRef: RefObject<boolean>;
  commitCamera(next: CanvasCamera): void;
  markSceneMoving(): void;
  model: CanvasModel;
  setSelectedKey: Dispatch<SetStateAction<string | null>>;
  setSelectedProjectKey: Dispatch<SetStateAction<string | null>>;
}

export function useCanvasNotePaletteSync({
  containerRef,
  cameraRef,
  userAdjustedRef,
  commitCamera,
  markSceneMoving,
  model,
  setSelectedKey,
  setSelectedProjectKey,
}: CanvasNotePaletteSyncOptions): void {
  // Fungu: permintaan fokus dari palet perintah (Ctrl+K), dikonsumsi efek di bawah.
  const focusNoteRequest = useCanvasNoteStore((state) => state.focusRequest);
  const clearNoteFocus = useCanvasNoteStore((state) => state.clearNoteFocus);
  // Fungu: id catatan yang tampil dipublikasikan supaya palet tidak menawarkan catatan
  // tersembunyi (project tidak difokuskan/dilipat) yang tidak bisa disorot.
  const setVisibleNoteIds = useCanvasNoteStore((state) => state.setVisibleNoteIds);

  useEffect(() => {
    // Fungu: memilih catatan di palet Ctrl+K menyorot node dan memusatkan kamera
    // (docs/fungu/catatan-kanvas.md §Interaksi). Bila node belum ada di model — kanvas belum
    // tampil atau project pemempelnya tidak difokuskan — permintaan dibiarkan menunggu dan
    // diproses saat node-nya muncul, bukan dibuang.
    if (!focusNoteRequest) return;
    const node = model.nodeByKey.get(`note:${focusNoteRequest.noteId}`);
    if (!node || node.kind !== "note") return;
    setSelectedProjectKey(null);
    setSelectedKey(node.key);
    const element = containerRef.current;
    if (element) {
      const cam = cameraRef.current;
      // Kamera hanya digeser, skala zoom dipertahankan; node ditaruh di tengah area yang terlihat.
      userAdjustedRef.current = true;
      commitCamera({
        k: cam.k,
        x: element.clientWidth / 2 - (node.x + node.width / 2) * cam.k,
        y: element.clientHeight / 2 - (node.y + node.height / 2) * cam.k,
      });
      markSceneMoving();
    }
    clearNoteFocus(focusNoteRequest.nonce);
  }, [
    cameraRef,
    clearNoteFocus,
    commitCamera,
    containerRef,
    focusNoteRequest,
    markSceneMoving,
    model.nodeByKey,
    setSelectedKey,
    setSelectedProjectKey,
    userAdjustedRef,
  ]);

  useEffect(() => {
    // Fungu: palet Ctrl+K hanya menawarkan catatan yang benar-benar dirender; `model.notes`
    // sudah mengecualikan catatan project yang tidak difokuskan atau dilipat.
    setVisibleNoteIds(model.notes.map((node) => node.note.id));
  }, [model.notes, setVisibleNoteIds]);

  useEffect(
    () => () => {
      // Kanvas unmount (mode non-kanvas): palet kembali menampilkan semua catatan Host.
      setVisibleNoteIds(null);
    },
    [setVisibleNoteIds],
  );
}
