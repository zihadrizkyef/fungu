/** Tipe data inti Fungu, dipakai main dan renderer. */
import type { LampiranMasuk } from './lampiran'

export type JenisNode = 'grup' | 'chat'

export type StatusChat = 'jalan' | 'butuh_kamu' | 'nunggu' | 'beres' | 'kendala'

export type JenisProvider =
  | 'cli_claude'
  /** Provider custom yang dijalankan lewat binary `claude` milik user (K-31, T-075). */
  | 'cli_claude_custom'
  | 'cli_opencode'
  | 'cli_commandcode'
  | 'openai_compat'

/** Satu kotak di kanvas. `jenis` grup boleh berisi, chat selalu ujung. */
export interface Node {
  id: number
  parent_id: number | null
  jenis: JenisNode
  nama: string
  ikon: string | null
  warna: string | null
  folder_kerja: string | null
  bintang: number
  dilipat: number
  urutan: number
  geser_x: number
  geser_y: number
  /** Ukuran kartu hasil diatur user (T-092); null = bawaan. */
  lebar: number | null
  tinggi: number | null
  dibuat: string
  diarsip: string | null
}

export interface NodeBaru {
  parent_id?: number | null
  jenis: JenisNode
  nama: string
  ikon?: string | null
  warna?: string | null
  folder_kerja?: string | null
  bintang?: number
  dilipat?: number
  urutan?: number
}

/** Kolom yang boleh diubah setelah node dibuat. */
export interface NodeUbah {
  nama?: string
  ikon?: string | null
  warna?: string | null
  folder_kerja?: string | null
  bintang?: number
  dilipat?: number
  urutan?: number
  geser_x?: number
  geser_y?: number
  lebar?: number | null
  tinggi?: number | null
  diarsip?: string | null
}

/** Sumber AI terakhir dipakai di satu grup; chat baru di bawahnya langsung memakainya (T-091). */
export interface SumberTerakhir {
  provider_id: number
  model: string | null
  effort: string | null
}

/** Data jalannya agent untuk satu node chat. */
export interface Sesi {
  node_id: number
  provider_id: number
  model: string | null
  /** Level effort pilihan user; null = bawaan model. */
  effort: string | null
  status: StatusChat
  mode_izin: string
  engine_session_id: string | null
  worktree: string | null
  ringkasan: string | null
  biaya_usd: number
  aktif_terakhir: string | null
}

export interface SesiBaru {
  node_id: number
  provider_id: number
  model?: string | null
  effort?: string | null
  status?: StatusChat
  mode_izin?: string
  engine_session_id?: string | null
  worktree?: string | null
  ringkasan?: string | null
}

export interface SesiUbah {
  provider_id?: number
  model?: string | null
  effort?: string | null
  status?: StatusChat
  mode_izin?: string
  engine_session_id?: string | null
  worktree?: string | null
  ringkasan?: string | null
  biaya_usd?: number
  aktif_terakhir?: string | null
}

/** Satu kejadian di sebuah chat. `isi` = JSON mentah dari provider. */
export interface EventChat {
  id: number
  node_id: number
  jenis: string
  isi: string
  parent_tool_id: string | null
  waktu: string
}

/** Satu model milik provider. Satu provider boleh punya banyak model (T-040). */
export interface ModelProvider {
  id: number
  provider_id: number
  nama: string
  /** Batas konteks dalam token; `null` = ikut provider/gateway. */
  konteks: number | null
  /** Batas keluaran dalam token. */
  keluaran: number | null
  /** Daftar level effort yang didukung model ini, mis. ['low','med','high'] atau ['on','off']. */
  effort: string[]
  /** JSON pengaturan tambahan (temperature, harga, dst.), disimpan apa adanya. */
  lain: string | null
  urutan: number
}

/** Model yang dikirim UI saat menyimpan provider. */
export interface ModelMasuk {
  nama: string
  konteks?: number | null
  keluaran?: number | null
  /** Level effort yang didukung model ini; kosong = model tanpa pilihan effort. */
  effort?: string[]
}

export interface Provider {
  id: number
  nama: string
  jenis: JenisProvider
  base_url: string | null
  model_default: string | null
  ref_kunci: string | null
  /** 0 = diputuskan: provider tidak dipakai chat baru (T-040). */
  aktif: number
}

