# Papan tugas

Papan ini **hanya berisi task yang masih terbuka** (`todo`, `doing`, `blocked`). Task `done` dan `batal` ada di [TASKS-ARSIP.md](TASKS-ARSIP.md). Kalau ID di kolom "Butuh" tidak ada di sini, berarti sudah selesai atau batal.

**Cara pakai:**

1. Baca ulang file ini tepat sebelum mengklaim.
2. Ambil task `todo` yang semua task di kolom "Butuh"-nya sudah tidak ada di papan ini (sudah `done`).
3. Klaim: ubah status jadi `doing`, isi "Dikerjakan" dengan `S-<tanggal>-<agent>-<topik> · <tanggal>`, salin barisnya ke "Sedang dikerjakan".
4. Jangan menyentuh "Area" milik task `doing` sesi lain.
5. Selesai: isi "Hasil", ubah jadi `done`, lalu **pindahkan barisnya ke TASKS-ARSIP.md** (milestone yang sama) dan hapus dari "Sedang dikerjakan". Pekerjaan lanjutan ditulis sebagai task baru.

**Status:** `todo` · `doing` · `done` · `blocked` (tulis alasannya di kolom Hasil) · `batal`

**ID baru:** satu angka setelah ID terbesar di kedua file. Cari dengan:
`grep -oh "T-[0-9]*" docs/TASKS.md docs/TASKS-ARSIP.md | sort -t- -k2 -n | tail -1`

---

## Sedang dikerjakan

| ID    | Task                                                                                          | Status | Area                                                                                            | Dikerjakan                                 | Catatan                               |
| ----- | --------------------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------- |

---

## MF · Fork ZCode (sejak K-68, 2026-11-10)

