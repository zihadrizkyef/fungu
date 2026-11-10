import type { GambarPesan, LampiranMeta, SisaPesan } from '@shared/lampiran'
import type { EventChat, JenisProvider, Provider } from '@shared/tipe'
import { LEVEL_EFFORT_CLI } from '@shared/konstanta'
import { tambahEvent } from '../db/event-repo'
import { barisSatu } from '../db/koneksi'
import { daftarModel } from '../db/model-repo'
import { folderEfektif } from '../db/node-repo'
import { ambilSesi } from '../db/sesi-repo'
import { AdapterClaude, type OpsiAdapter } from './claude/adapter'
import { envProviderCustom } from './claude/env-custom'
import { modeCliAwal, type ModeIzinSesi } from './claude/izin-claude'
import type { EventClaude } from './claude/parser'
import { AdapterCommandcode, type ModeIzinCommandcode } from './commandcode/adapter'
import { FolderKerjaError, siapkanFolderKerja, type OpsiSiapkan } from './folder-kerja'
import { AdapterOpencode } from './opencode/adapter'
import { AdapterOpenaiCompat } from './openai/adapter'
import { terapkanStatus } from './perubahan-status'

/** Opsi yang boleh diatur pemanggil; sisanya diurus pengelola. */
export type OpsiMulai = Pick<
  OpsiAdapter,
  'folderKerja' | 'perintah' | 'modeIzin' | 'spawnFn' | 'bunuhFn' | 'onKeluar'
> & {
  /** Dipanggil untuk event adapter mana pun; `tersimpan` null bila tidak disimpan (delta teks). */
  onEvent?: (event: EventClaude, tersimpan: EventChat | null) => void
  /** Pengganti `fetch` untuk loop `openai_compat` (dipakai test). */
  fetchFn?: typeof fetch
  /** Gambar lampiran pesan ini (T-103); hanya adapter yang bisa mengirim gambar yang memakainya. */
  gambar?: GambarPesan[]
  /** Keterangan lampiran untuk dicatat di event `pesan_user`. */
  lampiran?: LampiranMeta[]
  /** Teks asli ketikan user, untuk balon panel chat. */
  teksTampil?: string
}

/** Bagian opsi yang ikut ke pesan, bukan ke proses. */
export function sisaPesan(opsi: OpsiMulai): SisaPesan {
  return { gambar: opsi.gambar, lampiran: opsi.lampiran, teksTampil: opsi.teksTampil }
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
  kirimPesan?(isi: string, sisa?: SisaPesan): void
  /** Ganti mode izin proses yang hidup (hanya Claude; T-102). */
  aturModeIzin?(mode: ModeIzinSesi): void
}

/** Bahan untuk membuat adapter baru. Pabrik wajib mengirim `pesan` (lewat argumen, stdin, atau `kirimPesan`). */
export interface PermintaanAdapter {
  nodeId: number
  pesan: string
  /** `sesi.engine_session_id` bila chat sudah pernah punya percakapan. */
  lanjutDari?: string
  /** `sesi.model`, atau model bawaan provider. */
  model?: string
  /** `sesi.effort`; kosong = bawaan model. */
  effort?: string
  /** Provider milik sesi: `base_url` dan kuncinya dipakai `openai_compat`. */
  provider: Provider
  opsi: OpsiMulai
}

export type PabrikAdapter = (p: PermintaanAdapter) => AdapterAgent

const MODE_COMMANDCODE = new Set<string>(['standard', 'plan', 'auto-accept'])

/**
 * `--effort` hanya menerima level yang dikenal CLI. Level lain (mis. `on`/`off` milik gateway
 * OpenAI) diabaikan, bukan diteruskan — CLI akan menolak seluruh perintah karenanya.
 */
function effortDikenalCli(effort: string | undefined): string | undefined {
  return effort !== undefined && LEVEL_EFFORT_CLI.includes(effort) ? effort : undefined
}

