/**
 * Menyusun `--mcp-config` dari isi database untuk satu folder kerja (T-140).
 * Dipisah dari `ipc/mcp.ts` supaya lapisan agent bisa memakainya tanpa menyentuh IPC.
 */

import * as repo from '../db/mcp-repo'
import { simpananKunci } from '../rahasia'
import { bacaKunci } from '../rahasia/simpanan'
import { susunConfigMcp } from './konfig'

/**
 * `null` = tidak ada server yang berlaku, jadi `--mcp-config` tidak dikirim sama sekali.
 * Nilai rahasia dibaca dari simpanan terenkripsi saat itu juga, tidak pernah dari database.
 */
export function configMcpFolder(folderKerja: string | null): string | null {
  const simpanan = simpananKunci()
  return susunConfigMcp(repo.daftarMcp(), (ref) => bacaKunci(simpanan, ref), folderKerja).json
}
