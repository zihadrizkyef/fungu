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

/** Menempelkan titik kanvas ke titik latar terdekat; titik digambar di tengah tiap petak. */
export function snapToCanvasGrid(point: { x: number; y: number }): { x: number; y: number } {
  const half = CANVAS_DOT_SIZE_PX / 2;
  const snap = (value: number) =>
    Math.round((value - half) / CANVAS_DOT_SIZE_PX) * CANVAS_DOT_SIZE_PX + half;
  return { x: snap(point.x), y: snap(point.y) };
}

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
  activeWorkspaceIdentity?: string;
  onOpenFocus(project?: VirtualProject): void;
  onSelectTask: ProjectSidebarProps["onSelectTask"];
  onCreateTask?(): void;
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
  /**
   * Fungu: Hapus project di menu klik kanan node project (docs/fungu/proyek-ganda.md) — dipakai
   * untuk membuang project duplikat. Menu sudah meminta konfirmasi; jalurnya sama dengan baris
   * sidebar (`service.deleteProject` lalu refresh).
   */
  onDeleteProject?: (project: VirtualProject) => void;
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
  /** Fungu: buka draf di composer (klik node); sama dengan aksi di sidebar. */
  runDraft?: (draft: PromptDraft) => void;
  /** Fungu: Hapus draf dari menu node; memakai toast Urungkan yang sama dengan sidebar. */
  deleteDraft?: (draft: PromptDraft) => void;
  /**
   * Fungu: semua project milik Host (bukan hanya yang difokuskan). Catatan yang project-nya tidak
   * ada lagi di sini tampil sebagai catatan bebas, bukan tersembunyi (docs/fungu/catatan-kanvas.md
   * §Penyimpanan). Tanpa prop ini perilaku lama (tersembunyi) tetap berlaku.
   */
  knownProjectIds?: ReadonlySet<string>;
}
