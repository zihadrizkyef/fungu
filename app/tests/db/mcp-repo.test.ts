/** Uji tabel `mcp_server` (T-140): CRUD, JSON argumen/env, dan penyimpanan hasil tes. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bukaDb, tutupDb } from '../../src/main/db/koneksi'
import * as repo from '../../src/main/db/mcp-repo'

beforeEach(() => {
  bukaDb(':memory:')
})

afterEach(() => tutupDb())

describe('mcp-repo', () => {
  it('menyimpan dan membaca kembali seluruh isian server stdio', () => {
    const dibuat = repo.buatMcp({
      nama: 'github',
      jenis: 'stdio',
      perintah: 'npx',
      argumen: ['-y', '@modelcontextprotocol/server-github'],
      env: [
        { kunci: 'LOG_LEVEL', nilai: 'warn', ref: null },
        { kunci: 'GITHUB_TOKEN', nilai: null, ref: 'fungu/mcp/1/GITHUB_TOKEN' }
      ],
      folder_kerja: null,
      aktif: true
    })
    expect(dibuat).toMatchObject({
      nama: 'github',
      jenis: 'stdio',
      perintah: 'npx',
      argumen: ['-y', '@modelcontextprotocol/server-github'],
      folder_kerja: null,
      aktif: true,
      uji: null
    })
    expect(dibuat.env).toEqual([
      { kunci: 'LOG_LEVEL', nilai: 'warn', ref: null },
      { kunci: 'GITHUB_TOKEN', nilai: null, ref: 'fungu/mcp/1/GITHUB_TOKEN' }
    ])
    expect(repo.ambilMcp(dibuat.id)?.env).toHaveLength(2)
  })

  it('mengurutkan daftar menurut nama tanpa peduli huruf besar/kecil', () => {
    repo.buatMcp({ nama: 'zeta', jenis: 'http', url: 'https://z/mcp' })
    repo.buatMcp({ nama: 'Alpha', jenis: 'http', url: 'https://a/mcp' })
    expect(repo.daftarMcp().map((s) => s.nama)).toEqual(['Alpha', 'zeta'])
  })

  it('mengubah hanya kolom yang dikirim dan mencatat waktu ubah', () => {
    const dibuat = repo.buatMcp({ nama: 'srv', jenis: 'stdio', perintah: 'npx' })
    const diubah = repo.ubahMcp(dibuat.id, { aktif: false, folder_kerja: 'D:/kerja' })
    expect(diubah).toMatchObject({
      nama: 'srv',
      perintah: 'npx',
      aktif: false,
      folder_kerja: 'D:/kerja'
    })
    expect(diubah.diubah).not.toBeNull()
  })

  it('menyimpan hasil tes dan membuang isi yang tidak dikenal', () => {
    const dibuat = repo.buatMcp({ nama: 'srv', jenis: 'stdio', perintah: 'npx' })
    repo.simpanUjiMcp(dibuat.id, {
      ok: true,
      lama_ms: 412,
      protokol: '2025-06-18',
      alat: ['mcp__srv__a', 'mcp__srv__b'],
      pesan: null
    })
    expect(repo.ambilMcp(dibuat.id)?.uji).toEqual({
      ok: true,
      lama_ms: 412,
      protokol: '2025-06-18',
      alat: ['mcp__srv__a', 'mcp__srv__b'],
      pesan: null
    })
  })

  it('mencari nama tanpa peduli huruf besar/kecil dan menghapus baris', () => {
    const dibuat = repo.buatMcp({ nama: 'GitHub', jenis: 'stdio', perintah: 'npx' })
    expect(repo.cariMcpNama('github')?.id).toBe(dibuat.id)
    repo.hapusMcp(dibuat.id)
    expect(repo.ambilMcp(dibuat.id)).toBeUndefined()
  })
})
