# Rencana kerja: opencode (model gratis) lewat ACP

> Papan progres lintas sesi untuk fitur [opencode via ACP](opencode-subscription.md). File ini **satu-satunya sumber status**. Setiap agen membaca file ini dulu, mengerjakan **satu task**, lalu memperbarui status dan log di sini sebelum selesai.

## Latar belakang (baca sekali)

- Percobaan pertama: commit `a92c4367` (fitur lengkap, ±5.000 baris) lalu di-revert di `02c030a5`. Alasan revert: model gratis opencode dinilai kurang mampu untuk kerja harian, **bukan** karena kode rusak. Revisi "tampilkan semua model" diarsipkan di branch lokal `arsip/opencode-wip-2026-12-02` (`8cfdcbe4`).
- Keputusan sekarang: lanjutkan, **hanya model gratis** (sesuai tujuan awal). Bila nanti user ingin semua model, lihat diff `8cfdcbe4`.
- Abstraksi `external-engine` (`b4b3ddc9`) masih ada di `main` dan dipakai Claude CLI. Helper generiknya (antrean, transkrip, catch-up, dll.) **ikut ter-revert**, jadi perlu diekstrak ulang (T2).
- Kode lama adalah **acuan**, bukan untuk dipulihkan sekaligus. Ambil per bagian: `git show a92c4367:<path>`. Pulihkan hanya file milik task yang sedang dikerjakan, sesuaikan dengan kondisi `main` saat ini.
- opencode terpasang di laptop ini sekarang **v2.4.3**; fakta protokol di spec lama berasal dari **v2.0.18**. Jangan berasumsi sama sebelum T0 selesai.

## Aturan untuk agen

1. Pilih task teratas berstatus `todo` yang semua dependensinya `done`. Ubah statusnya jadi `in-progress (tgl, nama sesi/laptop)` lalu commit kecil supaya sesi lain tidak mengambil task yang sama.
2. Kerjakan hanya cakupan task itu. Temuan di luar cakupan: tulis di **Catatan terbuka**, jangan dikerjakan.
3. Selesai bila semua "Selesai bila" terpenuhi. Ubah status jadi `done`, isi baris di **Log** (tanggal, commit, penyimpangan dari rencana, hal yang perlu diketahui task berikutnya).
4. Buntu: status `blocked`, tulis alasannya di Log, berhenti. Jangan menambal dengan bypass.
5. Perubahan kode: `pnpm typecheck` dan `pnpm lint` harus lolos sebelum commit; lalu `git push` ke `main` (aturan AGENTS.md). Cek lengkap pre-push hanya bila user memintanya.
6. Ikuti AGENTS.md: spec dulu, architecture check (`pnpm architecture:check --changed`), logger yang benar, komentar Bahasa Indonesia/Mandarin untuk bugfix, tanpa unit test App baru (tes bootstrap CLI boleh).
7. Uji jendela nyata hanya lewat `pnpm dev:desktop:queue`, dan cek tema terang + gelap untuk perubahan UI.

## Ringkasan status

| ID | Task | Status | Bergantung |
| --- | --- | --- | --- |
| T0 | Probe ulang protokol opencode v2.4.3 | in-progress (2026-12-02, orchestrator-main) | - |
| T1 | Pulihkan dan perbarui spec | todo | T0 |
| T2 | Ekstrak helper generik external-engine (Claude tanpa ubah perilaku) | todo | - |
| T3 | `shared/opencode`: klien ACP murni, filter model gratis, kebijakan, galat | todo | T1 |
| T4 | `shared/opencode/node`: cari binary + spawn | todo | T3 |
| T5 | `opencode-service` di Host lokal | todo | T4 |
| T6 | Runtime inti: sesi, stream teks, selesai/galat, registrasi engine | todo | T2, T4 |
| T7 | Pemetaan tool | todo | T6 |
| T8 | Izin + mode | todo | T7 |
| T9 | Batal, antrean, kirim sekarang | todo | T6 |
| T10 | Resume + catch-up lintas mesin | todo | T6 |
| T11 | UI: grup "opencode (gratis)" di composer | todo | T5, T6 |
| T12 | Gerbang kesiapan untuk user yang hanya punya opencode | todo | T11 |
| T13 | Uji penerimaan penuh di Fungu Dev + rilis | todo | T7–T12 |

T2 dan T0 bisa jalan paralel. Setelah T6, T7/T9/T10/T11 bisa paralel di worktree berbeda (perhatikan file `opencodeSession.ts` yang dipakai bersama; gabungkan hati-hati).

---

## T0 — Probe ulang protokol opencode v2.4.3

**Tujuan:** pastikan fakta di spec lama masih benar untuk versi sekarang. Tanpa kode produksi.

