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

## 2026-11-16 · S-2026-11-16-claude-runtime
**Task:** T-209 (doing: runner selesai, integrasi ke zcode-cli dan uji aplikasi belum)
**Yang dikerjakan:**
- `packages/shared/src/claude-cli/chat.ts` (baru): argumen `claude` (stream-json, `--resume`/`--model`/`--effort`, tanpa `--bare`), baris pesan user dan `interrupt`, pembersihan env, potongan teks/thinking, penanda `result`. Diekspor lewat `index.ts`.
- `packages/services/src/claude-cli/claudeCliChat.ts` (baru): kelas `ChatClaude`. Satu proses per chat, peristiwa ke pemanggil, hentikan giliran (interrupt; bunuh pohon bila tidak dijawab dalam 5 dtk), tutup.
- Tes: 24 hijau (12 shared, 12 services). Terdaftar di `scripts/engineering-test-files.json`. `tsc -b packages/ui --force`, oxlint, oxfmt, dan `architecture:check` lolos.
- Uji nyata ke `claude` 2.1.325 (skrip sementara, sudah dihapus): argumen dan stdin diterima CLI, proses tetap hidup setelah giliran, `tutup` mematikan proses. Balasan gagal dengan "OAuth session expired" karena login user kedaluwarsa, jadi teks nyata belum terlihat.
- FORK.md: 7 baris berkas patch.
**Keputusan baru:** K-85 (env chat dibersihkan; kunci API dibuang agar tetap langganan)
**Belum selesai / lanjut dari:**
- Integrasi ke `zcode-cli` (K-83, `input-facade.ts` `sendInput`, cabang `claude-cli`): peristiwa `ChatClaude` harus jadi event sesi (TurnStarted, ModelStreaming, AssistantMessage, TurnComplete) supaya proyeksi v4, session store, dan UI memakainya. Belum dikerjakan.
- Interrupt belum diuji ke CLI nyata. Respons `result` setelah `interrupt` belum tercatat.
- Model dan effort dipasang saat proses dibuat. Ganti di tengah sesi = T-212.
- Tampilan di aplikasi berjalan belum diuji. Grup model Claude di composer tetap dikunci (T-208).
**Catatan untuk sesi berikutnya:**
- User perlu menjalankan `claude auth login` di terminal sendiri. Saat ini `claude auth status` menunjukkan `loggedIn: false`.
- Galat login datang sebagai `result` dengan `subtype: success` dan `is_error: true`. `bacaHasilGiliranChat` membacanya sebagai gagal (`sukses: false`).
- Izin alat belum punya jalur jawaban: `--permission-prompt-tool` belum dipasang (T-211).

---

## 2026-11-16 · S-2026-11-16-claude-daftarmodel
**Task:** T-208 (done untuk logika dan tes; verifikasi aplikasi belum selesai)
**Yang dikerjakan:**
- Fixture nyata `initialize-2.1.325.ndjson` dari `claude` 2.1.325 (stdin stream-json, id `fungu-daftar-model`). Diredaksi: akun, pid, path pengguna; `commands` dipotong 3, `agents` 2.
- `packages/shared/src/claude-cli/daftarModel.ts`: parser murni balasan `initialize` (`uraiDaftarModelClaude`), alias cadangan, `daftarModelClaudeView`. Tipe `ModelClaudeCli` dan `DaftarModelClaudeView` di `contract.ts`.
- `packages/services/src/claude-cli/claudeCliDaftarModel.ts`: proses `claude` dan batas waktu. `getDaftarModel(segarkan?)` di `claudeCliService` dengan cache per versi binary.
- `packages/ui/src/claude-model-group/` (modul managed baru, `architecture:adopt`): hook `useClaudeCliModelGroup`. Grup tampil hanya saat sakelar nyala.
- `V4ComposerToolbar.tsx`: grup ditambahkan ke daftar model. Item Claude dikunci sampai T-209.
- Mockup `design/acuan/Fungu Model Claude Langganan.html`.
**Keputusan baru:** – (item Claude dikunci sampai T-209 karena pilihannya belum bisa dijalankan. Catat di KEPUTUSAN.md jika user ingin bisa dipilih lebih cepat.)
**Belum selesai / lanjut dari:** verifikasi di aplikasi berjalan. `dev-desktop-isolated.ps1` gagal dua kali: pertama port 5174 dipakai vite sisa (dihentikan, PID dari repo ini), kedua `tsup` host tidak selesai build sehingga Electron menunggu lalu keluar. Tampilan composer terang dan gelap belum dilihat. Screenshot mockup timeout, hanya dicek teksnya.
**Catatan untuk sesi berikutnya:**
- Tes: 81 hijau (9 berkas claude-cli). `tsc -b packages/ui --force` lolos.
- Ambil `claude` untuk fixture: id `request_id` harus `fungu-daftar-model`, kalau tidak balasan tidak dikenali.
- Proses `claude` di `getDaftarModel` mewarisi env dari host desktop. Cek `CLAUDE_CODE_*` di T-209.
- Balasan `initialize` memuat email dan organisasi. Jangan salin mentah ke log.

---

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

---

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

---

## 2026-11-16 · S-2026-11-16-claude-docsrapi
**Task:** T-227 (done)
**Yang dikerjakan:** dokumen dirapikan supaya model kecil/cepat tidak menelan ±75 ribu token di awal sesi. `docs/TASKS.md` kini hanya task terbuka (186 baris done/batal → `docs/TASKS-ARSIP.md`). `docs/PROGRESS.md` hanya entri terbaru (maks 8; sisanya → `docs/PROGRESS-ARSIP.md`). `AGENTS.md` ditulis ulang: urutan baca singkat, tabel lokasi kode, perintah harian, jebakan utama. `docs/README.md` baru: indeks dokumen Fungu vs upstream. `docs/FORK.md` dapat "Cara baca" per bagian.
**Keputusan baru:** K-82
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** selesai task → **pindahkan barisnya ke TASKS-ARSIP.md**. ID baru = ID terbesar di kedua file (perintah grep ada di atas TASKS.md). Dokumen upstream di `docs/` sengaja tidak dipindah.

---

## 2026-11-16 · S-2026-11-16-claude-rencanacli (lanjutan)
**Task:** T-226 (done, dicatat setelah selesai)
**Yang dikerjakan:** atas permintaan user, meng-commit pekerjaan sesi lain yang sudah selesai tapi belum di-commit: popover "Node baru" di peta (`MapNodePopover.tsx`, `useMapProjectDialogs.tsx`, `useMapDoubleClick.ts`, `WorkspaceMap.tsx`, `WorkspaceToolbar.tsx`, `map-theme.css`, locale, `FunguTitleBar.tsx` tanpa menu Peta, mockup `design/acuan/Fungu Popup Node Baru.html`, entri FORK.md). Task-nya belum ada di papan, jadi ditambahkan sebagai T-226. Ikut ter-commit: `apps/zcode-cli/packages/node-repl-host/dist-types/*.d.ts` yang hanya berubah akhir baris (hasil build).
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** perubahan T-226 tidak diuji ulang oleh sesi ini; hanya pre-push hook (lint/arsitektur/tes terdampak) yang menjadi pemeriksa.
