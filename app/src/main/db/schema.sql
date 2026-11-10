-- Fungu · struktur data (SQLite)
-- Inti: satu tabel NODE berbentuk pohon. Grup boleh berisi grup/chat, chat selalu ujung.
PRAGMA foreign_keys = ON;

-- Sumber AI: langganan Claude lewat CLI resmi, opencode, gateway OpenAI-compatible, dst.
CREATE TABLE provider (
  id            INTEGER PRIMARY KEY,
  nama          TEXT NOT NULL,                       -- "Claude (langganan)", "Databyte"
  jenis         TEXT NOT NULL CHECK (jenis IN ('cli_claude', 'cli_claude_custom', 'cli_opencode', 'cli_commandcode', 'openai_compat')),
  base_url      TEXT,                                -- gateway: lane Anthropic (cli_claude_custom) atau /v1 (openai_compat)
  model_default TEXT,
  ref_kunci     TEXT,                                -- nama entri simpanan kunci, BUKAN kuncinya (K-24)
  aktif         INTEGER NOT NULL DEFAULT 1           -- 0 = diputuskan: tidak dipakai chat baru (T-040)
);

-- Model milik satu provider. Satu provider boleh punya banyak model (T-040).
CREATE TABLE provider_model (
  id          INTEGER PRIMARY KEY,
  provider_id INTEGER NOT NULL REFERENCES provider(id) ON DELETE CASCADE,
  nama        TEXT NOT NULL,                         -- persis seperti yang dikenal API/CLI
  konteks     INTEGER,                               -- batas konteks (token); NULL = ikut provider
  keluaran    INTEGER,                               -- batas keluaran (token)
  effort      TEXT NOT NULL DEFAULT '[]',            -- JSON daftar level yang didukung model ini
  lain        TEXT,                                  -- JSON untuk pengaturan tambahan (temperature, harga, dst.)
  urutan      INTEGER NOT NULL DEFAULT 0,
  dibuat      TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (provider_id, nama)
);
CREATE INDEX provider_model_provider ON provider_model(provider_id, urutan);

CREATE TABLE node (
  id            INTEGER PRIMARY KEY,
  parent_id     INTEGER REFERENCES node(id) ON DELETE CASCADE,  -- NULL = akar (Second Brain)
  jenis         TEXT NOT NULL CHECK (jenis IN ('grup', 'chat')),
  nama          TEXT NOT NULL,
  ikon          TEXT,
  warna         TEXT,                                -- kosong = ikut induk
  folder_kerja  TEXT,                                -- kosong = ikut induk terdekat yang punya
  bintang       INTEGER NOT NULL DEFAULT 0,          -- masuk "Fokus hari ini"
  dilipat       INTEGER NOT NULL DEFAULT 0,          -- tampil sebagai pratinjau mini di kanvas
  urutan        INTEGER NOT NULL DEFAULT 0,
  geser_x       REAL NOT NULL DEFAULT 0,             -- posisi hasil diseret user, relatif ke tata letak otomatis
  geser_y       REAL NOT NULL DEFAULT 0,
  lebar         INTEGER,                             -- ukuran kartu hasil diatur user (T-092); NULL = bawaan (300)
  tinggi        INTEGER,                             -- tinggi minimum kartu; NULL = mengikuti isi
  sumber_provider_id INTEGER,                        -- grup: sumber AI terakhir dipakai chat di bawahnya (T-091)
  sumber_model       TEXT,
  sumber_effort      TEXT,
  mode_izin          TEXT,                           -- grup: mode izin dipakai chat di bawahnya; chat baru mewarisinya (T-104)
  dibuat        TEXT NOT NULL DEFAULT (datetime('now')),
  diarsip       TEXT                                 -- isi = disembunyikan, tidak dihapus
);
CREATE INDEX node_parent ON node(parent_id, urutan);

