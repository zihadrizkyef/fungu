/**
 * Jembatan izin untuk CLI Claude (T-099), bagian murni. Dengan `--permission-prompt-tool stdio`,
 * CLI mengirim `control_request` (`can_use_tool`) ke stdout dan menunggu `control_response` di stdin.
 * Bentuk pesan diverifikasi dengan `claude` 2.1.306 asli (izinkan dan tolak). Tanpa jembatan ini,
 * setiap alat yang butuh izin (Write/Edit/Bash) ditolak otomatis dan tidak pernah sampai ke UI.
 */

import { MODE_IZIN_SESI, type ModeIzinSesi } from '../mode-izin'
import type { PertanyaanAgent } from '../izin'

// Daftar mode izin sesi dipakai banyak provider, jadi tinggal di `agent/mode-izin.ts` (T-114).
export { MODE_IZIN_SESI }
export type { ModeIzinSesi }

type Objek = Record<string, unknown>

const adalahObjek = (v: unknown): v is Objek =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const teks = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

/** Permintaan izin dari CLI yang sudah dibaca. */
export interface PermintaanIzinClaude {
  requestId: string
  alat: string
  masukan: Objek
  /** Penjelasan singkat dari CLI (mis. nama berkas), boleh kosong. */
  deskripsi: string | null
  /** Pilihan "jangan tanya lagi" dari `permission_suggestions` CLI; `null` bila tak ada yang kita kenal. */
  saran: SaranIzin | null
}

/** Satu saran CLI yang bisa ditawarkan di kartu izin (T-102). */
export interface SaranIzin {
  /** Entri `permission_suggestions` yang dikirim balik sebagai `updatedPermissions` (tujuan dipaksa `session`). */
  permisi: Objek
  label: string
  keterangan: string
  /** Nilai `sesi.mode_izin` yang berlaku setelah saran ini dipakai, bila ia mengganti mode. */
  modeSesi: ModeIzinSesi | null
}

/** Nama mode untuk `--permission-mode` / `set_permission_mode` CLI. */
export const MODE_CLI: Record<ModeIzinSesi, string> = {
  auto: 'auto',
  tanya_dulu: 'default',
  terima_edit: 'acceptEdits',
  rencana: 'plan',
  bypass: 'bypassPermissions'
}

/** Mode awal proses baru: `default` tidak perlu dikirim, nilai tak dikenal diabaikan. */
export function modeCliAwal(modeSesi: string | null | undefined): string | undefined {
  return (MODE_IZIN_SESI as readonly string[]).includes(modeSesi ?? '') && modeSesi !== 'tanya_dulu'
    ? MODE_CLI[modeSesi as ModeIzinSesi]
    : undefined
}

/**
 * Pilih saran yang aman ditawarkan. Hanya `acceptEdits` dan aturan (`addRules`) yang dikenal, dan
 * tujuannya selalu dipaksa `session`: Fungu tidak menulis aturan ke berkas pengaturan user.
 */
export function pilihanDariSaran(saran: unknown): SaranIzin | null {
  if (!Array.isArray(saran)) return null
  for (const s of saran) {
    if (!adalahObjek(s)) continue
    if (s.type === 'setMode' && s.mode === 'acceptEdits') {
      return {
        permisi: { ...s, destination: 'session' },
        label: 'terima semua edit di chat ini',
        keterangan:
          'Edit & tulis berkas berikutnya tidak ditanya lagi. Perintah shell tetap ditanya.',
        modeSesi: 'terima_edit'
      }
    }
    if (s.type === 'addRules' && Array.isArray(s.rules) && s.rules.length > 0) {
      const nama = s.rules
        .filter(adalahObjek)
        .map((r) => {
          const alat = teks(r.toolName)
          const isi = teks(r.ruleContent)
          return alat === null ? null : isi === null ? alat : `${alat}(${isi})`
        })
        .filter((x): x is string => x !== null)
      if (nama.length === 0) continue
      return {
        permisi: { ...s, destination: 'session' },
        label: `jangan tanya lagi untuk ${nama.join(', ')}`,
        keterangan: 'Hanya yang cocok dengan aturan itu, dan hanya di chat ini.',
        modeSesi: null
      }
    }
  }
  return null
}

