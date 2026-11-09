/**
 * Jawaban izin otomatis (T-137): aturan proyek (C03) + "Selalu izinkan (chat ini)" (C10).
 * Dipasang ke modul `izin` sekali saat aplikasi start: tiap permintaan izin baru dicek
 * di sini dulu — kalau cocok, kartu tidak ditampilkan dan catatan kecil "diizinkan
 * otomatis" masuk aliran (C05). Perintah berbahaya (C04) tidak pernah dijawab otomatis.
 */

import { folderEfektif } from '../../db/node-repo'
import { daftarAturanIzin } from '../../db/aturan-izin-repo'
import { aturanCocok, tandaBerbahaya } from '@shared/izin-aturan'
import type { PermintaanIzin } from '.'
import { selaluIzinAktif } from '.'

/** Asal jawaban otomatis untuk lencana di aliran. */
export type AsalOtomatis = 'aturan' | 'sesi'

/**
 * Cek satu permintaan izin: `null` = tampilkan kartu seperti biasa.
 * Urutan cek: pertanyaan agent selalu ke user, perintah berbahaya selalu ke user,
 * lalu "Selalu izinkan" chat ini, lalu aturan proyek folder kerjanya.
 */
export function periksaIzinOtomatis(p: PermintaanIzin): AsalOtomatis | null {
  // Kartu pertanyaan (AskUserQuestion) bukan izin: harus dijawab manusia.
  if (p.pertanyaan !== null) return null
  // Perintah berbahaya tidak pernah lewat otomatis, apa pun aturannya (C04).
  if (tandaBerbahaya(p.detail) !== null) return null
  if (selaluIzinAktif(p.nodeId)) return 'sesi'
  const folder = folderEfektif(p.nodeId)
  if (folder === null) return null
  const cocok = daftarAturanIzin(folder).some((a) => aturanCocok(a, p.alat, p.detail))
  return cocok ? 'aturan' : null
}
