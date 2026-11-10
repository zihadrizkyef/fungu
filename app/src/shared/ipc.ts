import type { AturanIzinTampil } from './izin-aturan'
import type {
  CatatanSesi,
  ChatRujukan,
  DaftarMcp,
  HasilImporMcp,
  HasilUjiMcp,
  McpServerMasuk,
  McpServerTampil,
  EventBaru,
  EventChat,
  HalamanDaftarChat,
  HasilBacaLampiran,
  HasilBukaBerkas,
  HasilIzinkanBerkas,
  HasilUnduhGambar,
  HasilUjiProvider,
  HasilUrungkan,
  JawabanCari,
  ModelClaude,
  PerintahClaude,
  Node,
  NodeBaru,
  NodeUbah,
  PermintaanBukaBerkas,
  PermintaanCari,
  PermintaanDaftarChat,
  PermintaanEvent,
  PermintaanKirim,
  PermintaanIzinkanBerkas,
  PermintaanUnduhGambar,
  ProviderBaru,
  ProviderTampil,
  ProviderUbah,
  RingkasPemakaian,
  Sesi,
  SesiUbah,
  StatusChat,
  SubagentClaude,
  SumberTerakhir
} from './tipe'
import type { HasilLoginClaude } from './login-claude'

/** Nama kanal IPC. Satu tempat, dipakai main dan preload. */
export const KANAL = {
  nodePohon: 'node:pohon',
  nodeAmbil: 'node:ambil',
  nodeBuat: 'node:buat',
  nodeUbah: 'node:ubah',
  /** renderer → main: node grup kosong dijadikan chat (sekali jalan, T-073). */
  nodeJadikanChat: 'node:jadikan-chat',
  nodeSumberTerakhir: 'node:sumber-terakhir',
  /** renderer → main: mode izin yang diwarisi chat ini dari grup di atasnya (T-104). */
  nodeModeIzin: 'node:mode-izin',
  /** renderer → main: simpan mode izin sebagai bawaan grup induk (T-104). */
  nodeModeIzinSimpan: 'node:mode-izin-simpan',
  nodePindah: 'node:pindah',
  nodeArsip: 'node:arsip',
  nodePulihkan: 'node:pulihkan',
  nodeHapus: 'node:hapus',
  nodeStatusGrup: 'node:status-grup',
  nodeDaftarChat: 'node:daftar-chat',
  /** renderer → main: pencarian cepat Ctrl K (T-052). */
  nodeCari: 'node:cari',
  sesiAmbil: 'sesi:ambil',
  sesiDaftar: 'sesi:daftar',
  sesiStatus: 'sesi:status',
  sesiUbah: 'sesi:ubah',
  /** renderer → main: kirim pesan user ke chat (membuat sesi bila belum ada). */
  sesiKirim: 'sesi:kirim',
  /** renderer → main: hentikan agent chat ini. */
  sesiHentikan: 'sesi:hentikan',
  /** renderer → main: urungkan perubahan berkas giliran terakhir dari checkpoint (B22). */
  sesiUrungkan: 'sesi:urungkan',
  /** renderer → main: catatan Fungu sendiri di riwayat, mis. pergantian model (T-131). */
  sesiCatat: 'sesi:catat',
  /** renderer → main: jawab permintaan izin (T-033). */
  izinJawab: 'izin:jawab',
  /** renderer → main: setel "Selalu izinkan (chat ini)" (T-137, C10). */
  izinSelalu: 'izin:selalu',
  /** renderer → main: daftar aturan izin satu folder kerja (T-137, C03). */
  izinAturanDaftar: 'izin:aturan-daftar',
  /** renderer → main: tambah aturan izin satu folder kerja. */
  izinAturanTambah: 'izin:aturan-tambah',
  /** renderer → main: hapus satu aturan izin. */
  izinAturanHapus: 'izin:aturan-hapus',
  /** renderer → main: buka dialog pilih folder kerja (T-041). */
  folderPilih: 'folder:pilih',
  /** renderer → main: cek folder mana yang masih ada di disk (T-069). */
  folderAda: 'folder:ada',
  /** renderer → main: buka berkas dari jawaban agent di editor atau Explorer (T-082). */
  berkasBuka: 'berkas:buka',
  /** renderer → main: simpan gambar jawaban agent lewat dialog simpan (T-081). */
  berkasUnduhGambar: 'berkas:unduh-gambar',
  /** renderer → main: izinkan satu gambar di luar folder kerja untuk chat ini (T-087). */
  berkasIzinkan: 'berkas:izinkan',
  eventDaftar: 'event:daftar',
  /** main → renderer: satu event baru untuk panel chat. */
  eventBaru: 'event:baru',
  /** main → renderer: satu node berubah di main (mis. judul chat otomatis, T-094). */
  nodeBerubah: 'node:berubah',
  /** main → renderer: buka chat ini (klik notifikasi, T-065). */
  chatBuka: 'chat:buka',
  /** renderer → main: chat yang sedang terbuka (`null` = tidak ada). */
  chatDibuka: 'chat:dibuka',
  providerDaftar: 'provider:daftar',
  providerBuat: 'provider:buat',
  providerUbah: 'provider:ubah',
  providerHapus: 'provider:hapus',
  /** renderer → main: uji provider custom lewat Claude CLI dengan satu permintaan berisi alat (T-076). */
  providerTes: 'provider:tes',
  /** renderer → main: daftar model Claude dari CLI (cache; null = CLI tidak menjawab). */
  providerModelClaude: 'provider:model-claude',
  /** renderer → main: perintah, skill, dan plugin Claude untuk menu `/` (T-106). */
  pemicuPerintah: 'pemicu:perintah',
  /** renderer → main: cari berkas di folder kerja chat untuk menu `@` (T-106). */
  pemicuBerkas: 'pemicu:berkas',
  /** renderer → main: chat lain yang bisa dirujuk dari menu `#` (T-130). */
  pemicuChat: 'pemicu:chat',
  /** renderer → main: subagent yang dikenal Claude CLI di folder kerja chat, untuk menu `@` (T-130). */
  pemicuSubagent: 'pemicu:subagent',
  /** renderer → main: jalankan `claude auth login` resmi; selesai saat login tuntas/gagal/batal (T-108). */
  loginClaudeMulai: 'login-claude:mulai',
  /** renderer → main: batalkan login yang sedang menunggu. */
  loginClaudeBatal: 'login-claude:batal',
  /** renderer → main: salin tautan sign-in ke clipboard (true = ada tautannya). */
  loginClaudeSalinTautan: 'login-claude:salin-tautan',
  /** renderer → main: baca isi lampiran terkirim dari folder data Fungu (T-162). */
  lampiranBaca: 'lampiran:baca',
  /** renderer → main: ringkasan biaya, token, dan kuota (T-051). */
  pemakaianRingkas: 'pemakaian:ringkas',
  /** renderer → main: server MCP milik Fungu + yang sudah terpasang di CLI (T-140). */
  mcpDaftar: 'mcp:daftar',
  /** renderer → main: simpan server MCP (nilai rahasia langsung ke simpanan terenkripsi). */
  mcpSimpan: 'mcp:simpan',
  mcpHapus: 'mcp:hapus',
  /** renderer → main: tes koneksi sungguhan (`initialize` + `tools/list`). */
  mcpUji: 'mcp:uji',
  /** renderer → main: salin server dari konfigurasi CLI jadi server Fungu (T-168). */
  mcpImpor: 'mcp:impor'
} as const

