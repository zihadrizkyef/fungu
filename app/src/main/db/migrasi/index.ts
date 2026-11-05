/**
 * Migrasi bernomor untuk database yang sudah terpasang.
 * Database baru tidak memakai daftar ini: langsung `schema.sql` (lihat koneksi.ts).
 *
 * Aturan: tambah entri baru, jangan ubah entri yang sudah dirilis.
 */
export interface Migrasi {
  versi: number
  nama: string
  sql: string
}

/** v1 = `schema.sql` awal. v2 menambah `provider_model`; v3 menambah `provider.aktif` dan
 *  mengubah `effort` jadi daftar level (T-040). v4 menambah `pemakaian` (T-051). */
export const MIGRASI: Migrasi[] = [
  {
    versi: 2,
    nama: 'model per provider',
    sql: `
      CREATE TABLE IF NOT EXISTS provider_model (
        id          INTEGER PRIMARY KEY,
        provider_id INTEGER NOT NULL REFERENCES provider(id) ON DELETE CASCADE,
        nama        TEXT NOT NULL,
        konteks     INTEGER,
        keluaran    INTEGER,
        effort      TEXT NOT NULL DEFAULT 'sedang' CHECK (effort IN ('rendah', 'sedang', 'tinggi')),
        lain        TEXT,
        urutan      INTEGER NOT NULL DEFAULT 0,
        dibuat      TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (provider_id, nama)
      );
      CREATE INDEX IF NOT EXISTS provider_model_provider ON provider_model(provider_id, urutan);
    `
  },
  {
    versi: 3,
    nama: 'provider aktif + effort berupa daftar',
    sql: `
      ALTER TABLE provider ADD COLUMN aktif INTEGER NOT NULL DEFAULT 1;
      CREATE TABLE provider_model_v3 (
        id          INTEGER PRIMARY KEY,
        provider_id INTEGER NOT NULL REFERENCES provider(id) ON DELETE CASCADE,
        nama        TEXT NOT NULL,
        konteks     INTEGER,
        keluaran    INTEGER,
        effort      TEXT NOT NULL DEFAULT '[]',
        lain        TEXT,
        urutan      INTEGER NOT NULL DEFAULT 0,
        dibuat      TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (provider_id, nama)
      );
      INSERT INTO provider_model_v3 (id, provider_id, nama, konteks, keluaran, effort, lain, urutan, dibuat)
        SELECT id, provider_id, nama, konteks, keluaran, json_array(effort), lain, urutan, dibuat
        FROM provider_model;
      DROP TABLE provider_model;
      ALTER TABLE provider_model_v3 RENAME TO provider_model;
      CREATE INDEX provider_model_provider ON provider_model(provider_id, urutan);
    `
  },
  {
    versi: 4,
    nama: 'pemakaian per giliran',
    sql: `
      CREATE TABLE IF NOT EXISTS pemakaian (
        id        INTEGER PRIMARY KEY,
        node_id   INTEGER NOT NULL REFERENCES sesi(node_id) ON DELETE CASCADE,
        sumber    TEXT NOT NULL,
        biaya_usd REAL NOT NULL DEFAULT 0,
        token     INTEGER NOT NULL DEFAULT 0,
        waktu     TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS pemakaian_node ON pemakaian(node_id, id);
      CREATE INDEX IF NOT EXISTS pemakaian_waktu ON pemakaian(waktu);
    `
  },
  {
    versi: 5,
    nama: 'effort per sesi',
    sql: `ALTER TABLE sesi ADD COLUMN effort TEXT;`
  }
]
