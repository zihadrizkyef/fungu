/**
 * Salin server MCP milik CLI jadi server Fungu (T-168). Murni: hanya menyusun data yang
 * nanti disimpan lewat jalur `simpanMcp`, yang memindahkan nilai rahasia ke Credential
 * Manager (K-24).
 */

import type { McpServerMasuk } from '@shared/tipe'

/** Env dengan nilai apa adanya (bukan bentuk tampil yang nilainya disamarkan). */
export interface EnvImpor {
  kunci: string
  nilai: string
  rahasia: boolean
}

/** Isian minimal yang dibutuhkan impor; cocok dengan `IsianMentahServerCli` di main. */
export interface IsianImpor {
  jenis: 'stdio' | 'http' | 'lain'
  perintah: string | null
  argumen: string[]
  url: string | null
  env: EnvImpor[]
}

/** Isian dari berkas CLI → data simpan. `galat` bila servernya tidak bisa dipakai Fungu. */
export function masukDariIsian(
  nama: string,
  isian: IsianImpor
): { masuk: McpServerMasuk } | { galat: string } {
  if (isian.jenis === 'lain') {
    return { galat: 'Server ini tidak punya command atau URL, jadi belum bisa dipakai Fungu.' }
  }
  if (isian.jenis === 'stdio' && (isian.perintah ?? '').trim() === '') {
    return { galat: 'Perintah server kosong di konfigurasi CLI.' }
  }
  if (isian.jenis === 'http' && (isian.url ?? '').trim() === '') {
    return { galat: 'URL server kosong di konfigurasi CLI.' }
  }
  return {
    masuk: {
      id: null,
      nama,
      jenis: isian.jenis,
      perintah: isian.jenis === 'stdio' ? (isian.perintah ?? '').trim() : null,
      argumen: isian.jenis === 'stdio' ? isian.argumen.filter((a) => a.trim() !== '') : [],
      url: isian.jenis === 'http' ? (isian.url ?? '').trim() : null,
      env: isian.env.map((e) => ({ kunci: e.kunci, nilai: e.nilai, rahasia: e.rahasia })),
      folder_kerja: null,
      aktif: true
    }
  }
}
