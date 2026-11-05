import { spawn } from 'node:child_process'
import type { EventChat } from '@shared/tipe'
import { tambahEvent } from '../../db/event-repo'
import { catatPemakaian } from '../../db/pemakaian-repo'
import { ubahSesi } from '../../db/sesi-repo'
import {
  bunuhPohonAsli,
  type FungsiBunuh,
  type FungsiSpawn,
  type ProsesAnak
} from '../claude/adapter'
import { PemecahBaris, type EventClaude } from '../claude/parser'
import { umumkanEvent } from '../arus-event'
import { pemakaianOpencode } from '../pemakaian'
import { terapkanStatus } from '../perubahan-status'
import { cariOpencode } from './perintah'
import { parseBarisOpencode } from './parser'

const spawnAsli: FungsiSpawn = (perintah, args, opsi) =>
  spawn(perintah, args, { cwd: opsi.cwd, stdio: 'pipe', windowsHide: true })

export interface OpsiAdapterOpencode {
  /** Node chat pemilik sesi ini. */
  nodeId: number
  /** Pesan user untuk giliran ini. opencode menerima pesan lewat argumen, satu proses per giliran. */
  pesan: string
  folderKerja?: string
  /** Binary milik user. Default: dicari lewat `cariOpencode`. */
  perintah?: string
  /** `provider/model`, mis. `anthropic/claude-sonnet-5-5`. */
  model?: string
  /** Lanjutkan sesi opencode yang sudah ada (`sesi.engine_session_id`) lewat `--session`. */
  lanjutDari?: string
  /** Setujui otomatis izin yang tidak ditolak eksplisit (`--auto`). */
  otomatis?: boolean
  bunuhFn?: FungsiBunuh
  spawnFn?: FungsiSpawn
  /** Dipanggil untuk setiap event yang berhasil diurai. */
  onEvent?: (event: EventClaude, tersimpan: EventChat) => void
  /** Proses selesai (normal, error spawn, atau mati). */
  onKeluar?: (info: { kode: number | null; sinyal: string | null; galat: string | null }) => void
}

const BATAS_TEKS = 2000
const potong = (s: string): string => (s.length > BATAS_TEKS ? `${s.slice(0, BATAS_TEKS)}…` : s)

/** Argumen CLI. Pesan paling akhir; `--` mencegah pesan berawalan `-` dibaca sebagai opsi. */
export function susunArgumenOpencode(
  opsi: Pick<OpsiAdapterOpencode, 'pesan' | 'model' | 'lanjutDari' | 'otomatis'>
): string[] {
  const args = ['run', '--format', 'json']
  if (opsi.lanjutDari) args.push('--session', opsi.lanjutDari)
  if (opsi.model) args.push('--model', opsi.model)
  if (opsi.otomatis) args.push('--auto')
  args.push('--', opsi.pesan)
  return args
}

/**
 * Satu giliran `opencode run --format json` untuk satu chat. Prosesnya keluar sendiri saat giliran
 * selesai; giliran berikutnya = adapter baru dengan `lanjutDari` (`sesi.engine_session_id`).
 * Menyimpan event ke tabel `event`, mencatat `sessionID` dan biaya ke `sesi`, dan memperbarui status
 * lewat `terapkanStatus` (aturan di K-19).
 */
export class AdapterOpencode {
  private readonly proses: ProsesAnak
  private readonly pemecah = new PemecahBaris()
  private stderrAkhir = ''
  private selesai = false
  private dihentikan = false
  /** Terpenuhi saat proses keluar. */
  readonly tamat: Promise<void>

  constructor(private readonly opsi: OpsiAdapterOpencode) {
    this.simpan('pesan_user', JSON.stringify({ type: 'user', text: opsi.pesan }))
    terapkanStatus(opsi.nodeId, { tipe: 'pesan_user' })
    if (opsi.model) ubahSesi(opsi.nodeId, { model: opsi.model })

    const spawnFn = opsi.spawnFn ?? spawnAsli
    this.proses = spawnFn(opsi.perintah ?? cariOpencode(), susunArgumenOpencode(opsi), {
      cwd: opsi.folderKerja
    })
    this.proses.stdout.setEncoding('utf8')
    this.proses.stderr.setEncoding('utf8')
    this.proses.stdout.on('data', (p: string) => {
      for (const baris of this.pemecah.masuk(p)) this.tanganiBaris(baris)
    })
    this.proses.stderr.on('data', (p: string) => {
      this.stderrAkhir = (this.stderrAkhir + p).slice(-BATAS_TEKS)
    })
    // Pesan sudah di argumen: tutup stdin supaya CLI tidak menunggu masukan.
    this.proses.stdin.on('error', () => {})
    this.proses.stdin.end()

    this.tamat = new Promise<void>((selesai) => {
      this.proses.on('error', (galat) => {
        this.simpan('error', JSON.stringify({ galat: galat.message }))
        this.akhiri(null, null, galat.message)
        selesai()
      })
      this.proses.on('close', (kode, sinyal) => {
        const sisa = this.pemecah.sisa()
        if (sisa !== null) this.tanganiBaris(sisa)
        if (kode !== 0 && !this.dihentikan) {
          this.simpan('error', JSON.stringify({ kode, sinyal, stderr: this.stderrAkhir.trim() }))
        }
        if (this.dihentikan) this.akhiri(null, null, null)
        else this.akhiri(kode, sinyal, null)
        selesai()
      })
    })
  }

  /** Proses masih hidup (belum keluar). */
  get hidup(): boolean {
    return !this.selesai
  }

  /** Hentikan giliran: bunuh proses beserta anaknya. Status → `nunggu`, bukan `kendala`. */
  hentikan(): Promise<void> {
    if (this.selesai) return this.tamat
    if (!this.dihentikan) {
      this.dihentikan = true
      this.simpan('sistem', JSON.stringify({ subtype: 'dihentikan_user' }))
      ;(this.opsi.bunuhFn ?? bunuhPohonAsli)(this.proses)
    }
    return this.tamat
  }

  private tanganiBaris(baris: string): void {
    const hasil = parseBarisOpencode(baris)
    if (!hasil.ok) {
      this.simpan('error', JSON.stringify({ rusak: true, baris: potong(baris) }))
      return
    }
    const { event } = hasil
    const tersimpan = this.simpan(event.jenis, JSON.stringify(event.mentah))
    if (event.sessionId) ubahSesi(this.opsi.nodeId, { engine_session_id: event.sessionId })
    const pakai = pemakaianOpencode(event.mentah)
    if (pakai) catatPemakaian(this.opsi.nodeId, { sumber: 'cli_opencode', ...pakai })
    terapkanStatus(this.opsi.nodeId, { tipe: 'event', event })
    this.opsi.onEvent?.(event, tersimpan)
  }

  private simpan(jenis: string, isi: string): EventChat {
    const tersimpan = tambahEvent({ node_id: this.opsi.nodeId, jenis, isi, parent_tool_id: null })
    umumkanEvent({ nodeId: this.opsi.nodeId, jenis, isi, parentToolId: null, tersimpan })
    return tersimpan
  }

  private akhiri(kode: number | null, sinyal: string | null, galat: string | null): void {
    if (this.selesai) return
    this.selesai = true
    terapkanStatus(this.opsi.nodeId, { tipe: 'keluar', kode, galat })
    this.opsi.onKeluar?.({ kode, sinyal, galat })
  }
}
