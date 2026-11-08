/**
 * Login Claude lewat binary resmi (T-108, K-03): menjalankan `claude auth login` milik user.
 * CLI sendiri yang membuka browser dan menyimpan loginnya. Fungu tidak membaca, menyimpan,
 * atau menempelkan token; yang dibaca hanya tautan sign-in dari keluaran, untuk tombol "Salin tautan".
 */
import { execFile, spawn } from 'node:child_process'
import { tautanLogin, type HasilLoginClaude } from '@shared/login-claude'
import { bunuhPohonAsli, type ProsesAnak } from './adapter'

/** Batas menunggu user menyelesaikan login di browser (ms). */
export const BATAS_LOGIN_MS = 5 * 60_000

export type BukaLogin = (perintah: string, args: string[]) => ProsesAnak

const bukaAsli: BukaLogin = (perintah, args) =>
  spawn(perintah, args, { stdio: 'pipe', windowsHide: true })

/** Selang memeriksa status login selama menunggu (ms). */
export const SELANG_CEK_MS = 2000

/** `claude auth status` → apakah sudah login. Gagal dijalankan = dianggap belum login. */
const cekLoginAsli = (): Promise<boolean> =>
  new Promise((selesai) => {
    execFile(
      'claude',
      ['auth', 'status'],
      { windowsHide: true, timeout: 10_000 },
      (_galat, keluaran) => {
        try {
          selesai((JSON.parse(keluaran) as { loggedIn?: unknown }).loggedIn === true)
        } catch {
          selesai(false)
        }
      }
    )
  })

export interface OpsiLogin {
  perintah?: string
  /** Periksa status login (bisa diganti di test). */
  cekFn?: () => Promise<boolean>
  selangMs?: number
  batasMs?: number
  bukaFn?: BukaLogin
  bunuhFn?: (proses: ProsesAnak) => void
}

interface LoginJalan {
  proses: ProsesAnak
  tautan: string | null
  dibatalkan: boolean
  hasil: Promise<HasilLoginClaude>
}

let sekarang: LoginJalan | null = null

/** Mulai login. Sudah ada yang berjalan: kembalikan yang itu (tidak membuka browser dua kali). */
export function mulaiLoginClaude(opsi: OpsiLogin = {}): Promise<HasilLoginClaude> {
  if (sekarang) return sekarang.hasil
  const buka = opsi.bukaFn ?? bukaAsli
  const bunuh = opsi.bunuhFn ?? bunuhPohonAsli

  let proses: ProsesAnak
  try {
    proses = buka(opsi.perintah ?? 'claude', ['auth', 'login'])
  } catch {
    return Promise.resolve('gagal')
  }

  const jalan: LoginJalan = {
    proses,
    tautan: null,
    dibatalkan: false,
    hasil: Promise.resolve('gagal')
  }
  jalan.hasil = new Promise<HasilLoginClaude>((selesai) => {
    let tuntas = false
    const akhiri = (hasil: HasilLoginClaude): void => {
      if (tuntas) return
      tuntas = true
      clearTimeout(pewaktu)
      clearInterval(pemeriksa)
      if (sekarang === jalan) sekarang = null
      selesai(hasil)
    }
    const pewaktu = setTimeout(() => {
      bunuh(proses)
      akhiri('gagal')
    }, opsi.batasMs ?? BATAS_LOGIN_MS)

    // CLI sering tetap menunggu "Paste code here" walau login di browser sudah beres, jadi
    // kode keluar tidak bisa diandalkan. Begitu `claude auth status` berubah dari belum login
    // ke sudah login, anggap berhasil dan hentikan proses yang menggantung.
    const cek = opsi.cekFn ?? cekLoginAsli
    let belumLoginAwal: boolean | null = null
    void cek().then((ok) => (belumLoginAwal = !ok))
    const pemeriksa = setInterval(() => {
      if (tuntas || belumLoginAwal !== true) return
      void cek().then((ok) => {
        if (!ok || tuntas) return
        bunuh(proses)
        akhiri('berhasil')
      })
    }, opsi.selangMs ?? SELANG_CEK_MS)

    const baca = (p: Buffer | string): void => {
      jalan.tautan ??= tautanLogin(p.toString())
    }
    proses.stdout.on('data', baca)
    proses.stderr.on('data', baca)
    proses.stdin.on('error', () => undefined)
    proses.on('error', () => akhiri('gagal'))
    proses.on('close', (kode) =>
      akhiri(jalan.dibatalkan ? 'batal' : kode === 0 ? 'berhasil' : 'gagal')
    )
  })
  sekarang = jalan
  return jalan.hasil
}

/** Tautan sign-in dari proses login yang sedang berjalan (kosong sebelum CLI mencetaknya). */
export function tautanLoginClaude(): string | null {
  return sekarang?.tautan ?? null
}

/** Batalkan login yang sedang menunggu. */
export function batalkanLoginClaude(bunuh: (p: ProsesAnak) => void = bunuhPohonAsli): void {
  if (!sekarang) return
  sekarang.dibatalkan = true
  bunuh(sekarang.proses)
}