/** Provider baru dari layar pengaturan. `kunci` tidak pernah ikut ke database. */
export interface ProviderBaru {
  nama: string
  jenis: JenisProvider
  base_url?: string | null
  model_default?: string | null
  /** Kunci API untuk gateway `openai_compat`; `null`/kosong = tidak ada kunci. */
  kunci?: string | null
  /** Daftar model; kosong = provider belum bisa dipakai. */
  model?: ModelMasuk[]
  /** 1 = tersambung (bawaan), 0 = diputuskan. */
  aktif?: number
}

/** Ubah provider. `kunci`/`model` yang tidak dikirim berarti "jangan sentuh". */
export interface ProviderUbah {
  nama?: string
  base_url?: string | null
  model_default?: string | null
  /** `null` = hapus kunci tersimpan; teks = simpan kunci baru. */
  kunci?: string | null
  /** Daftar model pengganti (urutannya mengikuti array). */
  model?: ModelMasuk[]
  /** 1 = tersambung, 0 = diputuskan. */
  aktif?: number
}

/** Provider seperti yang dilihat UI: kunci asli tidak pernah ikut, hanya ada/tidaknya. */
export interface ProviderTampil extends Provider {
  ada_kunci: boolean
  model: ModelProvider[]
}

/** Satu model Claude dari CLI (sumber yang sama dengan `/model`). */
export interface ModelClaude {
  /** Nilai untuk `--model`: alias (`opus`) atau nama penuh (`claude-opus-4-8`). */
  nilai: string
  /** Nama tampil dari CLI, mis. "Opus 5.5". */
  label: string
  deskripsi: string
  /** Level effort yang didukung model ini; kosong = tanpa pilihan effort. */
  effort: string[]
}

/** Satu entri menu `/` di komposer: perintah bawaan, skill, atau perintah plugin (T-106). */
export interface PerintahClaude {
  /** Tanpa garis miring depan, mis. `compact` atau `engineering:debug`. */
  nama: string
  deskripsi: string
  /** Petunjuk argumen dari CLI, mis. `[name]`; kosong bila tidak ada. */
  petunjuk: string
  grup: 'perintah' | 'skill' | 'plugin'
  /** `bawaan` untuk perintah CLI, selain itu nama plugin; kosong untuk skill biasa. */
  asal: string
}

/** Satu subagent yang dikenal Claude CLI di folder kerja chat, untuk grup Subagent di menu `@` (T-130). */
export interface SubagentClaude {
  nama: string
  deskripsi: string
  /** Nilai `model` dari CLI (`inherit`, `sonnet`, …); kosong bila CLI tidak menyebut. */
  model: string
}

/** Satu chat lain untuk menu `#`: rujukan judul + id, isi percakapannya tidak ikut (T-130). */
export interface ChatRujukan {
  id: number
  nama: string
  /** Jalur nama grup di atasnya, dipisah " › "; kosong bila chat ada di akar. */
  grup: string
  status: StatusChat
}

/** Hasil tombol "Tes" pada provider custom lewat Claude CLI (T-076, K-31). */
export interface HasilUjiProvider {
  /** `siap` = alat diteruskan, `alat_dibuang` = gateway membuang `tools`, `gagal` = CLI bermasalah. */
  status: 'siap' | 'alat_dibuang' | 'gagal'
  /** Satu-dua kalimat untuk ditampilkan apa adanya di layar pengaturan. */
  pesan: string
  /** Jawaban model (dipotong); membantu melihat apa yang sebenarnya dijawab gateway. */
  jawaban: string | null
}

/** Hasil urungkan giliran (B22): berkas yang dikembalikan dari checkpoint. */
export interface HasilUrungkan {
  jumlah: number
  /** Jalur relatif (pemisah `/`) yang benar-benar dipulihkan. */
  berkas: string[]
}

/** Tab panel "Semua chat di grup" (K-16). */
export type TabDaftarChat = 'aktif' | 'beres' | 'arsip'

export const TAB_DAFTAR_CHAT: readonly TabDaftarChat[] = ['aktif', 'beres', 'arsip']

/** Permintaan satu halaman daftar chat di bawah sebuah grup, sedalam apa pun. */
export interface PermintaanDaftarChat {
  grup_id: number
  tab: TabDaftarChat
  /** Teks pada nama chat; kosong = semua. */
  saring?: string
  /** Mulai dari 1. */
  halaman?: number
}

