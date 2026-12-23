/**
 * Catatan kanvas store（Fungu「Catatan di kanvas」，见 docs/fungu/catatan-kanvas.md）。
 *
 * 唯一写入者：新建、编辑、拖动、缩放、删除都经过这里。CanvasView 只读取并调用 action。
 * Catatan hanya ada di localStorage laptop ini; tidak masuk Host, CLI, mesin luar, DB, atau
 * protokol — dan tidak pernah dikirim ke agen (beda dari draf prompt).
 */
import { create } from "zustand";
import { getSafeLocalStorage } from "@/lib/browserEnvironment.js";
import { withCanvasColor, type CanvasColor } from "@/project-sidebar/canvas/canvas-color.js";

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
  /**
   * Fungu: true = letaknya mengikuti pohon (docs/fungu/pohon-kanvas.md §Tata letak) dan x/y
   * diabaikan. Catatan lama tidak punya field ini, jadi tetap di posisi yang diatur user.
   */
  auto?: boolean;
  /** Fungu: tidak ada = kertas kuning bawaan. */
  color?: CanvasColor;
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
    if (!Array.isArray(parsed)) return [];
    return sortNotes(parsed.filter(isCanvasNote).map((note) => withCanvasColor(note, note.color)));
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

export type CanvasNoteGeometry = Partial<
  Pick<CanvasNote, "x" | "y" | "width" | "height" | "auto">
>;

/**
 * Fungu: permintaan memusatkan kamera ke satu catatan, dikirim dari Ctrl+K
 * (docs/fungu/catatan-kanvas.md §Interaksi). Tidak dipersist ke localStorage: ini perintah
 * antar-komponen, bukan data catatan. `nonce` naik setiap permintaan supaya CanvasView tidak
 * menghapus permintaan yang lebih baru saat efeknya berjalan terlambat.
 */
export interface CanvasNoteFocusRequest {
  noteId: string;
  nonce: number;
}

export interface CanvasNoteState {
  notes: CanvasNote[];
  /** Permintaan fokus dari palet perintah; dikonsumsi CanvasView lalu dibersihkan. */
  focusRequest: CanvasNoteFocusRequest | null;
  /**
   * Fungu: id catatan yang sedang dirender kanvas. `null` = kanvas tidak mounted (mode lain),
   * sehingga palet boleh menampilkan semua catatan Host dan fokusnya menunggu. Tidak dipersist:
   * ini fakta sesi render, bukan data catatan.
   */
  visibleNoteIds: ReadonlySet<string> | null;
  /** Publikasikan catatan yang tampil; `null` saat kanvas unmount. */
  setVisibleNoteIds: (ids: string[] | null) => void;
  /** Minta kanvas menyorot dan memusatkan catatan ini saat node-nya tersedia. */
  requestNoteFocus: (noteId: string) => void;
  /** Hapus permintaan hanya bila `nonce`-nya masih yang terakhir diproses. */
  clearNoteFocus: (nonce: number) => void;
  /** Teks catatan baru biasanya masih kosong: node langsung masuk mode edit. */
  addNote: (input: Omit<CanvasNote, "id" | "createdAt" | "updatedAt">) => CanvasNote;
  updateText: (id: string, text: string) => void;
  updateGeometry: (id: string, geometry: CanvasNoteGeometry) => void;
  /** `undefined` = warna bawaan. */
  setColor: (id: string, color: CanvasColor | undefined) => void;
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
  // Penghitung nonce per modul: unik lintas jendela tidak perlu karena konsumennya jendela ini.
  let focusNonce = 0;
  return {
    notes: readStoredNotes(),
    focusRequest: null,
    visibleNoteIds: null,
    setVisibleNoteIds: (ids) => {
      const current = get().visibleNoteIds;
      if (ids === null) {
        if (current === null) return;
        set({ visibleNoteIds: null });
        return;
      }
      // Isi sama = jangan ganti referensi; model kanvas dibangun ulang sering (posisi, kamera,
      // data Host) dan tanpa penjagaan ini setiap render memicu langganan palet.
      if (current && current.size === ids.length && ids.every((id) => current.has(id))) return;
      set({ visibleNoteIds: new Set(ids) });
    },
    requestNoteFocus: (noteId) => {
      focusNonce += 1;
      set({ focusRequest: { noteId, nonce: focusNonce } });
    },
    clearNoteFocus: (nonce) => {
      set((state) => (state.focusRequest?.nonce === nonce ? { focusRequest: null } : state));
    },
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
    setColor: (id, color) => {
      const current = get().notes;
      if (!current.some((note) => note.id === id && note.color !== color)) return;
      commit(
        current.map((note) =>
          note.id === id ? { ...withCanvasColor(note, color), updatedAt: Date.now() } : note,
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
