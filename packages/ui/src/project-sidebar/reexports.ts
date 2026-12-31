export { readProjectSidebarView } from "@/project-sidebar/view-preference.js";
export { ArchiveManagement } from "@/project-sidebar/ArchiveManagement.js";
export { useWebRemoteControlRendererActions } from "@/project-sidebar/useWebRemoteControlRendererActions.js";
export { ProjectManagement } from "@/project-sidebar/ProjectManagement.js";
export {
  ProjectDirectoryProvider,
  useOptionalProjectDirectory,
  useOptionalProjectDirectoryActions,
  useOptionalProjectSelectionDirectory,
} from "@/project-sidebar/ProjectDirectoryProvider.js";
export { ProjectComposerMenu } from "@/project-sidebar/ProjectComposerMenu.js";
export { attachRemoteProjectWorkspace } from "@/project-sidebar/remote-navigation.js";
export { useRemoteWorkspaceConnectionGate } from "@/project-sidebar/useRemoteWorkspaceConnectionGate.js";
export { resolveEntryProject } from "@/project-sidebar/view.js";
export { ComposerSubmissionPendingContext } from "@/project-sidebar/ComposerSubmissionPendingContext.js";
export { ProjectFolderIcon } from "@/project-sidebar/ProjectFolderIcon.js";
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
