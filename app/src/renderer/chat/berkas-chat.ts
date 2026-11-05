/**
 * Tautan berkas di jawaban agent (T-082): preferensi perintah editor dan pesan galatnya.
 * Penyimpanan `localStorage` sengaja di sini, bukan di database: ini preferensi tampilan
 * perangkat, sama seperti tema (K-21).
 */

import { diDalamFolderChat, type TautanBerkas } from '@shared/berkas'

/** Kunci `localStorage` untuk perintah editor pilihan user. */
export const KUNCI_PERINTAH_EDITOR = 'fungu:perintah-editor'

/** Perintah editor bawaan (`code -g <berkas>:<baris>` = VS Code di baris itu). */
export const PERINTAH_EDITOR_BAWAAN = 'code -g'

/** Panjang perintah editor yang mau disimpan; lebih dari ini hampir pasti salah ketik. */
export const PERINTAH_EDITOR_MAKS = 120

/** Chat pemilik jawaban: dipakai untuk tahu folder kerja yang membatasi path. */
export interface InfoBerkasChat {
  nodeId: number
  /** Folder kerja efektif chat (milik sendiri atau warisan grup); `null` = belum ada. */
  folderKerja: string | null
}

/** Perintah editor tersimpan; kembali ke bawaan bila belum pernah diatur atau rusak. */
export function perintahEditorTersimpan(): string {
  try {
    const mentah = window.localStorage.getItem(KUNCI_PERINTAH_EDITOR)
    const bersih = (mentah ?? '').trim().replace(/\s+/g, ' ')
    if (bersih === '' || bersih.length > PERINTAH_EDITOR_MAKS) return PERINTAH_EDITOR_BAWAAN
    return bersih
  } catch {
    return PERINTAH_EDITOR_BAWAAN
  }
}

/** Simpan perintah editor; teks kosong = kembali ke bawaan. Mengembalikan yang tersimpan. */
export function simpanPerintahEditor(teks: string): string {
  const bersih = teks.trim().replace(/\s+/g, ' ').slice(0, PERINTAH_EDITOR_MAKS)
  const nilai = bersih === '' ? PERINTAH_EDITOR_BAWAAN : bersih
  try {
    window.localStorage.setItem(KUNCI_PERINTAH_EDITOR, nilai)
  } catch {
    // Penyimpanan diblokir: pilihannya tetap dipakai untuk sesi ini oleh pemanggil.
  }
  return nilai
}

/**
 * Kenapa tautan ini tidak bisa dibuka, atau `null` kalau seharusnya bisa.
 * Main tetap memeriksa ulang; ini hanya supaya user tahu sebelum mengklik.
 */
export function alasanTidakBisa(
  berkas: InfoBerkasChat | undefined,
  tautan: TautanBerkas
): string | null {
  if (!berkas?.folderKerja) {
    return 'Chat ini belum punya folder kerja, jadi berkas tidak bisa dibuka.'
  }
  if (!diDalamFolderChat(berkas.folderKerja, tautan.path)) {
    return 'Di luar folder kerja chat, jadi tidak dibuka.'
  }
  return null
}

/** Pesan galat IPC dibuat ramah: buang bungkus "Error invoking remote method '…'". */
export function pesanGalatBerkas(err: unknown): string {
  const teks = err instanceof Error ? err.message : String(err)
  return teks
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .trim()
}
