/** Teks yang disalin dari UI supaya chat bermasalah bisa ditunjukkan ke agent (T-096). Murni, tanpa DOM. */

/** Perintah bedah chat (skrip `scripts/bedah-chat.js`, T-095). */
export const PERINTAH_BEDAH = 'node scripts/bedah-chat.js'

/** ID chat sebagai teks polos, mis. `42`. */
export const teksIdChat = (id: number): string => String(id)

/** Label tampil, mis. `#42`. */
export const labelIdChat = (id: number): string => `#${id}`

/** Kalimat siap tempel ke sesi agent: ID, nama chat, dan perintah untuk memeriksanya. */
export function teksUntukAgent(id: number, nama: string): string {
  const bersih = nama.replace(/\s+/g, ' ').trim() || 'tanpa nama'
  return `Chat Fungu ${labelIdChat(id)} “${bersih}” bermasalah. Cek internalnya: ${PERINTAH_BEDAH} ${id}`
}