-- Aturan pohon: induk harus grup, jadi chat tidak bisa punya isi.
CREATE TRIGGER node_induk_harus_grup_insert BEFORE INSERT ON node
WHEN NEW.parent_id IS NOT NULL AND (SELECT jenis FROM node WHERE id = NEW.parent_id) <> 'grup'
BEGIN SELECT RAISE(ABORT, 'Chat adalah ujung node, tidak bisa punya isi'); END;

CREATE TRIGGER node_induk_harus_grup_update BEFORE UPDATE OF parent_id ON node
WHEN NEW.parent_id IS NOT NULL AND (SELECT jenis FROM node WHERE id = NEW.parent_id) <> 'grup'
BEGIN SELECT RAISE(ABORT, 'Chat adalah ujung node, tidak bisa punya isi'); END;

-- Grup yang sudah berisi tidak boleh diubah jadi chat.
CREATE TRIGGER node_grup_berisi_tetap_grup BEFORE UPDATE OF jenis ON node
WHEN NEW.jenis = 'chat' AND EXISTS (SELECT 1 FROM node WHERE parent_id = NEW.id)
BEGIN SELECT RAISE(ABORT, 'Grup ini masih berisi node lain'); END;

-- Mencegah lingkaran: node tidak boleh dipindah ke dalam keturunannya sendiri.
CREATE TRIGGER node_tanpa_lingkaran BEFORE UPDATE OF parent_id ON node
WHEN NEW.parent_id IS NOT NULL AND (
  WITH RECURSIVE naik(id) AS (
    SELECT NEW.parent_id
    UNION ALL SELECT n.parent_id FROM node n JOIN naik ON n.id = naik.id WHERE n.parent_id IS NOT NULL
  ) SELECT 1 FROM naik WHERE id = NEW.id
)
BEGIN SELECT RAISE(ABORT, 'Node tidak bisa dipindah ke dalam dirinya sendiri'); END;

-- Data jalannya agent. Satu baris per node chat.
CREATE TABLE sesi (
  node_id           INTEGER PRIMARY KEY REFERENCES node(id) ON DELETE CASCADE,
  provider_id       INTEGER NOT NULL REFERENCES provider(id),
  model             TEXT,
  effort            TEXT,                            -- level effort pilihan user; kosong = bawaan model
  status            TEXT NOT NULL DEFAULT 'nunggu'
                    CHECK (status IN ('jalan', 'butuh_kamu', 'nunggu', 'beres', 'kendala')),
  mode_izin         TEXT NOT NULL DEFAULT 'tanya_dulu',
  engine_session_id TEXT,                            -- session_id dari CLI, untuk --resume
  worktree          TEXT,                            -- git worktree khusus chat ini (opsional)
  ringkasan         TEXT,                            -- baris terakhir yang tampil di kartu
  biaya_usd         REAL NOT NULL DEFAULT 0,
  aktif_terakhir    TEXT
);

CREATE TRIGGER sesi_hanya_untuk_chat BEFORE INSERT ON sesi
WHEN (SELECT jenis FROM node WHERE id = NEW.node_id) <> 'chat'
BEGIN SELECT RAISE(ABORT, 'Sesi hanya untuk node chat'); END;

