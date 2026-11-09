/** Penanda draf di kanvas (T-161, lanjutan T-127): chat mana yang punya pesan belum terkirim.
 * Draf hanya tinggal di `localStorage` (`fungu:draf:<id>`), jadi kanvas membaca penyimpanan yang
 * sama dan menyegarkan saat PanelChat menyiarkan `EVENT_DRAF_UBAH`. Fungsi murni di sini bisa
 * diuji tanpa DOM; hook yang menyentuh `localStorage`.
 */
import { useEffect, useState } from 'react'
import { EVENT_DRAF_UBAH, PREFIKS_DRAF, bacaDraf, labelWaktu } from '../chat/komposer'
import type { Node } from '@shared/tipe'

/** Pasangan kunci-is mentah dari penyimpanan, untuk dibaca murni oleh `petaDraf`. */
export interface EntriSimpanan {
  kunci: string
  isi: string | null
}

/** Id chat dari kunci draf; null kalau kuncinya bukan draf atau id-nya aneh. */
export function idDariKunci(kunci: string): number | null {
  if (!kunci.startsWith(PREFIKS_DRAF)) return null
  const id = Number(kunci.slice(PREFIKS_DRAF.length))
  return Number.isInteger(id) && id > 0 ? id : null
}

/** Peta id chat → kapan drafnya terakhir disentuh. Draf rusak/kedaluwarsa tidak ikut. */
export function petaDraf(
  entri: readonly EntriSimpanan[],
  sekarang: number
): Map<number, number> {
  const hasil = new Map<number, number>()
  for (const { kunci, isi } of entri) {
    const id = idDariKunci(kunci)
    if (id === null) continue
    const draf = bacaDraf(isi, sekarang)
    if (draf !== null) hasil.set(id, draf.waktu)
  }
  return hasil
}

/**
 * Jumlah chat yang punya draf di bawah tiap node, sedalam apa pun. Untuk chat: 1 kalau dirinya
 * punya draf. Chat yang diarsip tidak dihitung, sama aturannya dengan `jumlahChat`.
 */
export function hitungPunyaDraf(
  nodeSemua: readonly Node[],
  drafIds: ReadonlySet<number>
): Map<number, number> {
  const anakPerInduk = new Map<number | null, Node[]>()
  for (const n of nodeSemua) {
    const daftar = anakPerInduk.get(n.parent_id) ?? []
    daftar.push(n)
    anakPerInduk.set(n.parent_id, daftar)
  }
  const jumlah = (id: number): number => {
    let hasil = 0
    for (const a of anakPerInduk.get(id) ?? []) {
      if (a.diarsip) continue
      hasil += a.jenis === 'chat' ? (drafIds.has(a.id) ? 1 : 0) : jumlah(a.id)
    }
    return hasil
  }
  const hasil = new Map<number, number>()
  for (const n of nodeSemua) {
    hasil.set(
      n.id,
      n.jenis === 'chat' ? (drafIds.has(n.id) ? 1 : 0) : jumlah(n.id)
    )
  }
  return hasil
}

/** Baris kecil di bawah kartu chat, seangkatan gaya waktuRingkas komposer. */
export function teksBarisDraf(waktu: number, sekarang: number): string {
  return `Draf tersimpan · ${labelWaktu(waktu, sekarang)}`
}

/** Caption grup dilipat, ditambah "· N punya draf" kalau ada turunannya yang punya draf. */
export function captionGrupDraf(jumlahChat: number, punyaDraf: number): string {
  const dasar = `${jumlahChat.toLocaleString('id-ID')} chat di dalam`
  return punyaDraf > 0 ? `${dasar} · ${punyaDraf.toLocaleString('id-ID')} punya draf` : dasar
}

/** Baca seluruh `localStorage` dengan aman; penyimpanan yang diblokir dianggap kosong. */
function entriSimpanan(): EntriSimpanan[] {
  try {
    const simpanan = window.localStorage
    const hasil: EntriSimpanan[] = []
    for (let i = 0; i < simpanan.length; i++) {
      const kunci = simpanan.key(i)
      if (kunci === null) continue
      hasil.push({ kunci, isi: simpanan.getItem(kunci) })
    }
    return hasil
  } catch {
    return []
  }
}

/**
 * Draf semua chat, dipakai kartu kanvas. Menyegarkan saat PanelChat menyiarkan draf berubah,
 * saat penyimpanan berubah dari jendela lain (event `storage`), saat jendela kembali fokus, dan
 * tiap menit supaya label "5 mnt lalu" tidak membeku.
 */
export function useDrafKanvas(): ReadonlyMap<number, number> {
  const [draf, setDraf] = useState<ReadonlyMap<number, number>>(() =>
    petaDraf(entriSimpanan(), Date.now())
  )
  useEffect(() => {
    const segarkan = (): void => setDraf(petaDraf(entriSimpanan(), Date.now()))
    segarkan()
    window.addEventListener(EVENT_DRAF_UBAH, segarkan)
    window.addEventListener('storage', segarkan)
    window.addEventListener('focus', segarkan)
    const detak = window.setInterval(segarkan, 60_000)
    return () => {
      window.removeEventListener(EVENT_DRAF_UBAH, segarkan)
      window.removeEventListener('storage', segarkan)
      window.removeEventListener('focus', segarkan)
      window.clearInterval(detak)
    }
  }, [])
  return draf
}
