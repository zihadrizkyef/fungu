/**
 * Ringkasan berkas berubah per giliran (B21) + bahan tombol urungkan (B22).
 *
 * Murni: ItemChat[] → daftar ringkasan giliran. Tidak menyentuh React, DOM, atau IPC.
 * Sumber datanya kartu diff yang sudah diurai `pesan.ts` (tool Edit/Write/MultiEdit yang
 * berhasil) — jadi perubahan lewat perintah shell (Bash) memang tidak dilacak di sini.
 *
 * Keterbatasan yang disengaja:
 * - diffstat ±baris adalah perkiraan dari old/new string tool, bukan diff asli di disk;
 * - status `A` (berkas baru) hanya tebakan: buang = 0 dianggap tulis baru.
 */
import type { ItemChat } from './pesan'

/** Satu berkas yang berubah di satu giliran. */
export interface BerkasBerubah {
  /** Jalur apa adanya dari tool (bisa absolute). */
  jalur: string
  /** `M` = diedit, `A` = diperkirakan berkas baru. */
  status: 'M' | 'A'
  /** Perkiraan baris ditambah / dibuang. */
  tambah: number
  buang: number
}

/** Ringkasan satu giliran: berkas yang berubah, total ±barisnya. */
export interface RingkasanGiliran {
  berkas: BerkasBerubah[]
  totalTambah: number
  totalBuang: number
}

export type RingkasanPerGiliran = Map</* id pesan user penutup */ string | null, RingkasanGiliran>

/**
 * Kelompokkan berkas berubah per giliran. Giliran dipisah pesan user (sama seperti peta
 * giliran di rail): semua item setelah pesan user sampai pesan user berikutnya = satu giliran.
 * Kunci hasil: id pesan user yang MENUTUP giliran itu, atau `null` untuk giliran terakhir
 * (belum ditutup pesan user baru). Hanya giliran yang punya berkas berubah yang ikut.
 */
export function ringkasanPerGiliran(items: readonly ItemChat[]): RingkasanPerGiliran {
  const hasil: RingkasanPerGiliran = new Map()
  /** path → butir gabungan untuk giliran yang sedang dikumpulkan. */
  let kini = new Map<string, BerkasBerubah>()

  const tutup = (idUser: string | null) => {
    if (kini.size === 0) return
    const berkas = [...kini.values()]
    hasil.set(idUser, {
      berkas,
      totalTambah: berkas.reduce((a, b) => a + b.tambah, 0),
      totalBuang: berkas.reduce((a, b) => a + b.buang, 0)
    })
    kini = new Map()
  }

  for (const item of items) {
    if (item.jenis === 'user') {
      tutup(item.id)
      continue
    }
    if (item.jenis !== 'diff' || item.keadaan !== 'ok' || item.berkas === '') continue
    const lama = kini.get(item.berkas)
    kini.set(item.berkas, {
      jalur: item.berkas,
      // Sekali terlihat ada baris dibuang → pasti edit, bukan tulis baru.
      status: (lama?.buang ?? 0) + item.dibuang > 0 ? 'M' : 'A',
      tambah: (lama?.tambah ?? 0) + item.ditambah,
      buang: (lama?.buang ?? 0) + item.dibuang
    })
  }
  tutup(null)
  return hasil
}

/** Jalur untuk ditampilkan: kalau panjang, tampil segmen terakhir + segmen sebelumnya redup. */
export function jalurTampil(jalur: string): { depan: string; belakang: string } {
  const bagian = jalur.split(/[\\/]/).filter((s) => s !== '')
  if (bagian.length <= 2) return { depan: '', belakang: bagian.join('/') }
  return { depan: bagian.slice(0, -1).join('/') + '/', belakang: bagian[bagian.length - 1]! }
}
