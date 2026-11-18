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

## 2026-11-18 · S-2026-11-18-zcode-node-bebas
**Task:** T-238 (done)
**Yang dikerjakan:** klik 2× di latar peta sekarang membuat **node baru tanpa induk** (grup akar) dengan nama langsung bisa diisi, menggantikan dialog/popover proyek baru. `map-interactions.doubleClickIntent("background")` → `create-node`; `useMapDoubleClick` tidak lagi butuh titik dunia (parameter `cameraRef` ikut dilepas); `useMapGroups` dapat `createIn(containerKey)` dan `createAt` mengembalikan kunci grup. Di dalam cabang yang sedang dibuka, node baru masuk ke cabang itu (legacy "di dalam grup"). Proyek baru tetap terjangkau dari menu kartu akar (⋯ → "Proyek baru…", kunci `map.menu.newProject`) dan dari kartu kosong. `MapNodePopover` + seluruh jalur `placement` (T-073) di `useMapProjectDialogs` dihapus karena tak terjangkau lagi; `openCreate()` kini tanpa parameter. Node sengaja memakai slot tata letak otomatis: percobaan menaruhnya di titik klik lewat offset membuat kartu melayang menimpa tetangga begitu kolom berubah tinggi.
**Keputusan baru:** K-88 — klik 2× latar = node bebas (grup akar) di slot tata letak, bukan proyek baru di titik klik.
**Belum selesai / lanjut dari:** node bebas belum bisa menampung chat langsung: chat = task upstream yang selalu butuh proyek, jadi grup akar hanya bisa memuat grup/proyek. Kalau user ingin node bebas berisi chat, perlu keputusan model data (container Fungu sendiri atau proyek "tanpa induk").
**Catatan untuk sesi berikutnya:** `createIn` dipakai menu "Tambah grup" juga; menambah grup selalu menggeser tinggi kolom dan memicu fit kamera 0,4 dtk. Uji di jendela dev profil terisolasi lewat CDP 9239; tiga helper CDP (`drive9239.mjs`, `shot9239.mjs`) ada di `%TEMP%ungu-cdp`. Jendela dev bisa `visibilityState=hidden` walau HWND terlihat — pulihkan semua HWND proses electron (ShowWindow 5 lalu 9) sebelum mengirim Input.
## 2026-11-18 · S-2026-11-18-zcode-sinkron-upstream
**Task:** T-175 (done)
**Yang dikerjakan:** pull remote (`c2922ac5` → `9e5eb4a7`, 7 commit Claude T-233–T-237) lalu menetapkan prosedur sinkron upstream. FORK.md § Aturan sinkron ditulis ulang: merge di cabang integrasi lokal, bukan rebase; pra-cek `node scripts/check-fork-patch-files.mjs`; konflik patch dimenangkan versi Fungu; verifikasi; fast-forward `main` + push biasa. AGENTS.md dan K-71 diselaraskan. Skrip baru `scripts/check-fork-patch-files.mjs` (baca tabel patch di FORK.md, `--list`, `--base`) langsung menemukan 13 berkas yang belum tercatat: entri tabel dirapikan (ikon `build/icons/*.png`, test slash Claude, `AGENTS.md`/`README.md`/`.gitignore`, skrip baru). `scripts/README.md` diperbarui.
**Keputusan baru:** K-87 — sinkron `main` gabungan lewat merge di cabang integrasi lokal; rebase dan force-push ditolak karena riwayat sudah di-push.
**Belum selesai / lanjut dari:** belum ada rilis upstream baru (`upstream/main` masih `a9fe401e` / v3.17.2), jadi prosedur K-87 belum dijalankan sekali pun. Task terbuka tersisa: T-232 (skin UI lapis 2, mulai dari mockup).
**Catatan untuk sesi berikutnya:** jangan pakai resep lama "rebase di worktree `zcode-fork`" — sudah diganti K-87. Skrip cek patch memakai `git ls-tree upstream/main`, jadi ref itu harus ada; jalankan dari root repo. Derau CRLF 14 berkas `node-repl-host/dist-types` harus dikembalikan sebelum sinkron/push.
## 2026-11-17 · S-2026-11-17-claude-pilihmodel (T-237)
**Task:** T-237 (done)
**Yang dikerjakan:** Fungu bisa dipakai dengan langganan Claude saja. Tiga gerbang dibuka bila `claudeSubscriptionEnabled` nyala: (1) layar login ZCode saat start (`useProviderAvailabilityLoginEntryGuard`, Root menunggu `appSettings`), (2) gerbang draft "No model available" (`useDraftModelReadinessGate`), (3) readiness agent di services (`zcodeAgentService` + `node.ts`). Uji di jendela dev dengan `provider_config.json` terisolasi dikosongkan lagi (salinan provider OpenCode Go dari T-236 dihapus): peta terbuka, Haiku 5.5 membalas "siap" lewat `claude` CLI (`claude-haiku-5-5`). 10 tes baru.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** belum diuji untuk alur onboarding pertama kali (data baru tanpa `providerFamilyDomain` dan sakelar Claude mati: pengguna tetap diarahkan ke login ZCode, karena sakelar Claude ada di Pengaturan). Lencana "Soon" di grup Claude masih usang.
**Catatan untuk sesi berikutnya:** perubahan services/zcode-cli butuh restart penuh `dev-desktop-isolated.ps1` dari root repo; perubahan UI cukup reload halaman via CDP (`Page.reload`).
## 2026-11-17 · S-2026-11-17-claude-pilihmodel (lanjutan)
**Task:** T-236 (done)
**Yang dikerjakan:** uji pakai langganan Claude lewat Fungu. Kirim pesan ditolak `modelUnavailable` oleh `preflightPromptTurn` (cek Provider Registry). Ditambal: seleksi `claude-cli` melewati cek itu. Uji di jendela dev: Haiku 5.5 membalas "halo" lewat `claude` CLI; sesi CLI tersimpan dengan model `claude-haiku-5-5`. Untuk uji ini provider OpenCode Go disalin dari config ZCode user ke `%LOCALAPPDATA%\fungu-dev-isolated\data\.zcode\v2\provider_config.json` (cadangan `.bak-t235`).
**Keputusan baru:** –
**Belum selesai / lanjut dari:** Fungu belum bisa dipakai dengan langganan Claude **saja**: tanpa provider ZCode, `useDraftModelReadinessGate` (UI) dan `startModelExecutionClient` (services, readiness registry) memblokir. Perlu task baru.
**Catatan untuk sesi berikutnya:** perubahan di `apps/zcode-cli` butuh restart penuh `dev-desktop-isolated.ps1` (CLI dibangun ulang saat start). Data terisolasi memang berisi proyek uji (Fungu, Zenwel) — bukan akun asli. Jalankan skrip dari root repo, bukan dari `apps/zcode-cli`.
## 2026-11-17 · S-2026-11-17-claude-pilihmodel
**Task:** T-235 (done)
**Yang dikerjakan:** model langganan Claude tidak bisa dipilih di composer. Akar masalah: `useDraftConfigControl` mengambil `effectiveSelection` dari view registry ZCode yang tidak mengenal `claude-cli`, sehingga pilihan draft dibuang dan tombol tetap "Choose model". Perbaikan: intent draft `claude-cli` dipakai langsung; `V4ComposerToolbar` meng-encode nilai `claude-cli` agar cocok dengan item grup, dan klik grup Claude memilih model langsung (bukan `selectConnection`). Diuji lewat CDP 9239 di jendela dev: Sonnet dan Opus terpilih, centang dan label tombol benar.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** belum diuji untuk sesi yang sudah ada (bukan draft). Lencana "Soon" di grup Claude sudah usang sejak T-209.
**Catatan untuk sesi berikutnya:** klik via CDP `Input.dispatchMouseEvent` cukup untuk membuka menu Radix composer.
## 2026-11-17 · S-2026-11-17-claude-forkimpl
**Task:** T-234 (done di level kode dan tes; uji binary nyata menunggu login user)
**Yang dikerjakan:** implementasi K-86. `KUNCI_ENTRY_SESI_CLAUDE` dipindah ke `@zcode/shared/claude-cli` sebagai sumber kebenaran (bootstrap re-export, core import). `commitAtomicConversationFork` kini menyalin entri sesi Claude induk ke child bundle dengan id/sessionID anak dan `forkDariInduk: true` — hanya untuk `fork`, bukan selection side chat. `bacaSesiClaude` membaca penanda, `input-facade` meneruskannya sekali saat spawn, `susunArgumenChatClaude` menambah `--resume <id> --fork-session` hanya bila keduanya ada; `simpanSesiClaude` menimpa entri dengan id CLI baru setelah `system/init` sehingga flag hilang otomatis. 8 tes baru (shared + bootstrap + core). Dokumen: FORK.md, CLAUDE-CLI.md, TASKS/TASKS-ARSIP.
**Keputusan baru:** – (memakai K-86)
**Belum selesai / lanjut dari:** uji end-to-end dengan `claude` nyata: fork chat Claude harus dapat id CLI baru dan tidak menimpa sesi induk. `claude auth status` masih `loggedIn: false` — user perlu `claude auth login` di terminal sendiri.
**Catatan untuk sesi berikutnya:** jalankan tes dengan `pnpm exec vitest run ...` dari `apps/zcode-cli` untuk tes CLI (dari root hanya proyek engineering yang jalan). Typecheck: `./node_modules/.bin/tsc -p packages/{core,bootstrap}/tsconfig.json --noEmit` dari `apps/zcode-cli`, plus `tsc -p packages/shared/tsconfig.json --noEmit` dari root. Jangan pakai `turbo` (tidak terpasang di root).
## 2026-11-17 · S-2026-11-17-claude-forkrewind
**Task:** T-233 (done — verifikasi + keputusan, tanpa kode)
**Yang dikerjakan:** tangkap `claude --help` 2.1.325 ke `packages/shared/test/fixtures/claude-cli/claude-help-2.1.325.txt` (315 baris). Verdict: **`--fork-session` ADA** dan diterima mode `-p` (probe id palsu → "No conversation found", bukan "unknown option") — T-225 keliru. `--continue` hanya untuk percakapan terakhir, tidak dipakai. Subtype `rewind_files` ada di biner, tetapi adapter tidak menghasilkan checkpoint/`fileChanges`; `checkpointRestored`/`applyFileRewind` tetap tidak dipetakan. `commitForkBundle` tidak menyalin entri generik. Dokumen: `CLAUDE-CLI.md` (bagian baru + koreksi temuan T-225 + katalog), `KEPUTUSAN.md` K-86, TASKS/TASKS-ARSIP (T-233 done, T-234 dibuat).
**Keputusan baru:** K-86 — salin `fungu:claude-session-id` ke bundle fork, wajib sepasang dengan penanda `--fork-session` di giliran pertama anak; rewind berkas ditolak.
**Belum selesai / lanjut dari:** T-234 mengimplementasikan salinan entri + flag `--fork-session` + tes. Uji end-to-end menunggu `claude auth login` user (`loggedIn: false`).
**Catatan untuk sesi berikutnya:** jangan janjikan "fork tepat di pesan" — CLI menyalin seluruh transkrip induk, Fungu hanya memotong transkrip tampilannya. Fixture help dipakai sebagai bukti, jangan dihapus.
## 2026-11-16 · S-2026-11-16-claude-skin-ui
**Task:** T-180 (done)
**Yang dikerjakan:** `packages/ui/src/fungu-theme.css` baru sebagai satu sumber token Fungu di `<html>` + pemetaan ke token upstream pada `html.theme-zai-light/dark` (spesifisitas 0,1,1, unlayered); di-import dari `styles.css` tanpa mengubah blok `.theme-zai-*`, pipa `useTheme.ts` tetap utuh. `.button-gradient` jadi ungu Fungu. `map-theme.css` mewarisi palet, jadi peta, dialog, dan palet Ctrl+K tidak lagi punya palet sendiri. Kartu tool status dan hero halaman sambutan memakai token/warna Fungu; bingkai jendela Windows `#1e1e1e`/`#faf7f2`. `docs/DESIGN-SYSTEM.md` diperbarui (primary/secondary jadi CSS property nyata, cakupan semua halaman, utang token ganda ditutup) dan FORK.md dapat 7 baris patch.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** lapis 2 (bentuk/animasi header chat, komposer, balon pesan), palet Mermaid/Shiki/grafik, dan hex merek provider — dibuat task baru setelah lapis 1 disetujui user.
**Catatan untuk sesi berikutnya:** warna merek provider (`#d97757` Claude, `#4099ff` Z.ai) sengaja tidak diubah; itu identitas fitur, bukan token tema. `pnpm test:engineering` menyisakan 12 gagal di `telemetryFieldContract.test.ts` karena `git init` kena `\\.\nul` — masalah lingkungan lama (T-187), bukan regresi. Uji jendela memakai instance dev terisolasi yang sudah jalan (profil `fungu-dev-isolated`, CDP 9239), jangan 9229/akun asli. Setelah uji, tema profil dikembalikan ke `zai-dark`.
## 2026-11-17 · S-2026-11-16-claude-mc (riset checkpoint/fork)
**Task:** T-225 (done — riset, tanpa kode)
**Yang dikerjakan:** riset dukungan checkpoint/rewind/fork pada `claude -p`. Verdict: hanya `--resume` yang terbukti; tidak ada bukti `--fork-session`/`--continue`/checkpointControl di print mode. `canRewindFiles`/`applyFileRewind` tidak mungkin tanpa `CheckpointCreated`/`snapshotRef` dari adapter. Fork ZCode belum menyalin `fungu:claude-session-id`. Temuan ditulis di `docs/CLAUDE-CLI.md` § Catatan temuan. Task lanjutan **T-233** dibuat di papan.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** verifikasi `claude --help` 2.1.325 dan probe protocol nyata (T-233); keputusan menyalin id sesi Claude ke bundle fork upstream.
**Catatan untuk sesi berikutnya:** jangan mengklaim `canRewindFiles` untuk chat Claude saat ini — aksinya tidak akan pernah terselesaikan. `editUserQuery`/`retryTurn` aman dengan semantik giliran baru + `--resume`.