/**
 * Pembaca kunci API dari simpanan terenkripsi. Dipasang `pengelola-tunggal.ts` supaya
 * modul ini tetap bisa diimpor test tanpa Electron. Default: tidak ada kunci.
 */
let bacaKunciApi: (ref: string) => string | null = () => null

export function pasangPembacaKunci(fn: (ref: string) => string | null): void {
  bacaKunciApi = fn
}

/**
 * Pengamat awal giliran (checkpoint B22): dipanggil tiap pesan user dikirim dengan folder
 * kerja yang jelas, sebelum proses agent dibuat. Pemindaiannya async sendiri — pengelola
 * tidak menunggu, supaya giliran tidak makin lambat.
 */
let pengamatAwalGiliran: ((nodeId: number, folderKerja: string) => void) | null = null

export function pasangPengamatAwalGiliran(fn: (nodeId: number, folderKerja: string) => void): void {
  pengamatAwalGiliran = fn
}

/**
 * Penyusun JSON `--mcp-config` untuk folder kerja chat (T-140). Default: tanpa server MCP.
 * Dipasang `pengelola-tunggal.ts` supaya modul ini tetap bisa diimpor test tanpa database.
 */
let configMcpUntuk: (folderKerja: string | null) => string | null = () => null

export function pasangPenyusunMcp(fn: (folderKerja: string | null) => string | null): void {
  configMcpUntuk = fn
}

