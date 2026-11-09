/** Uji modul murni navigasi percakapan panel chat (T-133, B06–B10). */
import { describe, expect, it } from 'vitest'
import type { EventChat } from '@shared/tipe'
import { labelDurasi, labelJam, waktuKerjaChat } from '../../src/renderer/chat/waktu-chat'
import { BATAS_RAIL_PBIH, petaGiliran, potonganPratinjau } from '../../src/renderer/chat/peta-giliran'
import { cariDiChat, geserIndeksCari, teksCariItem } from '../../src/renderer/chat/cari-chat'
import { kunciGulir, posisiTersimpan } from '../../src/renderer/chat/gulir-simpan'
import type { ItemChat } from '../../src/renderer/chat/pesan'

// ————— pembantu —————

let urut = 0
function event(jenis: string, waktu: string, isi = '{}'): EventChat {
  return { id: ++urut, node_id: 1, jenis, isi, parent_tool_id: null, waktu }
}

const W = (jam: string): string => `2026-11-10 ${jam}:00`

// ————— B06 waktu & durasi —————

describe('waktuKerjaChat (B06)', () => {
  it('chat kosong: null semua', () => {
    expect(waktuKerjaChat([])).toEqual({ mulai: null, durasi: null, giliran: 0 })
    // Event tanpa catatan waktu juga dianggap tak bisa diukur.
    const tanpaWaktu = event('pesan_user', '')
    expect(waktuKerjaChat([tanpaWaktu]).mulai).toBeNull()
  })

  it('satu giliran: durasi = jarak pesan user → event terakhir', () => {
    const ms = waktuKerjaChat([
      event('pesan_user', W('09:12')),
      event('teks', W('09:13'))
    ])
    expect(ms.mulai).toBe(Date.parse('2026-11-10T09:12:00Z'))
    expect(ms.giliran).toBe(1)
    expect(ms.durasi).toBe(60_000)
  })

  it('dua giliran: jeda santai antar giliran tidak ikut dihitung', () => {
    // Giliran 1: 09:12 → 09:14 (2 menit). Giliran 2 baru mulai 10:00 → 10:01 (1 menit).
    const ms = waktuKerjaChat([
      event('pesan_user', W('09:12')),
      event('teks', W('09:14')),
      event('pesan_user', W('10:00')),
      event('teks', W('10:01'))
    ])
    expect(ms.giliran).toBe(2)
    expect(ms.durasi).toBe(180_000)
  })

  it('pesan user terakhir tanpa jawaban dihitung nol', () => {
    const ms = waktuKerjaChat([
      event('pesan_user', W('09:12')),
      event('teks', W('09:13')),
      event('pesan_user', W('09:20'))
    ])
    expect(ms.giliran).toBe(2)
    expect(ms.durasi).toBe(60_000)
  })
})

describe('labelDurasi & labelJam (B06)', () => {
  it('detik, menit-detik, jam-menit', () => {
    expect(labelDurasi(45_000)).toBe('45d')
    expect(labelDurasi(154_000)).toBe('2m 34d')
    expect(labelDurasi(3_900_000)).toBe('1j 5m')
    expect(labelDurasi(3_600_000)).toBe('1j')
    expect(labelDurasi(600_000)).toBe('10m')
    expect(labelDurasi(Number.NaN)).toBe('0d')
  })
  it('jam dua digit dengan titik', () => {
    const d = new Date(2026, 10, 10, 9, 2)
    expect(labelJam(d.getTime())).toBe('09.02')
  })
})

// ————— B07 peta giliran —————

describe('petaGiliran (B07)', () => {
  const items: ItemChat[] = [
    { jenis: 'user', id: 'u1', teks: 'Halo\ncekgu, apa kabar?', lampiran: [] },
    { jenis: 'teks', id: 't1', teks: 'Baik!', dariSubagent: false },
    { jenis: 'user', id: 'u2', teks: '', lampiran: [] }
  ]
  it('satu titik per pesan user, agent tidak jadi titik', () => {
    const rail = petaGiliran(items)
    expect(rail.map((t) => t.id)).toEqual(['u1', 'u2'])
  })
  it('potongan dirapikan satu baris dan dipangkas', () => {
    expect(petaGiliran(items)[0]!.potongan).toBe('Halo cekgu, apa kabar?')
    expect(potonganPratinjau('a'.repeat(200))).toHaveLength(121)
    expect(potonganPratinjau('a'.repeat(200))!.endsWith('…')).toBe(true)
  })
  it('pesan user lampiran saja ditandai [lampiran]', () => {
    expect(petaGiliran(items)[1]!.potongan).toBe('[lampiran]')
  })
  it('BATAS_RAIL_PBIH masuk akal untuk pipihkan rail', () => {
    expect(BATAS_RAIL_PBIH).toBeGreaterThan(0)
  })
})

// ————— B08 cari di chat —————

const bantuanCari: ItemChat[] = [
  { jenis: 'user', id: 'u1', teks: 'Margin struk kepotong', lampiran: [] },
  { jenis: 'teks', id: 't1', teks: 'Margin bawah sudah saya turunkan, margin atas juga.', dariSubagent: false },
  { jenis: 'tool', id: 'k1', alat: 'Bash', ringkas: 'Jalankan perintah', masukan: 'npm test', keluaran: 'ok margin 6px', gambar: [], keadaan: 'ok' }
]

describe('cariDiChat (B08)', () => {
  it('kueri kosong atau spasi → kosong', () => {
    expect(cariDiChat(bantuanCari, '')).toEqual([])
    expect(cariDiChat(bantuanCari, '   ')).toEqual([])
  })
  it('tidak peka huruf besar-kecil dan satu kecocokan = satu entri', () => {
    const hasil = cariDiChat(bantuanCari, 'margin')
    expect(hasil).toHaveLength(4)
    expect(hasil[0]!.idItem).toBe('u1')
    expect(hasil[1]!.idItem).toBe('t1')
  })
  it('isi tool ikut dicari (masukan & keluaran)', () => {
    const hasil = cariDiChat(bantuanCari, 'npm')
    expect(hasil).toHaveLength(1)
    expect(hasil[0]!.idItem).toBe('k1')
    expect(hasil[0]!.cuplikan).toContain('npm')
  })
  it('teksCariItem menyatukan bagian yang relevan per jenis', () => {
    const user = bantuanCari[0]!
    expect(teksCariItem(user)).toBe('Margin struk kepotong')
    expect(teksCariItem(bantuanCari[2]!)).toContain('Jalankan perintah')
  })
  it('geserIndeksCari melingkar dua arah', () => {
    expect(geserIndeksCari(2, 3, 1)).toBe(0)
    expect(geserIndeksCari(0, 3, -1)).toBe(2)
    expect(geserIndeksCari(0, 0, 1)).toBe(0)
  })
})

// ————— B10 posisi gulir —————

describe('posisi gulir tersimpan (B10)', () => {
  it('kunci memuat id chat', () => {
    expect(kunciGulir(42)).toBe('fungu:gulir:42')
  })
  it('baca nilai yang sah dan tolak yang rusak', () => {
    expect(posisiTersimpan('312')).toBe(312)
    expect(posisiTersimpan('12.9')).toBe(13)
    expect(posisiTersimpan(null)).toBeNull()
    expect(posisiTersimpan('')).toBeNull()
    expect(posisiTersimpan('abc')).toBeNull()
    expect(posisiTersimpan('-5')).toBeNull()
  })
})
