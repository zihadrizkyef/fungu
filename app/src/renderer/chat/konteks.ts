/**
 * Jendela konteks & catatan ganti model (T-131, GAP-FITUR A43–A45).
 *
 * Murni: membaca pemakaian token dari event `hasil` yang sudah tersimpan, menghitung persennya,
 * dan menyusun teks catatan/rincian. Tidak menyentuh React, DOM, atau IPC.
 *
 * Sumber angkanya nyata, bukan tebakan:
 * - `usage.input_tokens + cache_creation_input_tokens + cache_read_input_tokens` pada `result`
 *   terakhir = isi jendela konteks giliran itu (prompt yang benar-benar dikirim ke model).
 * - `modelUsage[<model>].contextWindow` = ukuran jendela model yang sama, dilaporkan CLI.
 * Kalau salah satunya tidak ada (provider lain, CLI lama), indikator menampilkan sebisanya dan
 * pengaman ganti model tidak dipaksa.
 */

/** Ambang mulai bertanya sebelum ganti model (A44). */
export const AMBANG_PERINGATAN = 80

/** Di atas persen ini "Tetap ganti" diblokir; hanya Batal atau jalankan `/compact` (A44). */
export const AMBANG_BLOKIR = 95

/** Angka mentah satu jendela konteks. `total` null = ukuran jendela tidak diketahui. */
export interface JendelaKonteks {
  terpakai: number
  total: number | null
  /** Nama model dari CLI (`claude-sonnet-5-5`), bukan label tampilan. */
  model: string | null
}

/** Angka yang siap ditampilkan; `persen` null = ukuran jendela belum diketahui. */
export interface AngkaKonteks {
  terpakai: number
  total: number | null
  sisa: number | null
  persen: number | null
  model: string | null
}

/** Sebaris rincian di popover chip konteks. */
export interface BarisRincian {
  label: string
  nilai: string
}

type Objek = Record<string, unknown>

const adalahObjek = (v: unknown): v is Objek =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Angka positif yang masuk akal; selain itu 0. */
const angka = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)

const duaAngka = (n: number): string => String(n).padStart(2, '0')

/**
 * Ambil jendela konteks dari isi satu event `hasil` (JSON mentah `result` Claude).
 * Null bila bukan `result`, tidak ada angka pemakaian, atau bentuknya tidak dikenal
 * (provider lain) — pemanggil menampilkan sebisanya, bukan menebak.
 */
export function konteksDariHasil(isi: string): JendelaKonteks | null {
  let mentah: unknown
  try {
    mentah = JSON.parse(isi)
  } catch {
    return null
  }
  if (!adalahObjek(mentah) || mentah.type !== 'result') return null
  if (!adalahObjek(mentah.usage)) return null
  const u = mentah.usage
  const terpakai =
    angka(u.input_tokens) + angka(u.cache_creation_input_tokens) + angka(u.cache_read_input_tokens)
  if (terpakai <= 0) return null

  // Model utama = entri `modelUsage` dengan token prompt terbanyak (subagent punya entri sendiri).
  let total: number | null = null
  let model: string | null = null
  let terbanyak = -1
  if (adalahObjek(mentah.modelUsage)) {
    for (const [nama, nilai] of Object.entries(mentah.modelUsage)) {
      if (!adalahObjek(nilai)) continue
      const pakai =
        angka(nilai.inputTokens) +
        angka(nilai.cacheReadInputTokens) +
        angka(nilai.cacheCreationInputTokens)
      if (pakai <= terbanyak) continue
      terbanyak = pakai
      model = nama
      const jendela = angka(nilai.contextWindow)
      total = jendela > 0 ? Math.round(jendela) : null
    }
  }
  return { terpakai: Math.round(terpakai), total, model }
}

/** Bentuk minimal satu event riwayat yang dibutuhkan pembacaan konteks. */
export interface EventKonteks {
  jenis: string
  isi: string
  parent_tool_id?: string | null
}

/**
 * Token setelah `/compact` dari event `compact_boundary` (dilaporkan CLI: `post_tokens`).
 * Null bila event ini bukan batas ringkasan.
 */
