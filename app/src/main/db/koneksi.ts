import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync, StatementSync } from 'node:sqlite'
import skemaAwal from './schema.sql?raw'
import { MIGRASI } from './migrasi'

/** Versi skema terbaru. Naikkan tiap kali `schema.sql` berubah + tambah migrasi. */
export const VERSI_SKEMA = 10

let dbAktif: DatabaseSync | null = null

/**
 * Buka database, siapkan pragma, lalu jalankan migrasi yang belum terpasang.
 * `jalur` = `:memory:` untuk test, atau path berkas untuk aplikasi.
 */
export function bukaDb(jalur: string): DatabaseSync {
  if (jalur !== ':memory:') mkdirSync(dirname(jalur), { recursive: true })

  const db = new DatabaseSync(jalur)
  // foreign_keys harus menyala di tiap koneksi; WAL supaya UI tidak terkunci saat agent menulis.
  db.exec('PRAGMA foreign_keys = ON')
  db.exec('PRAGMA busy_timeout = 5000')
  if (jalur !== ':memory:') db.exec('PRAGMA journal_mode = WAL')

  try {
    migrasi(db)
  } catch (galat) {
    db.close()
    throw galat
  }

  dbAktif = db
  return db
}

/** Database yang sedang terbuka. Dipakai repo, supaya tidak perlu dioper ke mana-mana. */
export function db(): DatabaseSync {
  if (!dbAktif) throw new Error('Database belum dibuka. Panggil bukaDb() dulu.')
  return dbAktif
}

export function tutupDb(): void {
  dbAktif?.close()
  dbAktif = null
  siap.clear()
}

export type NilaiBind = string | number | null

const siap = new Map<string, StatementSync>()

function pernyataan(sql: string): StatementSync {
  let p = siap.get(sql)
  if (!p) {
    p = db().prepare(sql)
    siap.set(sql, p)
  }
  return p
}

/**
 * Satu baris hasil query. SQLite mengembalikan `Record<string, SQLOutputValue>`,
 * jadi cast ke tipe domain dilakukan sekali di sini.
 */
export function barisSatu<T>(sql: string, ...nilai: NilaiBind[]): T | undefined {
  return pernyataan(sql).get(...nilai) as T | undefined
}

export function barisBanyak<T>(sql: string, ...nilai: NilaiBind[]): T[] {
  return pernyataan(sql).all(...nilai) as T[]
}

/** INSERT/UPDATE/DELETE. `id` = rowid baris yang baru dibuat (0 kalau bukan INSERT). */
export function jalankan(sql: string, ...nilai: NilaiBind[]): { perubahan: number; id: number } {
  const hasil = pernyataan(sql).run(...nilai)
  return { perubahan: Number(hasil.changes), id: Number(hasil.lastInsertRowid) }
}

/** Jalankan `kerja` dalam satu transaksi; gagal sedikit pun, semuanya dibatalkan. */
export function transaksi<T>(kerja: () => T, dbSasaran: DatabaseSync = db()): T {
  dbSasaran.exec('BEGIN')
  try {
    const hasil = kerja()
    dbSasaran.exec('COMMIT')
    return hasil
  } catch (galat) {
    dbSasaran.exec('ROLLBACK')
    throw galat
  }
}

function versiTerpasang(db: DatabaseSync): number {
  const baris = db.prepare('PRAGMA user_version').get() as { user_version: number } | undefined
  return Number(baris?.user_version ?? 0)
}

function migrasi(db: DatabaseSync): void {
  const versi = versiTerpasang(db)

  if (versi > VERSI_SKEMA) {
    throw new Error(
      `Database ini versi ${versi}, lebih baru dari aplikasi (${VERSI_SKEMA}). Perbarui Fungu.`
    )
  }

  // Database baru: schema.sql sudah berisi struktur terbaru, tidak perlu migrasi lama.
  if (versi === 0) {
    transaksi(() => {
      db.exec(skemaAwal)
      db.exec(`PRAGMA user_version = ${VERSI_SKEMA}`)
    }, db)
    return
  }

  for (const langkah of MIGRASI.filter((m) => m.versi > versi).sort((a, b) => a.versi - b.versi)) {
    // PRAGMA foreign_keys tidak bisa diubah di dalam transaksi, jadi dimatikan di luar.
    if (langkah.tanpaFk) db.exec('PRAGMA foreign_keys = OFF')
    try {
      transaksi(() => {
        db.exec(langkah.sql)
        db.exec(`PRAGMA user_version = ${langkah.versi}`)
      }, db)
    } finally {
      if (langkah.tanpaFk) db.exec('PRAGMA foreign_keys = ON')
    }
  }
}
