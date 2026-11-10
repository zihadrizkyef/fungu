import { execFile, spawn } from 'node:child_process'
import type { Readable, Writable } from 'node:stream'
import type { GambarPesan, LampiranMeta, SisaPesan } from '@shared/lampiran'
import type { EventChat, JenisProvider } from '@shared/tipe'
import { tambahEvent } from '../../db/event-repo'
import { catatPemakaian } from '../../db/pemakaian-repo'
import { ubahSesi } from '../../db/sesi-repo'
import { umumkanEvent } from '../arus-event'
import { pemakaianClaude } from '../pemakaian'
import { randomUUID } from 'node:crypto'
import { batalkanIzin, batalkanIzinPermintaan, mintaIzinPilihan } from '../izin'
import { terapkanStatus } from '../perubahan-status'
import {
  barisGalatKontrol,
  barisGantiMode,
  type ModeIzinSesi,
  barisJawabIzin,
  bacaPesanKontrol,
  detailIzinClaude,
  pertanyaanDariMasukan,
  ringkasIzinClaude,
  type PermintaanIzinClaude,
  type PesanKontrol
} from './izin-claude'
import { PemecahBaris, parseBaris, type EventClaude } from './parser'

/** Bagian proses anak yang dipakai adapter. Test memberi versi palsu. */
export interface ProsesAnak {
  pid?: number
  /** Kill proses utama. Dipakai bila pohon proses tidak bisa dibunuh lewat `bunuhPohon`. */
  kill?(sinyal?: NodeJS.Signals): boolean
  stdin: Writable
  stdout: Readable
  stderr: Readable
  on(kejadian: 'error', fn: (galat: Error) => void): unknown
  on(kejadian: 'close', fn: (kode: number | null, sinyal: string | null) => void): unknown
}

export type FungsiSpawn = (
  perintah: string,
  args: string[],
  opsi: { cwd?: string; env?: NodeJS.ProcessEnv }
) => ProsesAnak

const spawnAsli: FungsiSpawn = (perintah, args, opsi) =>
  spawn(perintah, args, {
    cwd: opsi.cwd,
    // `undefined` = warisi env Fungu apa adanya (langganan Claude, K-03).
    env: opsi.env,
    stdio: 'pipe',
    windowsHide: true
  })

/** Bunuh proses beserta anak-anaknya. Windows: `taskkill /T /F` (kill biasa tidak menyentuh anak). */
export type FungsiBunuh = (proses: ProsesAnak) => void

export const bunuhPohonAsli: FungsiBunuh = (proses) => {
  if (process.platform === 'win32' && proses.pid !== undefined) {
    execFile(
      'taskkill',
      ['/pid', String(proses.pid), '/T', '/F'],
      { windowsHide: true },
      (galat) => {
        // taskkill gagal (mis. proses sudah mati): coba kill biasa.
        if (galat) proses.kill?.()
      }
    )
    return
  }
  proses.kill?.('SIGTERM')
}

export interface OpsiAdapter {
  /** Node chat pemilik sesi ini. */
  nodeId: number
  folderKerja?: string
  /** Binary resmi milik user. Default `claude` (dicari di PATH). */
  perintah?: string
  modeIzin?: string
  /** Model pilihan user (alias atau nama penuh, `--model`); kosong = bawaan CLI. */
  model?: string
  /** Level effort pilihan user (`--effort`); kosong = bawaan model. */
  effort?: string
  /** Lanjutkan percakapan CLI yang sudah ada (`sesi.engine_session_id`) lewat `--resume`. */
  lanjutDari?: string
  /**
   * Env khusus proses ini (provider custom, K-31). Kosong = warisi env Fungu apa adanya,
   * yaitu jalur langganan Claude.
   */
  env?: NodeJS.ProcessEnv
  /** Jenis provider yang dicatat di tabel `pemakaian`. Default `cli_claude`. */
  sumber?: JenisProvider
  /**
   * JSON `--mcp-config` berisi server MCP milik Fungu yang berlaku untuk chat ini (T-140).
   * Kosong = tidak dikirim, jadi CLI hanya memakai server milik user sendiri.
   */
  mcpConfig?: string | null
  bunuhFn?: FungsiBunuh
  /** Simpan juga event `stream_event` (delta teks/thinking). Default mati: terlalu banyak baris. */
  simpanStream?: boolean
  spawnFn?: FungsiSpawn
  /** Dipanggil untuk SEMUA event, termasuk delta yang tidak disimpan (untuk UI bertahap). */
  onEvent?: (event: EventClaude, tersimpan: EventChat | null) => void
  /** Proses selesai (normal, error spawn, atau mati). */
  onKeluar?: (info: { kode: number | null; sinyal: string | null; galat: string | null }) => void
}

