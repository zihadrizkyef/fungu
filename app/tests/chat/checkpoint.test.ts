import { describe, expect, it } from 'vitest'
import {
  jalurTampil,
  ringkasanPerGiliran,
  type BerkasBerubah
} from '../../src/renderer/chat/checkpoint'
import type { ItemChat } from '../../src/renderer/chat/pesan'

/** Item user untuk penanda giliran. */
const user = (id: string, teks = 'hai'): ItemChat => ({
  jenis: 'user',
  id,
  teks,
  lampiran: []
})

/** Kartu diff yang sudah berhasil diterapkan. */
const diff = (
  id: string,
  berkas: string,
  ditambah: number,
  dibuang: number,
  keadaan: 'ok' | 'gagal' | 'jalan' = 'ok'
): ItemChat => ({ jenis: 'diff', id, berkas, baris: [], ditambah, dibuang, keadaan })

describe('ringkasanPerGiliran (B21)', () => {
  it('giliran ditutup pesan user: kuncinya id pesan user itu', () => {
    const items = [
      user('u1'),
      diff('d1', 'a.ts', 10, 2),
      user('u2', 'lanjut')
    ]
    const peta = ringkasanPerGiliran(items)
    expect(peta.size).toBe(1)
    const r = peta.get('u2')!
    expect(r.berkas).toEqual([{ jalur: 'a.ts', status: 'M', tambah: 10, buang: 2 }])
    expect(r.totalTambah).toBe(10)
    expect(r.totalBuang).toBe(2)
  })

  it('giliran terakhir tanpa penutup: kuncinya null', () => {
    const peta = ringkasanPerGiliran([user('u1'), diff('d1', 'a.ts', 3, 0)])
    expect(peta.get(null)!.berkas[0]!.jalur).toBe('a.ts')
  })

  it('Write tanpa old_string (buang 0) diperkirakan berkas baru: status A', () => {
    const peta = ringkasanPerGiliran([user('u1'), diff('d1', 'baru.ts', 12, 0)])
    expect(peta.get(null)!.berkas[0]!.status).toBe('A')
  })

  it('edit yang sama dua kali digabung, statusnya tetap M', () => {
    const items = [user('u1'), diff('d1', 'a.ts', 5, 1), diff('d2', 'a.ts', 4, 3)]
    const b: BerkasBerubah = ringkasanPerGiliran(items).get(null)!.berkas[0]!
    expect(b).toEqual({ jalur: 'a.ts', status: 'M', tambah: 9, buang: 4 })
  })

  it('diff yang gagal / masih jalan tidak dihitung', () => {
    const items = [
      user('u1'),
      diff('d1', 'a.ts', 5, 1, 'gagal'),
      diff('d2', 'b.ts', 5, 1, 'jalan')
    ]
    expect(ringkasanPerGiliran(items).size).toBe(0)
  })

  it('giliran tanpa perubahan berkas tidak masuk peta', () => {
    const items = [user('u1'), diff('d1', 'a.ts', 5, 1), user('u2'), user('u3')]
    const peta = ringkasanPerGiliran(items)
    expect(peta.size).toBe(1)
    expect(peta.has('u2')).toBe(true)
    expect(peta.has('u3')).toBe(false)
  })

  it('total ±baris menjumlahkan semua berkas di giliran itu', () => {
    const items = [
      user('u1'),
      diff('d1', 'a.ts', 10, 2),
      diff('d2', 'b.ts', 1, 5)
    ]
    const r = ringkasanPerGiliran(items).get(null)!
    expect(r.totalTambah).toBe(11)
    expect(r.totalBuang).toBe(7)
  })
})

describe('jalurTampil (B21)', () => {
  it('jalur pendek tampil utuh tanpa bagian redup', () => {
    expect(jalurTampil('chat.css')).toEqual({ depan: '', belakang: 'chat.css' })
  })
  it('jalur panjang: folder redup, nama berkas tebal', () => {
    const t = jalurTampil('app/src/renderer/chat/chat.css')
    expect(t.depan).toBe('app/src/renderer/chat/')
    expect(t.belakang).toBe('chat.css')
  })
  it('jalur Windows tetap dipahami', () => {
    const t = jalurTampil('C:\\proyek\\app\\main.ts')
    expect(t.depan).toBe('C:/proyek/app/')
    expect(t.belakang).toBe('main.ts')
  })
  it('jalur Windows panjang: pemisah dirapikan ke /', () => {
    const t = jalurTampil('C:\\proyek\\main.ts')
    expect(t.depan).toBe('C:/proyek/')
    expect(t.belakang).toBe('main.ts')
  })
})
