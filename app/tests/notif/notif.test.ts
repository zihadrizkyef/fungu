import { describe, expect, it, vi } from 'vitest'
import type { StatusChat } from '@shared/tipe'
import type { PerubahanStatus } from '../../src/main/agent/perubahan-status'
import { putuskanNotifikasi, susunNotifikasi } from '../../src/main/notif/keputusan'
import { mulaiNotifikasi, type PenampilNotifikasi } from '../../src/main/notif/pengelola-notif'

describe('putuskanNotifikasi', () => {
  const dasar = { terakhirDinotifikasi: null, jendelaFokus: false, chatSedangDibuka: false }

  it('memberi tahu saat butuh_kamu dan kendala', () => {
    expect(putuskanNotifikasi({ ...dasar, ke: 'butuh_kamu' }).notifikasi).toBe('butuh_kamu')
    expect(putuskanNotifikasi({ ...dasar, ke: 'kendala' }).notifikasi).toBe('kendala')
  })

  it('diam untuk status lain dan mengosongkan ingatan', () => {
    for (const ke of ['jalan', 'nunggu', 'beres'] as StatusChat[]) {
      const h = putuskanNotifikasi({ ...dasar, ke, terakhirDinotifikasi: 'kendala' })
      expect(h).toEqual({ notifikasi: null, terakhirDinotifikasi: null })
    }
  })

  it('tidak mengulang status yang sama', () => {
    const h = putuskanNotifikasi({ ...dasar, ke: 'kendala', terakhirDinotifikasi: 'kendala' })
    expect(h).toEqual({ notifikasi: null, terakhirDinotifikasi: 'kendala' })
  })

  it('diam kalau user sedang melihat chat itu', () => {
    const h = putuskanNotifikasi({
      ...dasar,
      ke: 'butuh_kamu',
      jendelaFokus: true,
      chatSedangDibuka: true
    })
    expect(h.notifikasi).toBeNull()
  })

  it('tetap memberi tahu kalau jendela fokus tapi chat lain yang terbuka', () => {
    const h = putuskanNotifikasi({ ...dasar, ke: 'butuh_kamu', jendelaFokus: true })
    expect(h.notifikasi).toBe('butuh_kamu')
  })

  it('tetap memberi tahu kalau chat terbuka tapi jendela tidak fokus', () => {
    const h = putuskanNotifikasi({ ...dasar, ke: 'kendala', chatSedangDibuka: true })
    expect(h.notifikasi).toBe('kendala')
  })
})

describe('susunNotifikasi', () => {
  it('memakai nama chat dan teks ramah tanpa isi sensitif', () => {
    const a = susunNotifikasi('butuh_kamu', 'Olsera POS')
    expect(a.judul).toBe('Olsera POS butuh kamu')
    const b = susunNotifikasi('kendala', 'Olsera POS')
    expect(b.judul).toBe('Olsera POS ada kendala')
  })

  it('merapikan nama panjang atau kosong', () => {
    expect(susunNotifikasi('kendala', 'x'.repeat(200)).judul.length).toBeLessThan(80)
    expect(susunNotifikasi('kendala', '   ').judul).toContain('Chat tanpa nama')
    expect(susunNotifikasi('kendala', 'a\nb').judul).toBe('a b ada kendala')
  })
})

describe('mulaiNotifikasi', () => {
  function siapkan(opsi: { fokus?: boolean; dibuka?: number | null; nama?: string | null } = {}) {
    let kirim: (p: PerubahanStatus) => void = () => {}
    const berhenti = vi.fn()
    const tampil = vi.fn<PenampilNotifikasi['tampilkan']>()
    const padaKlik = vi.fn()
    const stop = mulaiNotifikasi({
      berlangganan: (fn) => {
        kirim = fn
        return berhenti
      },
      namaChat: () => (opsi.nama === undefined ? 'Chat A' : opsi.nama),
      penampil: { tampilkan: tampil },
      jendelaFokus: () => opsi.fokus ?? false,
      chatDibuka: () => opsi.dibuka ?? null,
      padaKlik
    })
    const ubah = (nodeId: number, dari: StatusChat, ke: StatusChat) => kirim({ nodeId, dari, ke })
    return { ubah, tampil, padaKlik, stop, berhenti }
  }

  it('menampilkan notifikasi dan klik meneruskan id chat', () => {
    const s = siapkan()
    s.ubah(1, 'jalan', 'butuh_kamu')
    expect(s.tampil).toHaveBeenCalledTimes(1)
    expect(s.tampil.mock.calls[0]![0].judul).toBe('Chat A butuh kamu')
    s.tampil.mock.calls[0]![1]()
    expect(s.padaKlik).toHaveBeenCalledWith(1)
  })

  it('tidak ganda untuk status sama, tapi muncul lagi setelah status lain', () => {
    const s = siapkan()
    s.ubah(1, 'jalan', 'kendala')
    s.ubah(1, 'jalan', 'kendala')
    expect(s.tampil).toHaveBeenCalledTimes(1)
    s.ubah(1, 'kendala', 'jalan')
    s.ubah(1, 'jalan', 'kendala')
    expect(s.tampil).toHaveBeenCalledTimes(2)
  })

  it('chat berbeda dihitung terpisah', () => {
    const s = siapkan()
    s.ubah(1, 'jalan', 'kendala')
    s.ubah(2, 'jalan', 'kendala')
    expect(s.tampil).toHaveBeenCalledTimes(2)
  })

  it('diam untuk jalan/nunggu/beres', () => {
    const s = siapkan()
    for (const ke of ['jalan', 'nunggu', 'beres'] as StatusChat[]) s.ubah(1, 'kendala', ke)
    expect(s.tampil).not.toHaveBeenCalled()
  })

  it('diam saat jendela fokus pada chat itu', () => {
    const s = siapkan({ fokus: true, dibuka: 1 })
    s.ubah(1, 'jalan', 'butuh_kamu')
    s.ubah(2, 'jalan', 'butuh_kamu')
    expect(s.tampil).toHaveBeenCalledTimes(1)
  })

  it('diam kalau node tidak ditemukan', () => {
    const s = siapkan({ nama: null })
    s.ubah(1, 'jalan', 'kendala')
    expect(s.tampil).not.toHaveBeenCalled()
  })

  it('fungsi berhenti melepas langganan', () => {
    const s = siapkan()
    s.stop()
    expect(s.berhenti).toHaveBeenCalled()
  })
})
