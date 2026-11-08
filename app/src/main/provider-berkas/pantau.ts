/**
 * Pemantau `providers.json` (T-109): berkas di folder data Fungu yang dibaca dan diubah agent luar.
 *
 * - Saat mulai: berkas belum ada → dibuat dari DB; sudah ada → diterapkan ke DB (mungkin diubah
 *   saat aplikasi mati), lalu ditulis ulang supaya isinya selalu mencerminkan keadaan sebenarnya
 *   (ini juga yang membersihkan kunci yang salah ditulis di sana).
 * - Berkas berubah: tunggu sebentar (editor sering menulis berkali-kali), terapkan, tulis ulang.
 * - User mengubah lewat UI: `segarkanBerkasProvider()` menulis ulang berkas.
 * - Ada masalah: dicatat di log dan ditulis ke `providers.galat.txt` di sebelahnya, dihapus kalau beres.
 */
import { existsSync, readFileSync, renameSync, unlinkSync, watch, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { catat } from '../log/log'
import {
  bacaBerkas,
  eksporBerkas,
  terapkanBerkas,
  type HasilSinkron,
  type OperasiProvider
} from './sinkron'

const TUNGGU_MS = 300

export interface PemantauProvider {
  /** Tulis ulang berkas dari DB (dipanggil setelah UI mengubah provider). */
  segarkan(): void
  berhenti(): void
}

let aktif: PemantauProvider | null = null

/** Dipanggil handler IPC provider; tidak melakukan apa-apa kalau pemantau belum jalan. */
export function segarkanBerkasProvider(): void {
  aktif?.segarkan()
}

function tulisAtomik(jalur: string, isi: string): void {
  const sementara = `${jalur}.tmp`
  writeFileSync(sementara, isi, 'utf8')
  renameSync(sementara, jalur)
}

export function mulaiPantauBerkasProvider(
  jalur: string,
  ops: OperasiProvider,
  padaSinkron?: (hasil: HasilSinkron) => void
): PemantauProvider {
  aktif?.berhenti()
  const jalurGalat = join(dirname(jalur), 'providers.galat.txt')
  // Isi yang terakhir kita tulis sendiri: perubahan berkas yang sama persis dengan ini diabaikan.
  let terakhirKutulis = ''
  let pewaktu: NodeJS.Timeout | null = null

  const tulisGalat = (galat: string[]): void => {
    try {
      if (galat.length === 0) {
        if (existsSync(jalurGalat)) unlinkSync(jalurGalat)
        return
      }
      writeFileSync(
        jalurGalat,
        `Fungu tidak bisa menerapkan sebagian isi ${basename(jalur)}:\n\n` +
          galat.map((g) => `- ${g}`).join('\n') +
          '\n\nEntri lain yang valid tetap diterapkan. Perbaiki lalu simpan berkasnya lagi.\n',
        'utf8'
      )
    } catch {
      // Gagal menulis catatan galat tidak boleh mengganggu aplikasi.
    }
  }

  /** `paksa` = tulis ulang walau isi DB tak berubah, supaya format dan kunci salah tulis dibersihkan. */
  const ekspor = (paksa = false): void => {
    try {
      const isi = eksporBerkas(ops.daftar())
      if (!paksa && isi === terakhirKutulis && existsSync(jalur)) return
      terakhirKutulis = isi
      tulisAtomik(jalur, isi)
    } catch (e) {
      catat('WARN', 'provider-berkas', `Gagal menulis berkas provider: ${(e as Error).message}`)
    }
  }

  const terapkan = (): void => {
    let hasil: HasilSinkron
    try {
      hasil = terapkanBerkas(bacaBerkas(readFileSync(jalur, 'utf8')), ops)
    } catch (e) {
      // Berkas tidak valid (mis. agent sedang menulis setengah jalan): biarkan apa adanya, jangan ditimpa.
      const pesan = (e as Error).message
      catat('WARN', 'provider-berkas', pesan)
      tulisGalat([pesan])
      return
    }
    tulisGalat(hasil.galat)
    if (hasil.galat.length > 0) {
      catat('WARN', 'provider-berkas', `Sebagian ditolak: ${hasil.galat.join(' | ')}`)
    }
    const ringkas = [...hasil.dibuat, ...hasil.diubah, ...hasil.dihapus]
    if (ringkas.length > 0) {
      catat(
        'INFO',
        'provider-berkas',
        `Berkas diterapkan: dibuat ${hasil.dibuat.length}, diubah ${hasil.diubah.length}, dihapus ${hasil.dihapus.length}`
      )
    }
    ekspor(true)
    padaSinkron?.(hasil)
  }

  if (existsSync(jalur)) terapkan()
  else ekspor()

  // Pantau foldernya, bukan berkasnya: editor yang menyimpan lewat ganti-nama membuat berkas "baru".
  const nama = basename(jalur)
  const pengamat = watch(dirname(jalur), (_jenis, berkas) => {
    if (berkas !== nama) return
    if (pewaktu) clearTimeout(pewaktu)
    pewaktu = setTimeout(() => {
      pewaktu = null
      try {
        if (existsSync(jalur) && readFileSync(jalur, 'utf8') === terakhirKutulis) return
      } catch {
        return
      }
      if (!existsSync(jalur)) {
        ekspor()
        return
      }
      terapkan()
    }, TUNGGU_MS)
  })
  pengamat.on('error', (e) => {
    catat('WARN', 'provider-berkas', `Pemantau berkas berhenti: ${e.message}`)
  })

  const pemantau: PemantauProvider = {
    segarkan: () => ekspor(),
    berhenti() {
      if (pewaktu) clearTimeout(pewaktu)
      pengamat.close()
      if (aktif === pemantau) aktif = null
    }
  }
  aktif = pemantau
  return pemantau
}
