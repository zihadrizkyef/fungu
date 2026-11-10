/**
 * Kanal layar "Server MCP" (T-140). Renderer tidak dipercaya: nama, isian wajib, dan
 * bentrok nama diperiksa di sini. Nilai rahasia langsung dipindahkan ke Credential Manager,
 * jadi yang tersimpan di database hanya penunjuknya (K-24).
 */

import { ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import { namaUnikMcp } from '@shared/mcp'
import type {
  DaftarMcp,
  EnvMcp,
  EnvTampil,
  HasilImporMcp,
  HasilUjiMcp,
  McpServer,
  McpServerMasuk,
  McpServerTampil
} from '@shared/tipe'
import * as repo from '../db/mcp-repo'
import { isianMentahServerCli, serverDariCli } from '../mcp/dari-cli'
import { masukDariIsian } from '../mcp/impor'
import { entriMcp, namaSudahDipakai, pesanNamaMcp } from '../mcp/konfig'
import { ujiMcp } from '../mcp/uji'
import { simpananKunci } from '../rahasia'
import { adaKunci, bacaKunci, hapusKunci, refMcp, simpanKunci } from '../rahasia/simpanan'
import { idValid, objekValid } from './validasi'

/** Env seperti yang dilihat UI: nilai rahasia diganti tanda ada/tidaknya. */
function envTampil(env: readonly EnvMcp[]): EnvTampil[] {
  const simpanan = simpananKunci()
  return env.map((e) => ({
    kunci: e.kunci,
    nilai: e.ref ? null : e.nilai,
    rahasia: Boolean(e.ref),
    ada_nilai: e.ref ? adaKunci(simpanan, e.ref) : e.nilai !== null && e.nilai !== ''
  }))
}

export function mcpTampil(server: McpServer): McpServerTampil {
  return { ...server, env: envTampil(server.env) }
}

export function daftarTampil(): DaftarMcp {
  return {
    server: repo.daftarMcp().map(mcpTampil),
    dari_cli: serverDariCli()
  }
}

function teksAtauNull(nilai: unknown): string | null {
  if (typeof nilai !== 'string') return null
  const bersih = nilai.trim()
  return bersih === '' ? null : bersih
}

function argumenValid(nilai: unknown): string[] {
  if (!Array.isArray(nilai)) return []
  return nilai
    .filter((a): a is string => typeof a === 'string')
    .map((a) => a.trim())
    .filter((a) => a !== '')
    .slice(0, 60)
}

interface EnvMasuk {
  kunci: string
  nilai?: string | null
  rahasia?: boolean
}

/**
 * Ubah env dari UI jadi baris database. Aturannya:
 * - `rahasia` + nilai baru → simpan ke Credential Manager, database hanya `ref`;
 * - `rahasia` tanpa nilai → pertahankan `ref` lama (user tidak perlu mengetik ulang);
 * - bukan rahasia → nilai biasa, `ref` lama dihapus supaya tidak tertinggal.
 */
function susunEnv(
  idServer: number,
  daftar: readonly EnvMasuk[],
  lama: readonly EnvMcp[]
): EnvMcp[] {
  const simpanan = simpananKunci()
  const hasil: EnvMcp[] = []
  const refDipakai = new Set<string>()
  for (const e of daftar) {
    const kunci = e.kunci.trim()
    if (kunci === '' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(kunci)) continue
    const ref = refMcp(idServer, kunci)
    if (e.rahasia === true) {
      const baru = teksAtauNull(e.nilai)
      if (baru !== null) {
        simpanKunci(simpanan, ref, baru)
      } else if (!adaKunci(simpanan, ref)) {
        const lamaRef = lama.find((l) => l.kunci === kunci)?.ref
        if (lamaRef && lamaRef !== ref && adaKunci(simpanan, lamaRef)) {
          const pindah = bacaKunci(simpanan, lamaRef)
          if (pindah !== null) simpanKunci(simpanan, ref, pindah)
        }
      }
      refDipakai.add(ref)
      hasil.push({ kunci, nilai: null, ref })
      continue
    }
    // Bukan rahasia: kalau sebelumnya rahasia, entri lamanya tidak dipakai lagi.
    if (adaKunci(simpanan, ref)) {
      const lamaRef = lama.find((l) => l.kunci === kunci)?.ref
      if (lamaRef === ref) hapusKunci(simpanan, ref)
    }
    hasil.push({ kunci, nilai: teksAtauNull(e.nilai), ref: null })
  }
  // Rahasia milik variabel yang dihapus dari daftar ikut dibersihkan.
  for (const l of lama) {
    if (l.ref && !refDipakai.has(l.ref)) hapusKunci(simpanan, l.ref)
  }
  return hasil
}

/** Simpan (baru atau ubah) satu server. Melempar galat berpesan jelas untuk UI. */
export function simpanMcp(masuk: unknown): McpServerTampil {
  const data = objekValid(masuk, 'server') as unknown as McpServerMasuk
  const nama = typeof data.nama === 'string' ? data.nama.trim().toLowerCase() : ''
  const pesanNama = pesanNamaMcp(nama)
  if (pesanNama !== null) throw new Error(pesanNama)

  const idLama = data.id === null || data.id === undefined ? null : idValid(data.id)
  const semua = repo.daftarMcp()
  if (namaSudahDipakai(nama, semua, idLama)) {
    throw new Error(`Server bernama “${nama}” sudah ada. Pakai nama lain.`)
  }
  const dariCli = serverDariCli()
  if (dariCli.some((s) => s.nama.toLowerCase() === nama)) {
    throw new Error(
      `Nama “${nama}” sudah dipakai server MCP dari CLI (${dariCli.find((s) => s.nama.toLowerCase() === nama)?.sumber}). Pilih nama lain supaya tidak bentrok.`
    )
  }

  const jenis = data.jenis === 'http' ? 'http' : 'stdio'
  const perintah = teksAtauNull(data.perintah)
  const url = teksAtauNull(data.url)
  const argumen = argumenValid(data.argumen)
  if (jenis === 'stdio' && perintah === null) {
    throw new Error('Server stdio butuh perintah, mis. “npx”.')
  }
  if (jenis === 'http' && url === null) {
    throw new Error('Server HTTP butuh URL, mis. “https://mcp.contoh.com/mcp”.')
  }
  if (url !== null && !/^https?:\/\//i.test(url)) {
    throw new Error('URL server harus diawali http:// atau https://')
  }
  const folderKerja = teksAtauNull(data.folder_kerja)
  const aktif = data.aktif !== false
  const envMasuk = Array.isArray(data.env) ? (data.env as EnvMasuk[]) : []
  const lama = idLama === null ? [] : (repo.ambilMcp(idLama)?.env ?? [])

  if (idLama === null) {
    const baru = repo.buatMcp({
      nama,
      jenis,
      perintah,
      argumen,
      url,
      env: [],
      folder_kerja: folderKerja,
      aktif
    })
    return mcpTampil(repo.ubahMcp(baru.id, { env: susunEnv(baru.id, envMasuk, []) }))
  }
  const ada = repo.ambilMcp(idLama)
  if (!ada) throw new Error('Server tidak ditemukan.')
  return mcpTampil(
    repo.ubahMcp(idLama, {
      nama,
      jenis,
      perintah: jenis === 'stdio' ? perintah : null,
      argumen: jenis === 'stdio' ? argumen : [],
      url: jenis === 'http' ? url : null,
      env: susunEnv(idLama, envMasuk, lama),
      folder_kerja: folderKerja,
      aktif
    })
  )
}

/**
 * Salin satu atau banyak server yang sudah ada di konfigurasi CLI jadi server Fungu (T-168).
 * Nama selalu dibuat unik (akhiran `-2`, …) karena nama yang sama persis dengan server CLI
 * memang ditolak saat menyimpan (K-66). Nilai env rahasia dibaca di sini, lalu langsung
 * dipindah ke Credential Manager oleh `simpanMcp`.
 */
export function imporMcpDariCli(namaMentah: unknown): HasilImporMcp {
  const diminta = Array.isArray(namaMentah)
    ? namaMentah.filter((n): n is string => typeof n === 'string' && n.trim() !== '')
    : []
  if (diminta.length === 0) throw new Error('Tidak ada server CLI yang dipilih untuk diimpor.')

  const dipakai = new Set<string>([
    ...repo.daftarMcp().map((s) => s.nama),
    ...serverDariCli().map((s) => s.nama)
  ])
  const hasil: HasilImporMcp = { dibuat: [], gagal: [] }

  for (const nama of diminta) {
    const mentah = isianMentahServerCli(nama)
    if (mentah === null) {
      hasil.gagal.push({ nama, pesan: 'Server ini sudah tidak ada di konfigurasi CLI.' })
      continue
    }
    const susun = masukDariIsian(namaUnikMcp(mentah.nama, dipakai), mentah)
    if ('galat' in susun) {
      hasil.gagal.push({ nama, pesan: susun.galat })
      continue
    }
    try {
      const server = simpanMcp(susun.masuk)
      hasil.dibuat.push(server)
      dipakai.add(server.nama)
    } catch (err) {
      hasil.gagal.push({
        nama,
        pesan: err instanceof Error ? err.message : 'Gagal menyimpan server hasil impor.'
      })
    }
  }
  return hasil
}

export function hapusMcp(idMentah: unknown): void {
  const id = idValid(idMentah)
  const ada = repo.ambilMcp(id)
  if (!ada) return
  const simpanan = simpananKunci()
  for (const e of ada.env) if (e.ref) hapusKunci(simpanan, e.ref)
  repo.hapusMcp(id)
}

/** Tes koneksi sungguhan, lalu simpan hasilnya supaya status di layar tidak hilang. */
export async function ujiMcpServer(idMentah: unknown): Promise<HasilUjiMcp> {
  const id = idValid(idMentah)
  const server = repo.ambilMcp(id)
  if (!server) throw new Error('Server tidak ditemukan.')
  const simpanan = simpananKunci()
  const hasilEntri = entriMcp(server, (ref) => bacaKunci(simpanan, ref))
  if (hasilEntri === null) {
    const pesan =
      server.jenis === 'http' ? 'URL server belum diisi.' : 'Perintah server belum diisi.'
    const gagal: HasilUjiMcp = { ok: false, lama_ms: 0, protokol: null, alat: [], pesan }
    repo.simpanUjiMcp(id, gagal)
    return gagal
  }
  const hasil = await ujiMcp({ nama: server.nama, entri: hasilEntri.entri })
  const denganEnv =
    hasilEntri.hilang.length === 0
      ? hasil
      : {
          ...hasil,
          ok: false,
          pesan: `Rahasia belum tersimpan: ${hasilEntri.hilang.join(', ')}. Isi ulang nilainya lalu tes lagi.`
        }
  repo.simpanUjiMcp(id, denganEnv)
  return denganEnv
}

export function daftarkanIpcMcp(): void {
  ipcMain.handle(KANAL.mcpDaftar, () => daftarTampil())
  ipcMain.handle(KANAL.mcpSimpan, (_e, masuk: unknown) => simpanMcp(masuk))
  ipcMain.handle(KANAL.mcpHapus, (_e, id: unknown) => hapusMcp(id))
  ipcMain.handle(KANAL.mcpUji, (_e, id: unknown) => ujiMcpServer(id))
  ipcMain.handle(KANAL.mcpImpor, (_e, nama: unknown) => imporMcpDariCli(nama))
}