export function tokenPascaCompact(isi: string): number | null {
  let mentah: unknown
  try {
    mentah = JSON.parse(isi)
  } catch {
    return null
  }
  if (!adalahObjek(mentah) || mentah.subtype !== 'compact_boundary') return null
  if (!adalahObjek(mentah.compact_metadata)) return null
  const pasca = angka(mentah.compact_metadata.post_tokens)
  return pasca > 0 ? Math.round(pasca) : null
}

/** Angka token bentuk pendek untuk penanda ringkasan: 97432 → "97rb", 950 → "950". */
export function tokenPendek(n: number): string {
  if (n < 1000) return String(n)
  const ribu = Math.round(n / 1000)
  return `${ribu}rb`
}

/**
 * Penanda konteks diringkas (B25): angka sebelum → sesudah `/compact` dari event
 * `compact_boundary`. `pre_tokens` bisa tidak ada di CLI lama; keduanya boleh null,
 * penandanya tetap tampil cuma tanpa angka.
 */
export function ringkasCompact(isi: string): { pre: number | null; post: number | null } | null {
  let mentah: unknown
  try {
    mentah = JSON.parse(isi)
  } catch {
    return null
  }
  if (!adalahObjek(mentah) || mentah.subtype !== 'compact_boundary') return null
  // CLI lama bisa tanpa metadata: angkanya tidak diketahui, penandanya tetap tampil.
  if (!adalahObjek(mentah.compact_metadata)) return { pre: null, post: null }
  const m = mentah.compact_metadata
  const pre = angka(m.pre_tokens)
  const post = angka(m.post_tokens)
  return { pre: pre > 0 ? Math.round(pre) : null, post: post > 0 ? Math.round(post) : null }
}

/** Teks penanda kecil di titik `/compact`: dengan angka bila diketahui, tanpa bila tidak. */
export function teksPenandaRingkas(pre: number | null, post: number | null): string {
  if (pre !== null && post !== null) {
    return `✂ Konteks diringkas · ${tokenPendek(pre)} → ${tokenPendek(post)}`
  }
  return '✂ Konteks diringkas'
}

/**
 * Jendela konteks dari riwayat terakhir ke belakang (A45). Dipakai karena `result` terakhir
 * belum tentu membawa angka: giliran `/compact` selesai tanpa `usage`, dan angka sesudah
 * ringkasan justru dilaporkan `compact_boundary` — jadi keduanya digabung, bukan ditebak.
 * Hasil subagent (`parent_tool_id`) dilewati: itu bukan isi jendela percakapan utama.
 */
export function konteksDariRiwayat(daftar: readonly EventKonteks[]): JendelaKonteks | null {
  let batas: number | null = null
  for (let i = daftar.length - 1; i >= 0; i--) {
    const e = daftar[i]
    if (e.parent_tool_id !== undefined && e.parent_tool_id !== null && e.parent_tool_id !== '') {
      continue
    }
    if (e.jenis === 'sistem' && batas === null) {
      const pasca = tokenPascaCompact(e.isi)
      if (pasca !== null) batas = pasca
      continue
    }
    if (e.jenis !== 'hasil') continue
    const jendela = konteksDariHasil(e.isi)
    if (jendela === null) continue
    // Ringkasan yang lebih baru dari hasil ini menentukan isi jendela sekarang.
    return batas === null ? jendela : { ...jendela, terpakai: batas }
  }
  return null
}

/** Hitung persen dan sisa ruang. Persen dibulatkan dan dijepit 0–100. */
export function hitungKonteks(j: JendelaKonteks): AngkaKonteks {
  if (j.total === null || j.total <= 0) {
    return { terpakai: j.terpakai, total: null, sisa: null, persen: null, model: j.model }
  }
  const persen = Math.max(0, Math.min(100, Math.round((j.terpakai / j.total) * 100)))
  return {
    terpakai: j.terpakai,
    total: j.total,
    sisa: Math.max(0, j.total - j.terpakai),
    persen,
    model: j.model
  }
}

/** Perlu dialog pengaman saat ganti model? Hanya bila persennya benar-benar diketahui. */
export function perluPengaman(persen: number | null): boolean {
  return persen !== null && persen >= AMBANG_PERINGATAN
}

/** "Tetap ganti" masih boleh? Di atas `AMBANG_BLOKIR` user cuma diberi Batal / `/compact`. */
export function bolehTetapGanti(persen: number | null): boolean {
  return persen === null || persen <= AMBANG_BLOKIR
}

