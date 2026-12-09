/**
 * Catatan kanvas store（Fungu「Catatan di kanvas」，见 docs/fungu/catatan-kanvas.md）。
 *
 * 唯一写入者：新建、编辑、拖动、缩放、删除都经过这里。CanvasView 只读取并调用 action。
 * Catatan hanya ada di localStorage laptop ini; tidak masuk Host, CLI, mesin luar, DB, atau
 * protokol — dan tidak pernah dikirim ke agen (beda dari draf prompt).
 */
import { create } from "zustand";
import { getSafeLocalStorage } from "@/lib/browserEnvironment.js";

export interface CanvasNote {
  id: string;
  /** Scope kanvas = Host; nilainya sama dengan `storageScope` tata letak kanvas. */
  scope: string;
  /** null = catatan bebas; selain itu project tempat catatan menempel. */
  projectId: string | null;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  createdAt: number;
  updatedAt: number;
}

const STORAGE_KEY = "fungu-canvas-notes";
/**
 * Tulis localStorage ditunda sebentar: seret node memanggil updateGeometry puluhan kali per
 * detik, sedangkan isi state di memori sudah memperbarui tampilan seketika.
 */
const PERSIST_DEBOUNCE_MS = 150;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isCanvasNote(value: unknown): value is CanvasNote {
  if (!value || typeof value !== "object") return false;
  const note = value as Record<string, unknown>;
  return (
    typeof note.id === "string" &&
    typeof note.scope === "string" &&
    (note.projectId === null || typeof note.projectId === "string") &&
    typeof note.text === "string" &&
    isFiniteNumber(note.x) &&
    isFiniteNumber(note.y) &&
    isFiniteNumber(note.width) &&
    isFiniteNumber(note.height) &&
    isFiniteNumber(note.createdAt) &&
    isFiniteNumber(note.updatedAt)
  );
}

function sortNotes(notes: CanvasNote[]): CanvasNote[] {
  return [...notes].sort((left, right) => left.createdAt - right.createdAt);
}

/** 解析持久化内容；损坏或结构不符的条目直接丢弃，不让一条坏数据清空整个列表。 */
function parseNotes(raw: string | null | undefined): CanvasNote[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? sortNotes(parsed.filter(isCanvasNote)) : [];
  } catch {
    return [];
  }
}

function readStoredNotes(): CanvasNote[] {
  try {
    return parseNotes(getSafeLocalStorage()?.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

function persistNotes(notes: CanvasNote[]): void {
  try {
    getSafeLocalStorage()?.setItem(STORAGE_KEY, JSON.stringify(notes));
  } catch {
    /* Mode privat atau storage penuh: catatan tetap hidup di memori jendela ini. */
  }
}

let pendingNotes: CanvasNote[] | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersist(notes: CanvasNote[]): void {
  pendingNotes = notes;
  if (persistTimer !== null) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    const latest = pendingNotes;
    pendingNotes = null;
    if (latest) persistNotes(latest);
  }, PERSIST_DEBOUNCE_MS);
}

/** Tulis yang masih tertunda saat jendela ditutup, supaya geser terakhir tidak hilang. */
function flushPendingPersist(): void {
  if (persistTimer !== null) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  const latest = pendingNotes;
  pendingNotes = null;
  if (latest) persistNotes(latest);
}

export type CanvasNoteGeometry = Partial<Pick<CanvasNote, "x" | "y" | "width" | "height">>;

export interface CanvasNoteState {
  notes: CanvasNote[];
  /** Teks catatan baru biasanya masih kosong: node langsung masuk mode edit. */
  addNote: (input: Omit<CanvasNote, "id" | "createdAt" | "updatedAt">) => CanvasNote;
  updateText: (id: string, text: string) => void;
  /**
   * Fungu: lepas/tempel project (docs/fungu/catatan-kanvas.md §Interaksi). Hanya `projectId`
   * yang berubah; posisi/ukuran/teks dibiarkan supaya barang user tidak bergeser diam-diam.
   * `null` = lepas menjadi catatan bebas.
   */
  setNoteProject: (id: string, projectId: string | null) => void;
  updateGeometry: (id: string, geometry: CanvasNoteGeometry) => void;
  /** 返回被移除的记录，便于调用方提供「撤销」。 */
  removeNote: (id: string) => CanvasNote | null;
  /** 撤销删除时放回；id 已存在则不重复插入。 */
  restoreNote: (note: CanvasNote) => void;
}

export const useCanvasNoteStore = create<CanvasNoteState>()((set, get) => {
  const commit = (notes: CanvasNote[]) => {
    set({ notes });
    schedulePersist(notes);
  };
  return {
    notes: readStoredNotes(),
    addNote: (input) => {
      const now = Date.now();
      const note: CanvasNote = { ...input, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
      commit(sortNotes([...get().notes, note]));
      return note;
    },
    updateText: (id, text) => {
      const current = get().notes;
      if (!current.some((note) => note.id === id && note.text !== text)) return;
      commit(
        current.map((note) => (note.id === id ? { ...note, text, updatedAt: Date.now() } : note)),
      );
    },
    updateGeometry: (id, geometry) => {
      const current = get().notes;
      if (!current.some((note) => note.id === id)) return;
      commit(
        current.map((note) =>
          note.id === id ? { ...note, ...geometry, updatedAt: Date.now() } : note,
        ),
      );
    },
    setNoteProject: (id, projectId) => {
      const current = get().notes;
      // Nilai sama = tidak ada perubahan; jangan sentuh updatedAt dengan sia-sia.
      if (!current.some((note) => note.id === id && note.projectId !== projectId)) return;
      commit(
        current.map((note) =>
          note.id === id ? { ...note, projectId, updatedAt: Date.now() } : note,
        ),
      );
    },
    removeNote: (id) => {
      const current = get().notes;
      const removed = current.find((note) => note.id === id) ?? null;
      if (!removed) return null;
      commit(current.filter((note) => note.id !== id));
      return removed;
    },
    restoreNote: (note) => {
      const current = get().notes;
      if (current.some((item) => item.id === note.id)) return;
      commit(sortNotes([...current, note]));
    },
  };
});

// 跨窗口同步：窗口 lain menulis → jendela ini hanya mengganti state memori, tidak menulis balik
// (sama dengan promptDraftStore). event.key null = localStorage.clear(), perlakukan sebagai kosong.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    useCanvasNoteStore.setState({ notes: parseNotes(event.newValue) });
  });
  window.addEventListener("pagehide", flushPendingPersist);
}
