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
  /**
   * Jalankan dengan `PRAGMA foreign_keys = OFF`. Wajib untuk migrasi yang membuat ulang tabel
   * yang dirujuk tabel lain: `DROP TABLE` dengan FK menyala akan menghapus baris anak (CASCADE).
   */
  tanpaFk?: boolean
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
  },
  {
    versi: 6,
    nama: 'provider custom lewat Claude CLI',
    tanpaFk: true,
    // CHECK di SQLite tidak bisa diubah: tabel provider dibuat ulang lalu isinya disalin.
    sql: `
      CREATE TABLE provider_v6 (
        id            INTEGER PRIMARY KEY,
        nama          TEXT NOT NULL,
        jenis         TEXT NOT NULL CHECK (jenis IN ('cli_claude', 'cli_claude_custom', 'cli_opencode', 'cli_commandcode', 'openai_compat')),
        base_url      TEXT,
        model_default TEXT,
        ref_kunci     TEXT,
        aktif         INTEGER NOT NULL DEFAULT 1
      );
      INSERT INTO provider_v6 (id, nama, jenis, base_url, model_default, ref_kunci, aktif)
        SELECT id, nama, jenis, base_url, model_default, ref_kunci, aktif FROM provider;
      DROP TABLE provider;
      ALTER TABLE provider_v6 RENAME TO provider;
    `
  },
  {
    versi: 7,
    nama: 'sumber AI terakhir per grup',
    sql: `
      ALTER TABLE node ADD COLUMN sumber_provider_id INTEGER;
      ALTER TABLE node ADD COLUMN sumber_model TEXT;
      ALTER TABLE node ADD COLUMN sumber_effort TEXT;
    `
  },
  {
    versi: 8,
    nama: 'ukuran kartu per node',
    sql: `
      ALTER TABLE node ADD COLUMN lebar INTEGER;
      ALTER TABLE node ADD COLUMN tinggi INTEGER;
    `
  },
  {
    versi: 9,
    nama: 'mode izin per grup',
    sql: `ALTER TABLE node ADD COLUMN mode_izin TEXT;`
  },
  {
    versi: 10,
    nama: 'aturan izin per folder kerja',
    // Aturan izin proyek (T-137, C03): folder + alat + pola perintah; permintaan yang
    // cocok dijawab otomatis dengan catatan "aturan proyek" di aliran chat.
    sql: `
      CREATE TABLE IF NOT EXISTS aturan_izin (
        id       INTEGER PRIMARY KEY,
        folder   TEXT NOT NULL,
        alat     TEXT NOT NULL,
        pola     TEXT NOT NULL,
        dibuat   TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (folder, alat, pola)
      );
      CREATE INDEX IF NOT EXISTS aturan_izin_folder ON aturan_izin(folder);
    `
  },
  {
    versi: 11,
    nama: 'server MCP milik Fungu',
    sql: `
      CREATE TABLE IF NOT EXISTS mcp_server (
        id           INTEGER PRIMARY KEY,
        nama         TEXT NOT NULL UNIQUE,
        jenis        TEXT NOT NULL CHECK (jenis IN ('stdio', 'http')),
        perintah     TEXT,
        argumen      TEXT NOT NULL DEFAULT '[]',
        url          TEXT,
        env          TEXT NOT NULL DEFAULT '[]',
        folder_kerja TEXT,
        aktif        INTEGER NOT NULL DEFAULT 1,
        uji          TEXT,
        dibuat       TEXT NOT NULL DEFAULT (datetime('now')),
        diubah       TEXT
      );
      CREATE INDEX IF NOT EXISTS mcp_server_aktif ON mcp_server(aktif, folder_kerja);
    `
  }
]
