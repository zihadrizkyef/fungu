/**
 * Subagent & tugas latar (T-139, C18–C20): logika murni tanpa React, DOM, atau IPC.
 *
 * - C18: event dari subagent (CLI mengirimnya dengan `parent_tool_use_id` terisi) dirangkai
 *   jadi langkah-langkah di dalam kartu tool `Task`-nya.
 * - C19/C20: daftar tugas (subagent + Bash latar) dibangun dari kartu tool di riwayat.
 *   CLI Claude tidak punya event khusus tugas latar maupun kanal hentikan per tugas,
 *   jadi panelnya cermin kartu — jujur pada apa yang ada, tanpa mengarang.
 */
import { idEventDariItem } from './kutipan'
import type { ItemChat } from './pesan'

/** Objek JSON apa adanya (didefinisikan lokal supaya file ini bebas impor melingkar). */
type Objek = Record<string, unknown>

const adalahObjek = (v: unknown): v is Objek =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Satu langkah kerja subagent di dalam kartu tool Task (C18). */
export interface LangkahSubagent {
  jenis: 'teks' | 'tool'
  teks: string
  /** Thinking subagent ditampilkan miring dan kusam. */
  mikir: boolean
  keadaan: 'jalan' | 'ok' | 'gagal'
}

/** Batas karakter teks satu langkah; sisanya dipotong supaya kartu tidak memanjang. */
const BATAS_LANGKAH = 240

function potong(s: string, batas: number): string {
  const bersih = s.trim()
  return bersih.length > batas ? `${bersih.slice(0, batas - 1)}…` : bersih
}

/** Blok `message.content` (Claude) sebagai daftar objek; string biasa jadi satu blok teks. */
export function blokPesan(mentah: Objek): Objek[] {
  const pesan = mentah.message
  if (!adalahObjek(pesan)) return []
  if (typeof pesan.content === 'string') {
    return pesan.content === '' ? [] : [{ type: 'text', text: pesan.content }]
  }
  if (!Array.isArray(pesan.content)) return []
  return pesan.content.filter(adalahObjek)
}

/** Teks dari nilai yang mungkin string atau array blok `{text}`. */
function teksDari(nilai: unknown): string {
  if (typeof nilai === 'string') return nilai
  if (Array.isArray(nilai)) {
    return nilai
      .map((b) => (adalahObjek(b) && typeof b.text === 'string' ? b.text : ''))
      .filter((t) => t !== '')
      .join('\n')
  }
  return ''
}

export interface HasilLangkah {
  langkah: LangkahSubagent[]
  /** Id tool_use milik subagent, urut sesuai posisi langkah tool-nya. */
  idTool: string[]
  /** Hasil tool subagent yang datang di event ini (id → keadaan akhir). */
  hasil: { id: string; keadaan: 'ok' | 'gagal' }[]
}

/**
 * Satu event subagent → langkah-langkahnya (C18). Teks jadi langkah teks, thinking jadi
 * langkah mikir, tool_use jadi langkah tool yang mula-mula "jalan", dan tool_result
 * menutup langkah tool yang cocok. `ringkasTool` = cara membuat ringkasan 1 baris tool.
 */
export function langkahDariBlok(
  blok: readonly Objek[],
  ringkasTool: (nama: string, masukan: Objek) => string
): HasilLangkah {
  const langkah: LangkahSubagent[] = []
  const idTool: string[] = []
  const hasil: { id: string; keadaan: 'ok' | 'gagal' }[] = []
  for (const b of blok) {
    const jenis = typeof b.type === 'string' ? b.type : ''
    if (jenis === 'text') {
      const teks = potong(teksDari(b.text), BATAS_LANGKAH)
      if (teks !== '') langkah.push({ jenis: 'teks', teks, mikir: false, keadaan: 'ok' })
    } else if (jenis === 'thinking' || jenis === 'redacted_thinking') {
      const teks = potong(teksDari(b.thinking ?? b.data), BATAS_LANGKAH)
      if (teks !== '') langkah.push({ jenis: 'teks', teks, mikir: true, keadaan: 'ok' })
    } else if (jenis === 'tool_use' && typeof b.id === 'string') {
      const nama = typeof b.name === 'string' ? b.name : ''
      const masukan = adalahObjek(b.input) ? b.input : {}
      idTool.push(b.id)
      langkah.push({
        jenis: 'tool',
        teks: nama === '' ? 'Pakai tool' : potong(ringkasTool(nama, masukan) || nama, 80),
        mikir: false,
        keadaan: 'jalan'
      })
    } else if (jenis === 'tool_result' && typeof b.tool_use_id === 'string') {
      hasil.push({ id: b.tool_use_id, keadaan: b.is_error === true ? 'gagal' : 'ok' })
    }
  }
  return { langkah, idTool, hasil }
}

/** Kumpulan langkah per subagent: kunci = id tool_use Task di giliran utama. */
export interface KumpulanLangkah {
  langkah: LangkahSubagent[]
  /** Id tool_use milik subagent → posisi langkahnya di `langkah`. */
  posisiTool: Map<string, number>
}

export function kumpulanBaru(): KumpulanLangkah {
  return { langkah: [], posisiTool: new Map() }
}

