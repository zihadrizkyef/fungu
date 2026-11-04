import { JEDA_ARSIP_OTOMATIS_MS } from '@shared/konstanta'
import { arsipkanBeresLama } from './node-repo'

/**
 * Arsipkan chat beres yang sudah basi: sekali sekarang, lalu berkala selama aplikasi terbuka.
 * Mengembalikan fungsi untuk menghentikan pemeriksaan berkala.
 */
export function mulaiArsipOtomatis(): () => void {
  const periksa = (): void => {
    try {
      arsipkanBeresLama()
    } catch (galat) {
      // Gagal mengarsipkan tidak boleh mengganggu aplikasi; coba lagi pada giliran berikutnya.
      console.error('Arsip otomatis gagal:', galat)
    }
  }
  periksa()
  const pewaktu = setInterval(periksa, JEDA_ARSIP_OTOMATIS_MS)
  pewaktu.unref()
  return () => clearInterval(pewaktu)
}