/** Maksimum karakter baris rusak / stderr yang disimpan di event `error`. */
const BATAS_TEKS = 2000

/**
 * Argumen CLI. Tanpa `--bare`: opsi itu melewati login langganan (K-03).
 * `--verbose` wajib untuk stream-json bersama `--print`.
 */
export function susunArgumen(
  opsi: Pick<OpsiAdapter, 'modeIzin' | 'lanjutDari' | 'model' | 'effort' | 'mcpConfig'> = {}
): string[] {
  const args = [
    '-p',
    '--output-format',
    'stream-json',
    '--input-format',
    'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--forward-subagent-text',
    // Izin alat (Write/Edit/Bash) ditanyakan ke Fungu lewat control_request, bukan ditolak otomatis (T-099).
    '--permission-prompt-tool',
    'stdio',
    // Hanya menyediakan mode Bypass sebagai pilihan (bisa dipilih saat proses hidup); tidak mengaktifkannya.
    '--allow-dangerously-skip-permissions'
  ]
  if (opsi.lanjutDari) args.push('--resume', opsi.lanjutDari)
  if (opsi.modeIzin) args.push('--permission-mode', opsi.modeIzin)
  if (opsi.model) args.push('--model', opsi.model)
  if (opsi.effort) args.push('--effort', opsi.effort)
  // Tanpa `--strict-mcp-config`: server MCP milik user (yang dipasang lewat CLI) tetap jalan.
  if (opsi.mcpConfig) args.push('--mcp-config', opsi.mcpConfig)
  return args
}

/**
 * Satu pesan user = satu baris JSON di stdin. Gambar lampiran ikut sebagai blok `image`
 * (base64), jadi model bisa melihat tangkapan layar tanpa membuka berkas (T-103).
 */
export function barisPesanUser(isi: string, gambar: readonly GambarPesan[] = []): string {
  const content =
    gambar.length === 0
      ? isi
      : [
          ...(isi.trim() === '' ? [] : [{ type: 'text', text: isi }]),
          ...gambar.map((g) => ({
            type: 'image',
            source: { type: 'base64', media_type: g.mime, data: g.data }
          }))
        ]
  return JSON.stringify({ type: 'user', message: { role: 'user', content } })
}

/**
 * Isi event `pesan_user` yang disimpan: teks ketikan user apa adanya + keterangan lampiran
 * (tanpa base64 gambar, supaya database tidak membengkak). Dipakai panel chat untuk balon.
 */
export function isiEventPesanUser(isi: string, lampiran: readonly LampiranMeta[] = []): string {
  return JSON.stringify({
    type: 'user',
    message: { role: 'user', content: isi },
    ...(lampiran.length > 0 ? { lampiran } : {})
  })
}

const potong = (s: string): string => (s.length > BATAS_TEKS ? `${s.slice(0, BATAS_TEKS)}…` : s)

/**
 * Satu proses `claude` yang hidup untuk satu chat. Membaca stream-json baris demi baris,
 * menyimpan event ke tabel `event`, dan mencatat `session_id`/model ke `sesi`.
 * Status chat ikut diperbarui lewat `terapkanStatus` (pemetaan murni di `agent/status.ts`).
 */
export class AdapterClaude {
  private readonly proses: ProsesAnak
  private readonly pemecah = new PemecahBaris()
  private stderrAkhir = ''
  /** `total_cost_usd` terakhir: kumulatif per proses, jadi biaya giliran = selisihnya (T-051). */
  private biayaKumulatif = 0
  private selesai = false
  private dihentikan = false
  /** `request_id` izin yang dibatalkan CLI sendiri; jawabannya tidak boleh ditulis ke stdin. */
  private readonly dibatalkanCli = new Set<string>()
  /** Terpenuhi saat proses keluar. */
  readonly tamat: Promise<void>

