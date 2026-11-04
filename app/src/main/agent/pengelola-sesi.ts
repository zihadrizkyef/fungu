import type { EventChat, JenisProvider, Provider } from '@shared/tipe'
import { tambahEvent } from '../db/event-repo'
import { barisSatu } from '../db/koneksi'
import { ambilSesi } from '../db/sesi-repo'
import { AdapterClaude, type OpsiAdapter } from './claude/adapter'
import type { EventClaude } from './claude/parser'
import { AdapterCommandcode, type ModeIzinCommandcode } from './commandcode/adapter'
import { FolderKerjaError, siapkanFolderKerja, type OpsiSiapkan } from './folder-kerja'
import { AdapterOpencode } from './opencode/adapter'
import { terapkanStatus } from './perubahan-status'

/** Opsi yang boleh diatur pemanggil; sisanya diurus pengelola. */
export type OpsiMulai = Pick<
  OpsiAdapter,
  'folderKerja' | 'perintah' | 'modeIzin' | 'spawnFn' | 'bunuhFn' | 'onKeluar'
> & {
  /** Dipanggil untuk event adapter mana pun; `tersimpan` null bila tidak disimpan (delta Claude). */
  onEvent?: (event: EventClaude, tersimpan: EventChat | null) => void
}

/** Bagian adapter yang dipakai pengelola; sama untuk semua provider. */
export interface AdapterAgent {
  readonly hidup: boolean
  /** Terpenuhi saat proses keluar. */
  readonly tamat: Promise<void>
  hentikan(): Promise<void>
  /**
   * Kirim pesan ke proses yang sedang hidup. Hanya ada pada adapter yang menjaga satu proses
   * untuk seluruh percakapan (Claude); adapter satu-proses-per-giliran tidak punya.
   */
  kirimPesan?(isi: string): void
}

/** Bahan untuk membuat adapter baru. Pabrik wajib mengirim `pesan` (lewat argumen, stdin, atau `kirimPesan`). */
export interface PermintaanAdapter {
  nodeId: number
  pesan: string
  /** `sesi.engine_session_id` bila chat sudah pernah punya percakapan. */
  lanjutDari?: string
  /** `sesi.model`, atau model bawaan provider. */
  model?: string
  opsi: OpsiMulai
}

export type PabrikAdapter = (p: PermintaanAdapter) => AdapterAgent

const MODE_COMMANDCODE = new Set<string>(['standard', 'plan', 'auto-accept'])

/** Pabrik bawaan tiap jenis provider. `openai_compat` belum punya adapter (T-041). */
export const pabrikBawaan: Partial<Record<JenisProvider, PabrikAdapter>> = {
  cli_claude: ({ nodeId, pesan, lanjutDari, opsi }) => {
    const adapter = new AdapterClaude({ ...opsi, nodeId, lanjutDari })
    adapter.kirimPesan(pesan)
    return adapter
  },
  cli_opencode: ({ nodeId, pesan, lanjutDari, model, opsi }) =>
    new AdapterOpencode({
      nodeId,
      pesan,
      lanjutDari,
      model,
      folderKerja: opsi.folderKerja,
      perintah: opsi.perintah,
      spawnFn: opsi.spawnFn,
      bunuhFn: opsi.bunuhFn,
      onEvent: opsi.onEvent,
      onKeluar: opsi.onKeluar
    }),
  cli_commandcode: ({ nodeId, pesan, lanjutDari, model, opsi }) =>
    new AdapterCommandcode({
      nodeId,
      pesan,
      lanjutDari,
      model,
      modeIzin: MODE_COMMANDCODE.has(opsi.modeIzin ?? '')
        ? (opsi.modeIzin as ModeIzinCommandcode)
        : undefined,
      folderKerja: opsi.folderKerja,
      perintah: opsi.perintah,
      spawnFn: opsi.spawnFn,
      bunuhFn: opsi.bunuhFn,
      onEvent: opsi.onEvent,
      onKeluar: opsi.onKeluar
    })
}

/** Pengganti adapter untuk jenis provider yang tidak bisa dijalankan: sudah selesai sejak lahir. */
const adapterGagal: AdapterAgent = {
  hidup: false,
  tamat: Promise.resolve(),
  hentikan: () => Promise.resolve()
}

/** Giliran sebelumnya belum selesai pada provider yang satu proses per giliran. */
export class GiliranBerjalanError extends Error {
  constructor() {
    super('Agent masih menjawab. Tunggu selesai atau hentikan dulu sebelum kirim pesan lagi.')
    this.name = 'GiliranBerjalanError'
  }
}

