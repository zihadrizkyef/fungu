import { PengelolaSesi, pasangPembacaKunci, pasangPengamatAwalGiliran } from './pengelola-sesi'
import { CheckpointSesi } from './checkpoint'
import { simpananKunci } from '../rahasia'
import { bacaKunci } from '../rahasia/simpanan'

// Kunci API dibaca dari simpanan terenkripsi saat giliran dijalankan (K-24).
pasangPembacaKunci((ref) => bacaKunci(simpananKunci(), ref))

/**
 * Checkpoint berkas untuk tombol urungkan (B22): satu tempat untuk semua chat, dipasang
 * ke pengelola supaya tiap awal giliran folder kerjanya otomatis disalin.
 */
export const checkpointSesi = new CheckpointSesi()

pasangPengamatAwalGiliran((nodeId, folderKerja) => {
  void checkpointSesi.awal(nodeId, folderKerja)
})

/**
 * Satu pengelola untuk seluruh aplikasi: semua proses agent hidup di sini, supaya
 * `sesi:kirim` dan `sesi:hentikan` menyentuh proses yang sama, dan aplikasi bisa
 * menghentikan semuanya saat ditutup.
 */
export const pengelolaSesi = new PengelolaSesi()
