# Catatan progres

Ini catatan serah-terima antar sesi. **Entri terbaru selalu di paling atas.** Di awal sesi, cukup baca 3 entri teratas.

File ini hanya menyimpan **paling banyak 8 entri**. Kalau lebih, pindahkan entri terbawah ke **paling atas** [PROGRESS-ARSIP.md](PROGRESS-ARSIP.md). Arsip hanya dibuka kalau perlu riwayat (cari dengan grep, jangan baca seluruhnya).

Format tiap entri:

```
## <tanggal> · S-<tanggal>-<agent>-<topik>
**Task:** T-xxx, T-yyy (status akhirnya)
**Yang dikerjakan:** poin singkat, sebutkan file yang berubah
**Keputusan baru:** K-xx (atau "–")
**Belum selesai / lanjut dari:** apa yang tersisa dan di mana berhentinya
**Catatan untuk sesi berikutnya:** jebakan, hal yang perlu ditanyakan ke user, dll.
```

## 2026-11-16 · S-2026-11-16-claude-sakelar
**Task:** T-207 (done; model Claude di composer ditunda ke T-208)
**Yang dikerjakan:**
- Mockup `design/acuan/Fungu Langganan Claude.html` (empat kondisi, terang dan gelap, dicek lewat headless Chrome).
- Sakelar `claudeSubscriptionEnabled` di `AppSettings` (protocol dan validasi baca serta patch).
- Layanan RPC `IClaudeCliService` (kanal `claude-cli-service`) didaftarkan di Host lokal. Opsi `claudeCliService` di klien dan `main.tsx`.
- Kartu `claude-subscription-setting` di atas daftar provider Model: sakelar, status binary dan login, Login, Salin tautan, Batal, Cek ulang. Teks di en-US dan zh-CN.
- `tampilkanStatusClaudeCli` (murni, shared). Tes: 14 baru, 58 hijau (4 berkas claude-cli lama ikut jalan).
- `architecture-policy.yaml`: modul baru lewat adopt. `claude-cli-service` menambah `rpc`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** grup "Claude (langganan)" di composer (T-208) harus memeriksa `claudeSubscriptionEnabled`. Verifikasi di aplikasi berjalan: sakelar, status, Cek ulang, dan tema terang/gelap sudah diuji. Tombol Login, Salin tautan, dan Batal sudah diuji dengan config CLI kosong (`CLAUDE_CONFIG_DIR`), login CLI utama tidak tersentuh.
**Catatan untuk sesi berikutnya:**
- Ambil `claudeCliService` lewat `useServices()`. Nilainya undefined di web dan remote.
- `getView()` menjalankan `claude` tiga kali (batas 10 dtk). Panggil saat sakelar nyala atau saat Cek ulang.
- Tipe view ada di `@zcode/shared/claude-cli`. UI tidak boleh mengimpor `@zcode/services` (aturan `ui-implementation-import`).
- `tsc -b packages/desktop --force` punya 155 galat yang sudah ada sebelum T-207 (rootDir, `@zcode/ui/styles.css`, `zcodePluginSandbox`). Tidak ada di berkas yang diubah.

---

## 2026-11-16 · S-2026-11-16-claude-deteksi
**Task:** T-206 (done; tombol Login di UI pindah ke T-207)
**Yang dikerjakan:**
- Modul managed `claude-cli-service` (`packages/services/src/claude-cli/`, lewat `architecture:adopt`): `deteksiClaudeCli` (binary via `where`/`which`, `claude --version`, `claude auth status`) dan `PengelolaLoginClaude` (`claude auth login`, tautan dari keluaran, batal, batas 5 menit, satu proses).
- Pembacaan murni di `packages/shared/src/claude-cli/auth.ts`; ekspor `./claude-cli` ditambah di `packages/shared/package.json`.
- Tes: 27 baru (`claude-cli-auth`, `claudeCliDeteksi`, `claudeCliLogin`) + 17 parser = **44 hijau**. Terdaftar di `scripts/engineering-test-files.json`. `tsc -b` untuk shared dan services lolos. `architecture:check --changed` 0 pelanggaran. oxlint dan oxfmt bersih untuk berkas baru.
- Tes menemukan bug: tautan yang terpotong antar potongan stdout ikut terpotong. Sudah diperbaiki.
- Dokumen: FORK.md, CLAUDE-CLI.md (catatan temuan), KEPUTUSAN K-84.
**Keputusan baru:** K-84
**Belum selesai / lanjut dari:** tombol Login (UI) dan pendaftaran RPC `claude-cli-service` → T-207. `claude` berupa `.cmd` (npm global) belum tertangani di Windows.
**Catatan untuk sesi berikutnya:** untuk status di Pengaturan pakai `deteksiClaudeCli()`. `PengelolaLoginClaude` dibuat sekali per proses (pemanggilan kedua memakai proses yang sama). Tautan hanya untuk tombol salin, jangan ke log. T-209: bersihkan env `CLAUDE_CODE_*` saat spawn (lihat CLAUDE-CLI.md).

---

