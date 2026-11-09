/** Uji banner galat kaya & proses terputus (T-136, GAP-FITUR B23–B24). */
import { describe, expect, it } from 'vitest'
import { bentukGalat, galatTerakhir, klasifikasiGalat } from '../../src/renderer/chat/banner-galat'

describe('klasifikasiGalat', () => {
  it('mengenali kredensial/login', () => {
    expect(klasifikasiGalat('API Error: 401 · invalid api key').kode).toBe('kredensial')
    expect(klasifikasiGalat('Please run /login to continue').kode).toBe('kredensial')
    expect(klasifikasiGalat('OAuth token has expired').kode).toBe('kredensial')
  })

  it('mengenali kuota/batas', () => {
    expect(klasifikasiGalat('API Error: 429 rate limit exceeded').kode).toBe('kuota')
    expect(klasifikasiGalat('Credit balance is too low').kode).toBe('kuota')
  })

  it('mengenali jaringan/timeout', () => {
    expect(klasifikasiGalat('fetch failed: ETIMEDOUT').kode).toBe('jaringan')
    expect(klasifikasiGalat('Request timed out after 60s').kode).toBe('jaringan')
  })

  it('mengenali perintah/opsi tidak dikenal', () => {
    expect(klasifikasiGalat("error: unknown option '--modelx'").kode).toBe('perintah')
    expect(klasifikasiGalat('Unknown command: /apa').kode).toBe('perintah')
  })

  it('mengenali galat CLI', () => {
    expect(klasifikasiGalat('spawn claude ENOENT').kode).toBe('cli')
    expect(klasifikasiGalat('FATAL: something blew up').kode).toBe('cli')
  })

  it('galat tak dikenal jatuh ke lain', () => {
    const k = klasifikasiGalat('Ada yang aneh sekali')
    expect(k.kode).toBe('lain')
    expect(k.judul).toBe('Ada kendala')
  })
})

describe('bentukGalat', () => {
  it('proses keluar dengan kode → terputus, stderr jadi detail (B24)', () => {
    const b = bentukGalat(
      JSON.stringify({ kode: 1, sinyal: null, stderr: 'FATAL: rusak\nbaris kedua' }),
      7
    )
    expect(b).not.toBeNull()
    expect(b!.terputus).toBe(true)
    expect(b!.teks).toContain('kode 1')
    expect(b!.detail).toContain('baris kedua')
    expect(b!.id).toBe(7)
  })

  it('proses keluar tanpa stderr: teks fallback, tanpa detail', () => {
    const b = bentukGalat(JSON.stringify({ kode: 3, sinyal: 'SIGKILL' }), 1)
    expect(b!.terputus).toBe(true)
    expect(b!.detail).toBeNull()
    expect(b!.teks).toContain('SIGKILL')
  })

  it('galat spawn (proses tidak jalan) bukan terputus', () => {
    const b = bentukGalat(JSON.stringify({ galat: 'spawn claude ENOENT' }), 2)
    expect(b!.terputus).toBe(false)
    expect(b!.teks).toBe('spawn claude ENOENT')
  })

  it('baris rusak CLI jadi lipatan detail', () => {
    const b = bentukGalat(JSON.stringify({ rusak: true, baris: '<html>halo</html>' }), 3)
    expect(b!.teks).toContain('tidak bisa dibaca')
    expect(b!.detail).toBe('<html>halo</html>')
  })

  it('bentuk provider: pesan / message / error dibaca', () => {
    expect(bentukGalat(JSON.stringify({ pesan: 'halo' }), 1)!.teks).toBe('halo')
    expect(bentukGalat(JSON.stringify({ message: 'halo' }), 1)!.teks).toBe('halo')
    expect(bentukGalat(JSON.stringify({ error: 'halo' }), 1)!.teks).toBe('halo')
    expect(bentukGalat(JSON.stringify({ kontrol_tak_didukung: 'set_model' }), 1)!.teks).toContain(
      'set_model'
    )
  })

  it('isi kosong / bukan objek yang bisa dibaca → null', () => {
    expect(bentukGalat('   ', 1)).toBeNull()
    expect(bentukGalat('{"type":"apa-apa"}', 1)).toBeNull()
    // Bukan JSON: tampilkan apa adanya.
    expect(bentukGalat('galat mentah', 1)!.teks).toBe('galat mentah')
  })
})

describe('galatTerakhir', () => {
  const ev = (id: number, jenis: string, isi = '{}') => ({ id, jenis, isi })

  it('galat terakhir tanpa penutup → banner', () => {
    const hasil = galatTerakhir([
      ev(1, 'pesan_user'),
      ev(2, 'teks'),
      ev(3, 'error', JSON.stringify({ kode: 1, stderr: 'mati' }))
    ])
    expect(hasil).not.toBeNull()
    expect(hasil!.judul).toBe('Proses agent terputus')
  })

  it('galat tertutup result → tidak ada banner', () => {
    expect(
      galatTerakhir([ev(1, 'error', JSON.stringify({ pesan: 'x' })), ev(2, 'hasil')])
    ).toBeNull()
  })

  it('pesan user baru sesudah galat → banner lama tidak ditagih', () => {
    expect(
      galatTerakhir([ev(1, 'error', JSON.stringify({ pesan: 'x' })), ev(2, 'pesan_user')])
    ).toBeNull()
  })

  it('galat lain di tengah diabaikan, yang terakhir dipakai', () => {
    const hasil = galatTerakhir([
      ev(1, 'error', JSON.stringify({ pesan: 'lama' })),
      ev(2, 'error', JSON.stringify({ pesan: 'API Error: 429 rate limit' }))
    ])
    expect(hasil!.judul).toBe('Kuota atau batas terpakai')
    expect(hasil!.id).toBe(2)
  })
})
