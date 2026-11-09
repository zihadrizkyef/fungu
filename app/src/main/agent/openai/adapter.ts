/**
 * Adapter `openai_compat` (T-041): loop agent bawaan Fungu untuk gateway OpenAI-compatible.
 * Satu "proses" = satu giliran percakapan; riwayat dibangun ulang dari tabel `event`
 * supaya konteks tetap ada sesudah aplikasi dibuka lagi.
 */
import type { EventChat } from '@shared/tipe'
import { daftarEventTerakhir, tambahEvent } from '../../db/event-repo'
import { catatPemakaian } from '../../db/pemakaian-repo'
import { umumkanEvent } from '../arus-event'
import { batalkanIzin, mintaIzin } from '../izin'
import { bacaModeIzinSesi, type ModeIzinSesi } from '../mode-izin'
import type { EventClaude } from '../claude/parser'
import { terapkanStatus } from '../perubahan-status'
import {
  definisiAlat,
  detailPanggilan,
  jalankanAlat,
  keputusanIzin,
  PESAN_TOLAK_RENCANA,
  ringkasPanggilan,
  type PanggilanAlat
} from './alat'
import { PemecahSSE, uraiDataOpenai } from './parser'
import { susunRiwayat, type PesanApi } from './riwayat'

/** Batas langkah (panggilan API) satu giliran; lebih dari ini hampir pasti agent berputar. */
const BATAS_LANGKAH = 24

/** Batas waktu satu permintaan HTTP. */
const BATAS_WAKTU = 10 * 60_000

export interface OpsiOpenai {
  nodeId: number
  /** Pesan user yang memulai giliran ini. */
  pesan: string
  /** Alamat gateway, mis. `https://gateway.example/v1`. */
  baseUrl: string
  /** Nama model persis seperti yang dikenal gateway. */
  model: string
  /** Level effort, dikirim sebagai `reasoning_effort`; kosong = tidak dikirim. */
  effort?: string
  /** Kunci API; `null` berarti belum diisi. */
  kunci: string | null
  /**
   * Mode izin sesi (T-114): kapan alat tulis/jalankan perlu ditanya. Kosong = `tanya_dulu`,
   * sama seperti perilaku lama.
   */
  modeIzin?: string
  folderKerja?: string | null
  /** Peminta izin; bisa diganti test. Bawaan: kartu izin di panel chat (T-033). */
  mintaIzinFn?: (minta: {
    alat: string
    ringkas: string
    detail: string | null
  }) => Promise<boolean>
  /** Pengganti `fetch` untuk test. */
  fetchFn?: typeof fetch
  /** Simpan juga delta teks di tabel `event`. Default mati. */
  simpanStream?: boolean
  onEvent?: (event: EventClaude, tersimpan: EventChat | null) => void
  onKeluar?: (info: { kode: number | null; sinyal: string | null; galat: string | null }) => void
}

/** Jawaban satu langkah: teks yang terkumpul dan panggilan alat yang diminta model. */
/**
 * Rapikan Base URL jadi alamat `/chat/completions`.
 * Membuang `/` di ujung dan `/chat/completions` bila user menempelnya,
 * lalu menambah `/v1` kalau alamatnya hanya domain (tanpa path).
 */
export function alamatChat(baseUrl: string): string {
  let a = baseUrl
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '')
  try {
    if (new URL(a).pathname.replace(/\/+$/, '') === '') a += '/v1'
  } catch {
    // alamat tidak valid: biarkan apa adanya
  }
  return `${a}/chat/completions`
}

interface JawabanLangkah {
  teks: string
  pikiran: string
  panggilan: PanggilanAlat[]
  /** Token dari baris `usage` gateway; 0 bila gateway tidak mengirimnya. */
  token: number
}

export class AdapterOpenaiCompat {
  private readonly pesan: PesanApi[]
  private readonly sse = new PemecahSSE()
  private readonly kendali = new AbortController()
  private selesai = false
  private dihentikan = false
  /** Mode izin yang berlaku sekarang; bisa diganti di tengah giliran lewat chip komposer (T-114). */
  private modeIzin: ModeIzinSesi
  readonly tamat: Promise<void>

  constructor(private readonly opsi: OpsiOpenai) {
    this.modeIzin = bacaModeIzinSesi(opsi.modeIzin)
    const riwayat = susunRiwayat(daftarEventTerakhir(opsi.nodeId, 300))
    this.pesan = [...riwayat, { role: 'user', content: opsi.pesan }]

    this.tamat = new Promise<void>((selesai) => {
      void this.jalankan().finally(selesai)
    })
  }

  get hidup(): boolean {
    return !this.selesai
  }

  /** Ganti mode izin proses yang sedang berjalan; alat berikutnya mengikuti mode ini. */
  aturModeIzin(mode: ModeIzinSesi): void {
    this.modeIzin = mode
  }

