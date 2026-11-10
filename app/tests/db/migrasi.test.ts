/**
 * Uji migrasi v5 → v6: tabel `provider` dibuat ulang untuk mengenal jenis `cli_claude_custom`.
 * Yang dijaga: baris provider, model, dan sesi tidak hilang saat tabelnya dibangun ulang.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it } from 'vitest'
import { VERSI_SKEMA, bukaDb, tutupDb } from '../../src/main/db/koneksi'

let folder: string | null = null

afterEach(() => {
  tutupDb()
  if (folder) rmSync(folder, { recursive: true, force: true })
  folder = null
})

/** Database berskema v5 (jenis provider belum mengenal `cli_claude_custom`). */
function dbV5(): string {
  folder = mkdtempSync(join(tmpdir(), 'fungu-migrasi-'))
  const jalur = join(folder, 'fungu.db')
  const db = new DatabaseSync(jalur)
  db.exec(`
    CREATE TABLE provider (
      id            INTEGER PRIMARY KEY,
      nama          TEXT NOT NULL,
      jenis         TEXT NOT NULL CHECK (jenis IN ('cli_claude', 'cli_opencode', 'cli_commandcode', 'openai_compat')),
      base_url      TEXT,
      model_default TEXT,
      ref_kunci     TEXT,
      aktif         INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE provider_model (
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
    CREATE TABLE node (
      id        INTEGER PRIMARY KEY,
      parent_id INTEGER REFERENCES node(id) ON DELETE CASCADE,
      jenis     TEXT NOT NULL,
      nama      TEXT NOT NULL
    );
    CREATE TABLE sesi (
      node_id     INTEGER PRIMARY KEY REFERENCES node(id) ON DELETE CASCADE,
      provider_id INTEGER NOT NULL REFERENCES provider(id)
    );
    INSERT INTO provider (id, nama, jenis, base_url, model_default, ref_kunci)
      VALUES (1, 'Databyte', 'openai_compat', 'https://gateway.test/v1', 'glm-4.6', 'fungu/provider/1');
    INSERT INTO provider_model (id, provider_id, nama, konteks) VALUES (1, 1, 'glm-4.6', 200000);
    INSERT INTO node (id, jenis, nama) VALUES (1, 'chat', 'Ngobrol');
    INSERT INTO sesi (node_id, provider_id) VALUES (1, 1);
    PRAGMA user_version = 5;
  `)
  db.close()
  return jalur
}

describe('migrasi skema', () => {
  it('v5 → v6 mempertahankan provider, model, dan sesi', () => {
    const jalur = dbV5()
    const db = bukaDb(jalur)

    expect(VERSI_SKEMA).toBe(11)
    expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: 11 })
    // v10 menambah `aturan_izin`, v11 `mcp_server`; data lama tidak disentuh.
    expect(db.prepare('SELECT COUNT(*) AS n FROM aturan_izin').get()).toEqual({ n: 0 })
    expect(db.prepare('SELECT COUNT(*) AS n FROM mcp_server').get()).toEqual({ n: 0 })

    const provider = db.prepare('SELECT * FROM provider WHERE id = 1').get()
    expect(provider).toMatchObject({
      nama: 'Databyte',
      jenis: 'openai_compat',
      base_url: 'https://gateway.test/v1',
      model_default: 'glm-4.6',
      ref_kunci: 'fungu/provider/1',
      aktif: 1
    })
    // Model tidak ikut terhapus CASCADE saat tabel provider dibangun ulang.
    expect(db.prepare('SELECT COUNT(*) AS n FROM provider_model').get()).toEqual({ n: 1 })
    expect(db.prepare('SELECT COUNT(*) AS n FROM sesi').get()).toEqual({ n: 1 })
    // Rujukan antar tabel tetap utuh setelah dibangun ulang.
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  })

  it('v5 → v10: tabel aturan_izin siap dipakai (T-137)', () => {
    const db = bukaDb(dbV5())
    expect(() =>
      db
        .prepare(
          "INSERT INTO aturan_izin (folder, alat, pola) VALUES ('C:\\kerja', 'Bash', 'npm *')"
        )
        .run()
    ).not.toThrow()
    const baris = db.prepare('SELECT folder, alat, pola FROM aturan_izin').all()
    expect(baris).toEqual([{ folder: 'C:\\kerja', alat: 'Bash', pola: 'npm *' }])
    // Pola yang sama tidak dobel.
    expect(() =>
      db
        .prepare(
          "INSERT OR IGNORE INTO aturan_izin (folder, alat, pola) VALUES ('C:\\kerja', 'Bash', 'npm *')"
        )
        .run()
    ).not.toThrow()
    expect(db.prepare('SELECT COUNT(*) AS n FROM aturan_izin').get()).toEqual({ n: 1 })
  })

  it('jenis cli_claude_custom diterima, jenis karangan tetap ditolak', () => {
    const db = bukaDb(dbV5())
    expect(() =>
      db
        .prepare(
          "INSERT INTO provider (nama, jenis, base_url) VALUES ('Databyte CLI', 'cli_claude_custom', 'https://g.test/anthropic')"
        )
        .run()
    ).not.toThrow()
    expect(() =>
      db.prepare("INSERT INTO provider (nama, jenis) VALUES ('Ngawur', 'cli_ngawur')").run()
    ).toThrow()
  })
})
