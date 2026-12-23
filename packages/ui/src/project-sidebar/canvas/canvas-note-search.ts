/**
 * Fungu: pencarian catatan untuk palet perintah Ctrl+K (docs/fungu/catatan-kanvas.md
 * §Interaksi). Hasil hanya catatan milik scope Host aktif yang sedang tampil di kanvas — saat
 * kanvas tidak mounted, semua catatan Host boleh muncul dan fokusnya menunggu. Nama project
 * diambil dari katalog project (ProjectSidebar) agar label baris sesuai nama yang dilihat user.
 */
import { readableTitleText } from "@zcode/shared/session-title-text";
import { useMemo } from "react";
import { useCanvasProjectCatalog } from "@/project-sidebar/canvas/canvas-project-catalog.js";
import { useCanvasNoteStore } from "@/project-sidebar/canvas/canvas-note-store.js";
import { canvasStorageScopeKey } from "@/project-sidebar/canvas/canvas-scope.js";

/** Batas baris catatan di palet; cukup untuk memilih, tetap ringan saat catatan banyak. */
const CANVAS_NOTE_SEARCH_LIMIT = 30;

const EMPTY_NOTE_SEARCH_ITEMS: readonly CanvasNoteSearchItem[] = [];

export interface CanvasNoteSearchItem {
  /** id catatan; node kanvas memakai kunci `note:<id>`. */
  id: string;
  /** Teks catatan dirapatkan jadi satu baris untuk judul baris palet. */
  snippet: string;
  /** Nama project pemempel; null = catatan bebas atau project sudah tidak dikenal. */
  projectName: string | null;
}

/** Rapikan teks catatan jadi satu baris: pemilihan kata tetap dibaca, tinggi baris konsisten. */
function toSingleLineText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * Baris catatan yang cocok dengan `query` pada scope Host aktif. `enabled` mematikan pencarian
 * saat palet tertutup atau query kosong, tanpa mengubah urutan hook.
 */
export function useCanvasNoteSearchItems(
  workspaceIdentity: string | undefined,
  query: string,
  enabled: boolean,
): readonly CanvasNoteSearchItem[] {
  const notes = useCanvasNoteStore((state) => state.notes);
  // null = kanvas tidak mounted (mode lain): semua catatan Host boleh muncul dan fokusnya
  // menunggu sampai kanvas tampil. Selain null, hanya catatan yang sedang dirender.
  const visibleNoteIds = useCanvasNoteStore((state) => state.visibleNoteIds);
  // Nama project dari katalog yang diterbitkan ProjectSidebar. Palet dirender di luar
  // ProjectDirectoryProvider, jadi direktori project tidak bisa dibaca dari sini (lihat
  // canvas-project-catalog.ts).
  const catalog = useCanvasProjectCatalog();
  const storageScope = canvasStorageScopeKey(workspaceIdentity);

  return useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!enabled || !normalizedQuery) return EMPTY_NOTE_SEARCH_ITEMS;
    const parts = normalizedQuery.split(/\s+/).filter(Boolean);
    const projectNameById = new Map(catalog.map((project) => [project.projectId, project.name]));
    const items: CanvasNoteSearchItem[] = [];
    for (const note of notes) {
      if (note.scope !== storageScope) continue;
      if (visibleNoteIds && !visibleNoteIds.has(note.id)) continue;
      const searchText = note.text.toLocaleLowerCase();
      if (!parts.every((part) => searchText.includes(part))) continue;
      items.push({
        id: note.id,
        snippet: toSingleLineText(readableTitleText(note.text)),
        // Catatan yang project-nya sudah dihapus tampil sebagai catatan bebas di kanvas
        // (docs/fungu/catatan-kanvas.md §Penyimpanan), jadi namanya ikut jatuh ke "Tanpa proyek".
        projectName: note.projectId ? (projectNameById.get(note.projectId) ?? null) : null,
      });
      if (items.length >= CANVAS_NOTE_SEARCH_LIMIT) break;
    }
    return items;
  }, [catalog, enabled, notes, query, storageScope, visibleNoteIds]);
}

/**
 * Kirim permintaan fokus ke kanvas. Dipanggil saat baris catatan dipilih di palet; CanvasView
 * mengonsumsi permintaan ini (menyorot node + memusatkan kamera) begitu node-nya tersedia.
 */
export function requestCanvasNoteFocus(noteId: string): void {
  useCanvasNoteStore.getState().requestNoteFocus(noteId);
}