/** Pabrik bawaan tiap jenis provider. `openai_compat` belum punya adapter (T-041). */
export const pabrikBawaan: Partial<Record<JenisProvider, PabrikAdapter>> = {
  cli_claude: ({ nodeId, pesan, lanjutDari, model, effort, opsi }) => {
    const adapter = new AdapterClaude({
      ...opsi,
      modeIzin: opsi.modeIzin ?? modeCliAwal(ambilSesi(nodeId)?.mode_izin),
      nodeId,
      lanjutDari,
      model,
      effort,
      mcpConfig: configMcpUntuk(opsi.folderKerja ?? null)
    })
    adapter.kirimPesan(pesan, sisaPesan(opsi))
    return adapter
  },
  /**
   * Provider custom lewat binary `claude` milik user, dengan env milik gateway itu (K-31, T-075).
   * Env dipasang per proses supaya tidak tercampur dengan langganan Claude (K-03).
   */
  cli_claude_custom: ({ nodeId, pesan, lanjutDari, model, effort, provider, opsi }) => {
    if (!provider.base_url) {
      throw new Error(
        `Base URL “${provider.nama}” belum diisi. Buka ⚙️ Sumber AI untuk melengkapinya.`
      )
    }
    // Model pertama provider dipakai bila sesi belum mencatat model (mis. sesi lama).
    const dipakai = model ?? daftarModel(provider.id)[0]?.nama ?? null
    if (!dipakai) {
      throw new Error(
        `Provider “${provider.nama}” belum punya model. Tambahkan dulu di ⚙️ Sumber AI.`
      )
    }
    const kunci = provider.ref_kunci ? bacaKunciApi(provider.ref_kunci) : null
    if (!kunci) {
      throw new Error(
        `Kunci API “${provider.nama}” belum diisi. Buka ⚙️ Sumber AI untuk mengisinya.`
      )
    }
    const adapter = new AdapterClaude({
      ...opsi,
      modeIzin: opsi.modeIzin ?? modeCliAwal(ambilSesi(nodeId)?.mode_izin),
      nodeId,
      lanjutDari,
      model: dipakai,
      effort: effortDikenalCli(effort),
      sumber: 'cli_claude_custom',
      mcpConfig: configMcpUntuk(opsi.folderKerja ?? null),
      env: envProviderCustom({
        baseUrl: provider.base_url,
        kunci,
        model: dipakai,
        konteks: daftarModel(provider.id).find((m) => m.nama === dipakai)?.konteks ?? null
      })
    })
    adapter.kirimPesan(pesan, sisaPesan(opsi))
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
    }),
  /** Loop agent bawaan Fungu: satu giliran = satu `/chat/completions` berulang (T-041). */
  openai_compat: ({ nodeId, pesan, model, effort, provider, opsi }) => {
    if (!provider.base_url) {
      throw new Error(
        `Base URL “${provider.nama}” belum diisi. Buka ⚙️ Sumber AI untuk melengkapinya.`
      )
    }
    if (!model) {
      throw new Error(
        `Provider “${provider.nama}” belum punya model. Tambahkan dulu di ⚙️ Sumber AI.`
      )
    }
    return new AdapterOpenaiCompat({
      nodeId,
      pesan,
      baseUrl: provider.base_url,
      model,
      effort,
      kunci: provider.ref_kunci ? bacaKunciApi(provider.ref_kunci) : null,
      // Loop Fungu menegakkan mode izin sesi sendiri (T-114), sama seperti provider CLI.
      modeIzin: opsi.modeIzin ?? ambilSesi(nodeId)?.mode_izin ?? 'tanya_dulu',
      folderKerja: opsi.folderKerja ?? folderEfektif(nodeId) ?? null,
      fetchFn: opsi.fetchFn,
      onEvent: opsi.onEvent,
      onKeluar: opsi.onKeluar
    })
  }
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
    // Awal giliran (B22): beri tahu checkpoint bahwa folder kerja ini mulai dipegang agent.
    if (opsi.folderKerja) pengamatAwalGiliran?.(nodeId, opsi.folderKerja)
    const ada = this.aktif.get(nodeId)
    if (ada?.hidup) {
      if (!ada.kirimPesan) throw new GiliranBerjalanError()
      ada.kirimPesan(isi, sisaPesan(opsi))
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

    let adapter: AdapterAgent
    try {
      adapter = buat({
        nodeId,
        pesan: isi,
        lanjutDari: sesi.engine_session_id ?? undefined,
        model: sesi.model ?? provider.model_default ?? undefined,
        effort: sesi.effort ?? undefined,
        provider,
        opsi: {
          ...opsi,
          onKeluar: (info) => {
            // Jangan hapus entri milik proses yang lebih baru.
            if (this.aktif.get(nodeId) === adapter) this.aktif.delete(nodeId)
            opsi.onKeluar?.(info)
          }
        }
      })
    } catch (galat) {
      // Konfigurasi provider kurang (base URL / model): laporkan sebagai kendala, bukan crash.
      return this.tolak(
        nodeId,
        isi,
        provider.jenis,
        opsi,
        galat instanceof Error ? galat.message : String(galat)
      )
    }
    if (adapter.hidup) this.aktif.set(nodeId, adapter)
    return adapter
  }

  /** Catat pesan user + galat jelas, status → `kendala`. Tidak ada proses yang dijalankan. */
  private tolak(
    nodeId: number,
    isi: string,
    jenis: JenisProvider | null,
    opsi: OpsiMulai,
    galatSendiri?: string
  ): AdapterAgent {
    const pesan =
      galatSendiri ??
      (jenis === null
        ? 'Provider chat ini tidak ditemukan. Pilih provider lain di pengaturan.'
        : `Provider jenis "${jenis}" belum punya adapter, jadi chat ini belum bisa dijalankan.`)
    tambahEvent({
      node_id: nodeId,
      jenis: 'pesan_user',
      isi: JSON.stringify({
        type: 'user',
        message: { role: 'user', content: opsi.teksTampil ?? isi },
        ...(opsi.lampiran && opsi.lampiran.length > 0 ? { lampiran: opsi.lampiran } : {})
      })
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

  /** Teruskan mode izin baru ke proses yang sedang hidup; `false` bila tak ada atau tak mendukung. */
  ubahModeIzin(nodeId: number, mode: ModeIzinSesi): boolean {
    const adapter = this.aktif.get(nodeId)
    if (!adapter?.hidup || !adapter.aturModeIzin) return false
    adapter.aturModeIzin(mode)
    return true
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