/** Tingkat tampilan chip konteks: aman, peringatan (≥80%), penuh (>95%). */
export function tingkatKonteks(persen: number | null): 'aman' | 'peringatan' | 'penuh' {
  if (persen === null) return 'aman'
  if (persen > AMBANG_BLOKIR) return 'penuh'
  if (persen >= AMBANG_PERINGATAN) return 'peringatan'
  return 'aman'
}

/** Teks di chip: persen bila diketahui, kalau tidak jumlah token yang terpakai. */
export function teksChipKonteks(a: AngkaKonteks): string {
  return a.persen === null ? `${tokenLengkap(a.terpakai)} token` : `${a.persen}%`
}

/** Judul (tooltip) chip konteks. */
export function judulChipKonteks(a: AngkaKonteks): string {
  return a.persen === null
    ? 'Konteks terpakai. Ukuran jendela model ini belum diketahui'
    : `Jendela konteks ${a.persen}%`
}

/** Angka token dengan titik ribuan, mis. `84.210`. */
export function tokenLengkap(n: number): string {
  return Math.round(n).toLocaleString('id-ID')
}

/** Jam lokal `HH.MM` untuk baris catatan di percakapan. */
export function jamCatatan(ms: number | null): string | null {
  if (ms === null || !Number.isFinite(ms)) return null
  const saat = new Date(ms)
  return `${duaAngka(saat.getHours())}.${duaAngka(saat.getMinutes())}`
}

/** Rincian token untuk popover chip konteks (A45). */
export function rincianKonteks(a: AngkaKonteks): BarisRincian[] {
  const baris: BarisRincian[] = [{ label: 'Terpakai', nilai: `${tokenLengkap(a.terpakai)} token` }]
  baris.push({
    label: 'Total jendela',
    nilai: a.total === null ? 'Belum diketahui' : `${tokenLengkap(a.total)} token`
  })
  baris.push({
    label: 'Sisa',
    nilai: a.sisa === null ? 'Belum diketahui' : `± ${tokenLengkap(a.sisa)} token`
  })
  baris.push({ label: 'Persen', nilai: a.persen === null ? 'Belum diketahui' : `${a.persen}%` })
  return baris
}

/** Teks satu baris di tengah percakapan saat model diganti (A43). */
export function teksCatatanModel(dari: string | null, ke: string): string {
  const tujuan = ke.trim() === '' ? 'model lain' : ke.trim()
  const asal = dari === null ? '' : dari.trim()
  return asal === '' ? `Model diganti ke ${tujuan}` : `Model diganti dari ${asal} ke ${tujuan}`
}

/** Isi event `sistem` untuk catatan pergantian model. */
export interface CatatanGantiModel {
  /** Label tampilan lama; null = belum ada model tegas sebelumnya. */
  dari: string | null
  /** Label tampilan baru. */
  ke: string
  /** Nilai `--model` lama/baru, disimpan sebagai rujukan (tidak ditampilkan). */
  nilaiDari: string | null
  nilaiKe: string
}

/** Baris catatan yang siap digambar. */
export interface CatatanSistem {
  teks: string
  waktu: number | null
}

/**
 * Baca event berjenis `sistem` yang ditulis Fungu sendiri (bukan dari agent): catatan ganti
 * model dan catatan urungkan giliran (B22). Selain itu menghasilkan null: jangan digambar
 * sebagai percakapan.
 */
export function catatanDariSistem(
  mentah: Objek,
  waktu: number | null = null
): CatatanSistem | null {
  // Catatan urungkan giliran (B22): tulisan Fungu sendiri, bukan ucapan agent.
  if (mentah.subtype === 'urungkan_giliran') {
    const jumlah = typeof mentah.jumlah === 'number' && mentah.jumlah > 0 ? mentah.jumlah : 0
    return {
      teks: `↩ Perubahan giliran terakhir diurungkan — ${jumlah} berkas dikembalikan dari checkpoint.`,
      waktu
    }
  }
  if (mentah.subtype !== 'ganti_model') return null
  const label = (v: unknown): string => (typeof v === 'string' ? v : '')
  const dari = label(mentah.dari) === '' ? null : label(mentah.dari)
  const ke = label(mentah.ke) === '' ? label(mentah.nilai_ke) : label(mentah.ke)
  if (ke === '') return null
  return { teks: teksCatatanModel(dari, ke), waktu }
}