-- Isi percakapan & semua yang dilakukan agent (pesan, thinking, tool, izin, hasil).
CREATE TABLE event (
  id             INTEGER PRIMARY KEY,
  node_id        INTEGER NOT NULL REFERENCES sesi(node_id) ON DELETE CASCADE,
  jenis          TEXT NOT NULL,                      -- pesan_user, teks, thinking, tool_use, tool_result, izin, hasil, error
  isi            TEXT NOT NULL,                      -- JSON mentah dari stream-json
  parent_tool_id TEXT,                               -- terisi kalau datang dari subagent
  waktu          TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX event_node ON event(node_id, id);

-- Pemakaian per giliran (T-051): satu baris tiap giliran agent selesai (opencode: tiap langkah).
-- `sumber` = jenis provider. Dipakai kartu, panel chat, dan chip kuota; biaya_usd 0 = provider tanpa harga.
CREATE TABLE pemakaian (
  id        INTEGER PRIMARY KEY,
  node_id   INTEGER NOT NULL REFERENCES sesi(node_id) ON DELETE CASCADE,
  sumber    TEXT NOT NULL,
  biaya_usd REAL NOT NULL DEFAULT 0,
  token     INTEGER NOT NULL DEFAULT 0,
  waktu     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX pemakaian_node ON pemakaian(node_id, id);
CREATE INDEX pemakaian_waktu ON pemakaian(waktu);

-- Aturan izin tersimpan per folder kerja (T-137, C03): permintaan izin yang cocok
-- dijawab otomatis dengan catatan "aturan proyek". `pola` memakai wildcard `*`
-- (mis. alat `Bash`, pola `npm test *`); unik supaya tidak dobel.
CREATE TABLE aturan_izin (
  id       INTEGER PRIMARY KEY,
  folder   TEXT NOT NULL,
  alat     TEXT NOT NULL,
  pola     TEXT NOT NULL,
  dibuat   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (folder, alat, pola)
);
CREATE INDEX aturan_izin_folder ON aturan_izin(folder);

-- Server MCP milik Fungu (T-140): disuntik ke proses `claude` lewat `--mcp-config`.
-- `nama` jadi kunci di `mcpServers` sekaligus awalan nama tool (`mcp__<nama>__<tool>`).
-- `env` = JSON [{ "kunci": "...", "nilai": "..." } | { "kunci": "...", "ref": "..." }];
-- nilai rahasia hanya menyimpan `ref` ke Windows Credential Manager (K-24).
-- `folder_kerja` NULL = berlaku untuk semua chat; selain itu hanya chat yang folder kerjanya itu.
CREATE TABLE mcp_server (
  id           INTEGER PRIMARY KEY,
  nama         TEXT NOT NULL UNIQUE,
  jenis        TEXT NOT NULL CHECK (jenis IN ('stdio', 'http')),
  perintah     TEXT,                                  -- stdio: executable
  argumen      TEXT NOT NULL DEFAULT '[]',            -- JSON array string
  url          TEXT,                                  -- http
  env          TEXT NOT NULL DEFAULT '[]',            -- JSON array, lihat catatan di atas
  folder_kerja TEXT,
  aktif        INTEGER NOT NULL DEFAULT 1,
  uji          TEXT,                                  -- JSON hasil "Tes koneksi" terakhir
  dibuat       TEXT NOT NULL DEFAULT (datetime('now')),
  diubah       TEXT
);
CREATE INDEX mcp_server_aktif ON mcp_server(aktif, folder_kerja);


-- Folder kerja efektif: ambil dari node sendiri, kalau kosong naik ke induk.
CREATE VIEW node_folder AS
WITH RECURSIVE naik(asal, id, parent_id, folder_kerja, jarak) AS (
  SELECT id, id, parent_id, folder_kerja, 0 FROM node
  UNION ALL
  SELECT naik.asal, n.id, n.parent_id, n.folder_kerja, naik.jarak + 1
  FROM node n JOIN naik ON n.id = naik.parent_id
  WHERE naik.folder_kerja IS NULL
)
SELECT asal AS node_id, folder_kerja FROM naik WHERE folder_kerja IS NOT NULL;

-- Angka status di tiap grup: hitung semua chat di bawahnya, sedalam apa pun.
CREATE VIEW grup_status AS
WITH RECURSIVE turun(grup_id, id) AS (
  SELECT id, id FROM node WHERE jenis = 'grup'
  UNION ALL
  SELECT turun.grup_id, n.id FROM node n JOIN turun ON n.parent_id = turun.id WHERE n.diarsip IS NULL
)
SELECT turun.grup_id, s.status, COUNT(*) AS jumlah
FROM turun JOIN sesi s ON s.node_id = turun.id
GROUP BY turun.grup_id, s.status;
