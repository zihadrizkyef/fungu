import { ambilSesi } from '../db/sesi-repo'
import { AdapterClaude, type OpsiAdapter } from './claude/adapter'

/** Opsi yang boleh diatur pemanggil; sisanya diurus pengelola. */
export type OpsiMulai = Pick<
  OpsiAdapter,
  'folderKerja' | 'perintah' | 'modeIzin' | 'spawnFn' | 'bunuhFn' | 'onEvent' | 'onKeluar'
>

/**
 * Pengelola sesi Claude: satu proses aktif per chat.
 * - `kirim` memakai proses yang sedang hidup; kalau tidak ada, menjalankan yang baru
 *   dengan `--resume <engine_session_id>` bila chat itu sudah pernah punya percakapan.
 * - `hentikan` membunuh proses chat itu (beserta anaknya).
 */
export class PengelolaSesi {
  private readonly aktif = new Map<number, AdapterClaude>()

  /** Chat ini sedang punya proses agent yang hidup. */
  sedangJalan(nodeId: number): boolean {
    return this.aktif.get(nodeId)?.hidup === true
  }

  /** Kirim pesan user ke chat, menjalankan atau melanjutkan proses bila perlu. */
  kirim(nodeId: number, isi: string, opsi: OpsiMulai = {}): AdapterClaude {
    const ada = this.aktif.get(nodeId)
    if (ada?.hidup) {
      ada.kirimPesan(isi)
      return ada
    }
    const sesi = ambilSesi(nodeId)
    if (!sesi) throw new Error(`Chat ${nodeId} belum punya sesi.`)

    const adapter: AdapterClaude = new AdapterClaude({
      ...opsi,
      nodeId,
      lanjutDari: sesi.engine_session_id ?? undefined,
      onKeluar: (info) => {
        // Jangan hapus entri milik proses yang lebih baru.
        if (this.aktif.get(nodeId) === adapter) this.aktif.delete(nodeId)
        opsi.onKeluar?.(info)
      }
    })
    this.aktif.set(nodeId, adapter)
    adapter.kirimPesan(isi)
    return adapter
  }

  /** Hentikan agent chat ini. `false` bila tidak ada proses aktif. */
  async hentikan(nodeId: number): Promise<boolean> {
    const adapter = this.aktif.get(nodeId)
    if (!adapter?.hidup) return false
    await adapter.hentikan()
    return true
  }

  /** Hentikan semua (saat aplikasi ditutup). */
  async hentikanSemua(): Promise<void> {
    await Promise.all([...this.aktif.keys()].map((id) => this.hentikan(id)))
  }
}