**Kerjakan:**
- Jalankan `opencode acp` manual (skrip sementara di luar repo atau di `%TEMP%`) dan catat: respons `initialize`, `session/new` (`configOptions`: daftar model, mode), apakah `session/set_config_option` masih ada, bentuk `session/update` (text, thought, tool_call, tool_call_update), `session/request_permission`, `session/cancel`, `session/load` (masih replay?).
- Uji izin lewat `OPENCODE_CONFIG_CONTENT` dengan `permissions` v2 — masih memicu permintaan izin?
- Model gratis apa saja yang ditawarkan sekarang, dan pola id-nya (`-free`, `:free`, label "Free", `opencode/big-pickle`?).
- Windows: apakah shim `.cmd` masih menunjuk `node_modules\@opencode\cli\bin\opencode.exe`? (lokasi saat ini: `C:\Users\LENOVO\AppData\Roaming\npm\opencode`).
- Acuan: `git show a92c4367:apps/zcode-cli/packages/bootstrap/tests/opencode-real-probe.test.ts`.

**Selesai bila:** Log T0 berisi daftar "sama / berubah" per poin di atas, plus daftar model gratis saat ini. Tidak ada kredensial atau isi auth di log.

## T1 — Pulihkan dan perbarui spec

**Tujuan:** spec jadi acuan semua task berikutnya.

**Kerjakan:**
- Pulihkan `docs/fungu/opencode-subscription.md` dari `a92c4367`, perbarui dengan temuan T0 (ganti "v2.0.18" bila perlu).
- Tambah baris fitur di tabel "Fitur tambahan Fungu" di `README.md` dan `README.en.md`, dan di `docs/fungu/README.md` (lihat diff `a92c4367` untuk teks lama).
- Tambahkan di spec bagian **Status implementasi** yang menunjuk ke file ini.

**Selesai bila:** spec konsisten dengan T0; README dua bahasa diperbarui; commit dokumen saja (tanpa typecheck).

## T2 — Ekstrak helper generik external-engine

**Tujuan:** siapkan helper bersama agar mesin kedua tidak menyalin kode Claude. **Perilaku Claude tidak boleh berubah.**

**Kerjakan:**
- Pulihkan/ekstrak ke `apps/zcode-cli/packages/bootstrap/src/external-engine/`: `promptQueue.ts`, `streamSegments.ts`, `transcript.ts`, `catchUp.ts`, `sessionEntry.ts`, `permissionAnswer.ts`, ekspor di `index.ts`, perbarui `CONTRACT.md`.
- Delegasikan `claude-cli-runtime/claudeChatStream.ts`, `contextCatchUp.ts`, `transcriptPersistence.ts` ke helper itu (acuan: diff `a92c4367` pada file-file tersebut).
- Cek dulu apakah `main` sudah berubah di file Claude sejak `a92c4367`; jangan menimpa perubahan baru.

**Selesai bila:** typecheck, lint, `pnpm architecture:check --changed` lolos; tes bootstrap terkait Claude (`pnpm --filter <bootstrap> exec vitest run tests/<claude*>`) lolos; satu obrolan Claude nyata di Fungu Dev (kirim, antre, stop, buka ulang sesi) berjalan seperti sebelumnya.

## T3 — `shared/opencode` (bagian murni)

**Tujuan:** logika tanpa IO yang bisa dites terpisah.

**Kerjakan:**
- Pulihkan `packages/shared/src/opencode/`: `acp.ts` (klien JSON-RPC ACP), `models.ts` (parse `configOptions`, **filter gratis**), `policy.ts` (mode → kebijakan izin), `contract.ts`, `index.ts`, `module.ts`, `CONTRACT.md`, `contract.example.ts`. Sesuaikan dengan hasil T0 (mis. pola id model gratis).
- Ekspor `"./opencode"` di `packages/shared/package.json`; entri modul `opencode` di `architecture-policy.yaml` (acuan diff `a92c4367`).
- Tes murni: pulihkan `tests/opencode-acp-pure.test.ts` (bootstrap) dan sesuaikan.

**Selesai bila:** typecheck, lint, architecture check, tes pure lolos.

## T4 — `shared/opencode/node`: binary + spawn

**Kerjakan:**
- Pulihkan `packages/shared/src/opencode/node.ts`: resolusi binary (`FUNGU_OPENCODE_BIN` → PATH; Windows `.cmd` shim → `.exe`, `shell: false`), spawn dengan env user + `OPENCODE_CONFIG_CONTENT` gabungan, bunuh pohon proses.
- Ekspor `"./opencode/node"` di `package.json`.

**Selesai bila:** typecheck/lint lolos; skrip kecil atau tes probe membuktikan binary ditemukan dan `initialize` dijawab di Windows laptop ini; path tidak ada → galat `notInstalled`.

## T5 — `opencode-service` di Host lokal

**Kerjakan:**
- Pulihkan `packages/services/src/opencode/*` (status binary + daftar model gratis, cache per versi; sesi sementara dihapus best-effort).
- Daftarkan: `services/src/accessor.ts`, `index.ts`, `node.ts`, `shared/src/channels.ts`, `client/src/remoteServiceAccess.ts`, `desktop/src/host/index.ts` (**Host lokal saja**). Entri `opencode-service` di `architecture-policy.yaml`.

**Selesai bila:** typecheck/lint/architecture lolos; di Fungu Dev, panggilan layanan (lewat devtools/log) mengembalikan daftar model gratis yang sama dengan T0.

## T6 — Runtime inti