  /** Hentikan giliran: batalkan permintaan HTTP dan izin yang menggantung. */
  hentikan(): Promise<void> {
    if (this.selesai) return this.tamat
    if (!this.dihentikan) {
      this.dihentikan = true
      this.simpan('sistem', { subtype: 'dihentikan_user' })
      batalkanIzin(this.opsi.nodeId)
      this.kendali.abort()
    }
    return this.tamat
  }

  /** Satu giliran penuh: kirim pesan user, lalu ulang (API → alat → API) sampai tidak ada alat. */
  private async jalankan(): Promise<void> {
    this.simpan('pesan_user', { type: 'user', message: { role: 'user', content: this.opsi.pesan } })
    terapkanStatus(this.opsi.nodeId, { tipe: 'pesan_user' })
    try {
      for (let langkah = 0; langkah < BATAS_LANGKAH; langkah++) {
        if (this.dihentikan) return this.akhiri(null, null, null)
        const jawab = await this.panggilApi()
        catatPemakaian(this.opsi.nodeId, { sumber: 'openai_compat', biaya: 0, token: jawab.token })
        this.pesan.push({
          role: 'assistant',
          content: jawab.teks === '' ? null : jawab.teks,
          ...(jawab.panggilan.length > 0
            ? {
                tool_calls: jawab.panggilan.map((p) => ({
                  id: p.id,
                  type: 'function' as const,
                  function: { name: p.nama, arguments: JSON.stringify(p.masukan) }
                }))
              }
            : {})
        })
        if (jawab.pikiran !== '') {
          this.simpan('thinking', { type: 'thinking', thinking: jawab.pikiran })
        }
        if (jawab.teks !== '') {
          this.simpan('teks', {
            type: 'assistant',
            message: { role: 'assistant', content: [{ type: 'text', text: jawab.teks }] }
          })
        }
        if (jawab.panggilan.length === 0) {
          this.simpan('hasil', { type: 'result', subtype: 'success', is_error: false })
          return this.akhiri(null, null, null)
        }
        for (const panggilan of jawab.panggilan) {
          if (this.dihentikan) return this.akhiri(null, null, null)
          const hasil = await this.jalankanPanggilan(panggilan)
          this.pesan.push({ role: 'tool', tool_call_id: panggilan.id, content: hasil })
        }
      }
      const pesan = `Agent berhenti setelah ${BATAS_LANGKAH} langkah tanpa selesai.`
      this.simpan('error', { galat: 'terlalu_banyak_langkah', pesan })
      return this.akhiri(null, null, pesan)
    } catch (galat) {
      if (this.dihentikan) return this.akhiri(null, null, null)
      const pesan = galat instanceof Error ? galat.message : String(galat)
      this.simpan('error', { galat: 'panggilan_gagal', pesan })
      return this.akhiri(null, null, pesan)
    }
  }

