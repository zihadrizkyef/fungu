/**
 * Fungu: katalog project ringkas untuk palet Ctrl+K (docs/fungu/cari-langsung-kanvas.md §Sumber data).
 *
 * Palet (`CommandCenterDialog`) dirender di `App.tsx` di luar `ProjectDirectoryProvider`, sehingga
 * tidak bisa membaca direktori project lewat context. ProjectSidebar berada di dalam provider dan
 * sudah memegang daftar project, jadi ia menerbitkan katalog baca-saja ke store ini. Palet dan
 * pencarian catatan hanya membaca store; tidak ada yang menulis dari luar ProjectSidebar.
 */
import { useEffect } from "react";
import { create } from "zustand";

/** Satu project di katalog: cukup untuk mencocokkan nama dan membentuk kunci fokus. */
export interface CanvasProjectCatalogItem {
  hostId: string;
  projectId: string;
  name: string;
}

interface CanvasProjectCatalogState {
  projects: readonly CanvasProjectCatalogItem[];
  /** Mengganti katalog. Isi yang sama tidak mengubah referensi, sehingga tidak memicu render ulang. */
  setProjects: (next: readonly CanvasProjectCatalogItem[]) => void;
}

const EMPTY_CATALOG: readonly CanvasProjectCatalogItem[] = [];

function sameCatalog(
  left: readonly CanvasProjectCatalogItem[],
  right: readonly CanvasProjectCatalogItem[],
): boolean {
  if (left.length !== right.length) return false;
  return left.every(
    (item, index) =>
      item.hostId === right[index]?.hostId &&
      item.projectId === right[index]?.projectId &&
      item.name === right[index]?.name,
  );
}

export const useCanvasProjectCatalogStore = create<CanvasProjectCatalogState>((set, get) => ({
  projects: EMPTY_CATALOG,
  setProjects: (next) => {
    if (sameCatalog(get().projects, next)) return;
    set({ projects: next });
  },
}));

/** Katalog project untuk palet; baca-saja di luar ProjectSidebar. */
export function useCanvasProjectCatalog(): readonly CanvasProjectCatalogItem[] {
  return useCanvasProjectCatalogStore((state) => state.projects);
}

/**
 * Dipanggil sekali di ProjectSidebar. Menerbitkan daftar hanya saat isinya berubah dan mengosongkan
 * katalog saat ProjectSidebar unmount, supaya palet tidak menampilkan project dari sidebar yang sudah
 * tidak ada. `projects` harus berupa nilai ter-memo agar effect tidak berjalan di setiap render.
 */
export function useCanvasProjectCatalogPublisher(projects: readonly CanvasProjectCatalogItem[]): void {
  const setProjects = useCanvasProjectCatalogStore((state) => state.setProjects);

  useEffect(() => {
    setProjects(projects);
  }, [projects, setProjects]);

  useEffect(() => () => setProjects(EMPTY_CATALOG), [setProjects]);
}
