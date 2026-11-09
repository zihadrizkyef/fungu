/**
 * Logika murni menu pemicu di kotak tulis (T-106, T-130): `/` perintah/skill/plugin, `@` berkas dan
 * mention, `#` rujukan chat lain, `$` skill saja. Tidak menyentuh DOM, jadi gampang dites.
 */
import type { ChatRujukan, PerintahClaude, SubagentClaude, StatusChat } from '@shared/tipe'

export type JenisPemicu = '/' | '@' | '#' | '$'

export interface Pemicu {
  jenis: JenisPemicu
  /** Posisi karakter pemicu (`/`, `@`, `#`, atau `$`) di dalam teks. */
  awal: number
  /** Teks setelah pemicu sampai kursor, mis. `rev` untuk `/rev`. */
  kueri: string
}

/**
 * Cari pemicu pada kata tempat kursor berada. `@`, `#`, dan `$` boleh di awal teks atau setelah
 * spasi/baris baru; `/` hanya di awal pesan (seperti di Claude Code), jadi `src/a` atau `1/2` tidak
 * memicu. `#`/`$` yang langsung diikuti angka tidak memicu supaya tagar dan harga (`#1`, `$5`)
 * tetap bisa diketik.
 */
export function bacaPemicu(teks: string, kursor: number): Pemicu | null {
  const sebelum = teks.slice(0, kursor)
  const m = /(^|\s)([/@#$])([^\s]*)$/.exec(sebelum)
  if (m === null) return null
  const awal = kursor - m[3]!.length - 1
  const jenis = m[2] as JenisPemicu
  if (jenis === '/' && teks.slice(0, awal).trim() !== '') return null
  if ((jenis === '#' || jenis === '$') && /^\d/.test(m[3]!)) return null
  return { jenis, awal, kueri: m[3]! }
}

/** Ganti kata pemicu (termasuk karakternya) dengan `isi`, lalu beri satu spasi dan taruh kursor. */
export function sisipkanKata(
  teks: string,
  pemicu: Pemicu,
  kursor: number,
  isi: string
): { teks: string; kursor: number } {
  const sisip = `${isi} `
  return {
    teks: teks.slice(0, pemicu.awal) + sisip + teks.slice(kursor),
    kursor: pemicu.awal + sisip.length
  }
}

/** Ganti `/kueri` atau `@kueri` dengan pilihan, lalu beri satu spasi dan letakkan kursor sesudahnya. */
export function sisipkanPilihan(
  teks: string,
  pemicu: Pemicu,
  kursor: number,
  pilihan: string
): { teks: string; kursor: number } {
  return sisipkanKata(teks, pemicu, kursor, `${pemicu.jenis}${pilihan}`)
}

export const URUTAN_GRUP: readonly PerintahClaude['grup'][] = ['perintah', 'skill', 'plugin']

export const LABEL_GRUP: Record<PerintahClaude['grup'], string> = {
  perintah: 'Perintah',
  skill: 'Skill',
  plugin: 'Plugin'
}

/** Saring perintah menurut kueri (nama atau deskripsi) dan kelompokkan: Perintah, Skill, Plugin. */
export function saringPerintah(daftar: readonly PerintahClaude[], kueri: string): PerintahClaude[] {
  const q = kueri.trim().toLowerCase()
  const skor = (p: PerintahClaude): number => {
    if (q === '') return 0
    const nama = p.nama.toLowerCase()
    // Untuk perintah plugin, nama setelah titik dua juga dihitung awalan (`/debug` → `eng:debug`).
    const pendek = nama.slice(nama.indexOf(':') + 1)
    if (nama.startsWith(q) || pendek.startsWith(q)) return 0
    if (nama.includes(q)) return 1
    if (p.deskripsi.toLowerCase().includes(q)) return 2
    return -1
  }
  return daftar
    .map((p) => ({ p, s: skor(p) }))
    .filter((x) => x.s >= 0)
    .sort(
      (a, b) =>
        URUTAN_GRUP.indexOf(a.p.grup) - URUTAN_GRUP.indexOf(b.p.grup) ||
        a.s - b.s ||
        a.p.nama.localeCompare(b.p.nama)
    )
    .map((x) => x.p)
}

/**
 * Menu `$`: hanya skill. Claude CLI tidak punya penanda "ini skill" tersendiri — `initialize`
 * mengirim satu daftar `commands` berisi perintah bawaan, skill pengguna/proyek, dan perintah plugin
 * (`plugin:nama`). Penyaringan memakai aturan yang sudah dipakai menu `/` (K-57): tanpa `builtin`
 * dan tanpa titik dua = skill. Kalau CLI tidak membedakan, yang tampil hanya entri seperti itu —
 * daftar tidak diisi tebakan.
 */
export function saringSkill(daftar: readonly PerintahClaude[], kueri: string): PerintahClaude[] {
  return saringPerintah(
    daftar.filter((p) => p.grup === 'skill'),
    kueri
  )
}

/** Saring subagent menurut nama atau deskripsi. */
export function saringSubagent(daftar: readonly SubagentClaude[], kueri: string): SubagentClaude[] {
  const q = kueri.trim().toLowerCase()
  const skor = (a: SubagentClaude): number => {
    if (q === '') return 0
    const nama = a.nama.toLowerCase()
    if (nama.startsWith(q)) return 0
    if (nama.includes(q)) return 1
    if (a.deskripsi.toLowerCase().includes(q)) return 2
    return -1
  }
  return daftar
    .map((a) => ({ a, s: skor(a) }))
    .filter((x) => x.s >= 0)
    .sort((x, y) => x.s - y.s || x.a.nama.localeCompare(y.a.nama))
    .map((x) => x.a)
}

export const LABEL_STATUS: Record<StatusChat, string> = {
  jalan: 'Lagi jalan',
  butuh_kamu: 'Butuh kamu',
  nunggu: 'Nunggu',
  beres: 'Beres',
  kendala: 'Ada kendala'
}

/** Batas hasil menu `#` dan menu `@` (berkas + mention) supaya daftar tetap terbaca. */
export const BATAS_HASIL_CHAT = 20
export const BATAS_GRUP_MENTION = { berkas: 12, subagent: 8, plugin: 8 } as const
/** Deskripsi subagent dari CLI bisa satu paragraf; di menu cukup satu baris pendek. */
export const BATAS_KET_SUBAGENT = 120

/** Potong teks panjang di batas kata terdekat supaya tidak berhenti di tengah kata. */
export function cuplik(teks: string, maks: number): string {
  if (teks.length <= maks) return teks
  const potong = teks.slice(0, maks)
  const spasi = potong.lastIndexOf(' ')
  return `${(spasi > maks * 0.6 ? potong.slice(0, spasi) : potong).trimEnd()}…`
}

/**
 * Saring chat lain untuk menu `#`: cocok pada nama chat atau jalur grupnya, nama yang diawali kueri
 * lebih dulu. Chat yang sedang dibuka sudah dibuang main.
 */
export function saringChat(
  daftar: readonly ChatRujukan[],
  kueri: string,
  maks = BATAS_HASIL_CHAT
): ChatRujukan[] {
  const q = kueri.trim().toLowerCase()
  const skor = (c: ChatRujukan): number => {
    if (q === '') return 0
    const nama = c.nama.toLowerCase()
    if (nama.startsWith(q)) return 0
    if (nama.includes(q)) return 1
    if (c.grup.toLowerCase().includes(q)) return 2
    return -1
  }
  return daftar
    .map((c) => ({ c, s: skor(c) }))
    .filter((x) => x.s >= 0)
    .sort((x, y) => x.s - y.s || x.c.nama.localeCompare(y.c.nama))
    .slice(0, maks)
    .map((x) => x.c)
}

/**
 * Teks yang disisipkan saat chat lain dipilih (A27): judul + id saja, **isi percakapan tidak ikut**.
 * CLI tidak punya sintaks `#chat`, jadi ini teks biasa yang menyebut id-nya; agent bisa meminta
 * detail lewat user atau skrip debug chat kalau memang perlu.
 */
export function teksRujukanChat(chat: ChatRujukan): string {
  return `rujukan chat “${chat.nama}” (#${chat.id})`
}

/** Satu baris menu pemicu yang sudah siap digambar; `grup` = kepala daftar di atasnya. */
export interface EntriMenu {
  /** Nama kepala grup; `''` = tanpa kepala (meneruskan grup sebelumnya). */
  grup: string
  nama: string
  ket: string
  asal: string
  /** Teks lengkap yang disisipkan ke kotak tulis, sudah termasuk awalan yang dikenal CLI. */
  sisip: string
}

/** Entri menu `/`: nama perintah ditulis dengan garis miring, dikelompokkan per jenis. */
export function entriPerintah(
  daftar: readonly PerintahClaude[],
  kueri: string,
  kepalaGrup = true
): EntriMenu[] {
  return saringPerintah(daftar, kueri).map((p) => ({
    grup: kepalaGrup ? LABEL_GRUP[p.grup] : '',
    nama: p.nama,
    ket: p.deskripsi,
    asal: p.asal,
    // Skill dan perintah plugin dijalankan CLI sebagai `/nama`; bentuk itu juga yang disisipkan.
    sisip: `/${p.nama}`
  }))
}

/** Entri menu `$`: hanya skill, tanpa kepala grup (judul menunya sudah "Skill"). */
export function entriSkill(daftar: readonly PerintahClaude[], kueri: string): EntriMenu[] {
  return saringSkill(daftar, kueri).map((p) => ({
    grup: '',
    nama: p.nama,
    ket: p.deskripsi,
    asal: p.asal,
    sisip: `/${p.nama}`
  }))
}

/** Entri menu `#`: chat lain, dikelompokkan per grup asalnya. */
export function entriChat(daftar: readonly ChatRujukan[], kueri: string): EntriMenu[] {
  return saringChat(daftar, kueri).map((c) => ({
    grup: c.grup === '' ? 'Tanpa grup' : c.grup,
    nama: c.nama,
    ket: '',
    asal: LABEL_STATUS[c.status],
    sisip: teksRujukanChat(c)
  }))
}

export interface BahanMention {
  /** Berkas yang sudah disaring main (`pemicu:berkas`). */
  berkas: readonly string[]
  subagent: readonly SubagentClaude[]
  plugin: readonly PerintahClaude[]
  /** Chat ini lewat Claude CLI: subagent dan plugin hanya dikenal di sana. */
  claude: boolean
}

/**
 * Entri menu `@` bergrup: Berkas, Subagent, Plugin (A28). Grup yang tidak punya data tidak
 * ditampilkan, jadi tidak ada daftar kosong yang mengarang isi.
 */
export function susunMention(bahan: BahanMention, kueri: string): EntriMenu[] {
  const hasil: EntriMenu[] = []
  const q = kueri.trim().toLowerCase()

  // Berkas sudah disaring main (`pemicu:berkas`); saringan di sini hanya menjaga janji "semua baris
  // menu mengikuti kueri" saat dipanggil dengan daftar mentah (mis. di test).
  const berkas = q === '' ? bahan.berkas : bahan.berkas.filter((j) => j.toLowerCase().includes(q))
  // Tanpa ketikan, berkas dibatasi lebih pendek supaya grup Subagent dan Plugin tetap terlihat
  // (mockup A28); begitu user mengetik, berkas boleh mengisi lebih banyak baris.
  const adaGrupLain = bahan.claude && (bahan.subagent.length > 0 || bahan.plugin.length > 0)
  const batasBerkas = q === '' && adaGrupLain ? 4 : BATAS_GRUP_MENTION.berkas
  for (const jalur of berkas.slice(0, batasBerkas)) {
    const { nama, folder } = pecahJalur(jalur)
    hasil.push({
      grup: 'Berkas di folder kerja',
      nama,
      ket: folder,
      asal: '',
      // Berkas bernama spasi ditulis berkutip supaya tetap satu sebutan `@`.
      sisip: `@${/\s/.test(jalur) ? `"${jalur}"` : jalur}`
    })
  }

  if (bahan.claude) {
    // CLI tidak punya sintaks mention subagent; `@nama` adalah teks yang menyebut namanya, dan
    // model memakai Agent tool dengan nama itu.
    for (const a of saringSubagent(bahan.subagent, kueri).slice(0, BATAS_GRUP_MENTION.subagent)) {
      hasil.push({
        grup: 'Subagent',
        nama: a.nama,
        // Deskripsi subagent dari CLI bisa satu paragraf; menu cukup satu baris.
        ket: cuplik(a.deskripsi, BATAS_KET_SUBAGENT),
        asal: '',
        sisip: `@${a.nama}`
      })
    }
    // Perintah plugin benar-benar dijalankan CLI sebagai `/plugin:nama`, jadi bentuk itu yang masuk.
    for (const p of saringPerintah(bahan.plugin, kueri).slice(0, BATAS_GRUP_MENTION.plugin)) {
      hasil.push({
        grup: 'Plugin',
        nama: p.nama,
        ket: p.deskripsi,
        asal: p.asal,
        sisip: `/${p.nama}`
      })
    }
  }

  return hasil
}

/** Pisahkan jalur berkas jadi nama (ditebalkan) dan folder (redup). */
export function pecahJalur(jalur: string): { nama: string; folder: string } {
  const i = jalur.lastIndexOf('/')
  return { nama: jalur.slice(i + 1), folder: jalur.slice(0, i + 1) }
}

/** Pecah `teks` jadi bagian sebelum, yang cocok, dan sesudah kueri untuk disorot; tanpa cocok: satu bagian. */
export function sorotKueri(teks: string, kueri: string): [string, string, string] {
  const i = kueri === '' ? -1 : teks.toLowerCase().indexOf(kueri.toLowerCase())
  if (i < 0) return [teks, '', '']
  return [teks.slice(0, i), teks.slice(i, i + kueri.length), teks.slice(i + kueri.length)]
}
