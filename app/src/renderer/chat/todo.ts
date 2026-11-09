/**
 * Panel todo agent (T-138, C12): baca masukan tool `TodoWrite` dari kartu tool di
 * riwayat dan ubah jadi daftar tugas + progres. Semua fungsi murni — tidak menyentuh
 * React, DOM, atau IPC. Riwayat tetap menyimpan kartu tool biasa; panel ini hanya
 * cermin dari tool TodoWrite terakhir.
 */
import type { ItemChat, Objek } from './pesan'

/** Status satu tugas, persis nilai yang dikirim CLI di `todos[].status`. */
export type StatusTodo = 'pending' | 'in_progress' | 'completed'

/** Satu baris todo agent. `label` = `activeForm` (kalimat "sedang mengerjakan…"), boleh kosong. */
export interface TodoItem {
  konten: string
  status: StatusTodo
  label: string
}

const STATUS: readonly StatusTodo[] = ['pending', 'in_progress', 'completed']

/**
 * Baca masukan TodoWrite ({ todos: [{content, status, activeForm}] }) jadi daftar tugas.
 * `null` bila bentuknya tidak dikenal (bukan TodoWrite, todos bukan array, kosong, atau
 * tak ada satu pun baris berisi teks).
 */
export function todosDariMasukan(masukan: Objek): TodoItem[] | null {
  if (!Array.isArray(masukan.todos)) return null
  const hasil: TodoItem[] = []
  for ( const t of masukan.todos) {
    if (typeof t !== 'object' || t === null) continue
    const o = t as Objek
    const konten = typeof o.content === 'string' ? o.content.trim() : ''
    if (konten === '') continue
    const status = STATUS.includes(o.status as StatusTodo) ? (o.status as StatusTodo) : 'pending'
    hasil.push({
      konten,
      status,
      label: typeof o.activeForm === 'string' ? o.activeForm.trim() : ''
    })
  }
  return hasil.length > 0 ? hasil : null
}

/**
 * Todo terkini dari seluruh riwayat: kartu tool `TodoWrite` terakhir yang punya isi valid.
 * Dipindai dari belakang supaya update terbaru yang menang. `null` = belum ada todo sama sekali.
 */
export function todosTerakhir(items: readonly ItemChat[]): TodoItem[] | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]
    if (!it || it.jenis !== 'tool' || it.alat !== 'TodoWrite') continue
    let masukan: Objek | null = null
    try {
      const nilai: unknown = JSON.parse(it.masukan)
      if (typeof nilai === 'object' && nilai !== null && !Array.isArray(nilai)) {
        masukan = nilai as Objek
      }
    } catch {
      masukan = null
    }
    // Kartu yang masih bertumbuh punya masukan JSON setengah jadi: lewati, cari yang utuh di depannya.
    if (masukan === null) continue
    const todos = todosDariMasukan(masukan)
    if (todos !== null) return todos
  }
  return null
}

/** Progres: berapa tugas yang selesai dan totalnya. */
export function progresTodo(todos: readonly TodoItem[]): { selesai: number; total: number } {
  return { selesai: todos.filter((t) => t.status === 'completed').length, total: todos.length }
}

/** Teks progres pendek untuk chip & kepala panel, mis. "2/5". */
export function teksProgres(todos: readonly TodoItem[]): string {
  const { selesai, total } = progresTodo(todos)
  return `${selesai}/${total}`
}
