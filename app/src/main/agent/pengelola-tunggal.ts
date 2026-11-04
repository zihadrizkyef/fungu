import { PengelolaSesi, pasangPembacaKunci } from './pengelola-sesi'
import { simpananKunci } from '../rahasia'
import { bacaKunci } from '../rahasia/simpanan'

// Kunci API dibaca dari simpanan terenkripsi saat giliran dijalankan (K-24).
pasangPembacaKunci((ref) => bacaKunci(simpananKunci(), ref))

/**
 * Satu pengelola untuk seluruh aplikasi: semua proses agent hidup di sini, supaya
 * `sesi:kirim` dan `sesi:hentikan` menyentuh proses yang sama, dan aplikasi bisa
 * menghentikan semuanya saat ditutup.
 */
export const pengelolaSesi = new PengelolaSesi()
