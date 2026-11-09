/**
 * Aksi pesan di panel chat (T-132): salin, edit, ulangi giliran, fork. Semua fungsi di sini
 * murni — tidak menyentuh React, DOM, atau IPC — supaya gampang dites.
 *
 * Catatan jujur soal edit & ulangi: CLI `--resume` tidak bisa menulis ulang riwayat sesi,
 * jadi edit pesan user dan "ulangi giliran" **selalu mengirim pesan baru**. Pesan lama tetap
 * tercatat di riwayat; agent mengulang giliran dari teks yang baru.
 */

import type { ItemChat } from './pesan'

/** Aksi yang bisa dipakai user pada satu balon pesan. */
export type AksiPesan = 'salin' | 'edit' | 'ulangi' | 'fork'

/** Batas panjang ringkasan konteks yang disisipkan ke chat hasil fork. */
export const BATAS_RINGKASAN_FORK = 6_000

export interface KondisiAksi {
  /** Pesan user ini adalah pesan user terakhir di percakapan (syarat aksi "ulangi"). */
  pesanTerakhir: boolean
  /**
   * Agent sedang diam (tidak jalan dan tidak sedang mengirim). Edit dan ulangi hanya
   * ditawarkan saat diam: saat giliran berjalan, jalurnya antre/sisip dan itu membingungkan.
   */
  diam: boolean
}

/**
 * Aksi yang tersedia untuk satu item chat, urut tampilnya di layar:
 * Salin · Edit · Ulangi · Fork. Balon selain percakapan (tool, diff, izin, dsb.) tidak punya
 * aksi — salin blok kode/tabel sudah ditangani bagian Markdown sendiri.
 */
export function aksiBalon(item: ItemChat, k: KondisiAksi): AksiPesan[] {
  if (item.jenis === 'user') {
    return [
      'salin',
      ...(k.diam ? (['edit'] as const) : []),
      ...(k.diam && k.pesanTerakhir ? (['ulangi'] as const) : []),
      'fork'
    ]
  }
  if (item.jenis === 'teks') return ['salin', 'fork']
  return []
}

/** Label + keterangan satu aksi, dipakai `title` tombol ikon. */
export function keteranganAksi(aksi: AksiPesan): string {
  switch (aksi) {
    case 'salin':
      return 'Salin pesan'
    case 'edit':
      return 'Edit dan kirim ulang'
    case 'ulangi':
      return 'Ulangi giliran ini'
    case 'fork':
      return 'Fork: lanjut di chat baru'
  }
}

/**
 * Ringkasan konteks untuk fork (B03): CLI `claude --resume <sid>` melanjutkan **seluruh**
 * sesi, bukan memotong di pesan tertentu, jadi chat baru tidak di-resume. Sebagai gantinya,
 * potongan percakapan sampai pesan terpilih disisipkan sebagai pesan user pertama di chat
 * baru, ditandai jelas "Dilanjutkan dari chat …" supaya agent (dan user) tahu asalnya.
 * `null` bila tidak ada percakapan yang layak dibawa (mis. cuma kartu tool).
 */
export function teksFork(
  namaSumber: string,
  items: readonly ItemChat[],
  idSampai: string
): string | null {
  const potongan: string[] = []
  for (const it of items) {
    if (it.jenis === 'user' && it.teks.trim() !== '') {
      potongan.push(`Kamu: ${it.teks}`)
    } else if (it.jenis === 'teks' && it.teks.trim() !== '') {
      potongan.push(`Agent: ${it.teks}`)
    }
    if (it.id === idSampai) break
  }
  if (potongan.length === 0) return null
  const isi = ringkasDariDepan(potongan.join('\n\n'), BATAS_RINGKASAN_FORK)
  return (
    `[Pesan otomatis Fungu] Dilanjutkan dari chat “${namaSumber}”. ` +
    `Ini potongan percakapan sampai titik fork, dipakai sebagai konteks — jangan dibalas dulu.\n\n${isi}`
  )
}

/**
 * Potong ringkasan kalau kepanjangan, dari **depan** (potongan terdekat titik fork ada di
 * akhir, jadi bagian itu yang paling penting dipertahankan utuh).
 */
function ringkasDariDepan(teks: string, batas: number): string {
  if (teks.length <= batas) return teks
  return `…(potongan lebih lama dipangkas)\n\n${teks.slice(teks.length - batas)}`
}
