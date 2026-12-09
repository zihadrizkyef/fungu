import type {
  ProjectSidebarProps,
  ProjectTask,
  ProjectTree,
  VirtualProject,
} from "@/project-sidebar/contract.js";
import type { PromptDraft } from "@/store/promptDraftStore.js";

export const CANVAS_ZOOM_MIN = 0.2;
export const CANVAS_ZOOM_MAX = 2;
/** Kecepatan zoom pinch trackpad; Chromium melaporkan pinch sebagai Ctrl+roda. */
export const CANVAS_ZOOM_RATE_PINCH = 0.01;
/** Kecepatan zoom roda mouse (Ctrl+roda); langkah per klik lebih kasar. */
export const CANVAS_ZOOM_RATE_WHEEL = 0.0024;
export const CANVAS_VIEW_PADDING_PX = 28;
export const CANVAS_DOT_SIZE_PX = 22;

/**
 * Tebak asal roda: roda mouse melapor delta bulat besar tanpa deltaX (atau per baris),
 * trackpad/pinch melapor delta kecil atau pecahan. Sumbernya aturan kanvas lama.
 */
export function isMouseWheel(event: WheelEvent): boolean {
  if (event.deltaMode !== 0) return true;
  return event.deltaX === 0 && Number.isInteger(event.deltaY) && Math.abs(event.deltaY) >= 50;
}
export const CANVAS_HINT_VISIBLE_MS = 9000;
export const CANVAS_SAVE_DEBOUNCE_MS = 300;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export interface CanvasViewProps {
  tree: ProjectTree;
  projects: readonly VirtualProject[];
  /** Fungu: tree lengkap untuk mode Lihat semua (docs/project-focus.md); tetap memakai fokus untuk normal. */
  fullTree: ProjectTree;
  /** Fungu: project dari tree lengkap (termasuk yang tidak difokuskan) untuk mode Lihat semua. */
  fullProjects: readonly VirtualProject[];
  /** Fungu: kunci fokus untuk menandai node redup di mode Lihat semua (`taskFocusKey`). */
  focusedTaskKeys: readonly string[];
  /** Fungu: kunci fokus project (`projectKey`) untuk mode Lihat semua. */
  focusedProjectKeys: readonly string[];
  /**
   * Kunci penyimpanan tata letak kanvas. Scope-nya panel proyek (Host), bukan workspace
   * aktif — lihat `canvas-storage.ts`. Berubah hanya saat panel berpindah Host.
   */
  storageScope: string;
  /** Kunci per-workspace versi lama; tata letak dipindahkan sekali bila scope belum ada. */
  legacyStorageKeys?: readonly string[];
  loading?: boolean;
  error?: string | null;
  /**
   * Workspace yang sedang dibuka jendela ini (`workspaceIdentity` atau `workspacePath`).
   * Kanvas menampilkan semua project se-Host, tetapi hanya satu chat yang benar-benar
   * terbuka di area kanan: chat aktif milik workspace ini (docs/fungu/kanvas.md).
   */
  activeWorkspaceKey: string;
  onOpenFocus(): void;
  onSelectTask: ProjectSidebarProps["onSelectTask"];
  onCreateTask?(): void;
  onCreateProject?(): void;
  onOpenCommandCenter?(): void;
  onOpenSettings?(): void;
  onOpenAutomations?(): void;
  onOpenPluginStore?(): void;
  /** Opsi A (docs/fungu/kanvas.md): chat baru langsung di project node; null = tanpa proyek. */
  onCreateTaskInProject?(project: VirtualProject | null): void;
  /** Fungu: Selesai di menu node = keluar dari daftar fokus (bukan arsip), dengan Urungkan. */
  onSetTaskFocused?: (task: ProjectTask, focused: boolean) => void;
  /** Fungu: kunci chat "Nanti" (docs/fungu/chat-nanti.md); node ini diredupkan. */
  laterTaskKeys?: ReadonlySet<string>;
  /** Fungu: Tandai nanti / Fokuskan lagi di menu node; tidak mengubah daftar fokus. */
  onSetTaskLater?: (task: ProjectTask, later: boolean) => void;
  /** Fungu: Arsipkan di menu node memakai refresh direktori yang sama dengan baris sidebar. */
  refreshTasks?: () => Promise<void>;
  /** Fungu: Unfocus project di menu klik kanan node project (keluar dari daftar fokus). */
  onSetProjectFocused?: (project: VirtualProject, focused: boolean) => void;
  /** Fungu: kunci project "Nanti" (docs/fungu/chat-nanti.md); seluruh klaster project diredupkan. */
  laterProjectKeys?: ReadonlySet<string>;
  /** Fungu: Tandai nanti / Fokuskan lagi untuk project di menu node project. */
  onSetProjectLater?: (project: VirtualProject, later: boolean) => void;
  /**
   * Fungu: panel chat disembunyikan lewat tombol X di kartu chat (docs/fungu/kanvas.md).
   * Selama tersembunyi tidak ada chat yang benar-benar terbuka, jadi kanvas berhenti menandai
   * node chat aktif dan melepas pilihan node project/chat.
   */
  chatPanelHidden?: boolean;
  /** Fungu: draf prompt (docs/fungu/draft-prompt.md); kanvas hanya menampilkan draf project yang difokuskan. */
  promptDrafts?: readonly PromptDraft[];
  /** Fungu: Jalankan draf (klik node atau menu); sama dengan aksi di sidebar. */
  runDraft?: (draft: PromptDraft) => void;
  /** Fungu: Hapus draf dari menu node; memakai toast Urungkan yang sama dengan sidebar. */
  deleteDraft?: (draft: PromptDraft) => void;
}