/** Satu baris di panel daftar. */
export interface BarisDaftarChat {
  node_id: number
  nama: string
  status: StatusChat
  ringkasan: string | null
  aktif_terakhir: string | null
  diarsip: string | null
  /** Nama grup antara grup yang dibuka dan chat ini, dipisah " › "; kosong kalau langsung di grup. */
  jalur: string
}

export interface HalamanDaftarChat {
  baris: BarisDaftarChat[]
  halaman: number
  /** Jumlah baris yang cocok untuk tab dan saringan ini (semua halaman). */
  total: number
  /** Jumlah chat per tab, tanpa saringan teks. */
  hitung: Record<TabDaftarChat, number>
}

/** Satu pesan yang dikirim user dari panel chat (T-068). */
export interface PermintaanKirim {
  node_id: number
  teks: string
  /** Sumber AI yang dipilih; kosong = pakai sesi yang ada, atau provider tersambung pertama. */
  provider_id?: number
  /** Model yang dipilih; kosong = `provider.model_default` atau model pertama provider. */
  model?: string | null
  /** Level effort yang dipilih; kosong = bawaan model. */
  effort?: string | null
  /** Lampiran pesan ini (gambar/berkas), isi base64 (T-103). */
  lampiran?: LampiranMasuk[]
}

/**
 * Catatan Fungu sendiri yang ditulis ke riwayat chat (T-131, A43). Bukan pesan dari agent dan
 * tidak pernah dikirim ke agent: hanya baris penanda di percakapan.
 */
export interface CatatanSesi {
  /** Jenis catatan; sekarang hanya pergantian model. */
  jenis: 'ganti_model'
  /** Label model lama (`null` = belum ada model tegas). */
  dari: string | null
  /** Label model baru. */
  ke: string
  /** Nilai `--model` lama/baru, disimpan sebagai rujukan. */
  nilai_dari: string | null
  nilai_ke: string
}

/** Permintaan riwayat satu chat untuk panel chat. */ export interface PermintaanEvent {
  node_id: number
  /** Hanya event dengan id lebih besar dari ini (untuk menyusul). */
  setelah?: number
  /** Hanya event dengan id lebih kecil dari ini: batch sebelumnya untuk muat bertahap (B09, T-133). */
  sebelum?: number
  /** Ambil N event terakhir (urut lama → baru) alih-alih dari awal (B09, T-133). */
  akhir?: boolean
  batas?: number
}

/** Permintaan pencarian cepat (Ctrl K, T-052). Teks kosong = chat yang belum beres. */
export interface PermintaanCari {
  teks: string
  /** Jumlah hasil paling banyak; bawaan 8. */
  batas?: number
}

/** Satu hasil pencarian: grup atau chat, termasuk yang diarsip. */
export interface HasilCari {
  node_id: number
  jenis: JenisNode
  nama: string
  /** Status sesi; null untuk grup dan chat tanpa sesi. */
  status: StatusChat | null
  diarsip: string | null
  /** Nama grup di atas node ini, dipisah " › "; kosong kalau di akar. */
  jalur: string
  /** Di mana teks ditemukan. */
  cocok: 'nama' | 'ringkasan' | 'isi' | 'baru'
  /** Potongan teks di sekitar kecocokan (ringkasan atau isi chat); null untuk kecocokan nama. */
  cuplikan: string | null
}

export interface JawabanCari {
  hasil: HasilCari[]
  /** Jumlah seluruh yang cocok (bisa lebih banyak dari `hasil`). */
  cocok: number
  /** Jumlah chat di seluruh pohon, termasuk arsip. */
  total_chat: number
}

/** Pemakaian satu chat (T-051). `biaya` 0 = provider tanpa harga, hanya token yang diketahui. */
export interface PemakaianNode {
  biaya: number
  token: number
  biayaHariIni: number
  /** Biaya giliran terakhir. */
  biayaTerakhir: number
}

/** Satu jendela kuota Claude, mis. 5 jam atau 7 hari. */
export interface JendelaKuota {
  /** 0–100. */
  persen: number
  /** Kapan jendela ini dihitung ulang (ISO); null bila tidak diketahui. */
  reset: string | null
}

