/**
 * Jembatan izin untuk CLI Claude (T-099), bagian murni. Dengan `--permission-prompt-tool stdio`,
 * CLI mengirim `control_request` (`can_use_tool`) ke stdout dan menunggu `control_response` di stdin.
 * Bentuk pesan diverifikasi dengan `claude` 2.1.306 asli (izinkan dan tolak). Tanpa jembatan ini,
 * setiap alat yang butuh izin (Write/Edit/Bash) ditolak otomatis dan tidak pernah sampai ke UI.
 */

type Objek = Record<string, unknown>

const adalahObjek = (v: unknown): v is Objek =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Permintaan izin dari CLI yang sudah dibaca. */
export interface PermintaanIzinClaude {
  requestId: string
  alat: string
  masukan: Objek
  /** Penjelasan singkat dari CLI (mis. nama berkas), boleh kosong. */
  deskripsi: string | null
}

export type PesanKontrol =
  | { jenis: 'izin'; permintaan: PermintaanIzinClaude }
  | { jenis: 'batal'; requestId: string }
  | { jenis: 'tak_didukung'; requestId: string; subtype: string }

/**
 * Kenali pesan kontrol dari CLI. `null` = bukan pesan kontrol (event biasa).
 * `control_request` selain `can_use_tool` harus tetap dijawab (galat), kalau tidak CLI menunggu selamanya.
 */
export function bacaPesanKontrol(mentah: Objek): PesanKontrol | null {
  if (mentah.type === 'control_cancel_request' && typeof mentah.request_id === 'string') {
    return { jenis: 'batal', requestId: mentah.request_id }
  }
  if (mentah.type !== 'control_request' || typeof mentah.request_id !== 'string') return null
  const req = adalahObjek(mentah.request) ? mentah.request : {}
  if (req.subtype !== 'can_use_tool') {
    return {
      jenis: 'tak_didukung',
      requestId: mentah.request_id,
      subtype: typeof req.subtype === 'string' ? req.subtype : '?'
    }
  }
  return {
    jenis: 'izin',
    permintaan: {
      requestId: mentah.request_id,
      alat: typeof req.tool_name === 'string' ? req.tool_name : 'alat',
      masukan: adalahObjek(req.input) ? req.input : {},
      deskripsi:
        typeof req.description === 'string' && req.description !== '' ? req.description : null
    }
  }
}

const teks = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

/** Satu baris yang dibaca user di kartu izin, mis. "Menulis C:\\proyek\\a.ts". */
export function ringkasIzinClaude(alat: string, masukan: Objek): string {
  const berkas = teks(masukan.file_path) ?? teks(masukan.notebook_path)
  switch (alat) {
    case 'Write':
      return berkas ? `Menulis ${berkas}` : 'Menulis berkas'
    case 'Edit':
    case 'MultiEdit':
      return berkas ? `Mengubah ${berkas}` : 'Mengubah berkas'
    case 'NotebookEdit':
      return berkas ? `Mengubah notebook ${berkas}` : 'Mengubah notebook'
    case 'Bash':
    case 'PowerShell': {
      const perintah = teks(masukan.command)
      const baris = perintah ? perintah.split('\n')[0]!.trim() : ''
      return baris
        ? `Menjalankan: ${baris.length > 120 ? `${baris.slice(0, 120)}…` : baris}`
        : 'Menjalankan perintah'
    }
    default:
      return `Memakai alat ${alat}`
  }
}

/** Isi lengkap untuk kartu izin (perintah shell, isi berkas, atau potongan yang diganti). */
export function detailIzinClaude(alat: string, masukan: Objek): string | null {
  if (alat === 'Bash' || alat === 'PowerShell') return teks(masukan.command)
  if (alat === 'Write') return teks(masukan.content)
  if (alat === 'Edit') {
    const lama = teks(masukan.old_string)
    const baru = typeof masukan.new_string === 'string' ? masukan.new_string : null
    if (lama === null && baru === null) return null
    return `- ${(lama ?? '').replace(/\n/g, '\n- ')}\n+ ${(baru ?? '').replace(/\n/g, '\n+ ')}`
  }
  const json = JSON.stringify(masukan, null, 2)
  return json === '{}' ? null : json
}

/** Pesan yang dibaca agent saat user menolak, supaya ia tidak mengulang tanpa alasan baru. */
export const PESAN_TOLAK =
  'User tidak mengizinkan alat ini dijalankan. Jangan ulangi tanpa alasan baru.'

/** Satu baris NDJSON jawaban izin untuk stdin CLI (sudah diakhiri `\n`). */
export function barisJawabIzin(requestId: string, boleh: boolean, masukan: Objek): string {
  const isi = boleh
    ? { behavior: 'allow', updatedInput: masukan }
    : { behavior: 'deny', message: PESAN_TOLAK }
  return `${JSON.stringify({
    type: 'control_response',
    response: { subtype: 'success', request_id: requestId, response: isi }
  })}\n`
}

/** Jawaban galat untuk `control_request` yang tidak didukung Fungu. */
export function barisGalatKontrol(requestId: string, pesan: string): string {
  return `${JSON.stringify({
    type: 'control_response',
    response: { subtype: 'error', request_id: requestId, error: pesan }
  })}\n`
}
