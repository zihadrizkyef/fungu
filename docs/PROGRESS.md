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

## 2026-11-18 · S-2026-11-18-claude-peta-overlay
**Task:** T-243 (done)
**Yang dikerjakan:** temuan PETA.md §12 R1, R2, B5, B6. Mockup `design/acuan/Fungu Peta Overlay.html` (`#panel`/`#palet`/`#saring`, dicek terang+gelap lewat Chrome headless). `map-theme.css`: kolom panel `margin-top: 44px`; `.fungu-palette` 580 px di 12vh (gaya `kan-cari-kotak`); pil saringan `.fungu-chip.fungu-filter-tag` di bar, strip `.fungu-filter-tags` melayang dihapus. `WorkspaceToolbar.tsx` + `map-filters.ts` (`barFilterKeys`, tanpa pil Butuh kamu karena chip-nya sudah tertekan). B5: kamera saat panel ditutup ternyata sudah kembali (diukur: Zenwel x 998 → 778 → 998); kartu akar terpotong karena `fitTransform` hanya memakai lebar tata letak tanpa offset seret — sekarang `mapBounds` ikut kartu yang digeser/diubah ukurannya dan `useCanvasCamera` menerima `displayLayout` (`model.ts`, `WorkspaceMap.tsx`). +3 tes.
**Keputusan baru:** – (keputusan sesi: saringan aktif tetap ditampilkan sebagai pil × di bar — legacy hanya badge di Tampilan, tapi pil T-185 dipertahankan dan dipindah ke bar; Butuh kamu tidak diberi pil ganda. Membuka panel tetap menggeser kamera setengah lebar panel seperti legacy T-100, jadi kartu paling kiri bisa tertutup selama panel terbuka.)
**Belum selesai / lanjut dari:** tidak ada.
**Catatan untuk sesi berikutnya:** diuji di jendela dev (CDP 9239) gelap + terang: panel y=44, Esc → kamera kembali, Ctrl+K kotak 580×468 di y=138, Fokus hari ini + Beres ditampilkan → dua pil di bar, × menghapus satu, tombol fit kini membingkai kartu akar yang digeser (offset `root` dx −365 di profil uji). Saringan dikembalikan kosong, tema dikembalikan gelap. Browser pane hanya merender snapshot statis untuk berkas lokal (tanpa emulasi gelap): cek mockup pakai Chrome headless `--blink-settings=preferredColorScheme=0|1`.

## 2026-11-18 · S-2026-11-18-claude-peta-keyboard
**Task:** T-242 (done)
**Yang dikerjakan:** temuan PETA.md §12 R3, R4, R5. Modul murni baru `workspace-map/map-keyboard.ts` (+13 tes, terdaftar) untuk aturan Esc/F2/Del; `useMapKeyboard.ts` membaca status modal di fase capture `window` (sebelum Radix menutup dialog) sehingga Del/F2/Esc diam saat dialog/palet terbuka. Del pada proyek/grup/multi-select mengarsipkan semua chat di cabangnya (termasuk yang disembunyikan filter) dengan toast Urungkan; grup tidak lagi dibubarkan lewat Del (Bubarkan tetap di menu); kartu tanpa chat memberi toast "Belum ada chat untuk diarsipkan". F2 proyek = rename inline lewat `saveProject({ name })` upstream (`ProjectNode`, `MapWorld`, `card-parts`). Esc/nama kosong pada node baru dari klik 2× latar menghapus node itu (`useMapGroups.discard`). Locale +2 kunci. Tanpa mockup: perilaku murni, rename proyek memakai kolom rename yang sama dengan kartu grup (K-74).
**Keputusan baru:** – (keputusan sesi: arsip proyek/grup = arsip chat di dalamnya, kartu proyek/grup tetap ada karena tanpa ubah skema; Del pada "Tanpa proyek" ikut mengarsipkan isinya; Esc tanpa pilihan tidak melakukan apa-apa.)
**Belum selesai / lanjut dari:** tidak ada. Teks toast arsip grup/proyek masih "N chat diarsipkan" (bagian B11, T-246).
**Catatan untuk sesi berikutnya:** diuji di jendela dev (CDP 9239) gelap + terang: klik 2× latar → Esc menghapus node; node bernama → F2 → Esc tetap ada; Del grup kosong → toast; F2 Zenwel → rename inline tersimpan lalu dikembalikan; Del "Tanpa proyek" → 4 chat diarsipkan → Urungkan memulihkan; dialog Hapus terbuka → Del diam, Esc hanya menutup dialog. Toast Urungkan hanya 6 dtk: saat uji lewat CDP klik dalam skrip yang sama, kalau terlewat pulihkan lewat Pengaturan → Archive management. Data uji dikembalikan seperti semula.

## 2026-11-18 · S-2026-11-18-claude-audit-peta
**Task:** T-240 (done)
**Yang dikerjakan:** audit paritas Peta di jendela dev terisolasi (`dev-desktop-isolated.ps1`, CDP 9239) di tema terang dan gelap, plus perbandingan kode `app/src/renderer/kanvas/` vs `workspace-map/`. Hasil di `docs/PETA.md` §12 (tabel rusak/beda/poles dengan langkah ulang dan file:baris). Task perbaikan baru di `docs/TASKS.md` milestone MU: T-242 → T-246 (berurutan, satu jendela dev). T-250 kini `Butuh: T-241, T-246` sesuai PRD §4. Kode komponen tidak diubah.
**Keputusan baru:** – (keputusan sesi: cincin hover kartu dipertahankan karena legacy punya; tombol zoom kanvas akan dihapus/dipindah ke Tampilan di T-245).
**Belum selesai / lanjut dari:** tidak ada untuk T-240. Tidak teruji di jendela: ±200 chat, pill jalan/nunggu/butuh kamu/draf (tak ada data), chip kuota (tanpa paket).
**Catatan untuk sesi berikutnya:** profil terisolasi memakai tema tersimpan `zai-dark` (bawaan upstream `useTheme.ts:86`, bukan `system`/K-45) — untuk uji terang, ganti class `dark`/`theme-zai-dark` → `theme-zai-light` di `<html>` lewat CDP `Runtime.evaluate`; `Emulation.setEmulatedMedia` saja tidak cukup. Overlay dev (FPS) menutup tombol ⭯ pojok kanan bawah. Jendela dev dibiarkan jalan.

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
