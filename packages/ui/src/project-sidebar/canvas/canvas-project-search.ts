/**
 * Fungu: pencarian project untuk palet perintah Ctrl+K (docs/fungu/cari-langsung-kanvas.md
 * §Sumber data dan §Interaksi). Sumbernya katalog project yang diterbitkan ProjectSidebar
 * (`canvas-project-catalog.ts`), bukan hanya yang sudah difokuskan. Project yang sudah dihapus
 * (`deleted`) sudah disaring saat katalog diterbitkan, karena tidak bisa difokuskan lagi.
 *
 * Palet dirender di luar ProjectDirectoryProvider, jadi tidak bisa membaca direktori project
 * lewat context; lihat catatan di canvas-project-catalog.ts.
 */
import { useMemo } from "react";
import { useCanvasProjectCatalog } from "@/project-sidebar/canvas/canvas-project-catalog.js";

/** Batas baris project di palet; cukup untuk memilih cepat, tidak membanjiri bagian Percakapan. */
const CANVAS_PROJECT_SEARCH_LIMIT = 8;

const EMPTY_PROJECT_SEARCH_ITEMS: readonly CanvasProjectSearchItem[] = [];

export interface CanvasProjectSearchItem {
  /** Id Host pemilik project; bersama `projectId` membentuk kunci fokus project. */
  hostId: string;
  projectId: string;
  /** Nama project seperti yang dilihat di sidebar. */
  name: string;
}

/**
 * Project yang namanya memuat semua kata `query` (case-insensitive). `enabled` mematikan pencarian
 * saat palet tertutup, scope bukan "Semua", atau query kosong, tanpa mengubah urutan hook.
 */
export function useCanvasProjectSearchItems(
  query: string,
  enabled: boolean,
): readonly CanvasProjectSearchItem[] {
  const catalog = useCanvasProjectCatalog();

  return useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!enabled || !normalizedQuery) return EMPTY_PROJECT_SEARCH_ITEMS;
    const parts = normalizedQuery.split(/\s+/).filter(Boolean);
    const items: CanvasProjectSearchItem[] = [];
    for (const project of catalog) {
      const name = project.name.toLocaleLowerCase();
      if (!parts.every((part) => name.includes(part))) continue;
      items.push({ hostId: project.hostId, projectId: project.projectId, name: project.name });
      if (items.length >= CANVAS_PROJECT_SEARCH_LIMIT) break;
    }
    return items;
  }, [catalog, enabled, query]);
}
