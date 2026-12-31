// Fungu: palet Ctrl+K memakai scope + hasil pencarian catatan dari modul project-sidebar
// (docs/fungu/catatan-kanvas.md §Interaksi); helper baru ada di folder canvas yang managed.
export {
  requestCanvasNoteFocus,
  useCanvasNoteSearchItems,
  type CanvasNoteSearchItem,
} from "@/project-sidebar/canvas/canvas-note-search.js";
export { canvasStorageScopeKey } from "@/project-sidebar/canvas/canvas-scope.js";
// Fungu: bagian Project di palet Ctrl+K (docs/fungu/cari-langsung-kanvas.md §Interaksi).
export {
  useCanvasProjectSearchItems,
  type CanvasProjectSearchItem,
} from "@/project-sidebar/canvas/canvas-project-search.js";
// Fungu: jembatan fokus dari palet Ctrl+K (docs/fungu/cari-langsung-kanvas.md).
export {
  requestCanvasShowProject,
  requestCanvasNewChat,
  requestCanvasPinTask,
} from "@/project-sidebar/canvas/canvas-search-intent.js";
// Fungu: kanvas membuka palet dengan query awal (docs/fungu/cari-langsung-kanvas.md, keputusan 4).
export {
  requestPaletteSeedQuery,
  consumePaletteSeedQuery,
} from "@/project-sidebar/canvas/canvas-palette-seed.js";
