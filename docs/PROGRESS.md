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

## 2026-11-18 · S-2026-11-18-claude-brief-redesign
**Task:** T-241 (done)
**Yang dikerjakan:** inventaris layar fork dari kode (tanpa menjalankan aplikasi dev): `WorkspaceMainView` (`chat`/`map`/`automations`/`plugin-store`), 23 bagian Pengaturan di `settingsPageConfig.ts`, dialog interaksi, panel samping, onboarding/login. Dipilih 10 halaman (selain Peta) menurut alur harian: Layar chat, Chat baru, Komposer, Kartu izin & pertanyaan, Panel tinjau hasil, Automations, kerangka Pengaturan (Umum/Tampilan), Proyek & Arsip, Model & provider, Server MCP. `docs/REDESIGN-10.md` baru: aturan bersama, brief per halaman (cara buka, berkas, masalah, arah, mockup relevan, status), pembagian Area. Task T-250..T-254 di TASKS.md (MU), dua halaman per task, Butuh T-241. `docs/README.md` menautkan REDESIGN-10.
**Keputusan baru:** – (keputusan sesi: Plugin store, Skill/Hook, Command center, onboarding tidak masuk 10; urutan saran T-250 → T-251 → T-253 → T-252 → T-254)
**Belum selesai / lanjut dari:** T-250..T-254 menunggu Track A (T-24x) selesai supaya jendela dev tidak dipakai bersamaan.
**Catatan untuk sesi berikutnya:** temuan nyata dari kode: draf chat baru masih memakai watermark logo ZCode (`ConversationDraftEmptyState.tsx`), bagian Tampilan masih punya pemilih tema padahal K-45 (tampilkan saja "ikut sistem", jangan ubah nilai), halaman Model & provider didominasi kartu coding plan. Berkas bersama (`fungu-theme.css`, locale, docs) boleh disentuh semua T-25x karena berurutan.

## 2026-11-18 · S-2026-11-18-zcode-instal-fungu
**Task:** T-239 (done)
**Yang dikerjakan:** Fungu dipasang di laptop sebagai **aplikasi harian**, terpisah dari Fungu Dev dan dari Fungu legacy. Identitas produk baru (`FUNGU_PRODUCT_IDENTITY=1`) di `desktop-product-identity.mjs` → `appId dev.fungu.app`, `productName Fungu`; `ZCodeProductFlavor` di `shared/src/env.ts` dapat nilai `fungu` sehingga semua gerbang `=== "production"` (auto-update, force update, menu update) mati. Nama runtime: build dari repo = **Fungu Dev**, Fungu terpasang = **Fungu** (`resolveRuntimeApplicationName`); judul jendela diatur `document.title` di `renderer/src/main.tsx` + `<title>` `renderer/index.html`. Profil terpisah: userData `%APPDATA%\Fungu\desktop` (`resolveDefaultUserDataPath` di `desktopRuntimeEnv.ts`, karena `%APPDATA%\fungu` milik legacy dan Windows tidak peduli besar-kecil huruf), data root `~/.fungu` lewat `resolveDefaultDataBaseDir` di `desktopDataBaseDirBootstrap.ts`. Installer: `build/fungu-installer.nsh` + `nsis.include` menggeser folder bawaan ke `%LOCALAPPDATA%\Programs\Fungu Desktop`; dipasang senyap ke situ. UI: pil **Dev** merah (`#d93a30`) di kluster kanan title bar, hanya saat `platform.isLocalDevelopmentRuntime`; mockup `design/acuan/Fungu Badge Dev.html`. Data awal disalin sekali dari `~/.zcode` (`v2` + `cli` minus log/artefak/cache) ke `~/.fungu/.zcode` (585 MB).
**Keputusan baru:** K-89 — Fungu terpasang dan Fungu Dev = dua aplikasi terpisah (identitas, profil, data root, folder program sendiri); legacy tidak disentuh.
**Belum selesai / lanjut dari:** tidak ada yang wajib. Yang perlu diketahui user: (a) muncul dua entri "Fungu" di Apps & Features (legacy + fork) karena productName sama; (b) sesi/chat ternyata **disinkronkan lewat akun** — chat yang sama muncul di ZCode, Fungu terpasang, dan Fungu Dev dengan jumlah task berbeda per aplikasi (arsip tetap lokal: ZCode 135/178 vs Fungu 120/193), jadi isolasi file tidak berarti isolasi sesi.
**Catatan untuk sesi berikutnya:** build installer ±10–20 menit dan **gagal** kalau `prepare:agent-bundle` memakai GNU tar Git Bash (`Cannot connect to D: resolve failed`) — taruh `C:\Windows\System32\tar.exe` di depan PATH. Perintah lengkap ada di AGENTS.md "Perintah harian" dan K-89. Jangan `Stop-Process` semua `Fungu.exe`: legacy (`%LOCALAPPDATA%\Programs\fungu`) masih dipakai user untuk melihat UI lama; filter `ExecutablePath -like '*Fungu Desktop*'`. Sesi ini mematikan instance Fungu dev lama (PID 6720) yang menahan port 5174, lalu menyalakan instance baru dengan kode terbaru.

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