  constructor(private readonly opsi: OpsiAdapter) {
    const spawnFn = opsi.spawnFn ?? spawnAsli
    this.proses = spawnFn(opsi.perintah ?? 'claude', susunArgumen(opsi), {
      cwd: opsi.folderKerja,
      env: opsi.env
    })

    this.proses.stdout.setEncoding('utf8')
    this.proses.stderr.setEncoding('utf8')
    this.proses.stdout.on('data', (p: string) => {
      for (const baris of this.pemecah.masuk(p)) this.tanganiBaris(baris)
    })
    this.proses.stderr.on('data', (p: string) => {
      this.stderrAkhir = (this.stderrAkhir + p).slice(-BATAS_TEKS)
    })
    // Tulis ke stdin yang sudah tertutup memicu 'error'; jangan sampai menjatuhkan aplikasi.
    this.proses.stdin.on('error', () => {})

    this.tamat = new Promise<void>((selesai) => {
      this.proses.on('error', (galat) => {
        this.simpanError({ galat: galat.message })
        this.akhiri(null, null, galat.message)
        selesai()
      })
      this.proses.on('close', (kode, sinyal) => {
        const sisa = this.pemecah.sisa()
        if (sisa !== null) this.tanganiBaris(sisa)
        if (kode !== 0 && !this.selesai && !this.dihentikan) {
          this.simpanError({ kode, sinyal, stderr: this.stderrAkhir.trim() })
        }
        // Dihentikan user: keluarnya bukan kendala, jangan laporkan kode paksa dari kill.
        if (this.dihentikan) this.akhiri(null, null, null)
        else this.akhiri(kode, sinyal, null)
        selesai()
      })
    })
  }

  /** Kirim pesan user ke CLI dan simpan sebagai event `pesan_user`. */
  kirimPesan(isi: string, sisa: SisaPesan = {}): void {
    const baris = barisPesanUser(isi, sisa.gambar ?? [])
    // Yang ditampilkan di balon = ketikan user; isi berkas lampiran tidak ikut ditampilkan.
    this.simpan('pesan_user', isiEventPesanUser(sisa.teksTampil ?? isi, sisa.lampiran ?? []), null)
    terapkanStatus(this.opsi.nodeId, { tipe: 'pesan_user' })
    this.proses.stdin.write(`${baris}\n`)
  }

  /** Tutup stdin: CLI menyelesaikan giliran terakhir lalu keluar sendiri. */
  tutupInput(): void {
    this.proses.stdin.end()
  }

  /** Proses masih hidup (belum keluar). */
  get hidup(): boolean {
    return !this.selesai
  }

  /**
   * Hentikan agent: bunuh proses beserta anaknya. Status chat lewat pemetaan `keluar`
   * (K-19) jadi `nunggu`, bukan `kendala`. Terpenuhi saat proses benar-benar keluar.
   */
  hentikan(): Promise<void> {
    if (this.selesai) return this.tamat
    if (!this.dihentikan) {
      this.dihentikan = true
      this.simpan('sistem', JSON.stringify({ subtype: 'dihentikan_user' }), null)
      batalkanIzin(this.opsi.nodeId)
      this.proses.stdin.end()
      ;(this.opsi.bunuhFn ?? bunuhPohonAsli)(this.proses)
    }
    return this.tamat
  }

  private tanganiBaris(baris: string): void {
    const hasil = parseBaris(baris)
    if (!hasil.ok) {
      this.simpanError({ rusak: true, baris: potong(baris) })
      return
    }
    const { event } = hasil
    // Pesan kontrol (izin alat) bukan event percakapan: jangan disimpan sebagai `lain`, tapi dijawab.
    const kontrol = bacaPesanKontrol(event.mentah)
    if (kontrol) {
      this.tanganiKontrol(kontrol)
      return
    }
    const tersimpan =
      event.jenis === 'stream' && !this.opsi.simpanStream
        ? null
        : this.simpan(event.jenis, JSON.stringify(event.mentah), event.parentToolId)

    if (event.sessionId || event.model) {
      const ubah: { engine_session_id?: string; model?: string } = {}
      if (event.sessionId) ubah.engine_session_id = event.sessionId
      // Pilihan user (alias seperti "opus") jangan ditimpa nama penuh dari CLI.
      if (event.model && !this.opsi.model) ubah.model = event.model
      ubahSesi(this.opsi.nodeId, ubah)
    }
    const pakai = pemakaianClaude(event.mentah, this.biayaKumulatif)
    if (pakai) {
      this.biayaKumulatif = pakai.kumulatif
      catatPemakaian(this.opsi.nodeId, {
        sumber: this.opsi.sumber ?? 'cli_claude',
        biaya: pakai.biaya,
        token: pakai.token
      })
    }
    terapkanStatus(this.opsi.nodeId, { tipe: 'event', event })
    // Delta teks tidak disimpan, tapi tetap disiarkan supaya panel chat bisa menumbuhkannya.
    if (tersimpan === null) {
      umumkanEvent({
        nodeId: this.opsi.nodeId,
        jenis: event.jenis,
        isi: JSON.stringify(event.mentah),
        parentToolId: event.parentToolId,
        tersimpan: null
      })
    }
    this.opsi.onEvent?.(event, tersimpan)
  }

