import { clipboard, ipcMain } from 'electron'
import { KANAL } from '@shared/ipc'
import type { HasilLoginClaude } from '@shared/login-claude'
import { batalkanLoginClaude, mulaiLoginClaude, tautanLoginClaude } from '../agent/claude/login'
import { pengelolaSesi } from '../agent/pengelola-tunggal'
import { idValid } from './validasi'

/**
 * Login berhasil: proses `claude` chat ini mungkin masih memegang token lama, jadi dihentikan.
 * Pesan berikutnya membuat proses baru dengan `--resume` (percakapan tidak hilang).
 */
export async function loginUntukChat(nodeId: number): Promise<HasilLoginClaude> {
  const hasil = await mulaiLoginClaude()
  if (hasil === 'berhasil' && pengelolaSesi.sedangJalan(nodeId)) {
    await pengelolaSesi.hentikan(nodeId)
  }
  return hasil
}

/** Login Claude dari kartu galat di panel chat (T-108). */
export function daftarkanIpcLogin(): void {
  ipcMain.handle(KANAL.loginClaudeMulai, (_e, nodeId: unknown) =>
    loginUntukChat(idValid(nodeId, 'node_id'))
  )
  ipcMain.handle(KANAL.loginClaudeBatal, () => batalkanLoginClaude())
  // Tautan disalin di main: renderer tidak perlu menerima tautan sign-in sama sekali.
  ipcMain.handle(KANAL.loginClaudeSalinTautan, () => {
    const tautan = tautanLoginClaude()
    if (tautan === null) return false
    clipboard.writeText(tautan)
    return true
  })
}