  /** Satu alat: tampilkan kartu tool, jalankan bila mode izin mengizinkan, catat hasilnya. */
  private async jalankanPanggilan(panggilan: PanggilanAlat): Promise<string> {
    this.simpan('tool_use', {
      type: 'assistant',
      message: {
        role: 'assistant',
        content: [
          { type: 'tool_use', id: panggilan.id, name: panggilan.nama, input: panggilan.masukan }
        ]
      }
    })

    // Mode izin sesi memutuskan lebih dulu: tanya, langsung boleh, atau tolak (T-114).
    const keputusan = keputusanIzin(this.modeIzin, panggilan.nama)
    let hasilAlat: { keluaran: string; galat: boolean }
    if (keputusan === 'tolak') {
      hasilAlat = { keluaran: PESAN_TOLAK_RENCANA, galat: true }
    } else {
      let boleh = true
      if (keputusan === 'tanya') {
        const minta = this.opsi.mintaIzinFn ?? ((m) => mintaIzin(this.opsi.nodeId, m))
        boleh = await minta({
          alat: panggilan.nama,
          ringkas: ringkasPanggilan(panggilan.nama, panggilan.masukan),
          detail: detailPanggilan(panggilan.nama, panggilan.masukan)
        })
        if (this.dihentikan) boleh = false
      }
      hasilAlat = boleh
        ? await jalankanAlat(panggilan.nama, panggilan.masukan, this.opsi.folderKerja ?? null)
        : {
            keluaran:
              'User tidak mengizinkan alat ini dijalankan. Jangan ulangi tanpa alasan baru.',
            galat: true
          }
    }
    const { keluaran, galat } = hasilAlat

    this.simpan('tool_result', {
      type: 'user',
      message: {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: panggilan.id, content: keluaran, is_error: galat }
        ]
      }
    })
    return keluaran
  }

  /** Satu permintaan `POST /chat/completions` dengan `stream`, hasilnya teks + panggilan alat. */
  private async panggilApi(): Promise<JawabanLangkah> {
    if (!this.opsi.kunci) {
      throw new Error('Kunci API provider ini belum diisi. Buka ⚙️ Sumber AI untuk mengisinya.')
    }
    const fetchFn = this.opsi.fetchFn ?? fetch
    const kendali = new AbortController()
    const waktu = setTimeout(() => kendali.abort(), BATAS_WAKTU)
    this.kendali.signal.addEventListener('abort', () => kendali.abort(), { once: true })

    const minta = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.opsi.kunci}`
      },
      body: JSON.stringify({
        model: this.opsi.model,
        messages: this.pesan,
        tools: definisiAlat(),
        stream: true,
        stream_options: { include_usage: true },
        ...(this.opsi.effort ? { reasoning_effort: this.opsi.effort } : {})
      }),
      signal: kendali.signal
    }

    try {
      const jawab = await fetchFn(alamatChat(this.opsi.baseUrl), minta)
      if (!jawab.ok) {
        const isi = await jawab.text().catch(() => '')
        throw new Error(
          `Gateway menolak (${jawab.status})${isi === '' ? '' : `: ${isi.slice(0, 500)}`}`
        )
      }
      if (!jawab.body) throw new Error('Gateway tidak mengirim aliran jawaban.')
      return await this.bacaAliran(jawab.body as unknown as AsyncIterable<Uint8Array>)
    } finally {
      clearTimeout(waktu)
    }
  }

  /** Baca SSE sampai habis: deltanya disiarkan, teks & tool call dikumpulkan. */
  private async bacaAliran(aliran: AsyncIterable<Uint8Array>): Promise<JawabanLangkah> {
    const teks: string[] = []
    const pikiran: string[] = []
    const panggilan = new Map<number, { id: string; nama: string; argumen: string }>()
    const buka = new TextDecoder()
    let token = 0

    const makan = (data: string): void => {
      const d = uraiDataOpenai(data)
      if (!d) return
      if (d.teks !== null) {
        teks.push(d.teks)
        this.siarkanDelta({
          type: 'content_block_delta',
          delta: { type: 'text_delta', text: d.teks }
        })
      }
      if (d.pikiran !== null) pikiran.push(d.pikiran)
      if (d.token !== null) token = d.token.masuk + d.token.keluar
      if (d.tool !== null) {
        const lama = panggilan.get(d.tool.index) ?? { id: '', nama: '', argumen: '' }
        panggilan.set(d.tool.index, {
          id: d.tool.id ?? lama.id,
          nama: d.tool.nama ?? lama.nama,
          argumen: lama.argumen + d.tool.argumen
        })
      }
    }

    for await (const potongan of aliran) {
      if (this.dihentikan) break
      for (const data of this.sse.masuk(buka.decode(potongan, { stream: true }))) makan(data)
    }
    const sisa = this.sse.sisaAkhir()
    if (sisa !== '') makan(sisa)

    return {
      token,
      teks: teks.join(''),
      pikiran: pikiran.join(''),
      panggilan: [...panggilan.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([i, v]) => ({
          id: v.id === '' ? `panggilan_${i}` : v.id,
          nama: v.nama,
          masukan: uraiArgumen(v.argumen)
        }))
    }
  }

  /** Delta teks disiarkan supaya balon di panel chat tumbuh (tidak disimpan). */
  private siarkanDelta(event: Record<string, unknown>): void {
    const mentah = { type: 'stream_event', event }
    umumkanEvent({
      nodeId: this.opsi.nodeId,
      jenis: 'stream',
      isi: JSON.stringify(mentah),
      parentToolId: null,
      tersimpan: null
    })
    this.opsi.onEvent?.(kejadian('stream', mentah), null)
  }

  /** Simpan satu event Fungu ke database dan siarkan ke panel chat. */
  private simpan(jenis: string, mentah: Record<string, unknown>): EventChat {
    const isi = JSON.stringify(mentah)
    const tersimpan = tambahEvent({ node_id: this.opsi.nodeId, jenis, isi, parent_tool_id: null })
    umumkanEvent({ nodeId: this.opsi.nodeId, jenis, isi, parentToolId: null, tersimpan })
    this.opsi.onEvent?.(kejadian(jenis, mentah), tersimpan)
    return tersimpan
  }

  private akhiri(kode: number | null, sinyal: string | null, galat: string | null): void {
    if (this.selesai) return
    this.selesai = true
    terapkanStatus(this.opsi.nodeId, { tipe: 'keluar', kode, galat })
    this.opsi.onKeluar?.({ kode, sinyal, galat })
  }
}

/** Bungkus event openai jadi bentuk event bersama (`EventClaude`) supaya UI & status sama. */
function kejadian(jenis: string, mentah: Record<string, unknown>): EventClaude {
  return {
    jenis: jenis as EventClaude['jenis'],
    mentah,
    parentToolId: null,
    sessionId: null,
    model: null
  }
}

/** Argumen tool dari model kadang JSON, kadang kosong: yang gagal diurai jadi objek kosong. */
export function uraiArgumen(teks: string): Record<string, unknown> {
  if (teks.trim() === '') return {}
  try {
    const nilai: unknown = JSON.parse(teks)
    return typeof nilai === 'object' && nilai !== null && !Array.isArray(nilai)
      ? (nilai as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}