  private tanganiKontrol(kontrol: PesanKontrol): void {
    switch (kontrol.jenis) {
      case 'izin':
        void this.tanyaIzinUser(kontrol.permintaan)
        return
      case 'batal':
        // CLI sudah tidak menunggu id ini: tutup kartunya, tapi jangan menulis jawaban apa pun.
        this.dibatalkanCli.add(kontrol.requestId)
        batalkanIzinPermintaan(kontrol.requestId)
        return
      case 'respons':
        return
      case 'tak_didukung':
        this.simpanError({ kontrol_tak_didukung: kontrol.subtype })
        this.tulisKontrol(
          barisGalatKontrol(
            kontrol.requestId,
            `Fungu belum mendukung permintaan kontrol "${kontrol.subtype}".`
          )
        )
    }
  }

  /** Tampilkan kartu izin ke user (status `butuh_kamu`), lalu teruskan jawabannya ke CLI. */
  private async tanyaIzinUser(p: PermintaanIzinClaude): Promise<void> {
    const jawaban = await mintaIzinPilihan(this.opsi.nodeId, {
      id: p.requestId,
      alat: p.alat,
      ringkas: ringkasIzinClaude(p.alat, p.masukan),
      detail: detailIzinClaude(p.alat, p.masukan),
      pilihan: p.saran ? { label: p.saran.label, keterangan: p.saran.keterangan } : null,
      pertanyaan: pertanyaanDariMasukan(p.alat, p.masukan)
    })
    if (this.dibatalkanCli.delete(p.requestId)) return
    const boleh = jawaban.boleh && !this.dihentikan
    // Jawaban pertanyaan kembali ke CLI lewat `updatedInput.answers` (bentuk yang sama dengan SDK).
    const masukan = jawaban.jawaban ? { ...p.masukan, answers: jawaban.jawaban } : p.masukan
    // "Jangan tanya lagi": saran CLI dikirim balik; kalau mengganti mode, chat ikut mengingatnya.
    const saran = boleh && jawaban.terus ? p.saran : null
    if (saran?.modeSesi) ubahSesi(this.opsi.nodeId, { mode_izin: saran.modeSesi })
    this.tulisKontrol(barisJawabIzin(p.requestId, boleh, masukan, saran?.permisi))
  }

  /** Ganti mode izin proses yang sedang hidup (chip mode di panel chat). */
  aturModeIzin(mode: ModeIzinSesi): void {
    this.tulisKontrol(barisGantiMode(randomUUID(), mode))
  }

  /** Tulis satu baris kontrol ke stdin CLI; diam kalau proses sudah selesai atau sedang dihentikan. */
  private tulisKontrol(baris: string): void {
    if (this.selesai || this.dihentikan) return
    try {
      this.proses.stdin.write(baris)
    } catch {
      // stdin sudah tertutup; proses akan keluar sendiri
    }
  }

  private simpan(jenis: string, isi: string, parentToolId: string | null): EventChat {
    const tersimpan = tambahEvent({
      node_id: this.opsi.nodeId,
      jenis,
      isi,
      parent_tool_id: parentToolId
    })
    umumkanEvent({ nodeId: this.opsi.nodeId, jenis, isi, parentToolId, tersimpan })
    return tersimpan
  }

  private simpanError(isi: Record<string, unknown>): void {
    this.simpan('error', JSON.stringify(isi), null)
  }

  private akhiri(kode: number | null, sinyal: string | null, galat: string | null): void {
    if (this.selesai) return
    this.selesai = true
    // Permintaan izin yang masih menunggu tidak akan pernah dijawab CLI lagi: tutup kartunya.
    batalkanIzin(this.opsi.nodeId)
    terapkanStatus(this.opsi.nodeId, { tipe: 'keluar', kode, galat })
    this.opsi.onKeluar?.({ kode, sinyal, galat })
  }
}