/** Jembatan `window.fungu` yang dipasang preload. */
export interface ApiFungu {
  namaApp: string
  platform: string
  versiElectron: string
  node: {
    pohon(opsi?: { termasukArsip?: boolean }): Promise<Node[]>
    ambil(id: number): Promise<Node | null>
    buat(data: NodeBaru): Promise<Node>
    ubah(id: number, ubah: NodeUbah): Promise<Node>
    jadikanChat(id: number): Promise<Node>
    /** Sumber AI terakhir dipakai di grup induk chat ini (atau leluhur terdekat); null = belum ada. */
    sumberTerakhir(id: number): Promise<SumberTerakhir | null>
    /** Mode izin yang diwarisi dari grup di atasnya; null = belum pernah ada yang memilih (T-104). */
    modeIzin(id: number): Promise<string | null>
    /** Simpan mode izin sebagai bawaan grup induk chat ini (T-104). */
    simpanModeIzin(id: number, mode: string): Promise<null>
    pindah(id: number, parentId: number | null): Promise<Node>
    arsip(id: number, diarsip?: boolean): Promise<Node>
    pulihkan(id: number): Promise<Node>
    hapus(id: number): Promise<void>
    statusGrup(id: number): Promise<Partial<Record<StatusChat, number>>>
    daftarChat(minta: PermintaanDaftarChat): Promise<HalamanDaftarChat>
    cari(minta: PermintaanCari): Promise<JawabanCari>
    /** Berlangganan node yang diubah main sendiri (judul chat otomatis, T-094). */
    dengarkanBerubah(fn: (node: Node) => void): () => void
  }
  sesi: {
    ambil(nodeId: number): Promise<Sesi | null>
    daftar(): Promise<Sesi[]>
    ubah(nodeId: number, ubah: SesiUbah): Promise<Sesi>
    /** Kirim pesan user. `provider_id`/`model` dipakai bila chat belum punya sesi atau user ganti sumber. */
    kirim(minta: PermintaanKirim): Promise<void>
    hentikan(nodeId: number): Promise<boolean>
    /**
     * Urungkan perubahan berkas giliran terakhir dari checkpoint (B22). Melempar galat
     * ramah bila agent masih jalan atau tidak ada checkpoint untuk chat ini.
     */
    urungkan(nodeId: number): Promise<HasilUrungkan>
    /**
     * Tulis satu catatan Fungu sendiri ke riwayat chat, mis. "model diganti" (T-131, A43).
     * Null bila chat belum punya sesi (belum ada percakapan yang perlu dicatat).
     */
    catat(nodeId: number, catatan: CatatanSesi): Promise<EventChat | null>
  }
  izin: {
    /**
     * Selalu izinkan semua izin chat ini selama sesi prosesnya hidup (T-137, C10).
     * Hilang sendiri saat agent dihentikan atau prosesnya keluar.
     */
    selalu(nodeId: number, aktif: boolean): Promise<void>
    /** Aturan izin satu folder kerja (T-137, C03). */
    aturan(folder: string): Promise<AturanIzinTampil[]>
    /** Tambah aturan izin; kembalikan baris yang tersimpan (pola sama = abaikan). */
    aturanTambah(folder: string, alat: string, pola: string): Promise<AturanIzinTampil>
    /** Hapus satu aturan; `false` bila sudah tidak ada. */
    aturanHapus(id: number): Promise<boolean>
    /** Jawab permintaan izin: `true` = boleh, `false` = jangan dulu. `false` bila sudah tidak menunggu. `terus` = "jangan tanya lagi" (T-102). */
    jawab(
      id: string,
      boleh: boolean,
      terus?: boolean,
      /** Jawaban kartu pertanyaan (`AskUserQuestion`): teks pertanyaan → pilihan yang diambil. */
      jawaban?: Record<string, string>
    ): Promise<boolean>
  }
  folder: {
    /** Buka dialog Windows; `null` bila user membatalkan. */
    pilih(): Promise<string | null>
    /** Dari daftar path, kembalikan yang masih berupa folder di disk. */
    ada(paths: string[]): Promise<string[]>
  }
  berkas: {
    /**
     * Buka berkas yang disebut di jawaban agent (T-082). Main menolak path di luar folder
     * kerja chat, path yang tidak ada, dan chat yang belum punya folder kerja.
     */
    buka(minta: PermintaanBukaBerkas): Promise<HasilBukaBerkas>
    /**
     * Simpan gambar jawaban agent ke disk (T-081). Main memeriksa sumbernya
     * (`data:image/…` atau berkas gambar di dalam folder kerja), batas 32 MB, lalu
     * membuka dialog simpan. Tidak ada gambar yang diunduh dari internet.
     */
    unduhGambar(minta: PermintaanUnduhGambar): Promise<HasilUnduhGambar>
    /**
     * Izinkan satu berkas gambar di luar folder kerja (kartu "Izinkan", T-087). Hanya path
     * absolut yang ada dan berekstensi gambar; izin hidup di memori main selama Fungu terbuka.
     */
    izinkan(minta: PermintaanIzinkanBerkas): Promise<HasilIzinkanBerkas>
  }
  lampiran: {
    /**
     * Baca isi lampiran yang sudah terkirim (T-162). Main hanya melayani berkas di dalam
     * folder `lampiran` milik data Fungu; path lain ditolak.
     */
    baca(jalur: string): Promise<HasilBacaLampiran>
  }
  event: {
    daftar(minta: PermintaanEvent): Promise<EventChat[]>
    /** Berlangganan event baru. Mengembalikan fungsi untuk berhenti berlangganan. */
    dengarkan(fn: (e: EventBaru) => void): () => void
  }
  chat: {
    /** Berlangganan permintaan "buka chat ini" dari klik notifikasi (T-065). */
    dengarkanBuka(fn: (nodeId: number) => void): () => void
    /** Laporkan chat yang sedang terbuka supaya notifikasi untuk chat itu tidak muncul. */
    laporkanTerbuka(nodeId: number | null): void
  }
  pemakaian: {
    ringkas(): Promise<RingkasPemakaian>
  }
  mcp: {
    /** Server yang diatur di Fungu + yang ditemukan di konfigurasi CLI (read-only). */
    daftar(): Promise<DaftarMcp>
    simpan(masuk: McpServerMasuk): Promise<McpServerTampil>
    hapus(id: number): Promise<void>
    /** Tes koneksi sungguhan; hasilnya ikut disimpan sebagai status server. */
    uji(id: number): Promise<HasilUjiMcp>
    /** Salin server CLI (dari grup “Dari CLI”) jadi server Fungu, nama dibuat unik (T-168). */
    impor(nama: string[]): Promise<HasilImporMcp>
  }
  pemicu: {
    /** Perintah, skill, dan plugin yang dikenal Claude CLI di folder kerja chat; kosong bila CLI tidak menjawab. */
    perintah(nodeId: number): Promise<PerintahClaude[]>
    /** Jalur berkas (relatif, tanda `/`) di folder kerja chat yang cocok dengan `kueri`. */
    berkas(nodeId: number, kueri: string): Promise<string[]>
    /** Chat lain (belum diarsip, tanpa chat ini sendiri) untuk menu `#`; max 300, terbaru dulu. */
    chat(nodeId: number): Promise<ChatRujukan[]>
    /** Subagent yang dikenal Claude CLI di folder kerja chat; kosong bila CLI tidak menjawab. */
    subagent(nodeId: number): Promise<SubagentClaude[]>
  }
  provider: {
    daftar(): Promise<ProviderTampil[]>
    buat(data: ProviderBaru): Promise<ProviderTampil>
    ubah(id: number, ubah: ProviderUbah): Promise<ProviderTampil>
    hapus(id: number): Promise<void>
    /** Uji provider custom lewat Claude CLI: apakah gateway meneruskan `tools` (T-076). */
    tes(id: number): Promise<HasilUjiProvider>
    /** Model Claude yang ditawarkan CLI beserta level effort-nya; null = pakai daftar cadangan. */
    modelClaude(): Promise<ModelClaude[] | null>
  }
  loginClaude: {
    /** Jalankan `claude auth login` (CLI resmi, K-03). Terpenuhi saat tuntas; chat `nodeId` dimulai ulang bila berhasil. */
    mulai(nodeId: number): Promise<HasilLoginClaude>
    batal(): Promise<void>
    /** Salin tautan sign-in; false bila CLI belum mencetaknya. */
    salinTautan(): Promise<boolean>
  }
}