/**
 * Masukkan hasil satu event subagent ke kumpulan langkahnya (C18). Event datang berurutan,
 * jadi langkah baru ditempel di belakang dan hasil tool menutup langkah yang sudah ada.
 */
export function tambahLangkah(k: KumpulanLangkah, urai: HasilLangkah): void {
  for (const l of urai.langkah) k.langkah.push(l)
  urai.idTool.forEach((id, i) => {
    k.posisiTool.set(id, k.langkah.length - urai.langkah.length + i)
  })
  for (const h of urai.hasil) {
    const posisi = k.posisiTool.get(h.id)
    if (posisi === undefined) continue
    const lama = k.langkah[posisi]
    if (lama !== undefined) k.langkah[posisi] = { ...lama, keadaan: h.keadaan }
  }
}

// ===== Daftar tugas (C19/C20): cermin kartu tool di riwayat =====

export interface Tugas {
  /** Id item chat kartu sumbernya, unik di aliran. */
  id: string
  jenis: 'subagent' | 'latar'
  nama: string
  status: 'jalan' | 'selesai' | 'galat'
  /** Mulai & selesai (ms epoch) dari waktu event tersimpan; `null` bila tidak diketahui. */
  mulai: number | null
  akhir: number | null
  /** Ringkasan satu baris hasil; `null` = belum ada keluaran. */
  hasil: string | null
}

/** Potongan masukan tool Task: nama yang enak dibaca. */
function namaTugas(masukan: Objek): string | null {
  for (const kunci of ['description', 'deskripsi', 'prompt']) {
    const v = masukan[kunci]
    if (typeof v === 'string' && v.trim() !== '') return potong(v, 60)
  }
  return null
}

/** Ringkasan hasil satu baris dari keluaran tool (baris pertama yang berisi). */
export function ringkasHasilTugas(keluaran: string | null): string | null {
  if (keluaran === null) return null
  const baris = keluaran
    .split('\n')
    .map((b) => b.trim())
    .find((b) => b !== '')
  return baris === undefined ? null : potong(baris, 120)
}

/**
 * Daftar tugas dari riwayat item chat (C19/C20): kartu `Task`/`Agent` jadi subagent,
 * `Bash` dengan `run_in_background: true` jadi tugas latar. Kartu lain diabaikan.
 * `waktuPeta` = id event → ms, untuk durasi; event yang belum dimuat tidak ikut.
 */
export function tugasDariItems(
  items: readonly ItemChat[],
  waktuPeta: ReadonlyMap<number, number>
): Tugas[] {
  const hasil: Tugas[] = []
  for (const it of items) {
    if (it.jenis !== 'tool') continue
    const kasus = it.alat.toLowerCase()
    const latar = kasus === 'bash' || kasus === 'shell' || kasus === 'run'
    const subagent = kasus === 'task' || kasus === 'agent'
    if (!subagent && !latar) continue
    let masukan: Objek = {}
    try {
      const nilai: unknown = JSON.parse(it.masukan)
      if (adalahObjek(nilai)) masukan = nilai
    } catch {
      // Kartu yang masih menyusun parameternya: masukan dianggap kosong.
    }
    // Bash biasa (bukan latar) bukan tugas yang perlu dipantau.
    if (!subagent && masukan.run_in_background !== true) continue
    const idEvent = idEventDariItem(it.id)
    const mulai = idEvent === null ? null : (waktuPeta.get(idEvent) ?? null)
    hasil.push({
      id: it.id,
      jenis: subagent ? 'subagent' : 'latar',
      nama:
        namaTugas(masukan) ??
        (typeof masukan.command === 'string' && masukan.command.trim() !== ''
          ? potong(masukan.command, 60)
          : it.ringkas),
      status: it.keadaan === 'gagal' ? 'galat' : it.keadaan === 'ok' ? 'selesai' : 'jalan',
      mulai,
      akhir: it.keadaan === 'jalan' ? null : mulai,
      hasil: ringkasHasilTugas(it.keluaran)
    })
  }
  return hasil
}

/** Berapa tugas yang masih jalan. */
export function jumlahJalanTugas(tugas: readonly Tugas[]): number {
  return tugas.filter((t) => t.status === 'jalan').length
}

/** Durasi tugas dalam ms; yang masih jalan dihitung sampai `sekarang`. `null` = tak diketahui. */
export function durasiTugas(t: Tugas, sekarang: number): number | null {
  if (t.mulai === null) return null
  return (t.akhir ?? sekarang) - t.mulai
}

/** Label durasi pendek: "38 dtk", "1m 12s", "1j 03m"; `null` = belum diketahui. */
export function labelDurasiTugas(t: Tugas, sekarang: number): string | null {
  const ms = durasiTugas(t, sekarang)
  if (ms === null || ms < 0) return null
  const dtk = Math.floor(ms / 1000)
  if (dtk < 60) return `${dtk} dtk`
  const menit = Math.floor(dtk / 60)
  if (menit < 60) return `${menit}m ${String(dtk % 60).padStart(2, '0')}s`
  const jam = Math.floor(menit / 60)
  return `${jam}j ${String(menit % 60).padStart(2, '0')}m`
}

/** Teks chip kepala panel: "1/3" (jalan/total); kosong saat tidak ada tugas. */
export function teksChipTugas(tugas: readonly Tugas[]): string {
  return `${jumlahJalanTugas(tugas)}/${tugas.length}`
}
