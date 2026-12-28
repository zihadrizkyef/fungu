import { readableTitleText } from "@zcode/shared/session-title-text";
import type { ProjectTask, VirtualProject } from "@/project-sidebar/contract.js";
import { getTaskListAttention, isTaskListRowActive } from "@/v4/taskListRowActivity.js";
import type { CanvasNote } from "@/project-sidebar/canvas/canvas-note-store.js";
import type { CanvasTree } from "@/project-sidebar/canvas/canvas-tree.js";
import type { CanvasGroup } from "@/project-sidebar/canvas/canvas-tree-store.js";
import { draftProjectKey, type PromptDraft } from "@/store/promptDraftStore.js";

/** Synthetic node; its key never collides with project/task storage keys. */
export const CANVAS_UNASSIGNED_KEY = "__fungu_canvas_unassigned__";

export const CANVAS_SIZES = {
  /** Fungu: lebar bawaan terkecil dan terbesar project/kelompok (docs/fungu/kanvas-nyaman.md). */
  projectWidth: 170,
  holderMaxWidth: 300,
  projectHeight: 40,
  taskWidth: 236,
  taskHeight: 44,
  taskGap: 6,
  blockGap: 26,
  projectX: 20,
  /** Fungu: pohon kanvas (docs/fungu/pohon-kanvas.md §Tata letak). */
  groupHeight: 38,
  /** Jarak ke kolom anak, dari kelompok dan dari project/Tanpa proyek. */
  groupLevelGap: 40,
  projectLevelGap: 32,
  branchGap: 12,
  /** Fungu: ukuran awal catatan (docs/fungu/catatan-kanvas.md). */
  noteWidth: 220,
  noteHeight: 96,
} as const;

