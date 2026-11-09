# Daftar gap: fitur Claude CLI ↔ Fungu

Dibuat di T-123 (2026-11-09). Sumber: tipe `SDKMessage` / `control_request` di `@anthropic-ai/claude-agent-sdk` 0.3.319 (acuan saja, K-59), tabel [`tipe-sdk.ts`](../app/src/main/agent/claude/tipe-sdk.ts), dan [peta pesan di ARSITEKTUR.md](ARSITEKTUR.md#peta-pesan-cli--fungu-t-121).

**Label:**
- **Penuh**: tampil dan bisa dipakai di panel chat.
- **Cadangan**: tampil sebagai kartu `Pesan CLI: …` satu baris (klik = JSON mentah, T-122). Tidak hilang, tapi belum ada tampilan khusus.
- **Tidak didukung**: tidak tampil atau tidak bisa dipakai. Untuk `control_request`, CLI mendapat jawaban galat.
- **Belum dites**: label perkiraan dari tipe SDK; perilaku CLI asli belum dicoba.

**Urutan:** user tidak bisa menyebut fitur favoritnya, jadi urutan memakai perkiraan dampak: yang bisa membuat alur macet atau salah paham dulu, hiasan paling akhir. Bukan data pemakaian. Ubah kalau kebiasaan user ternyata lain.

## Tidak didukung (paling berdampak)

| # | Fitur CLI | Label | Akibat sekarang | Task |
|---|---|---|---|---|
| 1 | `control_request` `elicitation` (server MCP minta isian user) dan `request_user_dialog` | Tidak didukung | CLI dijawab galat; alur MCP/plugin yang butuh isian user gagal | T-124 |
| 2 | `control_request` `hook_callback`, `mcp_message` | Tidak didukung | Dijawab galat. Hanya relevan kalau Fungu mendaftarkan hook/MCP sendiri (belum) | – (tunggu ada kebutuhan) |
| 3 | Hentikan halus (`interrupt`) | Tidak didukung | Tombol Hentikan membunuh proses, lalu `--resume`. Berfungsi, tapi kasar | T-128 |
| 4 | Kembalikan berkas ke titik sebelumnya (`rewind_files`) | Tidak didukung | – | T-128 |
| 5 | Ganti nama sesi, warna sesi, side question, daftar aturan izin, `get_context_usage` | Tidak didukung | Tidak ada tombolnya | – (rendah) |

## Cadangan (tampil sebagai kartu, belum ada tampilan khusus)

| # | Pesan | Label | Catatan | Task |
|---|---|---|---|---|
| 6 | `system:api_retry` | Cadangan | Judul "Mencoba lagi (n dari m)". Layak jadi indikator ringan di kepala panel | T-125 |
| 7 | `system:permission_denied`, `notification`, `informational` | Cadangan | Judul diambil dari isi pesan. Penting dibaca user, layak lebih mencolok | T-125 |
| 8 | `system:task_started/updated/progress/notification`, `background_tasks_changed` | Cadangan | Subagent dan tugas latar. Teks subagent sudah tampil ("dari subagent"); statusnya belum | T-126 |
| 9 | `system:hook_started/progress/response` | Cadangan | Berguna kalau hook gagal; kalau sukses cukup diam | T-127 |
| 10 | `system:local_command_output`, `compact_boundary`, `status`, `commands_changed`, `plugin_install`, `memory_recall`, `files_persisted`, `elicitation_complete`, `mirror_error`, `session_writes_lost`, `model_refusal_*`, `control_request_progress`, `worker_shutting_down`, `session_state_changed`, `thinking_tokens` | Cadangan | `local_command_output` dan `compact_boundary` perlu dites dulu (lihat #12) | T-129 |
| 11 | `tool_progress`, `tool_use_summary`, `prompt_suggestion`, `auth_status`, `conversation_reset` | Cadangan | Hiasan; `auth_status` bisa melengkapi kartu login | T-130 |

## Perilaku yang belum dites

| # | Hal | Label | Task |
|---|---|---|---|
| 12 | Slash command bawaan CLI yang bekerja lokal (`/compact`, `/context`, `/clear`, `/cost`) lewat kotak tulis | Belum dites | T-129 |
| 13 | Mode rencana: persetujuan `ExitPlanMode` | Belum dites | T-129 |

## Sudah penuh (acuan, jangan dikerjakan ulang)

Teks + Markdown + KaTeX + Mermaid, thinking, delta bertahap; kartu tool + hasil + gambar hasil tool + diff; teks subagent; izin `can_use_tool` (+ saran "jangan tanya lagi", pertanyaan berpilihan `AskUserQuestion`); mode izin per chat/grup; pilih model dan effort (daftar dari CLI); `--resume`; hentikan; lampiran gambar dan berkas; menu `/` (perintah, skill, plugin) dan `@` (berkas); kartu Skill (isi skill disembunyikan, T-117); biaya, token, kuota; folder kerja + worktree; galat login Claude; arsip otomatis.

## Cara memakai daftar ini

- Pesan baru dari CLI muncul sebagai kartu cadangan. Kalau sering muncul dan mengganggu, naikkan ke tampilan penuh lewat task di papan.
- Kalau SDK menambah jenis pesan, `npm run typecheck` gagal di `tipe-sdk.ts`. Tambahkan baris di tabel itu dan di dokumen ini.
