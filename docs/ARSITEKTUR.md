# Arsitektur Fungu

> **Status sejak 2026-11-10 (K-68):** Fungu adalah **fork ZCode** ([zai-org/ZCode](https://github.com/zai-org/ZCode), Apache-2.0, rilis yang dipakai `v3.17.2`). Kode aplikasi ada di `apps/` dan `packages/` di branch `main` (sejak T-176), bukan di `app/`.
> Bagian **pertama** dokumen ini menjelaskan arsitektur yang berlaku sekarang. Bagian **kedua** (mulai "[Arsitektur Fungu lama](#arsitektur-fungu-lama-legacy)") adalah arsip rancangan aplikasi lama di branch `legacy-fungu` — masih berguna sebagai acuan port kanvas, tapi **bukan** arsitektur aplikasi sekarang.
> Peta titik potong dan aturan sinkron ada di [FORK.md](FORK.md).

## Arsitektur sekarang: fork ZCode

### Stack

| Bagian | Kenyataan | Catatan |
|---|---|---|
| Bahasa | TypeScript, monorepo pnpm | `pnpm@10.33.2`, Node 24 |
| Shell desktop | Electron (`packages/desktop`) | proses utama hanya mengurus jendela & native |
| UI | React + Tailwind (`@zcode/ui`, dipakai juga oleh `packages/web`) | tanpa router; navigasi lewat `tabStore` + `workspaceMainView` |
| Transport | `@zcode/rpc` (Channel RPC, MessagePort/WebSocket) | protokol V4: perintah masuk, proyeksi snapshot/delta keluar |
| Mesin agent | satu proses `zcode-cli` per `workspaceKey` | percakapan yang otoritatif ada di CLI, bukan di renderer |
| Database | milik upstream | Fungu tidak menambah tabel tanpa alasan kuat |

### Model proses

```
Electron App
├─ Main Process                      jendela, dialog native, URL eksternal, supervisi Host
└─ Workspace Window                  satu per jendela
   ├─ Renderer (React)               UI, draf, scroll, fokus; bicara lewat service proxy
   └─ Window Host (satu PID)         satu per jendela, electron utility process
      ├─ workspaceKey A ── stdio ── zcode-cli A
      ├─ workspaceKey B ── stdio ── zcode-cli B
      └─ ControllerProjection        fakta daftar workspace/task
```

Invarian yang **terbukti di kode** (bukan asumsi):

- **satu jendela = satu Window Host** (`packages/desktop/src/main/index.ts:679`),
- **satu `workspaceKey` = maksimal satu CLI per Host** (`packages/services/src/zcode-agent/zcodeAgentService.ts:1578`),
- **satu jendela boleh memegang banyak workspace** (`packages/ui/src/store/tabStore.ts:113` `tabs: WindowTabState[]`; `packages/desktop/src/main/index.ts:676` `windowWorkspaceMap: Map<number, Set<string>>`),
- `workspaceKey = workspaceIdentity?.trim() || workspacePath`.

### Yang ditambahkan Fungu

Satu lapisan navigasi, bukan pembongkaran:

| Bagian | Isi |
|---|---|
| Tampilan baru | nilai baru di `WorkspaceMainView` (`packages/ui/src/app-shell/types.ts:211`) + cabang render di `app-shell/WorkspaceShellLayout.tsx:2778` |
| Kanvas | komponen baru: peta proyek/chat dari data yang sudah ada, bukan query baru |
| Sumber data | `project-sidebar/useProjectTree` untuk daftar proyek/task, `v4/windowControllerTaskListRegistry` untuk aktivitas (`activity.phase`, `pendingInteractions`) |
| Status | diturunkan dari data upstream (`running`/`waiting`/`error`/`completed`); agregat per proyek dihitung Fungu sendiri |

Alasannya ada di [FORK.md](FORK.md): mengganti sidebar menyentuh 93 berkas pengimpor, sedangkan menambah view hanya 3–6 berkas.

### Build & jalankan

```bash
# sekali saja
PATH="$SHIM:$PATH" pnpm bootstrap
# setiap kali kerja
PATH="$SHIM:$PATH" ZCODE_DATA_BASE_DIR=<folder data dev> pnpm dev:desktop
```

Detail `$SHIM`, perintah, dan jebakan jaringan: [FORK.md → Perintah harian](FORK.md#perintah-harian-sudah-terbukti-jalan-di-mesin-ini).

### Atribusi

Kode upstream berlisensi Apache-2.0. `LICENSE`, `NOTICE.md`, dan `THIRD-PARTY-NOTICES.md` wajib dipertahankan; Fungu adalah karya turunan dan tidak boleh mengaku disponsori Z.ai.

---

# Arsitektur Fungu lama (legacy)

> Arsip. Menggambarkan aplikasi `app/` di branch `legacy-fungu`. Jangan dijadikan patokan untuk kode baru; dipakai kalau menyalin logika kanvas.

## Stack

| Bagian | Pilihan | Catatan |
|---|---|---|
| Shell aplikasi | Electron | Desktop Windows dulu |
| UI | React + TypeScript | Kanvas node tree mengikuti `design/acuan/Fungu Node Tree.html` |
| Proses agent | `child_process.spawn` (pipe stdin/stdout) | Untuk mode stream-json. `node-pty` + xterm.js hanya untuk terminal opsional |
| Database | SQLite lewat `node:sqlite` bawaan Electron 45 (Node 24) | Tanpa modul native. Skema di `app/src/main/db/schema.sql` (K-15) |
| Rahasia | Electron `safeStorage` (DPAPI di Windows) → berkas `rahasia.bin` di folder data Fungu | DB hanya menyimpan `ref_kunci` (K-24) |
| Isolasi kerja | `git worktree` per chat (opsional) | Supaya beberapa agent bisa mengubah repo yang sama tanpa bentrok. Lokasi dan aturan pembersihan: K-20 |

## Gambaran besar

```
┌──────────── Renderer (React) ────────────┐
│ Kanvas node tree  │  Panel chat           │
└────────▲──────────┴──────────▲────────────┘
         │ IPC (node, sesi, event, izin)
┌────────┴───────── Main process ──────────┴┐
│ Repo data (SQLite)                         │
│ Pengelola sesi ── adapter per provider:    │
│   • cli_claude      → spawn `claude`       │
│   • cli_claude_custom → `claude` + env     │
│   • cli_opencode    → spawn `opencode`     │
│   • cli_commandcode → spawn CLI-nya        │
│   • openai_compat   → loop agent bawaan    │
│ Server izin (MCP/hook) ← dipanggil CLI     │
└────────────────────────────────────────────┘
```

Semua adapter menerjemahkan output-nya ke **satu format event Fungu**, lalu event itu disimpan ke tabel `event` dan dikirim ke UI. Dengan begitu, UI tidak perlu tahu provider mana yang dipakai.

## IPC main ↔ renderer

- Renderer tidak memanggil `ipcRenderer` langsung. Preload memasang `window.fungu` berisi fungsi tetap; tiap fungsi memanggil **satu kanal tetap**, jadi renderer tidak bisa memilih kanal sendiri.
- Nama kanal dan bentuk API ada di `app/src/shared/ipc.ts` (`KANAL`, `ApiFungu`).
- Kanal sekarang:

| Kanal | Isi |
|---|---|
| `node:pohon`, `node:ambil` | baca node |
| `node:buat`, `node:ubah`, `node:pindah`, `node:arsip`, `node:pulihkan`, `node:hapus` | ubah pohon |
| `node:status-grup` | angka status di bawah satu grup |
| `node:daftar-chat` | satu halaman (30) chat di bawah grup untuk tab Aktif/Beres/Arsip, dengan saringan nama dan jumlah per tab (K-16) |
| `sesi:ambil`, `sesi:daftar`, `sesi:ubah` | data sesi |
| `sesi:kirim`, `sesi:hentikan` | kirim pesan user (membuat sesi bila belum ada, provider/model dipilih per chat) dan hentikan agent (K-26) |
| `izin:jawab` | jawab permintaan izin agent (T-033) |
| `folder:pilih` | dialog Windows untuk memilih folder kerja chat |
| `folder:ada` | dari daftar path, mana yang masih berupa folder di disk (T-069) |
| `berkas:buka` | buka berkas yang disebut di jawaban agent: path wajib di dalam folder kerja chat, lalu dibuka di editor (argv, tanpa shell) atau Explorer (K-36) |
| `event:daftar` | riwayat satu chat (terlama dulu, `setelah`/`batas`) |
| `event:baru` | **main → renderer**: satu event baru untuk panel chat, termasuk delta teks yang tidak disimpan |
| `chat:buka`, `chat:dibuka` | **main → renderer** buka chat (klik notifikasi); **renderer → main** lapor chat yang sedang terbuka (K-23) |
| `provider:daftar`, `provider:buat`, `provider:ubah`, `provider:hapus` | kelola sumber AI. Kunci API tidak pernah dikirim ke renderer; UI hanya menerima `ada_kunci` (K-24) |
| `provider:tes` | uji provider custom lewat Claude CLI: satu permintaan yang wajib memakai alat `Read`, hasilnya `siap` / `alat_dibuang` / `gagal` (T-076) |
| `login-claude:mulai`, `login-claude:batal`, `login-claude:salin-tautan` | login Claude dari kartu galat: menjalankan `claude auth login` resmi, batal, dan menyalin tautan sign-in (T-108, K-54) |

- **Semua argumen dicek di main** (`app/src/main/ipc/validasi.ts`): renderer dianggap tidak dipercaya. Nilai asing ditolak dengan pesan Bahasa Indonesia, bukan diteruskan ke SQL.
- Handler hanya membaca kolom yang memang boleh diubah UI; kolom lain diabaikan.
- `contextIsolation` + `sandbox` tetap aktif, `nodeIntegration` mati.

## Claude lewat CLI resmi

Claude dijalankan headless, satu proses per giliran atau dibiarkan hidup dengan input stream:

```
claude -p --output-format stream-json --input-format stream-json --verbose
       --include-partial-messages --forward-subagent-text
       [--resume <engine_session_id>] [--permission-mode <mode>] [--model <alias>] [--effort <level>]
       --permission-prompt-tool stdio
```

Satu pesan user = satu baris di stdin:

```json
{"type":"user","message":{"role":"user","content":"halo"}}
```

Diverifikasi di mesin dev: `claude 2.1.314` (Claude Code). Tiga hal yang tadinya ditandai ⚠️ sudah terjawab:
- `--input-format stream-json` **ada** (hanya dengan `--print`): satu baris JSON per pesan di stdin, prosesnya tetap hidup menunggu baris berikutnya.
- Untuk meneruskan teks subagent: `--forward-subagent-text` (teks dan thinking subagent ikut keluar sebagai pesan `assistant`/`user` dengan `parent_tool_use_id` terisi).
- Nama event: lihat tabel "Event yang dibaca" di bawah.

**Jangan pakai `--bare`.** Opsi itu melewati login langganan: menurut `--help` 2.1.314, ia melewati pembacaan keychain dan OAuth, jadi autentikasi hanya lewat `ANTHROPIC_API_KEY`.

### Adapter `cli_claude` (kode)

`app/src/main/agent/claude/`:
- `parser.ts`: fungsi murni. `parseBaris` mengubah satu baris NDJSON jadi event (jenis Fungu + `session_id`, model, `parent_tool_id`); baris rusak atau bukan objek → `ok: false`, tipe asing → jenis `lain`. `PemecahBaris` merangkai potongan stdout jadi baris utuh.
- `adapter.ts`: `AdapterClaude` men-spawn `claude` (argumen dari `susunArgumen`, tanpa `--bare`), menulis pesan user sebagai baris JSON ke stdin, dan menyimpan tiap baris ke `event` lewat `tambahEvent`.
- Jenis `event.jenis`: `sistem`, `stream`, `teks`, `thinking`, `tool_use`, `tool_result`, `pesan_user`, `hasil`, `kuota`, `error`, `lain`. Satu baris `assistant` = satu event (jenis `tool_use` bila ada blok tool, lalu `teks`, lalu `thinking`); `isi` selalu objek mentah utuh.
- Delta `stream_event` **tidak disimpan** (ribuan baris per jawaban); `onEvent` tetap menerimanya untuk teks bertahap di UI. Nyalakan dengan `simpanStream`.
- Baris rusak, kode keluar bukan 0, dan gagal spawn disimpan sebagai event `error`.
- Adapter mengisi `sesi.engine_session_id`, `sesi.model`, dan `sesi.status` (lewat `agent/perubahan-status.ts`, aturan di K-19). Biaya dan token dicatat per giliran ke tabel `pemakaian` (K-27).
- `--resume`: `susunArgumen({ lanjutDari })` menambah `--resume <engine_session_id>`. `AdapterClaude.hentikan()` membunuh pohon proses (Windows: `taskkill /pid N /T /F`), mencatat event `sistem` `dihentikan_user`, dan melaporkan keluar tanpa kode paksa sehingga status jadi `nunggu`, bukan `kendala`.
- `agent/pengelola-sesi.ts` (`PengelolaSesi`): satu proses aktif per chat. `kirim(nodeId, isi)` memakai proses hidup, atau men-spawn baru dengan `--resume` bila `sesi.engine_session_id` sudah ada. `hentikan(nodeId)` dan `hentikanSemua()`.

### Event yang dibaca

| Event stream-json | Dipakai untuk |
|---|---|
| `system` / `init` | `session_id` (simpan ke `sesi.engine_session_id`), model, daftar tool |
| `system` / `hook_started`, `hook_response` | Hook sedang jalan atau selesai (berguna saat izin lewat hook) |
| `rate_limit_event` | Sisa kuota: `rate_limit_info` (persen terpakai, waktu reset) |
| `stream_event` (text delta, thinking delta) | Teks dan "cara mikir" yang muncul bertahap |
| `assistant` berisi `tool_use` | Kartu tool. `parent_tool_use_id` terisi berarti datang dari subagent |
| `user` berisi `tool_result` | Hasil tool, misalnya ✓/✕ dan output |
| `system` / `api_retry` | Indikator "mencoba lagi" |
| `result` | Akhir giliran: `total_cost_usd`, `duration_api_ms`, `stop_reason`, `usage`. Juga mengubah status |

Event mentah disimpan apa adanya di `event.isi` (JSON), supaya tampilan baru bisa dibuat nanti tanpa kehilangan data.

### Izin

Permintaan izin dari CLI diteruskan ke Fungu lewat `--permission-prompt-tool stdio` (K-48): CLI mengirim `control_request` (`can_use_tool`) di stdout dan menunggu `control_response` di stdin. Alurnya: Kartu izin boleh membawa pilihan "jangan tanya lagi" dari `permission_suggestions` (dikirim balik sebagai `updatedPermissions`), dan mode izin per chat (`sesi.mode_izin`) diteruskan lewat `--permission-mode` atau `set_permission_mode` (K-49).
1. Fungu menyimpan event `izin`.
2. Status chat berubah jadi `butuh_kamu`.
3. Kartu "Boleh / Jangan dulu" muncul di panel chat.
4. Jawaban user dikirim balik ke CLI.

Catatan hasil verifikasi 2.1.314:
- `--permission-mode` menerima: `acceptEdits`, `auto`, `bypassPermissions`, `manual`, `dontAsk`, `plan`.
- `--permission-prompts host|none` mengatur siapa yang menjawab prompt izin di mode `--print` (default `host`, yaitu Fungu).
- Hook `PermissionRequest` menjawab lewat `hookSpecificOutput.decision.behavior` = `allow`/`deny` (boleh sekaligus `updatedInput`). Exit code 2 **tidak** dipakai untuk hook ini.

Hook lain, seperti `Notification` dan `Stop`, bisa dipakai sebagai sinyal status tambahan.

### Server MCP

`--mcp-config <json>` menerima JSON (boleh juga path berkas) berbentuk `.mcp.json`:
`{ "mcpServers": { "<nama>": { "command": …, "args": […], "env": {…} } } }` untuk stdio,
atau `{ "type": "http", "url": …, "headers": {…} }` untuk server jauh.

Yang perlu diingat saat menyambungkan (diverifikasi di CLI 2.1.321):
- Tanpa `--strict-mcp-config`, server dari `--mcp-config` **digabung** dengan server milik user (`~/.claude.json`, `.mcp.json` proyek), jadi Fungu tidak perlu menyalin apa pun.
- Server dari `--mcp-config` disambungkan **asinkron**: di mode `-p` sekali jalan, giliran bisa selesai sebelum server siap. Karena Fungu menjaga satu proses per chat, server sempat tersambung sebelum pesan pertama dan tool langsung dipakai; sudah diuji nyata (tool `mcp__…` benar-benar dipanggil dari panel chat).
- Daftar tool MCP tidak selalu ikut di baris `init`; CLI baru memuatnya saat model mencari tool. Jadi "server tersambung" tidak bisa disimpulkan dari `init` saja — itu sebabnya layar pengaturan punya tes `initialize` + `tools/list` sendiri.
- `tools/list` wajib menyertakan `inputSchema` tiap tool; server tanpa itu ditolak CLI (galat "Invalid result for tools/list") walau sambungannya sukses.

## Status chat

| Status | Kapan |
|---|---|
| `jalan` | Proses agent sedang menghasilkan output atau menjalankan tool |
| `butuh_kamu` | Ada permintaan izin yang belum dijawab |
| `nunggu` | Giliran agent selesai (`result`) dan sekarang giliran user, atau chat baru dibuat |
| `beres` | User menandai chat selesai |
| `kendala` | Error, kuota habis, atau proses mati tidak normal |

Pemetaan ada di `app/src/main/agent/status.ts` (fungsi murni `petakanStatus`); rincian kasus tepi di K-19. `terapkanStatus` menyimpan hasilnya, dan `padaStatusBerubah` memberi tahu bagian lain (notifikasi T-050, kanvas).

Status grup **tidak disimpan**. Status grup dihitung dari semua chat di bawahnya (view `grup_status`).

## Model data

Sumber kebenaran: [`app/src/main/db/schema.sql`](../app/src/main/db/schema.sql). Ringkasannya:

- **`node`** adalah pohon (`parent_id`), dengan `jenis` = `grup` | `chat`. Kolom lainnya:
  - tampilan: `ikon`, `warna`;
  - folder kerja: `folder_kerja`, diturunkan dari induk lewat view `node_folder`;
  - status kanvas: `bintang`, `dilipat`, `geser_x/y` (posisi hasil diseret, relatif ke tata letak otomatis);
  - ukuran kartu (T-092): `lebar`, `tinggi` (px, NULL = bawaan 300 × mengikuti isi); tinggi dipakai sebagai minimum.
  - `sumber_provider_id/model/effort` (grup): sumber AI terakhir yang dipakai kirim pesan di bawahnya, jadi bawaan chat baru (T-091, skema v7);
  - `mode_izin` (grup): mode izin terakhir yang dipakai chat di bawahnya. Dicari dari induk terdekat ke atas; chat baru memakainya saat `sesi` pertamanya dibuat (T-104, skema v9);
  - arsip: `diarsip`. Chat `beres` lebih dari 7 hari diarsip otomatis saat aplikasi mulai dan tiap jam (`db/arsip-otomatis.ts`); waktu beres = `sesi.aktif_terakhir`, yang diisi ulang tiap ganti status. `node:pulihkan` mengosongkan `diarsip` dan mengubah `beres` jadi `nunggu` (K-18).
- **`sesi`**: satu baris per node chat. Isinya `provider_id`, `model`, `status`, `mode_izin`, `engine_session_id`, `worktree`, `ringkasan` (baris terakhir di kartu), dan `biaya_usd`. `mode_izin` milik chat itu sendiri; chat baru memulainya dari `node.mode_izin` grup induk (T-104), dan setiap perubahan mode ikut mencatat bawaan baru di grup.
- **Lampiran pesan** (T-103) tidak punya tabel: berkasnya ditulis ke `%APPDATA%/fungu/lampiran/<node_id>/`, sedangkan keterangannya (nama, ukuran, jalur, jenis, thumbnail kecil) disimpan di JSON event `pesan_user` — isi base64 gambar besar tidak masuk database.
- **`event`**: semua kejadian di satu chat. Kolomnya `jenis`, `isi` (JSON mentah), dan `parent_tool_id` (untuk subagent).
- **`provider`**: kolomnya `jenis`, `base_url`, `model_default`, dan `ref_kunci`.
- **`pemakaian`** (skema v4, K-27): satu baris per giliran agent selesai (opencode: per langkah) berisi `node_id`, `sumber` (jenis provider), `biaya_usd`, `token`, dan `waktu`. Sumber angka kartu, kepala panel chat, dan chip kuota. `sesi.biaya_usd` tetap jadi total biaya per chat. Kuota tidak punya tabel: dibaca dari event `kuota` terbaru.
- **`mcp_server`** (skema v10, T-140): server MCP milik Fungu. Kolomnya `nama` (unik, jadi kunci `mcpServers` sekaligus awalan tool `mcp__<nama>__…`), `jenis` (`stdio` | `http`), `perintah`/`argumen` (stdio), `url` (http), `env` (JSON `[{kunci, nilai|ref}]`; untuk http dipakai sebagai header), `folder_kerja` (NULL = semua chat), `aktif`, dan `uji` (JSON hasil "Tes koneksi" terakhir).
  - Nilai rahasia env **tidak** masuk database: yang disimpan hanya `ref` ke Credential Manager (`rahasia/simpanan.ts` → `refMcp(serverId, kunci)`), sesuai K-24.
  - Config disusun murni di `main/mcp/konfig.ts` (cakupan folder + redup rahasia), disambungkan ke repo + simpanan kunci di `main/mcp/aktif.ts`, lalu dikirim `pengelola-sesi.ts` sebagai `--mcp-config`.
  - Tanpa `--strict-mcp-config`, jadi server yang user pasang sendiri lewat CLI tetap jalan. Server dari `~/.claude.json` dan `<folder>/.mcp.json` hanya **ditampilkan** (read-only) lewat `main/mcp/dari-cli.ts`.
  - Tes koneksi (`main/mcp/uji.ts`) melakukan `initialize` + `tools/list` sungguhan (stdio via spawn, http via POST, jawaban JSON atau SSE), jadi status di layar bukan tebakan.

- **`aturan_izin`** (skema v10, T-137): aturan izin proyek untuk jawaban otomatis (GAP-FITUR C03). Kolom: `folder` (folder kerja proyek), `alat` (mis. `Bash`), `pola` (perintah dengan wildcard `*`, mis. `npm test *`; `*` sendirian = boleh selalu untuk alat itu), unik per (folder, alat, pola). Dicocokkan di main oleh `agent/izin/otomatis.ts` sebelum kartu izin ditampilkan; jawabannya dicatat sebagai event `izin_jawab` berisi `otomatis: 'aturan' | 'sesi'` yang tampil sebagai catatan "Diizinkan otomatis" di aliran (C05). "Selalu izinkan (chat ini)" (C10) tidak tersimpan di DB: hanya set di memori main per node, hilang saat agent berhenti/keluar. Perintah berbahaya (C04, daftar di `shared/izin-aturan.ts`) tidak pernah dijawab otomatis dan ditandai merah di kartu izin.

Aturan pohon dijaga oleh trigger SQLite (sudah dites):
- Induk harus grup.
- Tidak boleh ada lingkaran.
- Grup yang masih berisi tidak bisa diubah jadi chat.
- Sesi hanya untuk node chat.

**Cara database dibuka** (`app/src/main/db/koneksi.ts`):
- Berkas: `%APPDATA%/fungu/fungu.db` (lewat `app.getPath('userData')`).
- Pragma tiap koneksi: `foreign_keys = ON`, `busy_timeout = 5000`, `journal_mode = WAL`.
- Versi skema disimpan di `PRAGMA user_version`.
  - Database baru → `schema.sql` dijalankan apa adanya, `user_version` = `VERSI_SKEMA`.
  - Database lama → migrasi bernomor di `db/migrasi/index.ts` dijalankan berurutan, satu transaksi per langkah.
  - `user_version` lebih besar dari aplikasi → tolak dan minta user memperbarui Fungu.
- `schema.sql` diimpor sebagai teks (`?raw`), jadi ikut masuk bundel main — tidak perlu menyalin berkas `.sql` saat build.
- Repo per tabel: `node-repo.ts`, `sesi-repo.ts`, `event-repo.ts`, `mcp-repo.ts`. Query lewat pembantu `barisSatu`/`barisBanyak`/`jalankan` di `koneksi.ts` (pernyataan di-cache per SQL).

## Provider lain

- **opencode:** CLI-nya punya output JSON (NDJSON). Rinciannya di [opencode](#opencode).
- **commandcode:** CLI-nya punya output JSON (NDJSON + baris hasil akhir). Rinciannya di [commandcode](#commandcode).
- **openai_compat:** loop agent bawaan Fungu.
  - Memanggil `POST {base_url}/chat/completions` dengan `stream: true` dan tool sederhana: `baca_berkas`, `tulis_berkas`, `daftar_berkas`, `jalankan_perintah` — semuanya di dalam folder kerja. Menulis dan menjalankan perintah mengikuti mode izin chat (`sesi.mode_izin`): Manual menanya, Accept edits hanya menanya untuk perintah shell, Plan menolak keduanya, Auto tanpa tanya (`keputusanIzin`, K-56).
  - Kunci diambil dari simpanan terenkripsi (`rahasia.bin`, K-24) berdasarkan `ref_kunci`.
  - Kode di `app/src/main/agent/openai/`: `parser.ts` (SSE + delta), `alat.ts` (definisi + eksekutor, path dijaga), `riwayat.ts` (percakapan disusun ulang dari tabel `event`), `adapter.ts` (loop API → alat → API, maks 24 langkah, bisa dihentikan).
  - Event yang disimpan berbentuk sama dengan Claude (`teks`, `thinking`, `tool_use`, `tool_result`, `hasil`, `error`, `izin`), jadi panel chat dan pemetaan status dipakai bersama.

### Provider custom lewat Claude CLI (T-075)

Dua cara memakai provider custom. Bedanya bukan jumlah model, tapi siapa yang menjalankan agent:

| Jalur | Yang menjalankan agent | Kapan dipakai |
|---|---|---|
| `openai_compat` | loop bawaan Fungu (`agent/openai/`) | gateway hanya punya `/chat/completions`, atau lane Anthropic-nya tidak meneruskan `tools` |
| `cli_claude_custom` | binary `claude` milik user | gateway punya lane Anthropic yang benar — dapat semua tool, izin, subagent, dan ringkas konteks milik Claude Code |

**Dukungan `tools` itu per-lane dan per-model, bukan per-vendor.** Diukur 2026-11-05 (skrip di `scripts/spike-gateway/`):

- Databyte **`/anthropic`** → `tools` diteruskan (`tool_use` keluar, ada blok `thinking`). Diuji penuh: `claude -p --allowedTools Read` dengan `MiniMax-M3` membaca berkas sungguhan (`num_turns: 2`).
- Databyte **`/gateway`** → `tools` dibuang; model malah menjawab "alat tidak tersedia". Lane ini OpenAI-compat saja.
- Kenari (`https://kenari.id`) → `tools` diteruskan (`deepseek-v4-1-flash`).
- Nama model di lane `/anthropic`: `MiniMax-M3`, `minimax-m3`, `DeepSeek-V4.1-Flash`, `deepseek-v4.1-flash` jalan; `Claude-Sonnet-5.5`, `Kimi-K3`, `GLM-5.3-Flash` hanya menjawab teks.
- `count_tokens` → 404 di Databyte. Bukan penghalang; CLI tetap jalan.

**Kontrak env** (meniru `customclaude.cmd` milik user):

```
ANTHROPIC_BASE_URL          base URL lane Anthropic, TANPA /v1 (CLI menambah /v1/messages sendiri)
ANTHROPIC_AUTH_TOKEN        kunci dari rahasia.bin (ANTHROPIC_API_KEY juga diisi)
ANTHROPIC_MODEL             model pilihan user
ANTHROPIC_DEFAULT_OPUS_MODEL, ..._SONNET_MODEL, ..._HAIKU_MODEL, ANTHROPIC_SMALL_FAST_MODEL
                            semua ke model pilihan, supaya subagent dan tugas latar tidak menembak model lain
CLAUDE_CODE_MAX_CONTEXT_TOKENS   dari kolom konteks model di pengaturan provider
CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1
```

Env dipasang **per proses** (`spawn` diberi `env` sendiri), jangan diwariskan ke provider langganan (K-03).

**Kode (T-075):**

- `app/src/main/agent/claude/env-custom.ts` — `envProviderCustom()` (murni) menyusun env di atas: semua nama yang diawali `ANTHROPIC_`, `CLAUDE_CODE_`, `CLAUDE_` dari env induk **dibuang** dulu (kredensial langganan tidak boleh ikut ke gateway), lalu diisi nilai provider. `baseUrlCli()` membuang `/` di ujung dan `/v1`.
- `AdapterClaude` menerima `env` dan `sumber` (jenis yang dicatat di tabel `pemakaian`; default `cli_claude`).
- `pengelola-sesi.ts` memakai pabrik `cli_claude_custom`: butuh `provider.base_url`, model (sesi → model pertama provider), dan kunci dari `rahasia.bin`; yang kurang dilaporkan sebagai `kendala` dengan pesan jelas.
- `--effort` hanya diteruskan kalau levelnya dikenal CLI (`low`, `medium`, `high`, `xhigh`, `max`). Level lain milik gateway (mis. `on`/`off`) diabaikan, karena CLI menolak seluruh perintah kalau levelnya asing.
- `provider.jenis` mengenal `cli_claude_custom` sejak **skema v6**. CHECK di SQLite tidak bisa diubah, jadi migrasi v6 membangun ulang tabel `provider` dengan `PRAGMA foreign_keys = OFF` (kalau FK menyala, `DROP TABLE` akan menghapus `provider_model` lewat CASCADE).
- Layar ⚙️ Sumber AI: provider custom baru memilih **jalur** dulu (Lewat Claude CLI / Langsung OpenAI-compatible); setelah tersimpan, jalurnya tidak bisa diganti.

**Tes alat (T-076).** `app/src/main/agent/claude/uji-provider.ts` menguji satu provider tanpa harus memulai chat: berkas berisi token acak ditulis di folder sementara, lalu `claude -p "…" --allowedTools Read --output-format json` dijalankan dengan env provider yang sama seperti chat. Putusan:

| Hasil | Arti |
|---|---|
| `siap` | token ada di jawaban → `tools` diteruskan, provider layak dipakai |
| `alat_dibuang` | model menjawab tapi berkas uji tidak terbaca → lane itu membuang `tools`; pakai `openai_compat` atau lane lain |
| `gagal` | CLI keluar bukan nol, `is_error`, atau keluarannya tak dikenali (kunci salah, model tidak ada, dst.) |

Kuncinya dibaca di main dari `rahasia.bin`; renderer tidak pernah menerimanya. Satu uji butuh ±20 detik (satu giliran CLI sungguhan), batas waktunya 150 detik.


### opencode

Diverifikasi di mesin dev: `opencode v2.0.18`.

```
opencode run --format json "pesan"
opencode run --session <ses_id> --format json "pesan lanjutan"
```

- `--format json` = NDJSON, satu objek per baris. `--standalone` pakai server privat.
- Lanjut: `--continue`/`-c`, `--session`/`-s <id>`, `--fork`. Lain: `--model provider/model`, `--agent`, `--thinking`, `--auto`.

Bentuk baris:
```
{"type":"step_start","timestamp":…,"sessionID":"ses_…","part":{…}}
{"type":"text","timestamp":…,"sessionID":"ses_…","part":{"type":"text","text":"…","time":{"start":…,"end":…}}}
{"type":"tool_use","timestamp":…,"sessionID":"ses_…","part":{"type":"tool","id":"call_…","tool":"read","state":{"status":"completed","input":{…},"output":"…"}}}
{"type":"step_finish","timestamp":…,"sessionID":"ses_…","part":{"type":"step-finish","reason":"tool-calls","cost":0,"tokens":{"input":13446,"output":51,"reasoning":0,"cache":{"read":0,"write":0}}}}
```

- `part.type` yang ada: `step-start`, `text`, `tool`, `reasoning`, `file`, `patch`, `snapshot`, `error`.
- Token + biaya ada di `step_finish`, satu per langkah → jumlahkan untuk satu giliran (isi `sesi.biaya_usd`).
- Teks datang **utuh per blok**, bukan per karakter. Untuk teks bertahap pakai server.

Mode server (untuk teks bertahap + izin interaktif):

```
opencode serve --port 4096 --hostname 127.0.0.1
```

- Spesifikasi OpenAPI di `GET /doc`.
- SSE: `GET /event` (event pertama `server.connected`, lalu bus event) dan `GET /global/event`.
- Event penting: `message.part.updated` (teks/thinking/tool bertahap), `session.idle` (giliran selesai), `permission.asked`, `permission.replied`.
- Kirim pesan: `POST /session/:id/message` (tunggu) atau `POST /session/:id/prompt_async` (204, tanpa tunggu).
- Jawab izin: `POST /session/:id/permissions/:permissionID`. Hentikan: `POST /session/:id/abort`.

### Adapter `cli_opencode` (kode)

`app/src/main/agent/opencode/` (pilihan: `run --format json`, bukan `serve`; teks bertahap dan izin interaktif lewat server menyusul bila perlu):
- `parser.ts`: `parseBarisOpencode` (murni, hasilnya `EventClaude` yang sama dengan parser Claude supaya `petakanStatus` dipakai bersama) dan `biayaLangkah`. Pemetaan: `step_start` dan `step_finish` berhenti `tool-calls` → `sistem`; `text` → `teks`; `reasoning` → `thinking`; `tool_use` → `tool_use` (hasil tool ada di baris yang sama); `step_finish` dengan alasan lain (`stop`) → `hasil`; `error` → `error`; sisanya `lain`.
- `adapter.ts`: `AdapterOpencode` = **satu proses per giliran**. Pesan lewat argumen (`run --format json [--session <id>] [--model p/m] [--auto] -- <pesan>`; `--` diuji: pesan berawalan `-` aman), stdin langsung ditutup. Giliran berikutnya = adapter baru dengan `lanjutDari` = `sesi.engine_session_id`. Mengisi `engine_session_id` (dari `sessionID`), `model`, `biaya_usd` (jumlah `cost` tiap `step_finish`), dan status lewat `terapkanStatus`. `hentikan()` memakai `bunuhPohonAsli`.
- `perintah.ts`: `cariOpencode`. Di Windows `opencode` adalah shim `opencode.cmd` yang tidak bisa di-spawn tanpa shell, dan memakai shell membuat pesan user ditafsirkan shell. Jadi dicari `.exe` yang dipanggil shim itu.
- Galat nyata (diuji di mesin dev, sesi tidak ada): satu baris `{"type":"error","sessionID":"","error":{"type":"unknown","message":"…"}}`, proses keluar kode 1.
- Belum ada pengelola sesi untuk opencode (`PengelolaSesi` masih khusus Claude) dan uji asap dengan model sungguhan dilewati (memakai login langganan/biaya user).

### commandcode

Diverifikasi di mesin dev: `commandcode v1.47.0` (help-nya menyebut dirinya `cmd`).

```
commandcode -p "pesan" --output-format json
commandcode -p "pesan" --output-format json --no-session --trust
```

- `-p` = headless. `--output-format json` = NDJSON event, ditutup satu baris hasil akhir.
- Lanjut: `-c` (terakhir), `-r <nama>`, `--session <path|id>`, `--fork-session`. Lain: `-m/--model`, `--effort`.
- Izin: `--permission-mode standard|plan|auto-accept`, `--yolo`, `-t/--trust`.
- **Wajib login** (`cmd login`). Tanpa login: `401` lalu baris hasil `subtype:"error"`.

Bentuk baris:
```
{"type":"event","event":{"type":"run_start","sessionId":"…"}}
{"type":"event","event":{"type":"text_delta","delta":"…"}}
{"type":"event","event":{"type":"tool_running","toolCallId":"…","toolName":"…","description":"…"}}
{"type":"event","event":{"type":"tool_completed","toolCallId":"…","toolName":"…","result":"…","isError":false}}
{"type":"result","subtype":"success","sessionId":"…","usage":{…},"durationMs":1234,"finalText":"…"}
```

Event (`event.type`) yang ada, dari kode `cli.mjs` v1.47.0:
- jalan: `run_start`, `turn_start`, `message_start`, `model_request_start`, `model_request_end`, `model_trace`, `turn_end`, `run_end`, `run_error`, `interrupted`
- teks: `text_delta` (`{delta}`), `message_update`, `thinking_start`, `thinking_delta`, `thinking_end`
- tool: `tool_queued` (`{toolCallId,toolName,input}`), `tool_running`, `tool_completed` (`{result,isError}`), `tool_errored`, `tool_denied`
- subagent: `subagent_start` (`{toolCallId,subagentType,description,background}`), `subagent_stop`
- lain: `notice` (`{level,message}`), `compaction_done`, `session_titled`, `permission_mode_changed`, `stream_restart`, `continuation_recovery`

`run_end.result` berisi `finalText`, `stopReason`, `turnCount`, `usage` (`inputTokens`, `outputTokens`, `cacheReadTokens`, `cacheWriteTokens`), `systemPromptTokens`. Baris `result` terakhir menambahkan `subtype`, `durationMs`, `error`. → sinyal status yang lebih kaya daripada Claude, termasuk delta teks.

### Adapter `cli_commandcode` (kode)

`app/src/main/agent/commandcode/` (pola sama dengan opencode, satu proses per giliran):
- `parser.ts`: `parseBarisCommandcode` (murni; `text_delta` → `stream`, `tool_queued` → `tool_use`, `tool_completed`/`tool_errored`/`tool_denied` → `tool_result`, `run_error` → `error`, `result` → `hasil`, `run_end` → `sistem`). `nextState` di `run_end` dibuang.
- `adapter.ts`: `AdapterCommandcode`. Pesan lewat **stdin** (`-p` tanpa teks), karena CLI tidak mengenal `--` dan pesan berawalan `-` gagal bila lewat argumen. `--session <id>` untuk lanjut. Belum login → event `error` `belum_login` + status `kendala`.
- `perintah.ts`: `cariCommandcode` (Windows: shim `.cmd` → `node` + `index.mjs`).
- Diverifikasi asli hanya untuk kasus belum login (kode keluar 3). Event `text_delta`/tool/`result` sukses belum diverifikasi (T-064).

## Panel chat

`app/src/renderer/chat/` (T-032, K-22):
- `pesan.ts`: fungsi murni. `uraiEvent` mengubah satu baris `event` jadi balon user/teks/thinking, kartu tool, kartu diff, atau kotak galat. `susunPesan` menyusun riwayat dan menempelkan `tool_result` ke kartu tool lewat `tool_use_id`. `diffBaris` menghitung diff baris dengan LCS sederhana (dipakai `Edit`/`MultiEdit`). `uraiDelta`/`tambahDelta` menumbuhkan balon dari `stream_event`/`text_delta`.
- `PanelChat.tsx`: memuat riwayat lewat `event:daftar`, berlangganan `event:baru`, menggambar aliran pesan + indikator "sedang mengerjakan…", komposer dengan chip sumber AI/model/effort/mode izin, antrean pesan, dan lampiran (T-103: tempel gambar Ctrl+V, unggah/seret berkas).
- Lampiran (T-103): renderer membaca berkas + membuat thumbnail kecil (`chat/lampiran-ui.ts`), main memeriksa bentuk/ukuran lalu menulisnya ke folder data Fungu (`agent/lampiran.ts`). Isi berkas teks pendek ditempel ke pesan; gambar dikirim sebagai blok `image` (base64) untuk provider Claude dan hanya disebut path-nya untuk provider lain. Keterangan lampiran dicatat di event `pesan_user` dan ditampilkan di balon user.
- Chip mode izin membaca `sesi.mode_izin`; sebelum chat punya sesi, nilainya datang dari `node:mode-izin` (warisan grup, T-104).
- Panel ini menumpang aside kanan di `Kanvas.tsx`, bergantian dengan panel daftar chat (T-059): yang tampil adalah panel chat bila ada chat terpilih.
- Main menyiarkan event lewat bus `agent/arus-event.ts`; ketiga adapter memanggil `umumkanEvent` saat menyimpan event, dan adapter Claude juga menyiarkan delta `stream` yang tidak disimpan.

## Animasi kanvas (patokan dari mockup)

- Elemen node **dipakai ulang**, tidak dibuat ulang. Posisi node, garis, dan kamera di-tween bersama selama ±420 ms (easeInOutCubic).
- Node yang muncul atau hilang bergerak dari atau ke induknya sambil memudar.
- Panel chat melebar dalam durasi yang sama dengan geseran kamera.
- Drag node dan scroll-zoom tidak dianimasikan, supaya langsung mengikuti mouse.