## 2026-11-16 · S-2026-11-16-claude-parser
**Task:** T-205 (done)
**Yang dikerjakan:**
- Parser stream-json dipindah ke `packages/shared/src/claude-cli/parser.ts` (port dari legacy `parser.ts`). Kind bahasa Inggris, murni, tanpa proses atau DB.
- Modul `claude-cli` didaftarkan lewat `architecture:adopt` (managed, layer domain). Tanpa itu, `unmanaged-new-file` memblokir push. Ditulis: `index.ts`, `contract.ts`, `CONTRACT.md`.
- Fixture nyata dari `claude` 2.1.325 di `packages/shared/test/fixtures/claude-cli/`: `halo-sederhana.ndjson` dan `baca-berkas-tool.ndjson` (ada thinking, tool_use, tool_result). Nama pengguna dan ID lokal diganti.
- Tes: `packages/shared/test/claude-cli-parser.test.ts`, **17 tes hijau**. Terdaftar di `scripts/engineering-test-files.json`.
- `docs/CLAUDE-CLI.md`: tabel pemetaan stream-json → v4 dilengkapi, plus catatan fixture dan peta kind legacy → fork. Acuan tipe `@anthropic-ai/claude-agent-sdk` 0.3.325 diambil dengan `npm pack` ke folder scratch, tidak masuk repo dan tidak dipakai di runtime.
- `docs/FORK.md`: tiga baris baru, satu baris registri tes diperbarui.
- Typecheck `tsc --noEmit -p packages/shared/tsconfig.json` lolos. oxlint 0 galat. oxfmt sesuai.
**Keputusan baru:** tidak ada.
**Belum selesai / lanjut dari:** tidak ada untuk T-205. Belum ada fixture untuk `control_request`, `control_response`, `keep_alive`, dan `tool_progress`. Semuanya butuh stdin stream-json, jadi dikerjakan di T-208/T-211.
**Catatan untuk sesi berikutnya:**
- Pesan yang belum dipetakan jadi kind `other` dengan `raw` utuh. T-209 yang membaca `raw.type` untuk `control_request`.
- Giliran selesai di `result`, tapi baris `system` masih datang sesudahnya (`task_summary`, `post_turn_summary`). Jangan menutup chat dari baris `system` terakhir.
- Fixture disanitasi dulu sebelum disimpan. Jangan simpan output mentah yang masih memuat nama pengguna atau path lokal.

## 2026-11-16 · S-2026-11-16-claude-titiksambung
**Task:** T-204 (done)
**Yang dikerjakan:**
- Spike: `claude` 2.1.322 dijalankan dengan stream-json dan prompt "halo", dua kali. Keduanya gagal "OAuth session expired". `claude auth status` sebelum spike menunjukkan login, sesudahnya tidak. Tidak ada token yang dibaca. Setelah user login ulang, spike berhasil: balasan "Halo!" tanpa error.
- Pembacaan kode untuk 4 pertanyaan opsi arsitektur. Titik potong: `input-facade.ts` `sendInput` → `admitPrompt`. Belum ada kode `claude-cli` di zcode-cli.
- `docs/KEPUTUSAN.md`: K-83 (opsi B, dikonfirmasi lewat kode). `docs/CLAUDE-CLI.md`: jawaban 4 pertanyaan dan temuan login. `docs/TASKS.md`: T-204 tetap `doing`.
- Tidak ada berkas aplikasi yang diubah.
**Keputusan baru:** K-83
**Belum selesai / lanjut dari:** tampilan balasan di UI v4 (T-209, butuh runner). Bukti di level CLI sudah ada.
**Catatan untuk sesi berikutnya:** cek `claude auth status` sebelum spike. Jangan baca token. Tanda login di T-206 harus menangani "tadinya login, lalu kedaluwarsa". Proses anak mewarisi variabel `CLAUDE_CODE_*` dari host desktop, bersihkan saat spawn (T-209).

## 2026-11-16 · S-2026-11-16-claude-docsrapi
**Task:** T-227 (done)
**Yang dikerjakan:** dokumen dirapikan supaya model kecil/cepat tidak menelan ±75 ribu token di awal sesi. `docs/TASKS.md` kini hanya task terbuka (186 baris done/batal → `docs/TASKS-ARSIP.md`). `docs/PROGRESS.md` hanya entri terbaru (maks 8; sisanya → `docs/PROGRESS-ARSIP.md`). `AGENTS.md` ditulis ulang: urutan baca singkat, tabel lokasi kode, perintah harian, jebakan utama. `docs/README.md` baru: indeks dokumen Fungu vs upstream. `docs/FORK.md` dapat "Cara baca" per bagian.
**Keputusan baru:** K-82
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** selesai task → **pindahkan barisnya ke TASKS-ARSIP.md**. ID baru = ID terbesar di kedua file (perintah grep ada di atas TASKS.md). Dokumen upstream di `docs/` sengaja tidak dipindah.