/** Lebar huruf dalam em untuk judul semi-tebal; sengaja sedikit di atas font sistem. */
export function canvasCharEm(char: string): number {
  if (/[ijlI.,:;'|!]/.test(char)) return 0.33;
  if (/[ frt()[\]{}\-/\\"]/.test(char)) return 0.44;
  if (/[MW@%]/.test(char)) return 0.98;
  if (/[mw]/.test(char)) return 0.9;
  const code = char.codePointAt(0) ?? 0;
  // CJK, Hangul, lebar penuh, dan emoji memakai satu kotak penuh atau lebih.
  if (code > 0xffff) return 1.3;
  if (code >= 0x1100 && (code <= 0x11ff || code >= 0x2e80)) return 1.02;
  if (/\p{Lu}/u.test(char)) return 0.72;
  return 0.6;
}

/*
 * Ruang di node project/kelompok selain nama (canvas.css). Tombol dihitung 40 px = area klik
 * 20 px layar pada zoom 0,5, ditambah gap 7 px.
 */
/** Padding 18 px kiri dan 14 px kanan (canvas.css). */
const HOLDER_FRAME_PX = 32;
const HOLDER_DOT_PX = 13;
const HOLDER_BUTTON_PX = 47;
/** Tombol `+` melayang di ujung nama (tanpa gap); tetap diberi tempat agar nama tidak tertutup. */
const HOLDER_CREATE_PX = 40;

/**
 * Fungu: lebar bawaan project/kelompok menurut namanya (docs/fungu/kanvas-nyaman.md). Murni dan
 * deterministik (perkiraan lebar huruf, bukan mengukur DOM) karena dipakai `buildCanvasModel`.
 */
export function canvasHolderWidth(
  kind: "group" | "project" | "unassigned",
  name: string,
  childCount: number,
): number {
  const fontSize = kind === "group" ? 14 : 13;
  const em = Array.from(name).reduce((sum, char) => sum + canvasCharEm(char), 0);
  // Cadangan 6% + 4 px: meleset lebar lebih baik daripada nama terpotong.
  const text = Math.ceil(em * fontSize * 1.06) + 4;
  // Titik perhatian selalu dihitung agar lebar tidak berubah mengikuti status chat.
  const extra =
    HOLDER_FRAME_PX +
    HOLDER_DOT_PX +
    (childCount > 0 ? HOLDER_BUTTON_PX : 0) +
    (kind === "unassigned" ? 0 : HOLDER_BUTTON_PX) +
    (kind === "group" ? 0 : HOLDER_CREATE_PX);
  return Math.max(CANVAS_SIZES.projectWidth, Math.min(CANVAS_SIZES.holderMaxWidth, text + extra));
}

/** Enam warna di canvas.css (`--fungu-hue-*`). Merah-merah muda tidak dipakai: artinya masalah. */
const CANVAS_HUE_COUNT = 6;

/** Tetap per project (hash kunci), jadi menambah project tidak mengubah warna yang lain. */
export function canvasProjectHue(key: string): string {
  let hash = 0;
  for (const char of key) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return `var(--fungu-hue-${hash % CANVAS_HUE_COUNT})`;
}

export type CanvasTaskStatus = "idle" | "running" | "attention" | "error";

export interface CanvasPoint {
  x: number;
  y: number;
}

export type CanvasPositions = Record<string, CanvasPoint>;

export interface CanvasNodeSize {
  width: number;
  height: number;
}

/** Ukuran node yang diatur user; key sama dengan posisi (projectKey/taskFocusKey). */
export type CanvasSizes = Record<string, CanvasNodeSize>;

/** Batas ukuran node saat ditarik lewat handel resize. */
export const CANVAS_NODE_MIN_WIDTH = 120;
export const CANVAS_NODE_MIN_HEIGHT = 36;
export const CANVAS_NODE_MAX_WIDTH = 640;
export const CANVAS_NODE_MAX_HEIGHT = 360;

export function clampCanvasNodeSize(width: number, height: number): CanvasNodeSize {
  return {
    width: Math.max(CANVAS_NODE_MIN_WIDTH, Math.min(CANVAS_NODE_MAX_WIDTH, width)),
    height: Math.max(CANVAS_NODE_MIN_HEIGHT, Math.min(CANVAS_NODE_MAX_HEIGHT, height)),
  };
}

export interface CanvasTaskNode {
  kind: "task";
  key: string;
  task: ProjectTask;
  status: CanvasTaskStatus;
  unread: boolean;
  /** Fungu: nama project asli bila chat diletakkan di luar project itu; selain itu null. */
  ownerName: string | null;
  /** Fungu: warna project asalnya (docs/fungu/gaya-racikan.md); kosong = netral. */
  hue?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Fungu: draf prompt (docs/fungu/draft-prompt.md §2). Node ini hanya tampilan; klik = jalankan
 * draf lewat composer, klik kanan = Jalankan/Hapus. Tidak masuk hitungan chat.
 */
export interface CanvasDraftNode {
  kind: "draft";
  /** `draft:<id>`; kunci posisi/ukuran tersimpan memakai kunci ini juga. */
  key: string;
  draft: PromptDraft;
  /** Fungu: warna project asalnya (docs/fungu/gaya-racikan.md); kosong = netral. */
  hue?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface CanvasHolderNode {
  key: string;
  name: string;
  /** Jumlah chat di seluruh turunan, termasuk yang sedang dilipat. */
  totalTaskCount: number;
  /** Jumlah anak langsung; 0 = tidak ada yang bisa dilipat. */
  childCount: number;
  hasAttention: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasProjectNode extends CanvasHolderNode {
  kind: "project" | "unassigned";
  project: VirtualProject | null;
  /** Fungu: tampil sebagai chip di bawah kelompoknya (canvas-compact.ts). */
  compact?: boolean;
  /** Fungu: warna project asalnya (docs/fungu/gaya-racikan.md); kosong = netral. */
  hue?: string;
}

/** Fungu: kelompok buatan user (docs/fungu/pohon-kanvas.md); murni susunan tampilan. */
export interface CanvasGroupNode extends CanvasHolderNode {
  kind: "group";
  /** `group:<id>`. */
  key: string;
  group: CanvasGroup;
  /** Lebar blok chip di bawah kelompok; garis ke anak lain lurus sampai melewatinya. */
  reach?: number;
}

export type CanvasNode =
  | CanvasGroupNode
  | CanvasProjectNode
  | CanvasTaskNode
  | CanvasDraftNode
  | CanvasNoteNode;

/**
 * Fungu: catatan kanvas (docs/fungu/catatan-kanvas.md). Node ini murni tampilan user: bukan chat,
 * bukan draf, dan tidak pernah menyentuh Host/CLI. Posisi/ukuran ada di record catatan.
 */
export interface CanvasNoteNode {
  kind: "note";
  /** `note:<id>`; tidak bentrok dengan projectKey/taskFocusKey/draft:<id>. */
  key: string;
  note: CanvasNote;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasModel {
  /** Node yang digambar, induk selalu sebelum anaknya. */
  nodes: CanvasNode[];
  /** Node project dan Tanpa proyek yang digambar. */
  projects: CanvasProjectNode[];
  /** Fungu: node catatan yang digambar. */
  notes: CanvasNoteNode[];
  /** Node yang digambar menurut kunci. */
  nodeByKey: Map<string, CanvasNode>;
  /** Pohon lengkap, termasuk yang dilipat atau di luar cabang aktif. */
  tree: CanvasTree;
  /** Semua node di pohon; x/y hanya bermakna untuk node yang juga ada di `nodeByKey`. */
  allNodes: ReadonlyMap<string, CanvasNode>;
  /** Cabang yang benar-benar tampil; null = Semua. Bisa berupa tampilan gabungan. */
  branch: string | null;
  /** Node pilihan cabang yang digambar paling atas; kosong = Semua. */
  roots: readonly string[];
  /** Geseran node di tampilan gabungan terhadap letaknya di Semua; kosong di tampilan lain. */
  shifts: ReadonlyMap<string, CanvasPoint>;
  /** Chat di luar cabang yang butuh user. */
  outsideAttention: CanvasTaskNode[];
}

export interface CanvasBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function canvasTaskStatus(task: ProjectTask): CanvasTaskStatus {
  if (task.pendingInteraction || getTaskListAttention(task)) return "attention";
  if (isTaskListRowActive(task)) return "running";
  if (task.status === "error") return "error";
  return "idle";
}

/** Fungu: judul node draf = baris pertama prompt yang tidak kosong, dipotong agar node tetap ringkas. */
export function firstPromptLine(text: string, maxChars = 120): string {
  const line =
    text
      .split("\n")
      .find((part) => part.trim().length > 0)
      ?.trim() ?? "";
  // Link mention tidak boleh terpotong di tengah: ukur panjang dari teks yang terbaca.
  const readable = readableTitleText(line);
  return readable.length > maxChars ? `${readable.slice(0, maxChars - 1)}…` : line;
}

/** Fungu: kunci node project untuk draf; null (tanpa proyek) memakai node unassigned. */
export function canvasDraftGroupKey(draft: Pick<PromptDraft, "hostId" | "projectId">): string {
  return draft.projectId === null ? CANVAS_UNASSIGNED_KEY : draftProjectKey(draft);
}

export function canvasBounds(model: CanvasModel): CanvasBounds {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const node of model.nodes) {
    minX = Math.min(minX, node.x);
    minY = Math.min(minY, node.y);
    maxX = Math.max(maxX, node.x + node.width);
    maxY = Math.max(maxY, node.y + node.height);
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, width: 0, height: 0 };
  return {
    x: minX,
    y: minY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
}

type CanvasEdgeSource = Pick<CanvasNode, "x" | "y" | "width" | "height"> & { reach?: number };

/**
 * Titik mulai lengkungan ke node di kanan. Kelompok ber-chip: lurus dulu sampai tepi kanan blok
 * chip supaya garisnya tidak mencoret chip; hanya bila tujuan memang berada di kanan blok itu.
 */
function canvasEdgeBend(from: CanvasEdgeSource, targetX: number): number {
  const right = from.x + from.width;
  const block = from.x + (from.reach ?? 0);
  return block > right && targetX >= block ? block : right;
}

export function canvasEdgePath(
  from: CanvasEdgeSource,
  to: Pick<CanvasNode, "x" | "y" | "width" | "height">,
): string {
  const x1 = from.x + from.width;
  const y1 = from.y + from.height / 2;
  const x2 = to.x;
  const y2 = to.y + to.height / 2;
  const bend = canvasEdgeBend(from, x2);
  const curve = Math.max(36, (x2 - bend) * 0.45);
  const lead = bend > x1 ? `L ${bend} ${y1} ` : "";
  return `M ${x1} ${y1} ${lead}C ${bend + curve} ${y1}, ${x2 - curve} ${y2}, ${x2 - 1.5} ${y2}`;
}

/**
 * Fungu: garis project → catatan (docs/fungu/catatan-kanvas.md §Tampilan). Catatan biasanya
 * diletakkan di kiri project, jadi arahnya bisa berlawanan dengan garis struktur chat yang selalu
 * kiri→kanan. Sisi yang dipakai adalah sisi project dan sisi catatan yang saling berhadapan.
 */
export function canvasNoteEdgePath(
  from: CanvasEdgeSource,
  to: Pick<CanvasNode, "x" | "y" | "width" | "height">,
): string {
  const noteOnLeft = to.x + to.width / 2 < from.x + from.width / 2;
  const x1 = noteOnLeft ? from.x : from.x + from.width;
  const y1 = from.y + from.height / 2;
  const x2 = noteOnLeft ? to.x + to.width : to.x;
  const y2 = to.y + to.height / 2;
  const bend = noteOnLeft ? x1 : canvasEdgeBend(from, x2);
  const curve = Math.max(24, Math.abs(x2 - bend) * 0.45) * (noteOnLeft ? -1 : 1);
  const lead = bend === x1 ? "" : `L ${bend} ${y1} `;
  return `M ${x1} ${y1} ${lead}C ${bend + curve} ${y1}, ${x2 - curve} ${y2}, ${x2 + (noteOnLeft ? 1.5 : -1.5)} ${y2}`;
}