**Tujuan:** skenario 1 (pong), 10 (tidak terpasang), 11 (model tidak tersedia) dari spec.

**Kerjakan:**
- Pulihkan `apps/zcode-cli/packages/bootstrap/src/opencode-acp-runtime/` bagian inti: `opencodeSession.ts` (spawn malas, handshake, `set_config_option`, prompt, stream teks/reasoning, `ModelComplete`/`TurnComplete`, galat `fungu.opencode.*`, tolak model non-gratis), `opencodeStream.ts`, `opencodeTurn.ts`, `controller.ts`, `engine.ts`, `index.ts`, `module.ts`, `contract*.ts`, `CONTRACT.md`.
- Untuk sementara tool/izin/resume boleh minimal (ditandai TODO yang menunjuk T7/T8/T10), asal tidak crash.
- Registrasi di `app/create-app.ts`. Entri `opencode-acp-runtime` di `architecture-policy.yaml`.
- Tes: pulihkan `tests/opencode-acp-fake-peer.ts` + bagian pong/galat dari `tests/opencode-acp-runtime.test.ts`.

**Selesai bila:** tes lolos; probe nyata (`FUNGU_REAL_OPENCODE_PROBE=1`) menjawab "pong" dengan model gratis.

## T7 — Pemetaan tool

**Kerjakan:** `opencodeTools.ts`; tunda `ToolCallScheduled/Started` sampai input ada; peta `read/edit/execute/search/fetch` ke `Read/Edit/Write/Bash/Grep/Glob/LS/WebFetch`; path relatif → absolut; lampiran gambar sebagai blok `image`.

**Selesai bila:** skenario 2 lolos di tes peer tiruan dan probe nyata.

## T8 — Izin + mode

**Kerjakan:** `opencodePermission.ts`, `interactionBridge.ts`; `OPENCODE_CONFIG_CONTENT` (sesuai T0); mode Ask / Guarded / Full access / Plan; `switchCollaborationMode` langsung berlaku.

**Selesai bila:** skenario 3, 4, 5 lolos (tes + probe nyata). Deny → giliran `cancelled`, bukan error.

## T9 — Batal, antrean, kirim sekarang

**Kerjakan:** stop (tutup dialog izin, `session/cancel`, bunuh proses setelah 5 detik); antrean via `createExternalPromptQueue` dari T2; "kirim sekarang" = stop lalu mulai; steer diperlakukan sebagai antre.

**Selesai bila:** skenario 6 dan 8 lolos.

## T10 — Resume + catch-up

**Kerjakan:** `sessionResume.ts`, `contextCatchUp.ts`; simpan `fungu:opencode-session-id`; `session/load` dengan replay dibuang (cek hasil T0); fallback sesi baru + `<conversation_catch_up>`; catch-up dua arah dengan Claude/runtime ZCode.

**Selesai bila:** skenario 7 lolos; tidak ada pesan ganda setelah buka ulang sesi.

## T11 — UI composer

**Kerjakan:**
- Baca `DESIGN.md` dulu. Pulihkan `packages/ui/src/opencode-engine/*`, perubahan di `v4/composer/V4ComposerToolbar.tsx`, `composerSubmissionConfig.ts`, `useDraftConfigControl.ts`, `v4/SessionPane.tsx`, `v4/ConversationQueuePanel.tsx`, i18n `en-US`/`zh-CN` (dan `id-ID` bila ada). Entri `opencode-engine` di `architecture-policy.yaml`.
- Grup "opencode (gratis)" setelah grup Claude; label tanpa awalan `provider/`; disembunyikan bila tidak terpasang / tanpa model gratis.

**Selesai bila:** lint (termasuk `react/exhaustive-deps`) bersih untuk file yang diubah; di Fungu Dev (`pnpm dev:desktop:queue`) grup muncul, model bisa dipilih dan dipakai mengobrol; dicek di tema terang dan gelap.

## T12 — Gerbang kesiapan opencode-only

**Tujuan:** user tanpa provider ZCode dan tanpa Claude tetap bisa memakai opencode (keterbatasan di spec lama).

**Kerjakan:** perluas `claudeSubscriptionReadinessSource` / `useDraftModelReadinessGate` (atau jalur setara) secara generik untuk mesin luar, bukan cabang khusus opencode. Perbarui spec dulu.

**Selesai bila:** dengan semua provider ZCode dan Claude dimatikan, composer tidak menampilkan onboarding "tambah provider" saat opencode punya model gratis.

## T13 — Uji penerimaan penuh + rilis

**Kerjakan:** jalankan skenario 1–11 dari spec di Fungu Dev nyata; catat hasil per skenario di Log. Perbarui bagian "Keterbatasan" di spec. Sarankan ke user cek lengkap pre-push (`FUNGU_FULL_PRE_PUSH=1`) karena menyentuh protokol dan arsitektur.

**Selesai bila:** semua skenario lolos atau kegagalannya dicatat jujur sebagai keterbatasan yang disetujui user.

---

## Catatan terbuka

- (kosong)

## Log

| Tanggal | Task | Commit | Catatan |
| --- | --- | --- | --- |
| 2026-12-02 | - | - | Rencana dibuat. |