## 2026-11-16 · S-2026-11-16-claude-rencanacli (lanjutan)
**Task:** T-226 (done, dicatat setelah selesai)
**Yang dikerjakan:** atas permintaan user, meng-commit pekerjaan sesi lain yang sudah selesai tapi belum di-commit: popover "Node baru" di peta (`MapNodePopover.tsx`, `useMapProjectDialogs.tsx`, `useMapDoubleClick.ts`, `WorkspaceMap.tsx`, `WorkspaceToolbar.tsx`, `map-theme.css`, locale, `FunguTitleBar.tsx` tanpa menu Peta, mockup `design/acuan/Fungu Popup Node Baru.html`, entri FORK.md). Task-nya belum ada di papan, jadi ditambahkan sebagai T-226. Ikut ter-commit: `apps/zcode-cli/packages/node-repl-host/dist-types/*.d.ts` yang hanya berubah akhir baris (hasil build).
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** perubahan T-226 tidak diuji ulang oleh sesi ini; hanya pre-push hook (lint/arsitektur/tes terdampak) yang menjadi pemeriksa.

## 2026-11-16 · S-2026-11-16-claude-rencanacli
**Task:** rencana milestone MC (T-204–T-225 dibuat, semua `todo`)
**Yang dikerjakan:**
- Permintaan user: sakelar "Langganan Claude" di Pengaturan → Model, model composer diambil dari Claude CLI, chat dijalankan binary `claude` sebagai backend, dan fitur CLI disambungkan ke UI fork. Dikerjakan lintas sesi.
- `docs/CLAUDE-CLI.md` (baru): dokumen proyek berisi tujuan, aturan K-03/K-59, opsi arsitektur A/B/C/D (usulan B: backend sesi di `zcode-cli`), peta titik sambung fork (Pengaturan Model, composer, eksekusi giliran, skema v4, izin, penyimpanan), tabel pemetaan stream-json → v4, katalog fitur CLI, fase, dan acuan port legacy.
- `docs/TASKS.md`: milestone **MC** dengan 22 task. `docs/KEPUTUSAN.md`: K-81.
**Keputusan baru:** K-81
**Belum selesai / lanjut dari:** belum ada kode. Mulai dari **T-204** (spike titik sambung), karena semua task lain bergantung padanya.
**Catatan untuk sesi berikutnya:** `claude` di mesin dev = 2.1.322. Host upstream berasumsi satu `zcode-cli` per `workspaceKey`. Tabel `session` di session store CLI tidak punya kolom runtime. Uji wajib lewat `scripts/dev-desktop-isolated.ps1`. Saat sesi ini berjalan, ada perubahan belum di-commit milik sesi lain (popup node peta, `docs/FORK.md`); tidak disentuh.

## 2026-11-16 · S-2026-11-16-claude-overlaybar
**Task:** T-202 (done), T-203 (done)
**Yang dikerjakan:**
- T-202: lapisan `fungu-titlebar-glass` di `packages/ui/src/fungu-shell/FunguTitleBar.tsx` — kaca
  buram (`blur(9px) saturate(1.15)`) + tint gradasi `--color-background` 30% → 8% (tidak pernah 0%,
  permintaan user) + garis 1px `--color-border` 70% di kaki strip sebagai batas title bar (permintaan
  user). Di-portal ke `<body>`, `fixed z-30 h-11`, `pointer-events-none`, **tanpa** `app-region` —
  hit-testing drag T-199 tidak berubah. z-30: di atas kanvas peta & Pengaturan (z-10), di bawah pil
  toolbar & header (z-40). 9 opsi mockup ditolak user dulu (A–D lalu E–I di `design/acuan/Fungu
  Overlay Bar.html`) sebelum Opsi E dipilih.
- T-203 (permintaan user setelah agent berulang kali macet soal port): port CDP dev kini bisa
  dioverride (`ZCODE_DEV_CDP_PORT`, bawaan upstream 9229 tetap) di `packages/desktop/src/main/index.ts`;
  `scripts/dev-desktop-isolated.ps1` menyetel 9239 (+ param `-CdpPort`); aturan lingkungan (daftar
  aplikasi yang biasa jalan, kebijakan **hanya Fungu fork development yang boleh dimatikan**, prosedur
  bentrok 5174/9229, cara screenshot verifikasi tanpa CDP) di AGENTS.md.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:**
- Verifikasi visual T-202 memakai CDP 9239 di instance `dev-desktop-isolated` (skrip baru): kartu
  "LainLain" digeser ke bawah strip lewat `Input.dispatchMouseEvent` → kartu buram di balik kaca,
  pil toolbar tajam, garis batas terlihat. Skrip bantu di `%TEMP%` (`fungu-cdp-shot.mjs`,
  `fungu-cdp-drag.mjs`) tidak ikut di-commit; pola: `/json/list` → WebSocket `Page.captureScreenshot`.
- Instance dev terisolasi itu masih jalan dan port vite 5174 dipakainya — kalau perlu menjalankan
  dev sendiri, matikan dulu (boleh; lihat AGENTS.md T-203). Emulasi tema terang lewat CDP tidak
  mengubah tema aplikasi (tema ikut `nativeTheme` OS, bukan media query).
- Kartu "LainLain" di profil `fungu-dev-isolated` sengaja ditinggal di bawah strip (sisa uji).
