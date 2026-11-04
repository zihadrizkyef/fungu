import { existsSync, readFileSync } from 'node:fs'
import { delimiter, join, resolve } from 'node:path'

/** Cara menjalankan CLI: program + argumen awal (mis. `node` + skrip `index.mjs`). */
export interface PerintahCommandcode {
  perintah: string
  argsAwal: string[]
}

/**
 * Di Windows commandcode terpasang lewat npm sebagai `commandcode.cmd` yang memanggil
 * `node …\dist\index.mjs`. `spawn` tanpa shell tidak bisa menjalankan `.cmd`, dan memakai shell
 * membuat argumen ikut ditafsirkan shell, jadi yang dicari adalah skrip yang dipanggil shim itu.
 */
export function skripDariShim(isiCmd: string, folderShim: string): string | null {
  const cocok = /"%dp0%\\([^"\r\n]+?\.(?:mjs|js|cjs))"/i.exec(isiCmd)
  return cocok ? resolve(folderShim, cocok[1]) : null
}

export interface OpsiCari {
  platform?: NodeJS.Platform
  path?: string
  ada?: (p: string) => boolean
  baca?: (p: string) => string
}

/** Perintah yang bisa di-spawn langsung. Gagal menemukan → `commandcode` (dicari OS). */
export function cariCommandcode(opsi: OpsiCari = {}): PerintahCommandcode {
  const cadangan = { perintah: 'commandcode', argsAwal: [] }
  if ((opsi.platform ?? process.platform) !== 'win32') return cadangan
  const ada = opsi.ada ?? existsSync
  const baca = opsi.baca ?? ((p: string) => readFileSync(p, 'utf8'))
  for (const folder of (opsi.path ?? process.env.PATH ?? '').split(delimiter)) {
    if (folder === '') continue
    const exeLangsung = join(folder, 'commandcode.exe')
    if (ada(exeLangsung)) return { perintah: exeLangsung, argsAwal: [] }
    const shim = join(folder, 'commandcode.cmd')
    if (!ada(shim)) continue
    try {
      const skrip = skripDariShim(baca(shim), folder)
      if (skrip === null || !ada(skrip)) continue
      const nodeSebelah = join(folder, 'node.exe')
      return { perintah: ada(nodeSebelah) ? nodeSebelah : 'node', argsAwal: [skrip] }
    } catch {
      /* shim tidak terbaca: coba folder berikutnya */
    }
  }
  return cadangan
}