export type PesanKontrol =
  | { jenis: 'izin'; permintaan: PermintaanIzinClaude }
  | { jenis: 'batal'; requestId: string }
  /** Jawaban CLI atas permintaan kontrol milik Fungu (mis. ganti mode); tidak perlu diproses. */
  | { jenis: 'respons' }
  | { jenis: 'tak_didukung'; requestId: string; subtype: string }

/**
 * Kenali pesan kontrol dari CLI. `null` = bukan pesan kontrol (event biasa).
 * `control_request` selain `can_use_tool` harus tetap dijawab (galat), kalau tidak CLI menunggu selamanya.
 */
export function bacaPesanKontrol(mentah: Objek): PesanKontrol | null {
  if (mentah.type === 'control_cancel_request' && typeof mentah.request_id === 'string') {
    return { jenis: 'batal', requestId: mentah.request_id }
  }
  if (mentah.type === 'control_response') return { jenis: 'respons' }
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
        typeof req.description === 'string' && req.description !== '' ? req.description : null,
      saran: pilihanDariSaran(req.permission_suggestions)
    }
  }
}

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
    case 'AskUserQuestion':
      return 'Agent bertanya'
    // Mode rencana (T-138, C13): ExitPlanMode minta persetujuan user sebelum eksekusi.
    case 'ExitPlanMode':
      return 'Rencana siap dieksekusi'
    default:
      return `Memakai alat ${alat}`
  }
}

/**
 * Baca `input.questions` dari alat `AskUserQuestion` jadi pertanyaan berpilihan.
 * `null` bila bentuknya tak dikenal (kartu jatuh kembali ke Boleh / Jangan dulu).
 */
export function pertanyaanDariMasukan(alat: string, masukan: Objek): PertanyaanAgent[] | null {
  if (alat !== 'AskUserQuestion' || !Array.isArray(masukan.questions)) return null
  const hasil: PertanyaanAgent[] = []
  for (const q of masukan.questions) {
    const teksTanya = adalahObjek(q) ? teks(q.question) : null
    if (!adalahObjek(q) || teksTanya === null || !Array.isArray(q.options)) continue
    const pilihan = q.options.filter(adalahObjek).flatMap((o) => {
      const label = teks(o.label)
      return label === null ? [] : [{ label, keterangan: teks(o.description) ?? '' }]
    })
    if (pilihan.length === 0) continue
    hasil.push({
      pertanyaan: teksTanya,
      judul: teks(q.header) ?? '',
      banyak: q.multiSelect === true,
      pilihan
    })
  }
  return hasil.length > 0 ? hasil : null
}

/** Isi lengkap untuk kartu izin (perintah shell, isi berkas, atau potongan yang diganti). */
export function detailIzinClaude(alat: string, masukan: Objek): string | null {
  if (pertanyaanDariMasukan(alat, masukan) !== null) return null
  // Rencana (T-138, C13): isi `plan` apa adanya, jadi kartu rencana bisa menampilkan pratinjau
  // dan dialog "lihat rencana lengkap". JSON fallback bila bentuknya tak dikenal.
  if (alat.toLowerCase() === 'exitplanmode' && teks(masukan.plan) !== null) {
    return teks(masukan.plan)
  }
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
export function barisJawabIzin(
  requestId: string,
  boleh: boolean,
  masukan: Objek,
  permisi?: Objek | null
): string {
  const isi = boleh
    ? {
        behavior: 'allow',
        updatedInput: masukan,
        ...(permisi ? { updatedPermissions: [permisi] } : {})
      }
    : { behavior: 'deny', message: PESAN_TOLAK }
  return `${JSON.stringify({
    type: 'control_response',
    response: { subtype: 'success', request_id: requestId, response: isi }
  })}\n`
}

/** Satu baris NDJSON untuk mengganti mode izin proses yang sedang hidup (terbukti dengan CLI asli). */
export function barisGantiMode(requestId: string, modeSesi: ModeIzinSesi): string {
  return `${JSON.stringify({
    type: 'control_request',
    request_id: requestId,
    request: { subtype: 'set_permission_mode', mode: MODE_CLI[modeSesi] }
  })}\n`
}

/** Jawaban galat untuk `control_request` yang tidak didukung Fungu. */
export function barisGalatKontrol(requestId: string, pesan: string): string {
  return `${JSON.stringify({
    type: 'control_response',
    response: { subtype: 'error', request_id: requestId, error: pesan }
  })}\n`
}
