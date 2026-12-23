/**
 * Fungu: query awal palet Ctrl+K dari kanvas (docs/fungu/cari-langsung-kanvas.md, keputusan 4).
 *
 * Kanvas menaruh satu karakter yang baru diketik lalu membuka palet. Palet (`CommandCenterDialog`)
 * membaca nilai ini sekali saat berubah menjadi terbuka, lalu store dikosongkan. Store hanya
 * perantara di memori; tidak dipersist dan tidak memakai timer.
 */
import { create } from "zustand";

interface PaletteSeedState {
  pending: string | null;
  request: (text: string) => void;
  consume: () => string | null;
}

const usePaletteSeedStore = create<PaletteSeedState>((set, get) => ({
  pending: null,
  request: (text) => set({ pending: text }),
  consume: () => {
    const current = get().pending;
    if (current !== null) set({ pending: null });
    return current;
  },
}));

/** Menyimpan query awal untuk palet berikutnya yang terbuka. Menggantikan yang belum dibaca. */
export function requestPaletteSeedQuery(text: string): void {
  usePaletteSeedStore.getState().request(text);
}

/** Mengembalikan query awal yang tertunda lalu mengosongkannya; null bila tidak ada. */
export function consumePaletteSeedQuery(): string | null {
  return usePaletteSeedStore.getState().consume();
}

// Dialog modal (palet, Fokus, rename, konfirmasi). Sama dengan MODAL_DIALOG_SELECTOR di SessionPane.
const OPEN_MODAL_SELECTOR = '[role="dialog"]:not([aria-modal="false"]), [role="alertdialog"]';

/**
 * Target yang menerima ketikan teks. Ditulis lokal (bukan impor `@/shortcuts/bindings.js`) karena
 * modul project-sidebar tidak mendeklarasikan dependensi ke `shortcuts` (architecture:check).
 */
export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
}

/** Ada dialog modal terbuka: pintasan kanvas tidak boleh bekerja di baliknya. */
export function hasOpenModalDialog(): boolean {
  return document.querySelector(OPEN_MODAL_SELECTOR) !== null;
}

/**
 * Apakah tombol ini boleh membuka palet dengan karakter itu sebagai query awal.
 *
 * Hanya karakter cetak tunggal (bukan spasi, bukan Enter/Esc/F2/Tab, dan bukan tombol panjang
 * seperti "ArrowUp"). Tidak berlaku bila ada Ctrl/Alt/Meta, auto-repeat, IME composing, event sudah
 * di-`preventDefault` pintasan lain, fokus di input/textarea/select/contenteditable, atau ada dialog
 * modal terbuka (termasuk palet itu sendiri).
 *
 * Pintasan kanvas yang ada tidak bertabrakan: di kanvas belum ada pintasan huruf tunggal di kode
 * (`F` muat semua hanya tombol di toolbar). Pintasan window (`useAppKeyboard`, capture) memanggil
 * preventDefault lebih dulu, jadi pintasan itu selalu menang.
 */
export function isPaletteSeedKey(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.isComposing || event.repeat) return false;
  if (event.ctrlKey || event.altKey || event.metaKey) return false;
  const key = event.key;
  // Panjang 1 karakter kode poin (emoji/surrogate tetap satu), dan bukan karakter spasi.
  if (Array.from(key).length !== 1 || /\s/u.test(key)) return false;
  if (isTextEntryTarget(event.target)) return false;
  if (hasOpenModalDialog()) return false;
  return true;
}
