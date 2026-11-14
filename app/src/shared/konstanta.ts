/** Nama dan identitas aplikasi, dipakai main dan renderer. */
export const NAMA_APP = 'Fungu Legacy'

/** Ukuran awal jendela utama. */
export const UKURAN_JENDELA = { lebar: 1280, tinggi: 800, minimumLebar: 900, minimumTinggi: 600 }

/**
 * Nama chat yang belum diberi judul (K-46, T-098). Hanya nama seperti ini yang boleh diganti judul
 * otomatis, dan renderer menampilkannya redup sebagai tanda "judul menyusul".
 */
export const NAMA_CHAT_BAWAAN: readonly string[] = ['Chat baru', 'Node baru']

/** Nama ini masih bawaan (user belum menamai sendiri). */
export const namaMasihBawaan = (nama: string): boolean => NAMA_CHAT_BAWAAN.includes(nama.trim())

/** Jumlah baris per halaman di panel "Semua chat di grup" (K-16). */
export const CHAT_PER_HALAMAN = 30

/** Chat `beres` lebih lama dari ini (hari) diarsip otomatis (K-16). */
export const HARI_ARSIP_OTOMATIS = 7

/** Jeda pemeriksaan arsip otomatis selama aplikasi terbuka (ms). */
export const JEDA_ARSIP_OTOMATIS_MS = 60 * 60 * 1000

/** Batas mutlak offset seret node (`geser_x`/`geser_y`), px dunia. Ditolak di main kalau lebih. */
export const BATAS_GESER = 100_000

/** Ukuran kartu node (T-092): bawaan, batas bawah saat diatur dengan mouse, dan batas atas di main. */
export const LEBAR_KARTU_BAWAAN = 300
export const LEBAR_KARTU_MIN = 190
export const TINGGI_KARTU_MIN = 70
export const BATAS_UKURAN = 4000

/** Warna latar hangat, supaya jendela tidak berkedip putih saat dibuka. */
export const WARNA_LATAR = '#faf7f2'

/** Latar jendela saat sistem memakai mode gelap (= token `--bg` tema gelap). */
export const WARNA_LATAR_GELAP = '#1e1e1e'

/** Level yang dikenal `claude --effort`. Level di luar ini ditolak CLI, jadi tidak pernah dikirim. */
export const LEVEL_EFFORT_CLI: readonly string[] = ['low', 'medium', 'high', 'xhigh', 'max']