/** Kuota langganan Claude dari event `rate_limit_event` terakhir. */
export interface KuotaClaude {
  /** `allowed`, `allowed_warning`, atau `rejected` (habis). */
  status: string
  limaJam: JendelaKuota | null
  tujuhHari: JendelaKuota | null
  /** Waktu event kuota ini diterima (ISO). */
  diperbarui: string
}

/** Semua angka pemakaian untuk kanvas, panel chat, dan chip kuota. */
export interface RingkasPemakaian {
  /** Kunci = id node chat. */
  perNode: Record<number, PemakaianNode>
  hariIni: { biayaClaude: number; tokenCustom: number }
  tujuhHari: { biayaClaude: number }
  kuota: KuotaClaude | null
}

/** Event yang disiarkan main ke panel chat selagi agent bekerja. */
export interface EventBaru {
  node_id: number
  jenis: string
  /** JSON mentah dari provider, apa adanya. */
  isi: string
  parent_tool_id: string | null
  /** Id baris `event`; `null` untuk delta teks yang tidak disimpan. */
  id: number | null
}

/** Cara berkas dibuka dari tautan jawaban agent (T-082). */
export type CaraBukaBerkas = 'editor' | 'explorer' | 'sistem'

/** Permintaan membuka berkas yang disebut di jawaban agent. */
export interface PermintaanBukaBerkas {
  /** Chat pemilik jawaban; folder kerjanya (atau warisan grup) jadi batas path. */
  node_id: number
  /** Path relatif terhadap folder kerja, atau absolut yang masih di dalamnya. */
  path: string
  /** Baris yang mau dibuka (`src/main/index.ts:12`); `null`/kosong = awal berkas. */
  baris?: number | null
  /** `editor` (bawaan) atau `explorer` (tampilkan di folder). */
  mode?: 'editor' | 'explorer'
  /** Perintah editor pilihan user, mis. `code -g`; kosong = bawaan. */
  editor?: string | null
}

/** Hasil membuka berkas: lewat editor, Explorer, atau aplikasi bawaan Windows. */
export interface HasilBukaBerkas {
  cara: CaraBukaBerkas
  /** Path lengkap yang benar-benar dibuka. */
  path: string
}

/** Permintaan mengizinkan satu gambar di luar folder kerja chat (T-087). */
export interface PermintaanIzinkanBerkas {
  node_id: number
  /** Path lengkap gambar, persis seperti di jawaban agent. */
  path: string
}

/** Izin tercatat; `path` = path nyata yang diizinkan. */
export interface HasilIzinkanBerkas {
  path: string
}

/** Permintaan menyimpan satu gambar jawaban agent ke disk (T-081). */
export interface PermintaanUnduhGambar {
  /** Chat pemilik jawaban; folder kerjanya jadi batas untuk gambar berupa berkas lokal. */
  node_id: number
  /** `src` mentah gambar: `data:image/…` atau path (boleh `file://`) di dalam folder kerja. */
  sumber: string
  /** Nama berkas usulan (tanpa folder); kosong = nama cadangan. */
  nama?: string | null
}

/**
 * Hasil menyimpan gambar. `batal` = user menutup dialog simpan, `gagal` membawa pesan
 * yang siap ditampilkan tanpa membongkar bungkus galat IPC.
 */
export type HasilUnduhGambar =
  { cara: 'batal' } | { cara: 'tersimpan'; path: string } | { cara: 'gagal'; pesan: string }

/** Isi satu lampiran terkirim, dibaca dari folder data Fungu untuk pratinjau (T-162). */
export interface HasilBacaLampiran {
  /** Isi berkas sebagai base64 (tanpa awalan `data:`), sama bentuk dengan lampiran komposer. */
  data: string
  /** Ukuran berkas dalam byte. */
  ukuran: number
}

/* ---------- Server MCP (T-140) ---------- */

/** Satu variabel lingkungan server MCP. Nilai rahasia tidak pernah ada di database (K-24). */
export interface EnvMcp {
  kunci: string
  /** Nilai biasa; `null` bila variabel ini disimpan sebagai rahasia. */
  nilai: string | null
  /** Penunjuk ke simpanan terenkripsi; terisi hanya untuk variabel rahasia. */
  ref?: string | null
}

