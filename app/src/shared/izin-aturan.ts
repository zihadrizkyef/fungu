/**
 * Aturan izin proyek + deteksi perintah berbahaya (T-137).
 * Modul murni tanpa impor: dipakai main (jawab otomatis) dan renderer (tanda di kartu).
 */

/** Satu aturan tersimpan: alat (mis. `Bash`) + pola perintah dengan wildcard `*`. */
export interface AturanIzin {
  alat: string
  pola: string
}

/** Satu baris tabel `aturan_izin` seperti yang dilihat renderer. */
export interface AturanIzinTampil extends AturanIzin {
  id: number
  folder: string
  dibuat: string
}

/** Ubah pola wildcard sederhana (`npm *`) jadi regex: `*` = apa saja, sisanya literal. */
function polaKeRegex(pola: string): RegExp {
  const bagian = pola
    .trim()
    .toLowerCase()
    .split('*')
    .map((b) => b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return new RegExp(`^${bagian.join('[\\s\\S]*')}`)
}

/**
 * Cocokkan pola perintah ke teks. Pola dianggap awalan: `npm *` cocok dengan
 * `npm test` maupun `npm run lint`. Tidak peka huruf besar-kecil; `*` sendirian cocok apa pun.
 */
export function cocokPola(pola: string, teks: string): boolean {
  const p = pola.trim()
  const t = teks.trim().toLowerCase()
  if (p === '' || t === '') return false
  if (p === '*') return true
  return polaKeRegex(p).test(t)
}

/** Cocokkan satu aturan ke permintaan izin. Perintah `null` (alat non-shell) hanya cocok pola `*`. */
export function aturanCocok(
  aturan: AturanIzin,
  alat: string,
  perintah: string | null | undefined
): boolean {
  if (aturan.alat.trim().toLowerCase() !== alat.trim().toLowerCase()) return false
  if (aturan.pola.trim() === '*') return true
  return perintah != null && perintah.trim() !== '' && cocokPola(aturan.pola, perintah)
}

/** Alat shell yang polanya diambil dari isi perintahnya. */
const ALAT_SHELL = new Set(['bash', 'powershell', 'shell'])

/**
 * Saran aturan dari satu permintaan izin, untuk tombol "Selalu izinkan untuk proyek ini".
 * Shell: dua kata pertama perintah + ` *` (mis. `npm test*`); alat lain: pola `*` (boleh selalu).
 */
export function aturanDariPermintaan(alat: string, perintah: string | null): AturanIzin {
  if (!ALAT_SHELL.has(alat.trim().toLowerCase()) || perintah == null) {
    return { alat: alat.trim(), pola: '*' }
  }
  const kata = perintah.trim().split(/\s+/)
  if (kata.length <= 2) return { alat: alat.trim(), pola: kata.join(' ') || '*' }
  return { alat: alat.trim(), pola: `${kata[0]} ${kata[1]} *` }
}

/** `rm` dengan bendera r DAN f (boleh terpisah, mis. `rm -r -f`, boleh pakai sudo). */
function rmRf(baris: string): boolean {
  const m = /^(?:sudo\s+)?rm\s+(.+)$/i.exec(baris.trim())
  if (!m) return false
  const bendera = ((m[1]?.match(/(^|\s)-[a-z]+/gi) ?? []).join(' ') || '').toLowerCase()
  return bendera.includes('r') && bendera.includes('f')
}

/**
 * Daftar pola berbahaya: perintah yang merusak permanen. Konservatif — hanya yang
 * jelas berbahaya, supaya kartu tidak berbahaya semua. Urutan = urutan cek.
 */
const BERBAHAYA: { cek: (baris: string) => boolean; label: string }[] = [
  { cek: rmRf, label: 'rm -rf' },
  { cek: (b) => /\bgit\s+push\b[^&;|]*\s(--force\b|-f\b)/i.test(b), label: 'git push --force' },
  { cek: (b) => /\bgit\s+reset\s+--hard\b/i.test(b), label: 'git reset --hard' },
  { cek: (b) => /\bgit\s+clean\s+-[a-z]*[fdx]/i.test(b), label: 'git clean -f' },
  { cek: (b) => /\bdd\s+[^&;|]*\bif=/i.test(b), label: 'dd' },
  { cek: (b) => /\bmkfs(\.\w+)?\b/i.test(b), label: 'mkfs' },
  { cek: (b) => /\bformat\s+[a-z]:/i.test(b), label: 'format' },
  { cek: (b) => /\bdiskpart\b/i.test(b), label: 'diskpart' },
  { cek: (b) => /\b(del|rmdir|rd)\s+\/[sq]\b/i.test(b), label: 'del /s' },
  { cek: (b) => /\bremove-item\b[^&;|]*\s(-recurse|-force)\b/i.test(b), label: 'Remove-Item -Recurse' },
  { cek: (b) => /\b(shutdown|restart-computer)\b/i.test(b), label: 'shutdown' },
  { cek: (b) => /\breg(svr32)?\s+(delete|\/u)\b/i.test(b), label: 'reg delete' }
]

/**
 * Deteksi perintah berbahaya dari isi perintah shell (C04). Perintah boleh multi-baris
 * dan dirantai (`&&`, `;`, `|`): tiap potongan dicek sendiri. Kembalikan label yang
 * cocok, atau `null` bila aman.
 */
export function tandaBerbahaya(perintah: string | null | undefined): string | null {
  if (perintah == null || perintah.trim() === '') return null
  for (const baris of perintah.split(/[\n;&|]+/)) {
    for (const b of BERBAHAYA) {
      if (b.cek(baris)) return b.label
    }
  }
  return null
}
