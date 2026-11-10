/** Uji penyusunan data impor CLI → server Fungu (T-168). */
import { describe, expect, it } from 'vitest'
import { masukDariIsian, type IsianImpor } from '../../src/main/mcp/impor'

const stdio: IsianImpor = {
  jenis: 'stdio',
  perintah: 'npx',
  argumen: ['-y', '@modelcontextprotocol/server-github'],
  url: null,
  env: [
    { kunci: 'GITHUB_TOKEN', nilai: 'ghp_rahasia', rahasia: true },
    { kunci: 'LOG_LEVEL', nilai: 'warn', rahasia: false }
  ]
}

describe('masukDariIsian', () => {
  it('menyusun server stdio lengkap dengan env dan penanda rahasia', () => {
    const hasil = masukDariIsian('github-2', stdio)
    if ('galat' in hasil) throw new Error(hasil.galat)
    expect(hasil.masuk).toEqual({
      id: null,
      nama: 'github-2',
      jenis: 'stdio',
      perintah: 'npx',
      argumen: ['-y', '@modelcontextprotocol/server-github'],
      url: null,
      env: [
        { kunci: 'GITHUB_TOKEN', nilai: 'ghp_rahasia', rahasia: true },
        { kunci: 'LOG_LEVEL', nilai: 'warn', rahasia: false }
      ],
      folder_kerja: null,
      aktif: true
    })
  })

  it('menyusun server http: perintah/argumen dikosongkan', () => {
    const hasil = masukDariIsian('jauh', {
      ...stdio,
      jenis: 'http',
      url: ' https://a/mcp ',
      perintah: 'npx',
      argumen: ['abaikan']
    })
    if ('galat' in hasil) throw new Error(hasil.galat)
    expect(hasil.masuk).toMatchObject({
      jenis: 'http',
      url: 'https://a/mcp',
      perintah: null,
      argumen: []
    })
  })

  it('membuang argumen kosong', () => {
    const hasil = masukDariIsian('x', { ...stdio, argumen: ['-y', '  ', 'paket'] })
    if ('galat' in hasil) throw new Error(hasil.galat)
    expect(hasil.masuk.argumen).toEqual(['-y', 'paket'])
  })

  it('menolak server tanpa command/url dan isian wajib yang kosong', () => {
    expect('galat' in masukDariIsian('x', { ...stdio, jenis: 'lain' })).toBe(true)
    expect('galat' in masukDariIsian('x', { ...stdio, perintah: '  ' })).toBe(true)
    expect('galat' in masukDariIsian('x', { ...stdio, jenis: 'http', url: ' ' })).toBe(true)
  })
})
