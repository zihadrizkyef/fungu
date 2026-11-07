/**
 * Lampiran pesan user di main (T-103): periksa kiriman renderer, simpan ke folder data Fungu,
 * lalu susun teks + blok gambar yang dilihat agent.
 *
 * Unggahan dari renderer tidak dipercaya: nama dibersihkan, ukuran dibatasi, dan isinya
 * ditulis ke folder milik Fungu, tidak ke folder kerja user.
 */
import fs from 'node:fs'
import path from 'node:path'
import {
  BATAS_JUMLAH_LAMPIRAN,
  BATAS_LAMPIRAN_BYTES,
  BATAS_TEKS_INLINE,
  gambarKeModel,
  namaLampiranAman,
  terlihatTeks,
  thumbSah,
  ukuranDariBase64,
  type LampiranMasuk,
  type LampiranMeta
} from '@shared/lampiran'

/** Satu lampiran yang sudah ditulis ke disk dan siap dipakai pesan. */
export interface LampiranSiap {
  meta: LampiranMeta
  /** Isi base64 yang dinormalkan; hanya dipakai untuk gambar yang dikirim ke model. */
  data: string
  /** Isi berkas bila berupa teks pendek; `null` untuk gambar, biner, atau berkas besar. */
  isiTeks: string | null
}

/** Galat lampiran; pesannya langsung bisa ditampilkan di panel chat. */
export class LampiranError extends Error {
  constructor(pesan: string) {
    super(pesan)
    this.name = 'LampiranError'
  }
}

const BASE64 = /^[A-Za-z0-9+/=\s]*$/

/** Periksa kiriman renderer: bentuk, jumlah, dan ukuran. Daftar kosong/tiada = tidak ada lampiran. */
export function bacaDaftarLampiran(nilai: unknown): LampiranMasuk[] {
  if (nilai === undefined || nilai === null) return []
  if (!Array.isArray(nilai)) throw new LampiranError('Lampiran harus berupa daftar.')
  if (nilai.length > BATAS_JUMLAH_LAMPIRAN) {
    throw new LampiranError(`Paling banyak ${BATAS_JUMLAH_LAMPIRAN} lampiran per pesan.`)
  }
  return nilai.map((butir, i) => {
    if (typeof butir !== 'object' || butir === null) {
      throw new LampiranError(`Lampiran ke-${i + 1} tidak dikenali.`)
    }
    const b = butir as Record<string, unknown>
    const nama = typeof b.nama === 'string' ? b.nama.slice(0, 200) : `lampiran-${i + 1}`
    const mime = typeof b.mime === 'string' ? b.mime.trim().toLowerCase().slice(0, 120) : ''
    if (mime === '' || !mime.includes('/')) {
      throw new LampiranError(`Jenis berkas lampiran ke-${i + 1} tidak dikenali.`)
    }
    if (typeof b.data !== 'string' || b.data.trim() === '') {
      throw new LampiranError(`Isi lampiran ke-${i + 1} kosong.`)
    }
    if (!BASE64.test(b.data)) throw new LampiranError(`Isi lampiran ke-${i + 1} bukan base64.`)
    const ukuran = ukuranDariBase64(b.data)
    if (ukuran > BATAS_LAMPIRAN_BYTES) {
      throw new LampiranError(
        `“${nama}” terlalu besar (${Math.round(ukuran / 1024 / 1024)} MB). Batasnya ${Math.round(
          BATAS_LAMPIRAN_BYTES / 1024 / 1024
        )} MB.`
      )
    }
    return {
      nama,
      mime,
      data: b.data,
      thumb: gambarKeModel(mime) ? thumbSah(b.thumb) : null
    }
  })
}

/**
 * Tulis lampiran ke `folder` (satu folder per chat) dan kembalikan keterangannya.
 * Nama berkas diberi nomor urut supaya dua unggahan bernama sama tidak saling menimpa.
 */
export function simpanLampiran(
  folder: string,
  daftar: readonly LampiranMasuk[],
  cap = Date.now()
): LampiranSiap[] {
  if (daftar.length === 0) return []
  fs.mkdirSync(folder, { recursive: true })
  return daftar.map((lampiran, i) => {
    const isi = Buffer.from(lampiran.data.replace(/\s+/g, ''), 'base64')
    const nama = namaLampiranAman(lampiran.nama, lampiran.mime)
    const jalur = path.join(folder, `${cap}-${i + 1}-${nama}`)
    fs.writeFileSync(jalur, isi)
    const gambar = gambarKeModel(lampiran.mime)
    const isiTeks =
      !gambar && isi.length <= BATAS_TEKS_INLINE && terlihatTeks(isi) ? isi.toString('utf8') : null
    return {
      meta: {
        nama,
        mime: lampiran.mime,
        ukuran: isi.length,
        jalur,
        gambar,
        thumb: gambar ? (lampiran.thumb ?? null) : null
      },
      data: isi.toString('base64'),
      isiTeks
    }
  })
}

/**
 * Teks yang dilihat agent: tempel isi berkas teks pendek, sebut path untuk berkas lain, dan
 * kirim gambar sebagai blok `image` bila provider bisa melihatnya langsung (Claude).
 * Untuk provider lain, gambar disebut path-nya saja supaya tetap bisa dicari agent.
 */
export function susunPesanLampiran(
  teks: string,
  daftar: readonly LampiranSiap[],
  opsi: { kirimGambar: boolean }
): { teks: string; gambar: { mime: string; data: string }[] } {
  const bagian: string[] = []
  const gambar: { mime: string; data: string }[] = []
  for (const s of daftar) {
    if (s.meta.gambar) {
      if (opsi.kirimGambar) {
        gambar.push({ mime: s.meta.mime, data: s.data })
      } else {
        bagian.push(`Lampiran gambar: ${s.meta.jalur ?? s.meta.nama}`)
      }
      continue
    }
    if (s.isiTeks !== null) {
      bagian.push(
        `--- lampiran: ${s.meta.nama} ---\n${s.isiTeks}\n--- akhir lampiran: ${s.meta.nama} ---`
      )
    } else {
      bagian.push(`Lampiran berkas: ${s.meta.jalur ?? s.meta.nama}`)
    }
  }
  return {
    teks: bagian.length === 0 ? teks : `${teks}\n\n${bagian.join('\n\n')}`,
    gambar
  }
}
