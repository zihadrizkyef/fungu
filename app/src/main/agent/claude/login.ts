/**
 * Login Claude lewat binary resmi (T-108, K-03): menjalankan `claude auth login` milik user.
 * CLI sendiri yang membuka browser dan menyimpan loginnya. Fungu tidak membaca, menyimpan,
 * atau menempelkan token; yang dibaca hanya tautan sign-in dari keluaran, untuk tombol "Salin tautan".
 */
import { spawn } from 'node:child_process'
import { tautanLogin, type HasilLoginClaude } from '@shared/login-claude'
import { bunuhPohonAsli, type ProsesAnak } from './adapter'

/** Batas menunggu user menyelesaikan login di browser (ms). */
export const BATAS_LOGIN_MS = 5 * 60_000

export type BukaLogin = (perintah: string, args: string[]) => ProsesAnak

const bukaAsli: BukaLogin = (perintah, args) =>
  spawn(perintah, args, { stdio: 'pipe', windowsHide: true })

export interface OpsiLogin {
  perintah?: string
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
      if (sekarang === jalan) sekarang = null
      selesai(hasil)
    }
    const pewaktu = setTimeout(() => {
      bunuh(proses)
      akhiri('gagal')
    }, opsi.batasMs ?? BATAS_LOGIN_MS)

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