/**
 * Pengelola sesi lintas provider: satu proses aktif per chat, adapter dipilih menurut
 * `provider.jenis` milik sesinya.
 * - `kirim` memakai proses yang sedang hidup (bila adapternya mendukung `kirimPesan`); kalau tidak
 *   ada, menjalankan yang baru dan melanjutkan percakapan bila chat itu sudah punya `engine_session_id`.
 * - Jenis provider tanpa adapter menghasilkan status `kendala` + event `error` berpesan jelas.
 * - `hentikan` membunuh proses chat itu (beserta anaknya).
 */
export class PengelolaSesi {
  private readonly aktif = new Map<number, AdapterAgent>()
  private readonly pabrik: Partial<Record<JenisProvider, PabrikAdapter>>

  /** `pabrik` menimpa pabrik bawaan per jenis (dipakai test dengan adapter palsu). */
  constructor(pabrik: Partial<Record<JenisProvider, PabrikAdapter>> = {}) {
    this.pabrik = { ...pabrikBawaan, ...pabrik }
  }

  /** Chat ini sedang punya proses agent yang hidup. */
  sedangJalan(nodeId: number): boolean {
    return this.aktif.get(nodeId)?.hidup === true
  }

  /** Kirim pesan user ke chat, menjalankan atau melanjutkan proses bila perlu. */
  kirim(nodeId: number, isi: string, opsi: OpsiMulai = {}): AdapterAgent {
    const ada = this.aktif.get(nodeId)
    if (ada?.hidup) {
      if (!ada.kirimPesan) throw new GiliranBerjalanError()
      ada.kirimPesan(isi)
      return ada
    }
    const sesi = ambilSesi(nodeId)
    if (!sesi) throw new Error(`Chat ${nodeId} belum punya sesi.`)

    const provider = barisSatu<Provider>(
      'SELECT id, nama, jenis, base_url, model_default, ref_kunci FROM provider WHERE id = ?',
      sesi.provider_id
    )
    const buat = provider ? this.pabrik[provider.jenis] : undefined
    if (!provider || !buat) return this.tolak(nodeId, isi, provider?.jenis ?? null, opsi)

    const adapter: AdapterAgent = buat({
      nodeId,
      pesan: isi,
      lanjutDari: sesi.engine_session_id ?? undefined,
      model: sesi.model ?? provider.model_default ?? undefined,
      opsi: {
        ...opsi,
        onKeluar: (info) => {
          // Jangan hapus entri milik proses yang lebih baru.
          if (this.aktif.get(nodeId) === adapter) this.aktif.delete(nodeId)
          opsi.onKeluar?.(info)
        }
      }
    })
    if (adapter.hidup) this.aktif.set(nodeId, adapter)
    return adapter
  }

  /** Catat pesan user + galat jelas, status → `kendala`. Tidak ada proses yang dijalankan. */
  private tolak(
    nodeId: number,
    isi: string,
    jenis: JenisProvider | null,
    opsi: OpsiMulai
  ): AdapterAgent {
    const pesan =
      jenis === null
        ? 'Provider chat ini tidak ditemukan. Pilih provider lain di pengaturan.'
        : `Provider jenis "${jenis}" belum punya adapter, jadi chat ini belum bisa dijalankan.`
    tambahEvent({
      node_id: nodeId,
      jenis: 'pesan_user',
      isi: JSON.stringify({ type: 'user', text: isi })
    })
    tambahEvent({
      node_id: nodeId,
      jenis: 'error',
      isi: JSON.stringify({ galat: 'provider_tanpa_adapter', pesan })
    })
    terapkanStatus(nodeId, { tipe: 'pesan_user' })
    terapkanStatus(nodeId, { tipe: 'keluar', kode: null, galat: pesan })
    opsi.onKeluar?.({ kode: null, sinyal: null, galat: pesan })
    return adapterGagal
  }

  /**
   * Seperti `kirim`, tetapi `cwd`-nya ditentukan dari folder kerja chat (`node_folder`, atau
   * worktree-nya) dan divalidasi dulu. Chat tanpa folder kerja ditolak, bukan dijalankan di
   * folder sembarang. Proses yang sudah hidup dipakai apa adanya.
   */
  async kirimDiFolderKerja(
    nodeId: number,
    isi: string,
    opsi: Omit<OpsiMulai, 'folderKerja'> & OpsiSiapkan = {}
  ): Promise<AdapterAgent> {
    const { pakaiWorktree, statFn, terlarang, git, ...sisa } = opsi
    if (this.sedangJalan(nodeId)) return this.kirim(nodeId, isi, sisa)
    const folderKerja = await siapkanFolderKerja(nodeId, { pakaiWorktree, statFn, terlarang, git })
    if (folderKerja === null) {
      throw new FolderKerjaError(
        'tidak_ada',
        'Chat ini belum punya folder kerja. Atur dulu di grupnya.'
      )
    }
    return this.kirim(nodeId, isi, { ...sisa, folderKerja })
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
