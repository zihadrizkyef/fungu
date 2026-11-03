# Arsitektur Fungu

> Status: **rancangan**. Belum ada kode aplikasi.
> Bagian bertanda ⚠️ berasal dari riset dokumentasi dan wajib dicek ulang (misalnya lewat `claude --help`) saat diimplementasikan.

## Stack

| Bagian | Pilihan | Catatan |
|---|---|---|
| Shell aplikasi | Electron | Desktop Windows dulu |
| UI | React + TypeScript | Kanvas node tree mengikuti `design/acuan/Fungu Node Tree.html` |
| Proses agent | `child_process.spawn` (pipe stdin/stdout) | Untuk mode stream-json. `node-pty` + xterm.js hanya untuk terminal opsional |
| Database | SQLite (rencana: `better-sqlite3`) | Skema di `app/src/main/db/schema.sql` |
| Rahasia | Windows Credential Manager (rencana: `keytar` atau sejenisnya) | DB hanya menyimpan `ref_kunci` |
| Isolasi kerja | `git worktree` per chat (opsional) | Supaya beberapa agent bisa mengubah repo yang sama tanpa bentrok |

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
│   • cli_opencode    → spawn `opencode`     │
│   • cli_commandcode → spawn CLI-nya        │
│   • openai_compat   → loop agent bawaan    │
│ Server izin (MCP/hook) ← dipanggil CLI     │
└────────────────────────────────────────────┘
```

Semua adapter menerjemahkan output-nya ke **satu format event Fungu**, lalu event itu disimpan ke tabel `event` dan dikirim ke UI. Dengan begitu, UI tidak perlu tahu provider mana yang dipakai.

## Claude lewat CLI resmi

Claude dijalankan headless, satu proses per giliran atau dibiarkan hidup dengan input stream:

```
claude -p --output-format stream-json --verbose --include-partial-messages
       [--resume <engine_session_id>] [--permission-mode <mode>]
       [--permission-prompt-tool <tool MCP milik Fungu>]
```

⚠️ Hal yang perlu dicek ulang:
- Opsi `--input-format stream-json` untuk proses yang dibiarkan hidup.
- Opsi untuk meneruskan teks subagent.
- Nama pasti setiap jenis event.

**Jangan pakai `--bare`.** Opsi itu melewati login langganan.

### Event yang dibaca

| Event stream-json | Dipakai untuk |
|---|---|
| `system` / `init` | `session_id` (simpan ke `sesi.engine_session_id`), model, daftar tool |
| `stream_event` (text delta, thinking delta) | Teks dan "cara mikir" yang muncul bertahap |
| `assistant` berisi `tool_use` | Kartu tool. `parent_tool_use_id` terisi berarti datang dari subagent |
| `user` berisi `tool_result` | Hasil tool, misalnya ✓/✕ dan output |
| `system` / `api_retry` | Indikator "mencoba lagi" |
| `result` | Akhir giliran: biaya, durasi, error. Juga mengubah status |

Event mentah disimpan apa adanya di `event.isi` (JSON), supaya tampilan baru bisa dibuat nanti tanpa kehilangan data.

### Izin

Permintaan izin dari CLI diteruskan ke Fungu lewat `--permission-prompt-tool` (tool MCP) atau hook `PermissionRequest` ⚠️. Alurnya:
1. Fungu menyimpan event `izin`.
2. Status chat berubah jadi `butuh_kamu`.
3. Kartu "Boleh / Jangan dulu" muncul di panel chat.
4. Jawaban user dikirim balik ke CLI.

Hook lain, seperti `Notification` dan `Stop`, bisa dipakai sebagai sinyal status tambahan.

## Status chat

| Status | Kapan |
|---|---|
| `jalan` | Proses agent sedang menghasilkan output atau menjalankan tool |
| `butuh_kamu` | Ada permintaan izin yang belum dijawab |
| `nunggu` | Giliran agent selesai (`result`) dan sekarang giliran user, atau chat baru dibuat |
| `beres` | User menandai chat selesai |
| `kendala` | Error, kuota habis, atau proses mati tidak normal |

Status grup **tidak disimpan**. Status grup dihitung dari semua chat di bawahnya (view `grup_status`).

## Model data

Sumber kebenaran: [`app/src/main/db/schema.sql`](../app/src/main/db/schema.sql). Ringkasannya:

- **`node`** adalah pohon (`parent_id`), dengan `jenis` = `grup` | `chat`. Kolom lainnya:
  - tampilan: `ikon`, `warna`;
  - folder kerja: `folder_kerja`, diturunkan dari induk lewat view `node_folder`;
  - status kanvas: `bintang`, `dilipat`, `geser_x/y` (posisi hasil diseret, relatif ke tata letak otomatis);
  - arsip: `diarsip`.
- **`sesi`**: satu baris per node chat. Isinya `provider_id`, `model`, `status`, `mode_izin`, `engine_session_id`, `worktree`, `ringkasan` (baris terakhir di kartu), dan `biaya_usd`.
- **`event`**: semua kejadian di satu chat. Kolomnya `jenis`, `isi` (JSON mentah), dan `parent_tool_id` (untuk subagent).
- **`provider`**: kolomnya `jenis`, `base_url`, `model_default`, dan `ref_kunci`.

Aturan pohon dijaga oleh trigger SQLite (sudah dites):
- Induk harus grup.
- Tidak boleh ada lingkaran.
- Grup yang masih berisi tidak bisa diubah jadi chat.
- Sesi hanya untuk node chat.

## Provider lain

- **opencode / commandcode:** jalankan CLI-nya dan baca output terstruktur kalau ada ⚠️ (format JSON-nya belum diriset). Kalau tidak ada, pakai mode terminal dengan informasi seadanya.
- **openai_compat:** loop agent bawaan Fungu.
  - Memanggil `POST {base_url}/chat/completions` dengan tool sederhana: baca file, tulis file, jalankan perintah di folder kerja, selalu lewat izin.
  - Kunci diambil dari Credential Manager berdasarkan `ref_kunci`.

## Animasi kanvas (patokan dari mockup)

- Elemen node **dipakai ulang**, tidak dibuat ulang. Posisi node, garis, dan kamera di-tween bersama selama ±420 ms (easeInOutCubic).
- Node yang muncul atau hilang bergerak dari atau ke induknya sambil memudar.
- Panel chat melebar dalam durasi yang sama dengan geseran kamera.
- Drag node dan scroll-zoom tidak dianimasikan, supaya langsung mengikuti mouse.
