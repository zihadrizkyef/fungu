import { existsSync, readFileSync } from 'node:fs'
import { delimiter, join, resolve } from 'node:path'

/**
 * Di Windows opencode terpasang lewat npm sebagai `opencode.cmd`, dan `spawn` tanpa shell tidak
 * bisa menjalankannya. Memakai shell berarti pesan user ikut ditafsirkan shell, jadi yang dicari
 * adalah `.exe` yang dipanggil shim itu.
 */
export function exeDariShim(isiCmd: string, folderShim: string): string | null {
  const cocok = /"%dp0%\\([^"\r\n]+?\.exe)"/i.exec(isiCmd)
  return cocok ? resolve(folderShim, cocok[1]) : null
}

export interface OpsiCari {
  platform?: NodeJS.Platform
  path?: string
  ada?: (p: string) => boolean
  baca?: (p: string) => string
}

/** Path binary `opencode` yang bisa di-spawn langsung. Gagal menemukan → `opencode` (dicari OS). */
export function cariOpencode(opsi: OpsiCari = {}): string {
  if ((opsi.platform ?? process.platform) !== 'win32') return 'opencode'
  const ada = opsi.ada ?? existsSync
  const baca = opsi.baca ?? ((p: string) => readFileSync(p, 'utf8'))
  for (const folder of (opsi.path ?? process.env.PATH ?? '').split(delimiter)) {
    if (folder === '') continue
    const exeLangsung = join(folder, 'opencode.exe')
    if (ada(exeLangsung)) return exeLangsung
    const shim = join(folder, 'opencode.cmd')
    if (!ada(shim)) continue
    try {
      const exe = exeDariShim(baca(shim), folder)
      if (exe !== null && ada(exe)) return exe
    } catch {
      /* shim tidak terbaca: coba folder berikutnya */
    }
  }
  return 'opencode'
}