/**
 * Server MCP yang dipasang lewat Fungu. Disuntik ke proses `claude` sebagai
 * `--mcp-config`, jadi chat langsung mendapat tool `mcp__<nama>__<tool>`.
 */
export interface McpServer {
  id: number
  /** Nama di `mcpServers`; huruf kecil, angka, `-`/`_`. Jadi awalan nama tool. */
  nama: string
  jenis: 'stdio' | 'http'
  /** stdio: perintah yang dijalankan (mis. `npx`). */
  perintah: string | null
  /** stdio: argumen perintah. */
  argumen: string[]
  /** http: alamat server MCP. */
  url: string | null
  env: EnvMcp[]
  /** `null` = berlaku untuk semua chat; selain itu hanya chat dengan folder kerja ini. */
  folder_kerja: string | null
  aktif: boolean
  /** Hasil "Tes koneksi" terakhir; `null` = belum pernah dites. */
  uji: HasilUjiMcp | null
  dibuat: string
  diubah: string | null
}

/** Server MCP seperti yang dilihat UI: tanpa nilai rahasia, hanya tanda ada/tidaknya. */
export interface McpServerTampil extends Omit<McpServer, 'env'> {
  env: EnvTampil[]
}

export interface EnvTampil {
  kunci: string
  /** Nilai biasa apa adanya; `null` bila rahasia tersimpan. */
  nilai: string | null
  rahasia: boolean
  /** Rahasia sudah ada di simpanan (kalau belum, server belum bisa jalan). */
  ada_nilai: boolean
}

/** Isian UI saat menyimpan server MCP. `id` null = server baru. */
export interface McpServerMasuk {
  id?: number | null
  nama: string
  jenis: 'stdio' | 'http'
  perintah?: string | null
  argumen?: string[]
  url?: string | null
  /** Variabel lingkungan; `nilai` null/'' + `rahasia` true = jangan ubah nilai tersimpan. */
  env?: { kunci: string; nilai?: string | null; rahasia?: boolean }[]
  folder_kerja?: string | null
  aktif?: boolean
}

/** Satu env/header server CLI seperti yang boleh dilihat renderer. */
export interface EnvCliMcp {
  kunci: string
  /** Nilai biasa apa adanya; `null` bila kuncinya dianggap rahasia. */
  nilai: string | null
  rahasia: boolean
}

/** Isian satu server CLI (T-168) — dipakai tombol “Impor” dan dialog impor. */
export interface IsianCliMcp {
  jenis: 'stdio' | 'http' | 'lain'
  perintah: string | null
  argumen: string[]
  url: string | null
  /** Env (stdio) atau header (http). Nilai rahasia **tidak pernah** ikut ke sini. */
  env: EnvCliMcp[]
}

/** Server MCP yang ditemukan di konfigurasi CLI milik user (tidak bisa diubah dari Fungu). */
export interface McpDariCli {
  nama: string
  /** Dari mana asalnya: `~/.claude.json` atau `.mcp.json` di folder kerja. */
  sumber: string
  jenis: 'stdio' | 'http' | 'lain'
  /** Perintah atau URL ringkas untuk ditampilkan. */
  ringkas: string
  /** Isian untuk disalin jadi server Fungu; rahasianya tanpa nilai. */
  isian: IsianCliMcp
}

/** Hasil tombol “Impor” server CLI → server Fungu (T-168). */
export interface HasilImporMcp {
  dibuat: McpServerTampil[]
  /** Server yang gagal diimpor, dengan alasan siap tampil. */
  gagal: { nama: string; pesan: string }[]
}

/** Jawaban layar MCP: milik Fungu + yang sudah ada di CLI. */
export interface DaftarMcp {
  server: McpServerTampil[]
  dari_cli: McpDariCli[]
}

/** Hasil tombol "Tes koneksi": benar-benar menyambung dan menanyakan daftar tool. */
export interface HasilUjiMcp {
  ok: boolean
  /** Lama sambungan sampai daftar tool diterima (milidetik). */
  lama_ms: number
  /** Versi protokol MCP yang dijawab server. */
  protokol: string | null
  /** Nama tool seperti yang akan dilihat agent (`mcp__<nama>__<tool>`). */
  alat: string[]
  /** Pesan galat yang siap ditampilkan; `null` bila ok. */
  pesan: string | null
}