Milestone baru: Fungu dibangun sebagai fork [`zai-org/ZCode`](https://github.com/zai-org/ZCode). Yang dikerjakan Fungu hanya lapisan navigasi kanvas; harness dari upstream. Kode Fungu lama ada di branch `legacy-fungu`.

| ID    | Task                                                                                                                                                                | Status | Butuh        | Area                                                      | Dikerjakan                           | Hasil |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------ | --------------------------------------------------------- | ------------------------------------ | ----- |
| T-175 | **Aturan sinkron upstream setelah `main` jadi repo gabungan (T-176)**: tentukan prosedur (merge vs rebase), skrip cek daftar berkas patch, dan tulis di FORK.md + AGENTS.md | todo | T-176 | docs/FORK.md, AGENTS.md, scripts/ | – | – |
| T-180 | **Skin UI Fungu lapis 1 (K-73: UI milik Fungu sendiri)**: mockup tema Fungu (terang/gelap, ikut `prefers-color-scheme`) lalu promosikan token Fungu dari T-182 ke seluruh aplikasi — warna, radius, tipografi, shadow, motion — lewat `styles.css`/`useTheme.ts` supaya chat, settings, dialog, dan kartu tool ikut berganti wajah **tanpa kehilangan fitur**. Ini bukan sekadar menimpa palet `.theme-zai-*`; mekanisme tema upstream tetap jadi pipa, nilainya milik Fungu. Bukti: token semantik dipakai ±4.000 kali, warna palet mentah cuma 180 kali; tema ada di `styles.css:145` (`.theme-zai-light/dark`), diterapkan `useTheme.ts:67`. **Lapis 2** (ambil alih shell: titlebar, header chat, komposer, balon pesan; panel fitur upstream tetap dipakai) dibuat sebagai task baru setelah lapis 1 disetujui. **Tulis ulang renderer ditolak**: `packages/ui` 1.993 berkas / ±826 ribu baris, fitur ikut hilang dan sinkron upstream mati | todo | T-173 | `design/acuan/`, `packages/ui/src/{styles.css,useTheme.ts,app-shell,components,i18n/locales}`, docs/{FORK.md,KEPUTUSAN.md} | – | – |

## MC · Langganan Claude lewat Claude CLI (sejak K-81, 2026-11-16)

> **Baca [CLAUDE-CLI.md](CLAUDE-CLI.md) dulu**: tujuan, aturan K-03/K-59, opsi arsitektur, peta titik sambung fork, tabel pemetaan stream-json → v4, katalog fitur, dan acuan port legacy. Area pasti tiap task baru ditetapkan setelah T-204; isi kolom Area saat mengklaim. Perubahan UI wajib mockup di `design/acuan/` dulu.

| ID    | Task | Status | Butuh | Area | Dikerjakan | Hasil |
| ----- | ---- | ------ | ----- | ---- | ---------- | ----- |
| T-204 | **Spike + keputusan titik sambung**: buktikan satu chat bisa dijalankan `claude` (prompt "halo" → balasan tampil di UI v4) lewat opsi B (backend sesi di `zcode-cli`) atau A (runtime di Host); jawab 4 pertanyaan di CLAUDE-CLI.md § Opsi arsitektur; tulis keputusan (K baru) dan perbarui peta titik sambung | todo | – | `apps/zcode-cli/packages/{bootstrap,core}/`, `packages/services/src/zcode-agent/`, docs/CLAUDE-CLI.md | – | – |
| T-205 | **Parser stream-json + tabel pemetaan v4**: port `parser.ts` legacy (murni, bahasa Inggris), fixture NDJSON nyata dari `claude` 2.1.32x, tes; lengkapi tabel pemetaan di CLAUDE-CLI.md memakai `sdk.d.ts` sebagai acuan tipe (dev saja) | todo | T-204 | ditetapkan di T-204 | – | – |
| T-206 | **Deteksi binary & login Claude**: cari `claude` di PATH + versi, `claude auth status`, tombol Login (`claude auth login`, salin tautan) — tanpa membaca token (K-03) | todo | T-204 | `packages/services/`, `packages/shared/` | – | – |
| T-207 | **Sakelar "Langganan Claude" di Pengaturan → Model** (mockup dulu): nyala/mati tersimpan, status binary/login dari T-206; mati = model Claude hilang dari composer, chat Claude lama tetap terbaca | todo | T-206 | `packages/ui/src/settings/`, `packages/services/src/model-provider/`, `design/acuan/` | – | – |
| T-208 | **Daftar model dari CLI**: `control_request initialize` → `models` (nilai `--model`, nama tampil, level effort), cache + segarkan, fallback alias; tampil sebagai grup "Claude (langganan)" di `ComposerModelMenu` (K-38) | todo | T-207 | `packages/services/src/model-provider/`, `packages/ui/src/chat-input-toolbar/`, `packages/ui/src/lib/modelSelectionGroups.ts` | – | – |
| T-209 | **Runtime chat Claude**: spawn per chat (stdin stream-json, proses tetap hidup), teks & thinking bertahap, akhir giliran, hentikan; memakai pilihan model/effort sesi | todo | T-205, T-208 | ditetapkan di T-204 | – | – |
| T-210 | **Kartu tool**: `tool_use`/`tool_result` → `ToolCallRow` (Read/Edit/Write/Bash/Grep/Glob/WebFetch…), diff Edit/Write tidak tampil sebelum diizinkan (pelajaran T-101) | todo | T-209 | ditetapkan di T-204 | – | – |
| T-211 | **Izin**: `can_use_tool` ↔ `PendingInteraction permission` ↔ `resolveInteraction` → `control_response`; "izinkan selalu" via `permission_suggestions`/`updatedPermissions`; mode izin composer → `--permission-mode` | todo | T-209 | ditetapkan di T-204 | – | – |
| T-212 | **Resume & persistensi**: simpan `session_id` Claude (tanpa ubah tabel upstream), `--resume` setelah proses mati/aplikasi dibuka ulang, riwayat tetap tampil; ganti model/effort di tengah sesi | todo | T-209 | ditetapkan di T-204 | – | – |
| T-213 | **Status & galat chat Claude**: status di kartu peta (jalan/butuh kamu/nunggu/kendala), kartu galat login kedaluwarsa + tombol Login, CLI tidak ditemukan, proses mati; kartu cadangan untuk pesan CLI yang belum dikenal (mockup dulu) | todo | T-211, T-212 | ditetapkan di T-204, `design/acuan/` | – | – |
| T-214 | **Effort / thinking per model** dari daftar `initialize` di `ThoughtLevelCycleControl` → `--effort` | todo | T-209 | `packages/ui/src/chat-input-toolbar/` | – | – |
| T-215 | **Menu `/`**: perintah bawaan yang aman di mode `-p`, skill, perintah plugin dari `initialize.commands` (port `daftar-perintah.ts`), dibaca di folder kerja chat | todo | T-209 | composer upstream | – | – |
| T-216 | **Todo & plan mode**: `TodoWrite` → `PlanState`/`TodoPanel`; `ExitPlanMode` → dialog persetujuan rencana | todo | T-211 | ditetapkan di T-204 | – | – |
| T-217 | **AskUserQuestion** → dialog input user upstream (pilihan + jawaban bebas) | todo | T-211 | ditetapkan di T-204 | – | – |
| T-218 | **Subagent & tugas latar**: `Task`/`Agent` + `parent_tool_use_id` (`--forward-subagent-text`) → `SubagentRow` + drilldown | todo | T-210 | ditetapkan di T-204 | – | – |
| T-219 | **Pemakaian**: biaya/token per giliran dari `result`, indikator konteks, kuota dari `rate_limit_event` ke popover kuota peta | todo | T-209 | ditetapkan di T-204 | – | – |
| T-220 | **Antrean, sisipkan, interrupt**: antrean composer upstream → baris stdin; sisipkan ke giliran berjalan (steer); `interrupt` tanpa membunuh proses | todo | T-209 | ditetapkan di T-204 | – | – |
| T-221 | **Lampiran gambar/berkas** dari composer upstream → blok konten pesan stream-json | todo | T-209 | ditetapkan di T-204 | – | – |
| T-222 | **MCP**: server MCP user tetap dibaca CLI; tampilkan status server dari `init`; elicitation MCP → dialog upstream; putuskan apakah server MCP ZCode disuntik via `--mcp-config` | todo | T-211 | ditetapkan di T-204 | – | – |
| T-223 | **Hook, compact, retry**: `hook_started/response` → `HookInvocationRow`; `compact_boundary`/`api_retry` → penanda timeline | todo | T-209 | ditetapkan di T-204 | – | – |
| T-224 | **Judul chat otomatis** untuk chat Claude (port `judul.ts`, Haiku via binary `claude`) | todo | T-212 | ditetapkan di T-204 | – | – |
| T-225 | **Checkpoint/rewind & fork sesi** (`--fork-session`, checkpoint berkas CLI) dipetakan ke aksi pesan upstream — riset dulu apa yang didukung mode `-p` | todo | T-212 | ditetapkan di T-204 | – | – |

## Lain-lain

| ID    | Task | Status | Butuh | Area | Dikerjakan | Hasil |
| ----- | ---- | ------ | ----- | ---- | ---------- | ----- |
