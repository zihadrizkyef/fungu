# Arsip catatan progres

Entri lama yang dipindah dari [PROGRESS.md](PROGRESS.md). Terbaru di atas. Cari dengan grep, jangan baca seluruhnya.

## 2026-11-20 · T-264 · Sinkron upstream ZCode v3.18.2
**Task:** T-264 (done)
**Yang dikerjakan:** `main` digabung dengan tag `v3.18.2` (`fec97590`) lewat cabang lokal `sync/upstream-v3.18.2` — 5.140 berkas berubah, 31 konflik diselesaikan manual secara semantik (K-87/K-96). Hasil penting: peta, fungu-shell, dan semua patch Claude tetap hidup; fitur upstream v3.18 ikut masuk (app-control navigation, `extensionsService`, voice input, `session-fork-commit` hasil pecahan `session-fork.ts`, locale ja/ko/ru, React hooks lint, penanda pencarian di halaman Pengaturan, tombol hapus saringan di Arsip). Cuplikan per konflik: `prompt-turn.ts` = bypass Claude + `resolveTurnModelAdmissionMessage` upstream; `interaction-background.ts` = early-return izin Claude + `permissionGrantMode`/`resolvePermissionMode`; `session-fork` = berkas upstream diambil utuh, entri `claude-session-id` pindah ke `session-fork-commit/module.ts`; `App.tsx`/`WorkspaceShellLayout.tsx` = title bar Fungu + cabang sidebar upstream; `SessionPane.tsx` = `composerBanner?.dismiss()` upstream + `handleLoginClaude`; `ConversationDraftEmptyState` = logo/greeting Fungu + leading upstream; `ArchiveManagement` = tombol "Hapus" tetap di kaki daftar (T-253) dengan label ter-filter upstream; `AGENTS.md`/`README.md` = dokumen Fungu menang, aturan React hooks upstream disalin. `.gitignore` sekaligus dibersihkan dari marker konflik lama T-176.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** `pnpm install` + build dist CLI (lockfile berubah). Verifikasi: `tsc -b packages/ui --force` lulus; `pnpm test:engineering` 1.613 lulus / 2 gagal karena **lingkungan** (`pluginE2EAdmissionScripts.test.ts` beda separator path Windows, `windowsInstallerPreserveFiles.test.ts` butuh helper hasil Visual Studio 2022 yang tidak terpasang); `architecture:check --changed` 0 pelanggaran (modul upstream `cli-session-fork-commit` diberi `requires: [claude-cli]`); tes core `session-fork.test.ts` 39 lulus (termasuk tes fork Claude) dan `workspace-map` 449 lulus. Jendela dev diuji: build CLI sempat **gagal** karena `prompt-turn.ts` masih memanggil `host.ensureModelReady` (hook kosong itu dihapus upstream v3.18.2) — panggilan dihapus, build ulang lulus. Setelah "Use API key" → "Skip for now", peta tampil normal (title bar, grid, kartu proyek, legenda, chip kuota; dev overlay 60 FPS). **Jebakan baru:** v3.18.2 mewajibkan `prepare:windows-runtime-host` (CMake + Visual Studio 17 2022) di `pre-dev`; mesin ini tidak punya keduanya, jadi `dev-desktop-isolated.ps1` gagal sebelum jendela terbuka. Smoke test memakai bypass sementara `pre-dev` (tidak di-commit), lalu `packages/desktop/package.json` dikembalikan. WIP sesi lain di `scripts/dev-desktop-isolated.ps1` (isolasi storage agent) diparkir ke `git stash` sebelum sinkron dan dipulihkan sesudahnya; belum di-commit. Profil dev terisolasi menyemai 4 proyek (nama saja, tanpa chat) dari `~/.zcode/v2/setting.json` saat first-run — data sesi tetap terpisah (agent DB 0 baris), tetapi ingat aturan AGENTS.md soal proyek asli.

## 2026-11-20 · T-262 · Rapikan posisi mengikuti bentuk
**Task:** T-262 (done)
**Yang dikerjakan:** konsep "Rapikan posisi" diganti. Dulu tombol itu membuang semua offset drag dan mengembalikan kartu ke urutan data; sekarang Rapikan hanya mengubah x/y dan **tidak pernah menukar urutan kartu**. Tiga bentuk: **Rapi** (pohon menyamping yang sudah ada), **Bagan** (anak berjajar di bawah induk, garis dari bawah ke atas, titik lipat di tepi bawah), **Akar pohon** (induk di kiri atas, anak melangkah ke kanan sambil turun). Berkas: `arrange-store.ts` baru (menyimpan `{shape, order}` di localStorage `fungu:project-map:arrange`; `positionOrder` membaca urutan dari posisi kartu sekarang), `map-layout-options.ts` + `useMapLayout.ts` baru (pindahan supaya `map-forest.ts`/`WorkspaceMap.tsx` tetap < 800 baris), `map-forest.ts` (`direction`/`childAnchor`/`childOrder`), `model.ts` (`MapEdge.side`, `MapNode.foldSide`), `viewport.ts` (`wireBounds` sisi v), `MapViewPanel.tsx` + `WorkspaceToolbar.tsx` (menu Tampilan › Posisi berisi tiga bentuk), `MapWorld.tsx`/`WorkspaceNodes.tsx`/`ProjectNode.tsx`/`GroupNode.tsx`/`card-parts.tsx` (titik lipat bawah; garis bagan lewat `BAGAN_LINK_PORTS` bawaan T-261), `map-theme.css`, locale, mockup `design/acuan/Fungu Peta Rapikan Bentuk.html`, FORK.md.
**Keputusan baru:** K-95
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** `tsc -b packages/ui --force` lulus, tes `workspace-map` 417 lulus (33 berkas; +6 tes arrange-store, +4 tes layoutMap, +2 tes garis vertikal), oxlint 0 error. Dikerjakan di worktree `Fungu-tidy` (branch `map-tidy-shapes`), lalu di-rebase ke `main` (T-261) dan di-merge. **Belum diuji di jendela nyata oleh sesi ini**; setelah merge, Vite di checkout utama akan memuat perubahan ini dan user bisa menguji menu Tampilan › Posisi. Jebakan: urutan disimpan per parent key (proyek/grup/chat); masuk ke satu proyek lalu Rapikan hanya memperbarui cabang itu, bukan urutan akar. Bagan dengan 8 chat per proyek akan sangat lebar (baris 300 px × 8) — pilih untuk peta kecil. Rapikan tetap membuang offset beku milik T-261; itu memang yang diminta user saat menata ulang.

## 2026-11-20 · T-261 · Sambung node lewat garis
**Task:** T-261 (done)
**Yang dikerjakan:** Peta bisa menyambung node dengan garis. Titik sambung muncul di **tengah** sisi kartu terdekat kursor (kanan/kiri/atas/bawah; revisi user: lingkaran radius 16 px di tengah sisi (sisi dalam 6 px) = sambung, luar = resize); ditarik ke sisi mana pun kartu lain. Modul murni baru `map-links.ts` (aturan induk–anak, port per anak di `fungu:project-map:links`, geometri bezier per sisi) + 16 tes; `freeze.ts` + `useMapFreeze.ts` membekukan posisi semua kartu yang tampil saat menyambung/memutus (offset disimpan, kamera tidak di-refit lewat `skipNextFit`); `useMapLinkActions.ts` menjalankan aksi lewat `useMapGroups().apply`; `useMapPointer.ts` mengenali titik hover, tarikan titik, dan tarikan garis (lepas di latar = putus, di kartu = pindah induk); `MapLinkLayer.tsx` menggambar titik/ring/dot target; `MapWires` memakai port sisi bebas, hit path untuk garis yang bisa ditarik, dan pratinjau putus-putus; `MapEdge.removable` menandai garis milik grup (proyek→chat tidak bisa dicabut); `MapCanvasStatus.tsx` memecah overlay dari `WorkspaceMap.tsx` agar tetap 786 baris. Mockup `design/acuan/Fungu Peta Sambung Node.html` disetujui user setelah revisi (4 sisi + posisi tidak berubah). Locale +12 kunci, PETA §13.4, FORK.md.
**Keputusan baru:** K-94
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** uji di jendela dev terisolasi berhasil untuk gesturnya (Zenwel→Kiosk jadi anak, port kanan→kiri tersimpan di localStorage, garis lama ditarik memutus), tetapi **sebelum** perbaikan `skipNextFit` sempat terlihat kamera ikut refit; perbaikan itu sudah ada dan typecheck lulus, belum di-klik ulang karena setelah reload profil terisolasi jatuh ke layar "Welcome to ZCode" (masalah T-235/T-260, bukan fitur ini). Data uji profil terisolasi sudah dikembalikan (Kiosk akar lagi, port dihapus, layout store dikosongkan supaya peta ditata ulang saat dibuka). Yang perlu dicek user di jendela sendiri: sambung dua grup, pastikan tidak ada kartu/kamera yang bergeser; tarik garis ke latar; sambung dari sisi atas ke sisi kiri. Jebakan: `MapWires` kini SVG selebar dunia (bukan 1×1) supaya hit path 14 px bekerja jauh dari origin; titik hover hanya `pointer-events:auto` saat tampil.

## 2026-11-19 · S-2026-11-19-zcode-hapus-proyek
**Task:** T-260 (done)
**Yang dikerjakan:** laporan user "di Fungu Dev tidak ada tombol delete" pada menu ⋯ kartu proyek. Sebabnya memang disengaja sebelumnya: `mapMenuEntries` hanya memberi `delete` untuk chat dan grup, karena hapus proyek dianggap milik `ProjectEditor` (PETA §13.3 lama). Sekarang kartu proyek dapat "Hapus proyek…" (merah, di bawah garis "Semua chat di proyek ini…") di `node-actions.ts`/`card-parts.tsx`; `useMapNodeActions` memakai `MapDeletePrompt` baru (chat cabang lewat `mutateProjectTask`, record proyek lewat `projectService.deleteProject`) sehingga dialog yang sama menyebut nama proyek + jumlah chat dan tetap menawarkan "Arsipkan saja"; `MapDeleteDialog` menerima `open`/`projects`; multi-select "Hapus" yang memuat kartu proyek kini ikut menghapus proyeknya. Locale `en-US`/`zh-CN`, PETA §13.3, FORK.md, K-92.
**Keputusan baru:** K-92
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** belum di-klik di jendela nyata oleh sesi ini (instance dev terisolasi 9239 duduk di layar "Welcome to ZCode" dan tidak bisa melewatinya), jadi bukti yang ada: `tsc -b packages/ui --force` lulus, tes `project-sidebar` 400 lulus (+1 tes menu proyek), oxlint 0 error. Perlu konfirmasi user: buka menu ⋯ sebuah kartu proyek → "Hapus proyek…" → dialog menyebut jumlah chat. Jebakan efek: menghapus proyek menghapus chat di dalamnya secara permanen (dialog menyebutnya); record proyeknya soft-delete sehingga bisa dipulihkan di Pengaturan › Proyek, tapi chat-nya tidak ikut pulih.

## 2026-11-19 · S-2026-11-19-zcode-kosong-node
**Task:** T-259 (done)
**Yang dikerjakan:** kartu "Peta masih kosong" tetap muncul padahal node sudah dibuat (laporan user + screenshot: node bebas "Seraapp" di peta tanpa proyek). Sebabnya `useMapEmpty` menghitung isi kanvas dari `visibleProjects.length` saja, jadi node bebas (grup tanpa proyek, K-88) tidak dihitung dan `projects.length === 0` menjatuhkan pilihan ke kartu `first-project`. Perbaikan: `WorkspaceMap` mengirim `forest.roots.length` (semua cabang akar yang benar-benar digambar: proyek **dan** grup) sebagai sinyal "kanvas ada isinya"; dokumentasi `map-empty.ts`/`useMapEmpty.ts` diperbarui. Tes `map-empty.test.ts` +2 (aturan + sambungan `buildMapForest` dengan satu node bebas → `null`). FORK.md.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** dibuktikan A/B di jendela dev terisolasi (CDP 9239): dengan node bebas satu-satunya isi kanvas, ekspresi lama memunculkan kartu ("Tidak ada yang fokus hari ini"), ekspresi baru tidak. Jebakan: `document.visibilityState` tetap `hidden` walau `ShowWindow` sudah dipanggil untuk semua HWND, tetapi klik lewat `element.click()`/`dispatchEvent` tetap memicu handler React (input teks butuh setter native + event `input`). Node uji & filternya sudah dibersihkan dari profil terisolasi, aplikasi dev ditutup. `tsc -b` lulus, tes `project-sidebar` 399 lulus.

## 2026-11-19 · S-2026-11-19-claude-peta-sisa
**Task:** T-258 (done)
**Yang dikerjakan:** dua beda terakhir Peta ↔ legacy ditutup. (1) Kartu "Tanpa proyek" kini 4 ikon (`ProjectNode.tsx`); ikon folder di kartu itu memunculkan toast `info` "Chat tanpa proyek pakai folder masing-masing…" + aksi "Proyek baru…" (dialog proyek upstream), karena kartu itu bukan proyek upstream (`WorkspaceMap.tsx` `setFolder`, locale `map.toast.unassignedFolder`). (2) Tombol kotak ⚙ 36 × 36 di paling kanan bar setelah Tampilan (`WorkspaceToolbar.tsx`, `.fungu-chip-square`, `CardIcon` `gear` = `roda` legacy), membuka tab Pengaturan upstream. Menu "Fungu ▾" dan ← → tetap. `jendela-gelap.png`/`jendela-terang.png` (kanan) diperbarui, PETA.md §13 (baris ikon + gear, §13.3), FORK.md.
**Keputusan baru:** – (pengecualian gear T-198 dicabut atas permintaan orkestrasi; tercatat di PETA §13.2)
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** toast upstream varian `default` tidak menggambar tombol aksi; pakai `info`. Beda yang masih terlihat di screenshot hanya shell title bar (logo "Fungu ▾", ← →, tombol jendela, lencana DEV, panel FPS dev) dan posisi bar di baris title bar (T-198). `tsc -b` lulus, tes `project-sidebar` 397 lulus. Jendela dev tetap jalan.

## 2026-11-19 · S-2026-11-19-claude-peta-akar
**Task:** T-257 (done)
**Yang dikerjakan:** kartu akar sintetis "Semua proyek" dihapus. `map-forest.ts` `layoutMap` = `susunTataLetak` legacy: kartu paling atas di kolom kiri tanpa garis masuk, jarak 18 + 24 antarcabang atas, 18 antarsaudara bersarang; opsi `root` dan `RootNode` dihapus. Kartu paling atas tidak bisa dilipat (`MapNode.foldable`, tanpa ▾/▸, seperti akar legacy). Klik kanan latar = menu "Proyek baru…" / "Node baru" (node di titik klik, `useCanvasMenuSelect` di `useMapDoubleClick.ts`). Grup tanpa folder menampilkan chip folder warisan (`MapGroupView.inheritedFolder`). Mata panah berongga (aturan `.kan-garis path` legacy). Bar atas bergaya `bar-atas.css`: pil 36 px radius 12 solid, ikon lonceng/penggeser/cari legacy (`CardIcon`), lencana, "🍄 Semua", cari s.d. 380 px. Pembanding baru `design/acuan/paritas-peta/legacy-jendela.html` (markup + CSS legacy asli, data profil uji); screenshot `jendela-gelap.png`, `jendela-terang.png`. PETA.md §13 (+9 baris, §13.3 diperbarui), FORK.md, locale `map.menu.addGroupTop` = "Node baru".
**Keputusan baru:** – (menerapkan K-91; menu klik kanan latar dicatat sebagai tambahan Fungu di PETA §13.3)
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** chip "Bara" di chat "Tanpa proyek" adalah folder kerja chat itu sendiri; legacy juga menampilkannya. Legenda legacy memang tanpa latar dan menumpuk di atas kartu; tumpukan di screenshot lama berasal dari kamera. Fungu Legacy tidak sedang jalan, jadi pembanding legacy dirender lewat Chrome headless (`--virtual-time-budget=4000` agar animasi muncul kartu selesai). Profil uji: offset seret lama dibuang ("Rapikan posisi") dan kamera disetel zoom 100 %. Tes `project-sidebar` 397 lulus, `tsc -b` lulus, `architecture:check --changed` OK. Jendela dev tetap jalan.

## 2026-11-19 · S-2026-11-19-claude-peta-visual
**Task:** T-256 (done), T-257 (todo baru)
**Yang dikerjakan:** paritas visual 1:1 Peta ↔ legacy, dibandingkan lewat screenshot zoom 100 %: jendela Fungu Legacy yang sedang jalan (PrintWindow, tidak diubah) + halaman mandiri berisi markup `KartuNode.tsx` + `kanvas.css` asli, lawan jendela dev (CDP 9239, emulasi `prefers-color-scheme`). Kode `workspace-map/`: `card-parts.tsx` (`CardIcon` salinan `ikon-kartu.tsx`, `FoldToggle` ▾/▸, ⋯ teks), `ProjectNode`/`GroupNode`/`TaskNode`/`WorkspaceNodes` (4 ikon proyek, baris bawah selalu ada, akar seperti grup legacy, waktu dihapus, ikon ✓/hapus chat), `card-size.ts` (baris bawah 33, ringkasan 34, kartu ringkas dihapus), `cards.ts` (`middleTruncate`, chip folder selalu tampil), `map-theme.css` (font 14 px/1,5 `--fungu-font`, judul `flex-start`, ⋯ 24 px, ikon 22×24, chevron 22, chip 11 px, rename `.kan-edit`, strip penanda saringan), klik 2× latar = node di titik kursor (`gesture.ts` `offsetToPoint`, `useCanvasCamera.placeNode(…, pin)`, offset dibuang saat Esc), `WorkspaceToolbar`/`MapViewPanel` (tag saringan di bawah bar, "Pas di layar" dihapus). Locale +6 kunci, `map.group.fallbackName` = "Node baru". PETA.md §13 (tabel 48 baris) + §12.4 dicoret, K-91 (K-88 diganti), FORK.md. Screenshot: `design/acuan/paritas-peta/kartu-gelap.png`, `kartu-terang.png`, `jendela-gelap.png`.
**Keputusan baru:** K-91
**Belum selesai / lanjut dari:** T-257 — kartu akar sintetis "Semua proyek" masih menjadi induk semua proyek/node bebas (legacy tidak punya; perlu ubah layout, jadi task sendiri). Toast arsip proyek, aksi "Tandai beres" = arsip, akar tanpa ikon chat/folder/fokus: batas data upstream (PETA.md §13.3).
**Catatan untuk sesi berikutnya:** jendela dev bisa tersembunyi (`visibilityState: hidden`) sehingga `Page.captureScreenshot` macet: tampilkan lewat `ShowWindow` lalu tangkap dengan `PrintWindow` (offset viewport di tangkapan = x+8). `tsc -b` lulus, `vitest` `project-sidebar` 397 lulus, `architecture:check --changed` OK. Profil uji: grup lama tetap bernama "Grup baru"; node baru kini "Node baru". Jendela dev tetap jalan (1280×800).

## 2026-11-19 · S-2026-11-18-claude-orkestrasi (T-255)
**Task:** T-255 (done)
**Yang dikerjakan:** 4 berkas tes `packages/desktop` yang gagal di Windows diperbaiki: `telemetryFieldContract` (berkas config kosong, bukan `os.devNull`), `powershell-command` (stdout UTF-8), `subagentConfigProxy` + helper `subagent-config-proxy.mjs` (`--import` URL `file://`, helper melepas preload bentuk URL), `gen-ui-runtime-assets` (`.gitattributes` `-text` untuk aset visualize + `genUiTweakRuntime.js`, lalu checkout ulang jadi LF). `pnpm test:engineering`: 1497 lulus, 0 gagal.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** checkout lama di mesin lain masih menyimpan aset visualize CRLF; pulihkan dengan `git rm -r --cached <dir>` lalu `git checkout HEAD -- <dir>`. Aset itu juga ikut paket desktop, jadi build dari checkout CRLF menghasilkan sha256 yang tidak cocok dengan `runtime-manifest.json`.

## 2026-11-19 · S-2026-11-18-claude-orkestrasi
**Task:** milestone MU selesai (T-240–T-246, T-250–T-254 done)
**Yang dikerjakan:** orkestrator: PRD `docs/PRD-PETA-REDESIGN.md` + K-90, lalu 12 sesi berurutan (T-240 ∥ T-241, T-242..T-246 Peta, T-250..T-254 redesign 10 halaman). Cek akhir di `e634fa6b`: `tsc -b packages/ui --force` lulus; `pnpm test:engineering` 1484 lulus, 13 gagal di 4 berkas `packages/desktop` (`telemetryFieldContract` — `git init` ke `\.
ul` di Windows, `gen-ui-runtime-assets`, `powershell-command`, `subagentConfigProxy`) yang tidak disentuh milestone ini (diff `397eb91e..e634fa6b` tanpa `packages/desktop`/`apps`).
**Keputusan baru:** K-90
**Belum selesai / lanjut dari:** belum teruji dengan data nyata: Peta ±200 chat, pill jalan/nunggu/butuh kamu/draf, chip kuota (PETA.md §12.4); antrean, kartu izin, dan baris tool hanya dicek dengan elemen contoh (`claude` di profil terisolasi belum login).
**Catatan untuk sesi berikutnya:** 4 berkas tes desktop di atas gagal juga tanpa perubahan MU; perlu task tersendiri bila ingin hijau di Windows. Sesi anak dua kali terhenti batas pemakaian 5 jam dan dua kali mengakhiri giliran saat menunggu build — brief perlu kalimat "jangan akhiri giliran saat menunggu".

## 2026-11-19 · S-2026-11-19-claude-redesign-provider
**Task:** T-254 (done) — Track B halaman 9–10 (task redesign terakhir)
**Yang dikerjakan:** mockup `design/acuan/Fungu Redesign - Model dan Provider.html` (`#claude`/`#provider`) + `Fungu Redesign - Server MCP.html` (`#daftar`/`#kosong`/`#form`), `?tema=terang|gelap`, dicek lewat Chrome headless terang+gelap (browser pane tidak merender berkas lokal). Kode: `settings/fungu-provider-mcp-skin.css` baru, diimpor di `model-provider-section/SectionLayout.tsx` dan `SettingsResourceGroup.tsx`. Model & provider: bingkai daftar–detail radius 12, kolom daftar panel2, item 32 px terpilih tint ungu 12 % tanpa bingkai, titik "belum tersambung" jadi idle (bukan amber), promosi coding plan (`Detail.tsx`, `data-fungu-plan-banner`) diringkas satu baris judul · harga · panah, kartu status Langganan Claude tanpa garis putus (`data-fungu-claude-status`). MCP: daftar = kartu panel tanpa garis antarbaris, baris `data-fungu-mcp-row` = titik di kiri tanpa kotak ikon + deskripsi mono + label asal redup `fungu.mcp.source.{claude,agents}`; form dalam kartu panel T-252. `StatusDot`/`McpStatusDot` pakai `text-success/warning/destructive`. Kepala/daftar `SettingsResourceGroup*` ikut membentuk Skill/Plugin/Hook. FORK.md, REDESIGN-10 §2, DESIGN-SYSTEM §8, design/README diperbarui. +2 kunci locale, tanpa token baru.
**Keputusan baru:** – (keputusan sesi: (1) grup terpisah "Punya Fungu"/"Dari CLI" **tidak** dibuat — upstream sengaja satu grup Installed (yang error/butuh otorisasi di atas); asal server cukup label teks redup. (2) Tombol "Tes koneksi" tidak ditambah (fitur baru). (3) Susunan isian form MCP tetap vertikal upstream; mockup memakai tiga kolom hanya sebagai arah. (4) Baris MCP milik plugin tetap memakai avatar plugin + titik di sudut (identitas plugin). (5) Langganan Claude sudah entri pertama daftar (T-228); urutan provider dan seret-urut tidak diubah. (6) Lencana cakupan jadi teks redup tanpa bingkai.)
**Belum selesai / lanjut dari:** tidak ada. Milestone MU Track B selesai (10/10 halaman).
**Catatan untuk sesi berikutnya:** uji terang/gelap lewat `Emulation.setEmulatedMedia` dalam satu koneksi CDP (lihat entri T-253). Sakelar Langganan Claude diuji mati→nyala, kembali Aktif. Tombol promosi coding plan tidak diklik (membuka alur login/beli Z.ai). Halaman Hooks memakai daftar sendiri (`HooksList`, di luar Area) sehingga barisnya masih bergaris; hanya kepalanya yang ikut. Jendela dev tetap jalan.

## 2026-11-18 · S-2026-11-18-claude-redesign-pengaturan
**Task:** T-253 (done) — Track B halaman 7–8
**Yang dikerjakan:** mockup `design/acuan/Fungu Redesign - Pengaturan.html` (`#umum`/`#tampilan`) + `Fungu Redesign - Proyek dan Arsip.html` (`#proyek`/`#arsip`/`#arsip-buka`/`#konfirmasi`), `?tema=terang|gelap`, dicek lewat Chrome headless terang+gelap. Kode: `settings/fungu-settings-skin.css` baru di atas kerangka panel T-252 (`SettingsPage.tsx`: `data-fungu-settings`, `data-fungu-panel-page`, judul `data-fungu-settings-title`, label grup; `SettingsPageParts.tsx`: `SettingsGroupCard` = `data-fungu-panel-card`, `SettingsRow` tanpa garis). Nav ikon redup + aktif tint ungu 12 % radius 8; judul 22 px; kartu panel radius 12. Proyek: kartu panel, path dipotong tengah (`project-sidebar/path-tail.ts` + 4 tes, terdaftar). Arsip: kartu per proyek, Unarchive bergaris di kanan, ikon hapus per chat muncul saat hover, "Delete all" pindah ke kaki daftar warna `--fungu-err` (`ArchiveManagement.tsx`). **Tema (K-45):** `funguTheme()` baru di `useTheme.ts` (berkas baru di akar `packages/ui/src` ditolak `architecture:check`) → store + hook selalu `system` dan store menulis `zcode-theme=system` (first paint desktop ikut OS sejak peluncuran berikutnya); Tampilan menampilkan pil "Ikut sistem" pengganti pemilih tema (`settingsCodePreview.tsx`). Locale +2 kunci `fungu.settings.themeLocked*`. FORK.md, REDESIGN-10 §2, DESIGN-SYSTEM §8, design/README diperbarui.
**Keputusan baru:** – (keputusan sesi: (1) tema dikunci di lapisan Fungu tanpa ubah kunci/tipe `Theme` — bukan perubahan model data, jadi tidak `blocked`. (2) Pemilih tema di menu avatar footer Pengaturan (`WorkspaceSidebarFooter.tsx`) dan "switch theme" `App.tsx` dibiarkan (di luar Area); pilihannya kini tidak berefek karena `setTheme` terkunci. (3) Ikon nav tidak dihapus karena layar sempit (`max-lg`) memakainya sebagai rel ikon; cukup diredupkan. (4) Kartu Arsip ditata lewat CSS dari `ArchiveManagement` (`ArchiveGroupCard.tsx` di luar Area tidak disentuh). (5) `DeleteAllArchivedTasksButton.tsx` tidak dipakai di mana pun, jadi tidak diubah.)
**Belum selesai / lanjut dari:** tidak ada. Lencana "Active" pratinjau kode Tampilan baru ikut tema OS setelah render ulang (perilaku upstream mode `system`).
**Catatan untuk sesi berikutnya:** tema kini ikut OS, jadi uji terang/gelap di jendela dev **bukan** lagi dengan mengganti tema tersimpan, tetapi `Emulation.setEmulatedMedia` (`prefers-color-scheme`) lewat CDP — emulasinya hilang begitu koneksi WebSocket ditutup, jadi lakukan semua langkah dalam satu sesi CDP. Diuji di jendela dev (CDP 9239) terang+gelap: Umum/Tampilan/Proyek/Arsip; Pulihkan "Cek Tugas Claude CLI Remote" → "Succeeded: 1", 51→50 (chat itu kembali terarsip setelah jendela dev dijalankan ulang, arsip Fungu 51 lagi); "Delete all" → dialog "Delete 67 archived sessions?" → Cancel, jumlah tetap. Bash tool di sesi ini membuang backslash dari heredoc (backslash ganda jadi tunggal): tulis berkas berisi path Windows/regex lewat tool Write. Jendela dev tetap jalan.

## 2026-11-18 · S-2026-11-18-claude-redesign-tinjau
**Task:** T-252 (done) — Track B halaman 5–6
**Yang dikerjakan:** mockup `design/acuan/Fungu Redesign - Panel Tinjau.html` (`#git`/`#buka`/`#kosong`/`#pratinjau`) + `Fungu Redesign - Automations.html` (`#daftar`/`#kosong`/`#edit`), `?tema=terang|gelap`, dicek lewat Chrome headless terang+gelap. Kode: `app-shell/fungu-review.css` baru (bingkai panel samping + isi tab berlatar `--fungu-panel`, tab pil aktif tint ungu 12 %, baris berkas Git 32 px radius 8 / terbuka `--fungu-sel` / diff dalam blok panel2, kartu ringkasan perubahan radius 12) diimpor di `AnimatedSidePanePanel.tsx`, `MessageChangeSummaryPanel.tsx`, `v4/ConversationFileSummaryPanel.tsx` (+ atribut `data-fungu-change-summary`). `settings/fungu-automations-skin.css` baru (segmen Scheduled/Idle, daftar otomasi satu baris 44 px, kosong garis putus, keep-awake panel2, template daftar ringkas dua kolom). **Kerangka panel** `settings/fungu-panel-frame.css` baru: `data-fungu-panel-page` (judul 18 px) + `data-fungu-panel-card` (kartu panel radius 12, isian panel2) dipasang di `AutomationEditView.tsx`; T-253 cukup memasang dua atribut itu + mengimpor CSS-nya. FORK.md, REDESIGN-10 §2, DESIGN-SYSTEM §8, design/README diperbarui. Tanpa token/locale baru.
**Keputusan baru:** – (keputusan sesi: (1) **tidak ada tombol aksi utama di kaki panel Git** — GitPane upstream tidak punya aksi commit di panel (ada di "Git tools" header); menambahkannya = fitur baru, jadi hierarki cukup lewat baris tenang + Refresh di kanan atas. (2) Daftar otomasi **tanpa sakelar** dan status tetap **ikon + warna upstream**, bukan titik baru: jeda/lanjut sudah ada di menu ⋯ dan menambah sakelar/titik butuh JSX baru di kartu; ringkasan prompt disembunyikan di daftar (minimalis), tetap terbaca di halaman edit. (3) Template tanpa ikon dan deskripsi (daftar ringkas, anti "kartu berikon"); klik tetap mengisi form baru. (4) Halaman edit: seluruh form satu kartu (bukan dua) supaya tidak menyentuh struktur JSX form; mockup disesuaikan.)
**Belum selesai / lanjut dari:** tidak ada. Data uji **tidak punya otomasi** dan **tidak punya ringkasan perubahan** di chat: daftar otomasi dicek dengan tiga kartu contoh bermarkup upstream yang disisipkan lewat CDP lalu dihapus; kartu ringkasan dicek lewat computed style elemen contoh (radius 12, latar panel, garis). Panel Git dicek nyata (chat "Jalankan perintah: echo halo-fungu", berkas `core` +1 −1).
**Catatan untuk sesi berikutnya:** jebakan Vite T-251 kambuh lebih parah: impor CSS yang ditambah sebelum berkasnya ada membuat resolver menyimpan "tidak ada" — hapus/tulis ulang/`touch` **tidak** cukup; yang berhasil = **ganti nama berkas CSS** (karena itu namanya `fungu-panel-frame.css`/`fungu-automations-skin.css`). Tulis berkas CSS dulu, baru impornya. Dari Automations tidak ada jalan kembali ke Peta lewat menu judul; reload jendela (selalu mulai di Peta). Diff di tema terang terlihat pucat saat uji ganti class `<html>` karena renderer diff tetap memakai tema gelap React — bukan dari CSS ini. `MessageChangeSummaryPanel.tsx` upstream belum terformat oxfmt: jangan format seluruh berkas. Tema dikembalikan gelap, jendela dev tetap jalan.

## 2026-11-18 · S-2026-11-18-claude-redesign-komposer
**Task:** T-251 (done) — Track B halaman 3–4
**Yang dikerjakan:** mockup `design/acuan/Fungu Redesign - Komposer.html` (`#biasa`/`#antrean`/`#jalan`/`#draf`) + `Fungu Redesign - Kartu Izin.html` (`?tema=terang|gelap`; dicek lewat Chrome headless terang+gelap). Kode: `v4/fungu-composer.css` baru (kotak tulis radius 12, chip mode/model pil, kirim ungu, berhenti netral, dock antrean, `.fungu-ask-pill`, kartu izin/pertanyaan radius 12 + cincin amber, tombol utama ungu, modal input) diimpor di `ConversationComposer.tsx` + `V4InteractionDialogs.tsx`; `PermissionDialog.tsx` + `ElicitationDialog.tsx` dapat pill "Butuh kamu" (kunci lama `map.status.attention`); atribut `data-fungu-interaction-card` di `PermissionDialog.tsx` dan `V4UserInputDialog.tsx`. FORK.md, REDESIGN-10 §2, DESIGN-SYSTEM §8, design/README diperbarui. Tanpa token/locale baru.
**Keputusan baru:** – (keputusan sesi: (1) menu mode izin & model **tidak** dijadikan opsi berdampingan — menu upstream punya deskripsi tiap mode dan logika claude-cli (T-235); cukup pemicunya jadi chip. (2) Pola tombol bertingkat K-49 tidak dipakai di kartu izin: daftar opsi bernomor + Tab/panah + Enter + isian umpan balik adalah perilaku upstream; hanya kulitnya. (3) Penanda amber = pill "Butuh kamu" + cincin tipis, bukan garis kiri (anti "accent rail"); judul/opsi upstream tidak diterjemahkan. (4) Fokus kotak tulis tetap amber (`--color-input-border-focused` = secondary, T-180), mockup ikut. (5) Kartu pertanyaan tetap vertikal (opsi punya deskripsi).)
**Belum selesai / lanjut dari:** tidak ada. Antrean dan kartu izin/pertanyaan **tidak bisa dimunculkan alami** di jendela dev: `claude` di data terisolasi minta login ulang (butuh credential) sehingga agent langsung gagal; gaya keduanya dicek dengan elemen contoh bermarkup upstream yang disisipkan lewat CDP lalu dihapus.
**Catatan untuk sesi berikutnya:** berkas CSS baru yang diimpor sebelum berkasnya ada membuat Vite menyimpan galat "Failed to resolve import" — hapus lalu tulis ulang berkas CSS (picu watcher), lalu reload. Uji ini membuat satu chat baru "Jalankan perintah: echo halo-fungu" (Zenwel, status Ada kendala) di data terisolasi. Tema dikembalikan gelap, jendela dev tetap jalan.

## 2026-11-18 · S-2026-11-18-claude-redesign-chat
**Task:** T-250 (done) — Track B halaman 1–2
**Yang dikerjakan:** mockup `design/acuan/Fungu Redesign - Layar Chat.html` + `Fungu Redesign - Chat Baru.html` (`data-theme` dari `matchMedia`, `?tema=terang|gelap` untuk cek; gelap di browser pane, terang lewat Chrome headless karena pane selalu gelap untuk file lokal). Kode: `WorkspaceHeader.tsx` (grup kiri ← Peta · judul · pill, hanya bila `leadingSlot`), `project-sidebar/workspace-map/ChatStatusPill.tsx` baru (ekspor lewat `project-sidebar/index.tsx`; `fungu-shell` ditolak `architecture:check`) (`taskStatusOf` + `STATUS_COLOR` dari `useOptionalProjectDirectory`), `v4/fungu-chat.css` baru (pill, chip, balon user, baris tool `.group/tool-summary`, chip prompt saran) diimpor di `SessionPane.tsx`, `ConversationHeader.tsx` (badge → chip), `conversationLayout.ts` (`max-w-3xl`), `ConversationDraftEmptyState.tsx` (jamur Fungu, sapaan `fungu.chat.greeting.*` maks 22 px). Locale +4 kunci. FORK.md, REDESIGN-10 §2, DESIGN-SYSTEM §8, design/README diperbarui.
**Keputusan baru:** – (keputusan sesi: pill status diletakkan setelah ⋯ judul karena `WorkspaceHeaderSections.tsx` di luar Area — mockup ikut disesuaikan; draf tidak menampilkan chip folder karena baris proyek komposer tepat di bawahnya sudah menampilkannya (UI minimalis); tool rows tidak dijadikan kartu ala `Fungu Kartu Tool.html` opsi A — cukup baris tipis + tint hover, supaya renderer upstream tak tersentuh; lebar baca 768 px juga di jendela lebar.)
**Belum selesai / lanjut dari:** tidak ada. Baris tool hanya dicek lewat aturan CSS yang termuat (data uji tidak punya tool call).
**Catatan untuk sesi berikutnya:** skrip CDP sederhana (Node 24 punya `WebSocket`): `/json` → page `localhost:5174` → `Runtime.evaluate` / `Page.captureScreenshot` / `Input.dispatchMouseEvent`. Klik kartu chat sekali = buka chat; klik 2× judul = rename (Esc). Ikon 💬 kartu proyek Zenwel (1260,497) membuka draf tanpa membuat chat. Impor CSS dari `SessionPane.tsx` harus relatif (`./fungu-chat.css`); alias `@/…css` sempat gagal di Vite. Tema dikembalikan gelap, jendela dev tetap jalan.

## 2026-11-18 · S-2026-11-18-claude-peta-poles
**Task:** T-246 (done) — task terakhir Track A
**Yang dikerjakan:** temuan PETA.md §12 B11, P1–P5, P7–P10. Mockup `design/acuan/Fungu Peta Poles.html` (`#kartu`/`#rename`/`#menu`/`#toast`/`#panel`, dicek terang+gelap lewat Chrome headless). Toast arsip sendiri `workspace-map/MapToast.tsx` (port `ToastUrungkan`/`.kan-toast`) + store `hideMapTasks`/`revealMapTasks` (kartu hilang seketika) + hook `useMapProjects`; teks dari modul murni baru `map-toast.ts` (`archiveScope`, `archiveToastMessage`, `toastTitle`). `card-size.ts`: nama 14/19 px (`700 14px`, huruf 8,2), kartu ringkas 44 px (`infoRow`, `titleIcons`, `cardMinHeight(kind, infoRow)`), pratinjau 93 supaya lipatan tetap 160. `cards.ts`: `cardFolderChip`, `projectHasInfoRow`. `ProjectNode`/`GroupNode`: ikon hover di baris judul bila tanpa chip; `RenameField fresh` (“Esc batal” hanya untuk node baru, `renamingFresh`). `map-theme.css`: ⋯ opacity 0, `.fungu-editing` tanpa cincin, `cursor:text`, `fungu-menu-in` = `kan-muncul` + reduced motion, `.fungu-toast`. Panel grup "Saring di grup ini…". Locale `map.renameBack`, `map.panel.searchGroup`, `map.toast.archivedOne`, `map.toast.archivedBranch`. PETA.md §12 dicoret + §12.4 sisa Track A.
**Keputusan baru:** – (keputusan sesi: P1 — hanya ⋯ yang opacity 0; ikon hover tetap redup 0,35 karena legacy `.kan-aksi-kartu` memang 0,35 (T-090 opsi B), urutan acuan K-90 menaruh legacy di atas teks temuan. B11 — arsip proyek/grup berbunyi "N chat di “Nama” diarsipkan", bukan "“Nama” diarsipkan (N chat ikut)", karena kartu proyek/grup tetap ada. P9 — legacy selalu punya baris bawah, jadi "tanpa baris info kosong" diwujudkan sebagai kartu ringkas 44 px dengan ikon di baris judul (UI minimalis); aturan chip-beda-nama juga dipakai untuk grup.)
**Belum selesai / lanjut dari:** tidak ada. Track A selesai; sisa temuan (hanya yang tak bisa diuji tanpa data) di PETA.md §12.4.
**Catatan untuk sesi berikutnya:** diuji di jendela dev (CDP 9239) gelap + terang: nama 14 px, Fungu/Tanpa proyek/Printer/Grup baru = 44 px tanpa baris bawah, Zenwel (chip android-zenwel-dev) 70 px; hover Printer → ⋯ opacity 1, kartu lain 0; F2 Zenwel → "Esc kembali" tanpa cincin; klik 2× latar → "Esc batal", Esc menghapus node; menu grup `fungu-menu-in` 0,18 dtk; panel grup placeholder "Saring di grup ini…"; arsip chat lewat ikon → kartu hilang <30 ms, toast "“pull remote. lalu cek terkait warning p…” diarsipkan" 22 px dari bawah, Urungkan memulihkan; Del "Tanpa proyek" → "4 chat di “Tanpa proyek” diarsipkan" → Urungkan (✓ 3 kembali). Tema dikembalikan gelap, data uji utuh. `useMapNodeActions.tsx` 799 baris dan `WorkspaceMap.tsx` 797 baris: tambahan berikutnya harus memindah kode keluar dulu. `oxfmt` pada folder `workspace-map/` ikut merapikan ±13 berkas lain yang belum terformat — format per berkas saja.

## 2026-11-18 · S-2026-11-18-claude-peta-navigasi
**Task:** T-245 (done)
**Yang dikerjakan:** temuan PETA.md §12 B1–B4, B12, P6. Mockup `design/acuan/Fungu Peta Navigasi.html` (`#akar`/`#masuk`/`#tampilan`/`#klik2`/`#pilih`/`#kosong`, dicek terang+gelap lewat Chrome headless). Bar: satu pil crumb seperti legacy `.kan-crumbs` dengan crumb akar "🍄 Semua" (nonaktif di akar) → tombol kanvas "← Peta proyek" (`MapBackButton`) dihapus. Tombol zoom +/⛶/−/⭯ di pojok kanvas dihapus (`CanvasButton`, `.fungu-controls`); "Pas di layar" pindah ke Tampilan › Posisi di atas "Rapikan posisi" (`MapViewPanel.tsx`), zoom lewat Ctrl+roda. Klik 2× latar: `useCanvasCamera.placeNode` + `gesture.cameraPlacing` menggeser kamera (zoom tetap) supaya kartu baru jatuh tepat di bawah kursor dan fit ulang dilewati. Klik kanan kartu akar membuka menu; klik kanan tidak mereset multi-select (`selection.selectionAfterContextMenu`). Bilah multi-select tetap saat menyeret dan ikut kartu yang diseret (`selectionBarBoxes`). Legenda tidak digambar di keadaan kosong. Locale +2/−3 kunci `map.*`. +6 tes (`selection.test.ts`, `gesture.test.ts`, sudah terdaftar).
**Keputusan baru:** – (keputusan sesi: B3 tidak menaruh kartu di titik klik lewat offset — K-88 menolaknya karena offset membuat kartu menimpa tetangga — jadi kartu tetap di slot otomatis dan **peta** yang digeser 0,4 dtk supaya kartu muncul di bawah kursor; "Pas di layar" dipertahankan di Tampilan walau legacy tidak punya, karena tanpa tombol pojok tidak ada jalan lain untuk membingkai ulang; klik kanan kartu lain saat multi-select mempertahankan pilihan seperti legacy `onMenu`.)
**Belum selesai / lanjut dari:** tidak ada.
**Catatan untuk sesi berikutnya:** diuji di jendela dev (CDP 9239) gelap + terang: pil "Semua" nonaktif di akar, Masuk proyek → "Semua › Zenwel" tanpa tombol kembali, klik "Semua" kembali; klik kanan "Semua proyek" → menu Proyek baru/Tambah grup; Ctrl+klik 2 kartu lalu klik kanan → tetap "2 dipilih"; seret dengan multi-select → bilah tetap dan turun ikut kartu; klik 2× latar di (500,850) dan (700,950) → kartu baru tepat di titik itu, Esc menghapusnya; Fokus hari ini (kosong) → legenda hilang. Data uji dikembalikan (layout store, grup), tema dikembalikan gelap. Hati-hati: hasil `cdp eval` yang di-`JSON.stringify` dua kali — parse dulu sebelum menulis balik ke localStorage (sempat menulis `"undefined"` ke `fungu:project-map:layout` lalu dipulihkan dari cadangan). `WorkspaceMap.tsx` kini 784 baris.

## 2026-11-18 · S-2026-11-18-claude-peta-grup
**Task:** T-244 (done)
**Yang dikerjakan:** temuan PETA.md §12 R6, R7, R8, B7–B10. Mockup `design/acuan/Fungu Peta Grup.html` (`#a`–`#d`, dicek terang+gelap lewat Chrome headless). Pratinjau lipatan sekarang pohon bertingkat: `map-forest.ts` `branchPreviewTree` + `preview.ts` `previewTreeLayout`, `layoutMap` menerima `previewBranches` (forest dengan chat beres, dari hook baru `useMapForests.ts`) sehingga kartu yang isinya hanya chat beres tetap terlipat dan batangnya = "N chat di dalam"; kartu memakai `CardFoldPreview` (`card-parts.tsx`) + "· N punya draf". Chip `✓ N` grup = tombol tab Beres; aturan `doneChipShown` (hilang saat beres tampil atau terlipat, seperti legacy `beres: 0`). Ikon hover grup chat/node/folder/fokus; menu grup urutan legacy + Bintangi + Arsipkan; `group-store.ts` `pinned` + `starredBranches` → `applyFilters(…, starred)`. Klik 2× grup ber-scope = chat baru (`map-interactions.ts`). Bilah multi-select: Lipat (dan Arsipkan) aktif untuk grup. Bug ikut diperbaiki: membuka panel grup memicu "Maximum update depth" (`useMapPanelSnapshot` membuat array baris baru tiap render) dan tab Beres grup kosong (forest tersaring) — kini memo + forest tanpa saringan; chat beres yang di-klaim grup kini ikut `✓ N`. Locale +2 kunci. +14 tes `group-card.test.ts` (terdaftar).
**Keputusan baru:** – (keputusan sesi: kartu terlipat menggambar chat beres di pratinjau supaya batang cocok dengan keterangan — legacy menyembunyikannya di pratinjau tapi tetap menghitungnya; chip `✓ N` disembunyikan saat terlipat seperti legacy; grup tanpa proyek (tidak bisa memuat chat) tetap lipat/buka saat klik 2×; bintang grup disimpan di store grup localStorage, bukan skema DB.)
**Belum selesai / lanjut dari:** tidak ada.
**Catatan untuk sesi berikutnya:** diuji di jendela dev (CDP 9239) gelap + terang dengan data uji sementara (grup `Uji lipat` + subgrup di Tanpa proyek, klaim 4 chat): Fungu terlipat → 3 batang beres + "3 chat di dalam"; grup terlipat → pratinjau bertingkat "4 chat di dalam"; chip ✓ 3 grup → panel tab Beres · 3; menu grup berisi Bintangi/Arsipkan, Bintangi → bintang di kartu; Ctrl+klik dua grup → Lipat aktif dan melipat. Data uji, lipatan, dan tema dikembalikan. Klik 2× grup tidak dicoba di jendela (akan membuat chat sungguhan) — dicakup tes unit. `WorkspaceMap.tsx` 796 baris: tambahan berikutnya sebaiknya lewat hook terpisah.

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


## 2026-11-17 · S-2026-11-16-claude-mc (judul otomatis)
**Task:** T-224 (done untuk kode dan tes; panggilan Haiku nyata belum)
**Yang dikerjakan:** helper judul murni (prompt + pembersih) di shared,adapter memanggil satu proses `claude -p --model haiku` setelah giliran pertama sukses lalu memancarkan `SessionTitleUpdated generated`. 5 tes shared baru hijau; `turbo typecheck @zcode/bootstrap` lolos. FORK.md: 6 baris patch baru.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** verifikasi panggilan Haiku nyata dan bahwa judul generated hanya mengganti nama default di aplikasi berjalan.
**Catatan untuk sesi berikutnya:** K-46 — satu panggilan singkat, sekali setelah giliran pertama; jangan menimpa nama yang user ubah. Env anak dibersihkan (K-85).

## 2026-11-17 · S-2026-11-16-claude-mc (hook & penanda)
**Task:** T-223 (done untuk kode dan tes; CLI nyata belum)
**Yang dikerjakan:** `system/hook_started`/`hook_response` → `HookRunStarted`/`HookRunCompleted` dengan `hookRunId` sama; `compact_boundary`/`api_retry`/`rate_limit_event` tampil sebagai kartu penanda ringkas. 1 tes adapter baru hijau (22 total); `turbo typecheck @zcode/bootstrap` lolos. FORK.md: 2 baris patch baru.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** verifikasi `hook_id` nyata dan tampilan penanda di aplikasi berjalan.
**Catatan untuk sesi berikutnya:** `HookInvocationRow` sudah ada di proyeksi v4; jangan menambah komponen baru. Penanda ringkas dipakai karena payload `CompactBoundary` resmi membutuhkan field yang tidak dikirim CLI mode `-p`.
## 2026-11-17 · S-2026-11-16-claude-mc (MCP)
**Task:** T-222 (done sebagian: elicitation jalan; status server & --mcp-config belum)
**Yang dikerjakan:** `control_request` `elicitation` kini memunculkan dialog `McpElicitation` upstream dan jawaban dikirim sebagai `control_response allow` + `content`. 1 tes shared + 1 tes adapter baru hijau (25 shared, 21 adapter); `turbo typecheck @zcode/bootstrap` lolos. FORK.md: 6 baris patch baru.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** status server MCP dari `initialize`/`system/init` belum ditampilkan; keputusan menyuntik server MCP ZCode lewat `--mcp-config` belum diambil — keduanya perlu task lanjutan.
**Catatan untuk sesi berikutnya:** server MCP user tetap dibaca CLI sendiri; jangan memindai `~/.claude.json` dari fork. `toolName: "McpElicitation"` sudah dikenali proyeksi v4.
## 2026-11-17 · S-2026-11-16-claude-mc (lampiran)
**Task:** T-221 (done untuk kode dan tes; lampiran nyata belum)
**Yang dikerjakan:** helper `barisPesanUserDenganLampiran` membangun blok konten stream-json: gambar base64 sebagai blok `image` dengan `source.media_type`, berkas lain sebagai rujukan teks. `input-facade` meneruskan `storedAttachments`; adapter memilih helper bila ada lampiran. 2 tes shared + 1 tes adapter baru hijau (24 shared, 20 adapter); `turbo typecheck @zcode/bootstrap` lolos. Mockup Lampiran Terkirim terdaftar. FORK.md: 8 baris patch baru.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** verifikasi penerimaan blok image oleh CLI 2.1.325 dan lampiran nyata dari composer.
**Catatan untuk sesi berikutnya:** berkas bukan gambar sengaja jadi rujukan teks dulu, bukan diunggah sebagai blok `document` — belum ada dukungan yang diverifikasi di mode `-p`.
## 2026-11-17 · S-2026-11-16-claude-mc (antrean & stop)
**Task:** T-220 (done sebagian: antrean + interrupt jalan; steer belum)
**Yang dikerjakan:** `claudeChatBridge` mendaftarkan handler stop per sesi; perintah `stop` v4 mengirim `control_request interrupt` lewat stdin tanpa mematikan proses. `sendInput` menunggu `giliranSelesai` bila adapter sibuk (antrean sederhana). 2 tes bridge baru hijau; `turbo typecheck @zcode/bootstrap` lolos. Mockup antrean terdaftar. FORK.md: 7 baris patch baru.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** steer (sisipkan ke giliran berjalan) tidak didukung mode `-p`; interrupt belum diuji dengan CLI nyata.
**Catatan untuk sesi berikutnya:** `hentikanClaude` dipanggil lebih dulu di handler `stop`, sebelum logika `stopActiveForegroundExecution` upstream; aman bila tidak ada chat Claude (mengembalikan false).

## 2026-11-17 · S-2026-11-16-claude-mc (pemakaian)
**Task:** T-219 (done sebagian: usage token jalan; popover kuota peta belum)
**Yang dikerjakan:** `result.usage` diurai di shared menjadi input/output/cache token; adapter memancarkan `ModelComplete` sebelum `TurnComplete` sehingga indikator konteks dan pemakaian kumulatif terisi. `rate_limit_event` tampil sebagai kartu ringkas. 1 tes shared + 1 tes adapter baru hijau (22 shared, 19 adapter); `turbo typecheck @zcode/bootstrap` lolos. FORK.md: 4 baris patch baru.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** popover kuota peta belum memakai status `rate_limit_event` — butuh jalur Host tambahan. Angka token belum diverifikasi dengan CLI nyata.
**Catatan untuk sesi berikutnya:** jangan menambah event usage baru; `ModelComplete` sudah merupakan sumber resmi `usage.cumulative` di proyeksi v4.

## 2026-11-17 · S-2026-11-16-claude-mc (subagent)
**Task:** T-218 (done untuk kode dan tes; CLI nyata belum)
**Yang dikerjakan:** argumen `claude` menyertakan `--forward-subagent-text`. Adapter memetakan `Task`/`Agent` → `SubagentSpawned`, baris ber-`parent_tool_use_id` → `SubagentMessage`, dan `tool_result` → `SubagentStopped`; `SubagentRow` + drilldown sudah ada di proyeksi v4. 1 tes adapter baru hijau (18 total); argumen shared diuji (21 total); `turbo typecheck @zcode/bootstrap` lolos. Mockup Subagent terdaftar. FORK.md: 6 baris patch baru.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** verifikasi bentuk `parent_tool_use_id` dari CLI 2.1.325 dan drilldown di aplikasi berjalan.
**Catatan untuk sesi berikutnya:** `agentId` memakai tool call id, sama dengan `parentToolCallId`, supaya baris subagent dan kartu tool `Task` saling terhubung.

## 2026-11-17 · S-2026-11-16-claude-mc (pertanyaan user)
**Task:** T-217 (done untuk kode dan tes; dialog nyata belum)
**Yang dikerjakan:** tool `AskUserQuestion` kini memunculkan `PendingInteraction` `userInput` (dialog pilihan + jawaban bebas) lewat `PermissionRequested` dengan `toolName` yang dikenali proyeksi v4. Jawaban dikirim balik ke CLI sebagai blok `tool_result` lewat helper `barisHasilAlatClaude`; field `content` ditambahkan ke jembatan izin untuk jawaban terstruktur. 1 tes shared + 1 tes adapter baru hijau (21 shared, 17 adapter); `turbo typecheck @zcode/bootstrap` lolos. Mockup Kartu Pertanyaan terdaftar. FORK.md: 8 baris patch baru.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** verifikasi format `questions` nyata dari CLI 2.1.325 dan dialog di aplikasi berjalan.
**Catatan untuk sesi berikutnya:** `resolveInteraction` untuk userInput membawa `answer.content`; jangan dibuang, karena itu sumber jawaban terstruktur AskUserQuestion.

## 2026-11-17 · S-2026-11-16-claude-mc (todo & rencana)
**Task:** T-216 (done untuk kode dan tes; alur nyata belum)
**Yang dikerjakan:** `TodoWrite` sudah otomatis menjadi `PlanState` lewat `ToolCallScheduled` T-210 + `extractPlanStepsFromToolInput` upstream (tool name dan input diteruskan apa adanya). `ExitPlanMode` kini memunculkan dialog persetujuan rencana lewat jembatan izin T-211, dengan jawaban diteruskan ke stdin dan `PermissionResolved`/`PermissionDenied`. 2 tes adapter baru hijau (16 total); `turbo typecheck @zcode/bootstrap` lolos. Mockup Todo Rencana terdaftar. FORK.md: 3 baris patch baru.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** verifikasi format `todos` nyata dari CLI 2.1.325 dan dialog rencana di aplikasi berjalan.
**Catatan untuk sesi berikutnya:** jangan membuat row plan baru — proyeksi v4 sudah punya `PlanState` dan `ConversationStatusPanel`. Ini berlaku juga untuk AskUserQuestion (T-217) yang memakai `PendingInteraction` `userInput`.

## 2026-11-17 · S-2026-11-16-claude-mc (menu /)
**Task:** T-215 (done untuk kode dan tes; menu di aplikasi belum)
**Yang dikerjakan:** parser `uraiBarisPerintahClaude` (shared) membatasi perintah bawaan ke daftar aman K-57 dan mengelompokkan plugin/skill. Layanan `getDaftarPerintah(folder)` menjalankan `initialize` di folder kerja chat dengan cache per folder. UI menggabungkan hasilnya ke `useSlashCommands` lewat registry kecil; hanya aktif untuk provider `claude-cli`, tidak menimpa daftar ZCode. 3 tes shared + 2 tes UI baru hijau; `tsc -b shared/services/ui` lolos. FORK.md: 11 baris patch baru.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** verifikasi menu `/` di aplikasi berjalan, termasuk skill proyek per folder.
**Catatan untuk sesi berikutnya:** satu balasan `initialize` dipakai model (T-208) dan perintah (T-215); bila kelak butuh subagent (`agents`), parsers bisa ditambahkan di berkas yang sama. Jangan menaruh perintah Claude langsung di store workspace—satu workspace bisa punya chat dengan provider berbeda.

## 2026-11-17 · S-2026-11-16-claude-mc (effort)
**Task:** T-214 (done untuk kode dan tes; tampilan aplikasi belum)
**Yang dikerjakan:** `bangunOpsiEffortClaude` (pure) membentuk `ZCodeConfigOption` dari `ModelClaudeCli.effort`, hook `useClaudeCliThoughtOption` mengambil daftar model dari `claudeCliService.getDaftarModel()`, dan `V4ComposerToolbar` memakainya bila provider = `claude-cli`. 4 tes baru hijau; `tsc -b packages/ui --force` lolos. Mockup model Claude terdaftar. FORK.md: 5 baris patch baru.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** verifikasi tampilan effort di aplikasi berjalan dan perubahan effort ke CLI nyata.
**Catatan untuk sesi berikutnya:** `effort` sudah diurai T-208 dari `initialize.supportedEffortLevels`; jangan menambah daftar level hardcoded. Jalur ke CLI: `reasoningLevel` → `effort` → `--effort` saat spawn, atau `apply_flag_settings` saat ganti di tengah sesi (T-212).

## 2026-11-16 · S-2026-11-16-claude-mc (status & galat)
**Task:** T-213 (done untuk kode dan tes; tampilan aplikasi belum)
**Yang dikerjakan:** `klasifikasiGalatChatClaude` (shared) memetakan galat CLI ke kode `fungu.claude.loginExpired`/`cliNotFound`/`processDied`/`generic` + pesan Indonesia. Adapter kini memancarkan `TurnError` berkode (sebelum `TurnComplete`) sehingga `snapshot.control.lastError` terisi — efek sampingnya, status kartu peta otomatis jadi `failed` lewat `phase: error` di `taskStatusOf` (tidak ada perubahan peta). `ChatErrorBanner` menampilkan tombol Login untuk kode loginExpired; `SessionPane` menyalurkannya lewat `ConversationComposer` ke `claudeCliService.mulaiLogin()`. Pesan CLI yang belum dikenal tampil sebagai kartu cadangan ringkas; sejumlah jenis yang memang belum dipakai sengaja diabaikan. 4 tes shared baru (20 total) + 2 tes adapter baru (14 total) hijau. Mockup `Fungu Galat Login Claude.html` terdaftar. FORK.md: 11 baris patch baru.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** verifikasi banner, tombol Login, dan status peta di aplikasi berjalan dengan CLI nyata (user perlu `claude auth login`).
**Catatan untuk sesi berikutnya:** `lastError` diisi lewat `TurnError`; jangan menambah kolom status baru di peta. Error login terdeteksi dari teks `OAuth session expired` yang muncul sebagai `result` `is_error: true` (bukan `auth_status`).

## 2026-11-16 · S-2026-11-16-claude-mc (resume)
**Task:** T-212 (done untuk kode dan tes; verifikasi CLI nyata belum)
**Yang dikerjakan:** `claudeSessionResume.ts` (baru) menyimpan/membaca `session_id` Claude sebagai entri generik `fungu:claude-session-id` di session store CLI — tanpa tabel/kolom upstream baru dan tanpa perubahan Host. `input-facade` membaca id tersimpan sebelum adapter dibuat (dipakai `--resume`) dan menyimpan id dari `system/init`. Adapter mengirim `control_request` `set_model` / `apply_flag_settings.effortLevel` bila model/effort berubah di tengah sesi; model/effort diteruskan per giliran. 4 tes helper baru + 1 tes adapter baru hijau (16 tes di dua berkas). FORK.md: 6 baris patch baru.
**Keputusan baru:** – (memakai entri generik session store, bukan sidecar berkas maupun `tasks.meta_json` Host; lebih sedikit jalur dan tidak menyentuh skema)
**Belum selesai / lanjut dari:** verifikasi `--resume` dengan `claude` nyata, termasuk apakah `system/init` mengembalikan id yang sama; effort `apply_flag_settings` belum diuji ke CLI 2.1.325.
**Catatan untuk sesi berikutnya:** jangan menambah kolom di `tasks`; bila kelak butuh `meta_json` Host, baru tambahkan jalur CLI→Host. `set_model` hanya menerima `model` (tanpa effort) menurut SDK 0.3.220.

## 2026-11-16 · S-2026-11-16-claude-mc (izin)
**Task:** T-211 (done untuk kode dan tes; round-trip CLI nyata belum)
**Yang dikerjakan:** `susunArgumenChatClaude` menambah `--permission-prompt-tool stdio` dan `--permission-mode`; helper murni `barisJawabanIzinClaude`/`barisGalatKontrolClaude` di shared. `claudePermissionBridge.ts` (baru) menyimpan penjawab per `interactionId` berawalan `claude:`. Adapter mengubah `can_use_tool` jadi `PermissionRequested` dan, saat `resolveInteraction` menjawab, menulis `control_response` ke stdin (`allow`/`deny`, `updatedPermissions` destination `session` untuk "izinkan selalu") lalu memancarkan `PermissionResolved`/`PermissionDenied`. Handler `interaction-background.ts` mencoba jembatan ini lebih dulu. 3 tes shared baru (16 total) + 3 tes adapter baru (11 total) hijau. FORK.md: 9 baris patch baru.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** verifikasi dialog izin dan round-trip dengan `claude` nyata di aplikasi berjalan (butuh `claude auth login`). Elicitation MCP masih dibalas error sampai T-222.
**Catatan untuk sesi berikutnya:** `interactionId` memakai awalan `claude:` supaya handler v4 bisa membedakan izin Claude dari broker upstream. `request_id` asli dipakai saat menulis `control_response`, bukan `interactionId`. `PermissionResolved`/`PermissionDenied` wajib dipancarkan agar `settlePermission` menghapus `pendingInteraction` (join key = `toolCallId`).

## 2026-11-16 · S-2026-11-16-claude-mc (lanjutan)
**Task:** T-210 (done untuk kode dan tes; tampilan aplikasi belum)
**Yang dikerjakan:** `claudeChatSession.ts` menerima blok `tool_use` (`assistant`) dan `tool_result` (`user`), memancarkan `ToolCallScheduled`/`ToolCallStarted`/`ToolCallResult` ke pipeline v4, dan menyimpan tool part dengan `callID` sama agar kartu tetap tampil saat cold resume. Input Write/Edit disaring jadi `file_path` saja di event (isi diff tidak tampil sebelum izin, T-101); isi lengkap tetap di tool part. 2 tes baru (total 8) di `bootstrap/tests/claude-chat-session.test.ts`. `turbo typecheck @zcode/bootstrap` lolos. `design/README.md`: daftar mockup `Fungu Kartu Tool.html`. FORK.md: 3 baris patch baru.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** verifikasi tampilan kartu tool di aplikasi berjalan; izin alat belum ada (`can_use_tool`, T-211), jadi tool belum dijembatani ke `PermissionDialog`.
**Catatan untuk sesi berikutnya:** `ToolCallResult` tanpa `ToolCallScheduled` tidak merender apa pun — urutan Scheduled → Result wajib. `assistant` final message dipakai, bukan `stream_event content_block_start`, supaya tidak dobel.

## 2026-11-16 · S-2026-11-16-claude-mc
**Task:** T-209 (done untuk kode dan tes; verifikasi aplikasi berjalan belum)
**Yang dikerjakan:** mengambil alih T-209 dari sesi runner dan menyelesaikan integrasi K-83. `apps/zcode-cli/packages/bootstrap/src/app/claudeChatSession.ts` (baru): adapter satu proses `claude` per sesi, memakai helper murni `@zcode/shared/claude-cli`, memancarkan `TurnStarted`/`ModelStreaming` (text/reasoning)/`TurnComplete` lewat `runtime.appendEvent`, menyimpan transcript lewat `sessionStore.saveMessage`/`savePart`, interrupt + bunuh pohon, menangkap `session_id`. `input-facade.ts`: `sendInput` mencabang sebelum `admitPrompt` bila `intent.modelSelection.providerId = "claude-cli"`; `create-app.ts` meneruskan `workingDirectory` + `sessionStore`. `V4ComposerToolbar.tsx`: kunci model Claude dilepas. `composerSubmissionConfig.ts`: seleksi `claude-cli` dikecualikan dari validasi katalog registry supaya kirim pesan tidak diblokir. Tes baru `bootstrap/tests/claude-chat-session.test.ts` (6 hijau, proses palsu) dan `ui/src/v4/composer/composerSubmissionConfig.test.ts` (3 hijau). FORK.md: 8 baris patch baru.
**Keputusan baru:** – (deteksi runtime memakai `providerId = "claude-cli"` pada seleksi model per giliran, bukan field baru di `AgentRuntimeConfig`; ini mengikuti K-83 dan tidak menyentuh skema upstream)
**Belum selesai / lanjut dari:** uji interrupt/stream ke CLI nyata dan tampilan v4 di aplikasi berjalan — `claude auth status` masih `loggedIn: false`, jadi user perlu `claude auth login` di terminal sendiri. Kartu tool dan izin menyusul di T-210/T-211; `session_id` baru dicatat di log, belum masuk `tasks.meta_json` (T-212).
**Catatan untuk sesi berikutnya:** zcode-cli tidak mendependensi `@zcode/services`, jadi `ChatClaude` lama tidak bisa di-import; adapter baru sengaja memakai helper murni shared + `child_process`. Teks v4 harus `ModelStreaming` dengan `assistantMessageId`/`partId`; `appendEvent` tidak menulis baris pesan. `TurnComplete` dipancarkan di `result`, bukan di `system` sesudahnya. Pekerjaan dimulai di branch `S-2026-11-16-claude-mc` karena `main` terkunci worktree lain, lalu digabung ke `main`.

## 2026-11-16 · S-2026-11-16-claude-mockup-ds
**Task:** T-231 (done)
**Yang dikerjakan:** mockup `design/acuan/Fungu Design System.html` — jendela Fungu sesuai token yang sudah ada: title bar kaca, pil toolbar melayang, kanvas dot + edge lengkung, kartu akar/proyek dengan lima status (jalan/butuh kamu/nunggu/beres/kendala), panel "Semua chat", legenda, dan kontrol kanvas. Di bawah jendela ada panel referensi token: warna + peran primary/secondary, tipografi, radius, bayangan, durasi gerak, keadaan komponen, dan keadaan kosong. Tema ikut `prefers-color-scheme`; tombol Sistem/Terang/Gelap hanya pratinjau mockup. Kartu bisa dipilih, chip bisa ditekan, reduced motion mematikan animasi. Sekalian memperbaiki `docs/DESIGN-SYSTEM.md`: aturan pill status disesuaikan dengan keputusan T-193 (semua status memakai pill, chat beres redup), dan ditambah alias `--fungu-primary` (#7c6cf0, aksi) + `--fungu-secondary` (#e59a2e, identitas/perhatian). Mockup terdaftar di `design/README.md`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** token alias primary/secondary baru ada di dokumen dan mockup; belum dipakai di komponen produksi. T-180 tetap terbuka untuk promosi token ke chat/Pengaturan/dialog.
**Catatan untuk sesi berikutnya:** primary = ungu `--fungu-accent` (aksi/seleksi), secondary = amber `--fungu-ask` (logo, perhatian). Amber juga dipakai status "butuh kamu" — disengaja, tapi jangan dipakai untuk tujuan ketiga. Verifikasi mockup: Chrome headless `?theme=light` dan `?theme=dark`, DOM `data-theme` benar, nol galat konsol. Karena preferensi OS mesin ini gelap, tangkapan tanpa parameter tema selalu tampil gelap.

## 2026-11-16 · S-2026-11-16-claude-design-system
**Task:** T-230 (done)
**Yang dikerjakan:** dokumen `docs/DESIGN-SYSTEM.md` baru: sumber kebenaran token (`app/src/renderer/tema/dasar.css` + `packages/ui/src/project-sidebar/workspace-map/map-theme.css`), prinsip (permukaan `Operate`/`Explore`, tema ikut sistem K-45, Bahasa Indonesia K-69, K-73/K-74), tabel token terang/gelap dan status, skala tipografi/radius/spasi/bayangan yang benar-benar terpakai, aturan gerak (framework emil-design-eng: frekuensi → tujuan → easing → durasi; `--fungu-dur` 0,4 s untuk kartu, mikro-interaksi < 300 ms, drag tanpa transisi K-09, `prefers-reduced-motion`), checklist komponen, cakupan permukaan, dan utang. Rujukan: skill `claude-design` (surface-first, anti-slop) dan Material Design 3 (tier token primitif→peran→komponen, state layer, kontras 4,5:1/3:1, target sentuh) — diadaptasi, bukan ditiru. Terdaftar di `docs/README.md` dan `design/README.md`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** T-180 tetap terbuka untuk mempromosikan token ini ke chat, Pengaturan, dialog, dan kartu tool; lapis 2 (shell) menyusul setelahnya.
**Catatan untuk sesi berikutnya:** token masih didefinisikan dua kali (`--bg` di legacy vs `--fungu-bg` di fork) dengan nilai sama. Saat T-180 berjalan, pilih satu pipa — jangan menambah yang ketiga. Situs m3.material.io berbasis JS sehingga WebFetch hanya mengembalikan judul; prinsip Material diambil dari pengetahuan umum, bukan hasil scraping.

## 2026-11-16 · S-2026-11-16-zcode-menu-judul
**Task:** T-229 (done; user menguji sendiri)
**Yang dikerjakan:** menu di balik logo Fungu jadi gaya kartu (mockup `design/acuan/Fungu Menu Judul Kartu.html`). `FunguTitleBar.tsx`: lebar 348 px, tiap item = kotak ikon 34 px berwarna (Automations amber, Plugin ungu, Pengaturan netral), judul `text-ui-base` + keterangan `text-ui-sm`, centang memantul untuk halaman aktif; animasi pakai Web Animations (tanpa keyframes global): ripple 460 ms dari titik klik, baris mengecil saat ditekan, menu buka 170 ms / tutup 110 ms (tunggu animasi sebelum unmount), chevron berputar; `prefers-reduced-motion` mematikan semuanya. Kunci locale `map.nav.automationsDesc/pluginsDesc/settingsDesc` di kedua berkas locale. Mockup eksplorasi: `Fungu Menu Judul 3 Opsi.html`, `... v2.html`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** warna kartu sempat tertukar (Automations ungu, Plugin amber) dan diperbaiki setelah user menandai; jangan tertukar lagi — amber = Automations, ungu = Plugin. Footer versi di mockup tidak ikut karena komponen tidak punya sumber versi aplikasi. Uji jendela diserahkan ke user.

## 2026-11-16 · S-2026-11-16-zcode-provider-claude
**Task:** T-228 (done; kode di-commit 53cc9a8a, user menguji di aplikasi sendiri)
**Yang dikerjakan:**
- Mockup `design/acuan/Fungu Provider Claude.html`: "Langganan Claude" sebagai entri nav provider, 4 state (siap/perlu login/aplikasi hilang/mati), centang model, terang/gelap. Dua putaran setelah komentar user: tombol Login pindah ke dalam baris Login, chip effort diganti checkbox pilih model composer.
- `packages/ui/src/settings/claude-subscription/useClaudeSubscription.ts` (baru): sakelar + status `claude` + daftar model + pilihan model tersimpan. `ClaudeProviderDetail.tsx` (baru): panel detail (sakelar di header, tombol Login di baris Login, daftar model bercentang). `ClaudeSubscriptionSetting.tsx` (kartu topSlot T-207) dihapus.
- `model-provider-section`: tipe nav `claude`, kunci `claude:langganan`, ikon oranye + titik status, opsi `claudeItem` di hook nav, `Detail.tsx` melewati tipe claude. `ModelProviderSection` membangun entri dan merender panel; `topSlot` dilepas dari `SectionLayout` (kembali ke bentuk upstream).
- `AppSettings.claudeVisibleModels?: string[]` (protocol + skema baca/patch). Composer menyaring model Claude lewat `buildClaudeCliModelSelectGroup(..., visibleModels)`; grup tidak muncul bila semua centang dilepas.
- 6 tes `claudeCliModelGroup` hijau (2 baru). `tsc -b packages/shared packages/services packages/ui`, oxlint, dan `architecture:check` lolos.
- FORK.md: 5 baris berkas patch T-228.
**Keputusan baru:** –
**Belum selesai / lanjut dari:**
- Ikon "C" oranye masih placeholder; ganti dengan logo Claude resmi kalau nanti diputuskan.
**Catatan untuk sesi berikutnya:**
- `claudeSubscriptionEnabled`/`claudeVisibleModels` adalah field Fungu di `AppSettings` (upstream); keduanya tercatat di FORK.md.
- Pilihan model menyimpan daftar eksplisit setelah centang pertama. Model yang hilang dari CLI tidak membatalkan pilihan; penyaringan memakai daftar CLI saat ini.
- Baris T-228 sempat hilang dari `docs/TASKS.md` saat sesi T-180/T-232 menulis ulang papan; dicatat ulang sebagai `done` di `TASKS-ARSIP.md`.

---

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

## 2026-11-16 · S-2026-11-16-claude-rencanacli
**Task:** rencana milestone MC (T-204–T-225 dibuat, semua `todo`)
**Yang dikerjakan:**
- Permintaan user: sakelar "Langganan Claude" di Pengaturan → Model, model composer diambil dari Claude CLI, chat dijalankan binary `claude` sebagai backend, dan fitur CLI disambungkan ke UI fork. Dikerjakan lintas sesi.
- `docs/CLAUDE-CLI.md` (baru): dokumen proyek berisi tujuan, aturan K-03/K-59, opsi arsitektur A/B/C/D (usulan B: backend sesi di `zcode-cli`), peta titik sambung fork (Pengaturan Model, composer, eksekusi giliran, skema v4, izin, penyimpanan), tabel pemetaan stream-json → v4, katalog fitur CLI, fase, dan acuan port legacy.
- `docs/TASKS.md`: milestone **MC** dengan 22 task. `docs/KEPUTUSAN.md`: K-81.
**Keputusan baru:** K-81
**Belum selesai / lanjut dari:** belum ada kode. Mulai dari **T-204** (spike titik sambung), karena semua task lain bergantung padanya.
**Catatan untuk sesi berikutnya:** `claude` di mesin dev = 2.1.322. Host upstream berasumsi satu `zcode-cli` per `workspaceKey`. Tabel `session` di session store CLI tidak punya kolom runtime. Uji wajib lewat `scripts/dev-desktop-isolated.ps1`. Saat sesi ini berjalan, ada perubahan belum di-commit milik sesi lain (popup node peta, `docs/FORK.md`); tidak disentuh.

---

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

---

## 2026-11-16 · S-2026-11-15-claude-titlebar (lanjutan 2)
**Task:** T-201 (done)
**Yang dikerjakan:**
- `scripts/dev-desktop-isolated.ps1` (+ baris di `scripts/README.md`): `pnpm dev:desktop` dengan
  `ZCODE_DATA_BASE_DIR`, `ZCODE_DESKTOP_HOME_DIR`, dan `ZCODE_DESKTOP_USER_DATA_DIR` ke
  `%LOCALAPPDATA%\fungu-dev-isolated` (bisa diganti `-Root`).
- `AGENTS.md` (Aturan proyek): jangan pernah menjalankan Fungu dengan akun/profil ZCode asli user
  kecuali user meminta; cara isolasi, cek "Peta masih kosong", dan jebakan `HOME`/nama aplikasi.
  `docs/FORK.md` (perintah harian) merujuk skrip ini.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** instance Fungu dev di terminal user saat ini sudah memakai profil
terpisah ini. Profil itu belum login (Welcome → "Use API key" → "Skip for now" untuk ke peta).

---

## 2026-11-16 · S-2026-11-15-claude-titlebar (lanjutan)
**Task:** T-200 (done)
**Yang dikerjakan:**
- `desktopWindowChrome.ts`: jendela Windows kembali **solid** (tanpa `transparent`, tanpa acrylic),
  `backgroundColor` ikut tema sistem (`#161616`/`#f8f8f8`, sinkron `nativeTheme` `updated`). Penghapus
  border DWM T-198 tetap.
- Uji mouse OS di profil terisolasi. Transparan: klik 2× strip atas tidak maximize, tepi kanan tidak bisa
  di-resize (hanya sudut). Solid: klik 2× maximize/restore, tepi kanan & bawah, seret, Win+← snap, dan
  menu logo (Pengaturan/Peta/Automations/Plugin) semua lolos.
**Keputusan baru:** tambahan di K-80 ("tetap jendela biasa").
**Belum selesai / lanjut dari:** instance dev user perlu dijalankan ulang supaya proses utama memakai
setelan baru. Tepi jendela solid tampil sebagai garis abu tipis 1px (`#3A3A3A`) — **diterima user**
(umum di aplikasi Windows lain).
**Catatan untuk sesi berikutnya:**
- **Jangan pernah** menjalankan Fungu uji dengan profil ZCode user (user memakainya untuk ngoding; akun
  bisa hilang). Isolasi yang terbukti: `ZCODE_DATA_BASE_DIR` + `ZCODE_DESKTOP_HOME_DIR` +
  `ZCODE_DESKTOP_USER_DATA_DIR` ke folder sementara, cek peta kosong ("Peta masih kosong") sebelum
  berinteraksi. **Jangan** mengganti `HOME`/`USERPROFILE`: ARMS gagal init dan startup berhenti sebelum
  jendela dibuat (`await armsInitPromise` di `main/index.ts`). Mengganti `ZCODE_DESKTOP_APPLICATION_NAME`
  juga membuat startup macet.

---

## 2026-11-16 · S-2026-11-15-claude-titlebar
**Task:** T-198 (done, dikerjakan cepat oleh user lalu ditinjau), T-199 (done)
**Yang dikerjakan:**
- T-198 (user): title bar transparan + dropdown nav di logo Fungu, peta full-bleed, toolbar peta jadi pil
  melayang satu baris, gear & "Proyek baru" keluar dari bar, jendela Windows `transparent` + border DWM
  dihapus (`desktopWindowChrome.ts`), mockup `design/acuan/Fungu {Bar Melayang,Toolbar Tunggal,Toolbar Bernyawa}.html`.
  Tinjauan sebelum commit: error TS `onCreateProject` sisa di `WorkspaceToolbar.tsx`, prop `user` tak
  terpakai di `FunguTitleBar.tsx`, CSS mati (`.fungu-chip-icon`, `.fungu-chip-action`), komentar basi;
  mockup didaftarkan di `design/README.md`.
- T-199: menu "Peta" tidak bisa diklik di Automations/Plugin dan jalan buntu di Pengaturan. Title bar
  dipecah **dua lapisan** (`FunguTitleBar.tsx`): strip drag dirender paling awal di shell, lapisan tombol
  `no-drag` di-portal ke `<body>` (di atas Pengaturan juga). `WorkspaceShellLayout.tsx`:
  `leaveSettingsIfOpen` (menu & panah ← menutup Pengaturan). `SettingsPage.tsx` + `root/*`: prop
  `underFunguTitleBar` (tanpa logo/tombol jendela ganda, panel turun `h-11`). `map-theme.css`: pil peta `no-drag`.
- Verifikasi: tsc paket `ui` bersih, oxlint tanpa peringatan baru, `architecture:check` OK, vitest
  workspace-map/fungu-shell/app-shell **344/344**. Uji jendela nyata dengan **klik mouse OS sungguhan**
  (profil sementara + CDP 9333 untuk membaca state): menu dari Peta/Automations/Plugin/Pengaturan, pil
  Tampilan, seret jendela dari Peta/Pengaturan/Automations, maximize/restore, panah ←.
**Keputusan baru:** K-80
**Belum selesai / lanjut dari:** resize dari tepi dan klik 2× strip atas belum diuji pada jendela
`transparent: true` (T-198) — dokumentasi Electron menyebut keterbatasan di Windows.
**Catatan untuk sesi berikutnya:**
- Klik lewat CDP/Playwright **melewati** region drag Electron; uji apa pun di strip 44px atas harus
  memakai input mouse OS (SetCursorPos/mouse_event) dan memastikan titiknya jatuh di jendela uji.
- Port CDP dev 9229 bisa direbut `wrangler` proyek lain → Electron dev tanpa CDP. Untuk uji, jalankan
  `electron.exe . --remote-debugging-port=9333` dengan `ZCODE_DISABLE_FIXED_REMOTE_DEBUGGING_PORT=1`.
- Kalau `pnpm dev:desktop` gagal karena port 5174 bentrok, tsup sempat mengosongkan
  `packages/desktop/out/main` → jendela berikutnya tak muncul. Matikan instance lama dulu.
- Profil uji `ZCODE_DESKTOP_USER_DATA_DIR` tetap membaca proyek asli; arsip otomatis T-196 sempat
  mengarsipkan 6 chat beres saat uji.

---

## 2026-11-15 · S-2026-11-15-claude-fungu-legacy
**Task:** T-197 (done)
**Yang dikerjakan:**
- Identitas aplikasi legacy dipisah supaya bisa terpasang berdampingan dengan aplikasi fork:
  `app/package.json` (name `fungulegacy`, appId `com.zihad.fungulegacy.desktop`, productName
  "Fungu Legacy", shortcutName & artifactName "Fungu Legacy"), `app/src/main/index.ts`
  (`setAppUserModelId` baru), `app/src/shared/konstanta.ts` (`NAMA_APP` = "Fungu Legacy"),
  `app/src/renderer/index.html` (judul jendela), `app/src/main/tray/ringkas.ts` (tooltip & judul
  dialog keluar pakai `NAMA_APP`, test `app/tests/tray/ringkas.test.ts` ikut disesuaikan).
- Build ulang + pasang NSIS ke laptop: `%LOCALAPPDATA%\Programsungulegacy\Fungu Legacy.exe`,
  data terpisah di `%APPDATA%ungulegacy`. Data lama `%APPDATA%ungu` dan instalasi lama di
  `%LOCALAPPDATA%\Programsungu` tidak disentuh. Terverifikasi: proses "Fungu Legacy", judul
  jendela "Fungu Legacy", jalan bareng ZCode.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** instalasi lama "Fungu" (nama "fungu") masih ada di Start Menu
dan datanya di `%APPDATA%ungu`; kalau mau dibersihkan, uninstall + hapus folder datanya secara
terpisah. Lega (dev) kini memakai `%APPDATA%ungulegacy`, jadi dev data legacy lama tidak lagi
terbaca dari dev — salin manual kalau perlu.

---

## 2026-11-14 · S-2026-11-14-claude-peta-grup

**Task:** T-174 (done) — grup bertingkat + folder per grup di peta fork.
**Yang dikerjakan:**
- **Keputusan model K-79** (user tidak menjawab pertanyaan model di PETA.md §11; agent lanjut
  dengan opsi rekomendasi): grup = kontainer tampilan milik Fungu, localStorage
  `fungu:project-map:groups` (`group-store.ts`: `{groups, chatGroup, projectGroup}`, murni,
  17 tes). Grup level peta berisi grup+proyek; grup ber-scope proyek berisi chat proyek itu +
  subgrup (menepati janji menu "Tambah subgrup" T-184). Chat di grup = klaim tampilan yang
  hanya dihormati saat scope grup cocok dengan proyek chat. Upstream tidak disentuh.
- **Berkas baru** (`packages/ui/src/project-sidebar/workspace-map/`): `group-store.ts` + tes,
  `map-forest.ts` + tes (`buildMapForest` + `layoutMap` rekursif kedalaman bebas + `branchTrail`;
  dipisah dari `model.ts` karena batas 800 baris arsitektur — `MapGroupView` tetap di `model.ts`
  supaya graf modul satu arah), `GroupNode.tsx`, `useMapGroups.tsx`, `useMapReveal.ts`,
  `useMapPanelSnapshot.ts`, `useMapEmpty.ts`.
- **Berkas diubah**: `model.ts`/`card-size.ts` (kind `group`), `card-parts.tsx` (aksi grup +
  `menuIcon`/`menuLabel` pindah ke sini), `MapWorld.tsx`, `WorkspaceMap.tsx` (forest + trail +
  panel snapshot hook), `WorkspaceToolbar.tsx` (breadcrumb bertingkat `viewTrail`), `MapMoveDialog`
  (seksi Grup), `MapWorld`/`useMapPointer`/`useMapDoubleClick`/`useMapKeyboard` (klik kanan, klik
  2× lipat/buka, F2 rename, Del bubarkan), `useMapNodeActions.tsx` (delegasi aksi grup, menu
  proyek kini punya "Pindahkan ke grup…"), `node-actions.ts`, `map-theme.css`, locale `en-US` +
  `zh-CN` (`map.menu.*`, `map.group.*`, `map.confirm.group*`, `map.toast.*` baru;
  `map.menu.later` dihapus), `scripts/engineering-test-files.json`.
- **Folder per grup**: grup punya folder (disimpan Fungu); chat baru di dalam grup mewarisi
  folder leluhur terdekat lewat `CreateTaskOptions.targetWorkspace` upstream (paritas K-20).
  Dialog folder grup = input jalur sederhana (data Fungu, bukan dialog folder upstream).
- **Delapan bug yang ditemukan dan diperbaiki selama pengerjaan** (kebanyakan dari uji jendela):
  (1) sisi `root→cabang` tergambar ganda di layout rekursif; (2) `topCards` memakai koordinat
  lokal sebelum digeser `cursorY` (akar tidak di tengah rentang); (3) `taskKey` fungsi menempel
  sebagai `to` pada sisi chat; (4) guard `groupAction` menelan `add-group`/`move-project`
  berasal dari kunci proyek; (5) membuat grup di kontainer terlipat menghasilkan kartu tak
  terlihat — kini kontainer dibuka otomatis; (6) `renameGroup`/`setGroupFolder` membuat objek
  baru walau tidak ada perubahan; (7) `deleteGroup` menghapus subtree alih-alih mempromosikan
  anak; (8) proyek yang hanya berisi subgrup kehilangan chevron lipat (`childCount`).
**Keputusan baru:** **K-79** — model grup sintetis Fungu (rinciannya di KEPUTUSAN).
**Verifikasi:** `tsc -b packages/ui --force` 0 galat; tes workspace-map **344 lulus** (28 berkas;
+27 tes baru: `group-store` 17, `map-forest` 6, model +2, node-actions +2); oxlint 0 warning;
oxfmt bersih (cek salinan LF — derau CRLF working tree seperti tercatat di FORK.md);
`architecture:check --changed` 0; semua berkas di bawah batas 800 baris (terbesar
`WorkspaceMap.tsx` 787).
**Jendela nyata** (profil sementara `ZCODE_DATA_BASE_DIR` + salinan `tasks-index.sqlite` +
provider dummy lewat onboarding "Use API key", Electron dev dipanggil manual dengan
`--remote-debugging-port=9333` karena port 9229 dipakai wrangler SipilOne — catatan resep di
bawah): **18/18 cek lulus** — peta tergambar, buat grup dari menu kartu akar + rename inline,
"Atur folder…" tersimpan, pindah proyek ke grup (dialog), "Tambah subgrup" di proyek
(ter-scope), pindah chat (seksi Grup di dialog), "Masuk grup" (breadcrumb + kartu akar hilang),
state bertahan `location.reload()`, "Bubarkan" (konfirmasi; proyek kembali ke akar), klik 2×
grup lipat/buka dua arah, nol galat konsol.
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:**
- Grup tidak muncul di palet Ctrl+K (`map-search.ts` belum memuat grup) dan pindah antar grup
  lewat menu/dialog saja — seret (drag) ke dalam kartu grup belum ditawarkan. Keduanya kandidat
  task kecil lanjutan bila user mau.
- Resep uji jendela di mesin ini (perbedaan dari catatan 2026-11-13): port CDP 9229 kini sering
  dipakai `wrangler dev` (proyek SipilOne), sehingga DevTools Electron gagal bind diam-diam.
  Jalan keluar tanpa menyentuh proses user: jalankan `vite dev` dari `packages/desktop`
  (`../../node_modules/.bin/vite dev`), bunuh hanya `electron.exe` milik Fungu, lalu panggil
  `ZCODE_DISABLE_FIXED_REMOTE_DEBUGGING_PORT=1 ELECTRON_RENDERER_URL=http://localhost:5174
  node_modules/electron/dist/electron.exe . --remote-debugging-port=9333` dari
  `packages/desktop` (env `ZCODE_DATA_BASE_DIR` untuk profil sementara; salin
  `tasks-index.sqlite` + `provider_config.json` + `credentials.json` + `credential-source` +
  `onboarding-record.json` dari `~/.zcode/v2/` ke profil itu, dan lewati onboarding dengan
  kunci dummy via "Use API key" — profil sementara, bukan kunci asli). Skrip uji ada di
  `%TEMP%\fungu-t174\{cdp.mjs,smoke.mjs}` (sekali pakai, tidak di-commit).
- Profil uji memakai salinan DB — perubahan (arsip otomatis K-78 ikut jalan saat peta dibuka)
  tidak menyentuh data asli user.

---

**Task:** T-196 (done) — keputusan user 2026-11-14: arsipkan otomatis chat beres yang lebih dari **1 hari**.
**Yang dikerjakan:**
- `workspace-map/auto-archive.ts` (murni, 8 tes): `AUTO_ARCHIVE_DAYS` = 1, `AUTO_ARCHIVE_INTERVAL_MS` = 1 jam,
  `staleDoneKeys(candidates, now, days)` → kunci kartu `task:<id>` untuk chat yang statusnya `done`,
  belum diarsip, **tidak dipin**, punya `lastActivityAt`, dan aktivitas terakhirnya lebih tua dari ambang
  (batas tegas: tepat 1 hari masih disimpan).
- `workspace-map/useMapAutoArchive.ts`: jalan sekali setelah pohon proyek termuat (`!loading && !error`),
  lalu tiap jam; penjaga `ran` ref supaya `archiveTasks → refresh()` tidak memicu arsip berulang.
- `useMapNodeActions.tsx`: kandidat dibangun dari `tree.tasks` lewat `taskActivityAt`; `archiveTasks`
  menerima `{auto:true}` dan memakai toast `map.toast.autoArchived` ("N chat beres diarsipkan otomatis")
  dengan tombol **Urungkan** yang sudah ada. Jalur arsipnya sama dengan menu kartu (`mutateProjectTask`),
  jadi tidak ada tabel/DB baru; chat tetap bisa dilihat di panel "Semua chat" tab **Arsip**.
- i18n `map.toast.autoArchived` di `en-US` + `zh-CN` (nilai Indonesia, mengikuti pola `map.*`).
- Docs: TASKS T-196 (done), KEPUTUSAN **K-78**, PETA.md §7/§11 (pertanyaan terbuka "arsip otomatis" ditutup),
  FORK.md baris patch baru.
**Keputusan baru:** **K-78** — ambang 1 hari (legacy 7), jalan hanya saat Peta terbuka (sekali + tiap jam),
deviasi sadar: chat yang dipin ("Fokus hari ini") tidak pernah diarsipkan otomatis.
- **Daftar "jangan arsipkan"** (`auto-archive-skip.ts` murni, 6 tes): upstream tidak punya mutasi status, jadi
  `pulihkanDariArsip` legacy (set `beres` → `nunggu` supaya tidak disapu lagi) tidak bisa ditiru. Penggantinya:
  kunci chat yang dipulihkan manual dari panel Arsip atau lewat **Urungkan** disimpan di localStorage
  `fungu:project-map:no-auto-archive` (maks 200, toleran nilai rusak), dan sapuan melewatinya. Disambungkan lewat
  `restoreTask` dan `skipAutoArchiveRef` (jalur Urungkan di `archiveTasks`).
- **Bonus dari uji jendela:** chevron lipat proyek **hilang** saat semua chat-nya disembunyikan filter (dan setelah
  arsip otomatis, sejumlah proyek menjadi terbuka-tapi-kosong dan tak bisa dilipat). `ProjectNode.hasChats` kini
  memakai `project.totalChats` (hitungan tak terfilter) — paritas `punyaAnak` legacy.
**Verifikasi:** `tsc -b packages/ui --force` 0 galat; tes `workspace-map` **317** lulus (26 berkas; +8 `auto-archive`,
+6 `auto-archive-skip`); oxlint 0 error; `architecture:check --changed` 0.
**Jendela nyata (profil asli, CDP 9229):** sapuan pertama saat Peta dibuka **mengarsipkan 53 chat** (Fungu 40→7
beres, Arsip 3→36; cabang "Tanpa proyek" 20 chat habis sehingga kartunya hilang dari peta). Reload renderer →
sapuan kedua tidak mengarsipkan apa pun (aturan idempoten, tanpa galat konsol). Pulihkan 1 chat dari tab Arsip →
localStorage berisi `["task:sess_668a…"]`, `Beres 7→8`, `Arsip 36→35`; setelah reload chat itu **tetap** di luar
arsip. Chevron Fungu kembali muncul setelah perbaikan `hasChats`.
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** akibat uji ini, 53 chat lama di profil user sudah benar-benar diarsipkan (itu
perilaku yang diminta, bukan efek samping uji). Kalau user ingin salah satunya kembali: panel "Semua chat" → tab
**Arsip** → **Pulihkan** — sekarang aman, tidak akan tersapu lagi. Sesi yang lebih suka mengetes dulu bisa
menaikkan `AUTO_ARCHIVE_DAYS` sementara.
**Catatan untuk sesi berikutnya:** kalau user ingin ambang lain (mis. 3 hari) atau ingin arsip jalan juga
tanpa membuka Peta, ubah `AUTO_ARCHIVE_DAYS` / pindahkan hook ke shell — bukan ke proses utama.

---

## 2026-11-14 · S-2026-11-13-claude-peta-193-186 (uji jendela nyata)

**Task:** T-193, T-194, T-195, T-186 — semuanya `done`; entry ini mencatat **uji jendela
nyata** (yang ditinggalkan masing-masing task) plus **satu bug yang ditemukan lalu diperbaiki**.
**Yang dikerjakan:**
- **Uji jendela nyata** (`pnpm dev:desktop`, profil asli, CDP 9229, jendela dimaksimalkan
  1920×1152, tema gelap; terang tidak diuji karena jendela memakai preferensi sistem yang
  sama dengan sesi T-192):
  - **T-193** — kartu proyek terlipat: chevron, folder chip, pratinjau pohon mini SVG,
    `15 chat di dalam`, ikon hover `+`/`⤢`; kartu chat detail penuh: nama, pill `Beres`,
    ringkasan, `474rb token`, waktu, tombol hover `Arsipkan`/`Hapus…`, anak-anak kartu
    `opacity 0.6` untuk chat beres; chip folder punya `role=tooltip` berisi jalur penuh
    (`D:\Dev\Claude\Projects\Fungu`); `+32 chat lainnya` untuk batas 8 chat/proyek.
    **Tidak bisa diuji** karena tidak ada datanya di profil: pill status selain `Beres`,
    chat tanpa judul (redup-miring), baris draf, dan `· M punya draf`.
  - **T-194** — klik 2× judul chat → input `.fungu-rename` + petunjuk `Enter simpan · Esc
    batal`, pegangan resize kartu itu hilang saat rename, Esc membatalkan; klik 2× latar →
    dialog `Create project` (teks upstream, di-Batal); klik tunggal judul chat hanya memilih,
    klik di badan kartu membuka chat; Ctrl+klik latar mempertahankan pilihan; bilah multi-select
    berisi `Lipat proyek terpilih` / `Bintangi` / `Pindahkan` / `Arsipkan` / `Hapus permanen` /
    `Lepas pilihan (Esc)` dan `Lipat` benar-benar melipat semua proyek terpilih; popover
    Tampilan berisi badge angka filter aktif, `Fokus hari ini` + `Beres ditampilkan` (switch +
    subjudul) dan bagian `Posisi`; chip `Butuh kamu` `disabled` dengan `title` "Tidak ada chat
    yang butuh kamu"; placeholder cari "Cari grup, chat, isi percakapan...".
  - **T-195** — panel "Semua chat" menggeser kanvas: `aside` 1 → 348 (saat animasi) → **440 px**,
    kanvas 1911 → 1472, `transition: width 0.4s cubic-bezier(0.65,0,0.35,1)`; isi panel
    (tab Aktif/Beres/Arsip, saringan, keterangan "Chat beres tidak digambar di peta kecuali
    kamu minta") benar. Saat ditutup: 440 → 93 → 1 px dan isi panel dikosongkan.
    Popover kuota **tidak bisa diuji** (provider profil tidak punya paket coding). Keadaan
    kosong & dialog hapus 3 tombol **tidak dijalankan** (butuh data kosong / menghapus).
  - **T-186** — `data-map-world` melaporkan `mapDrawn`/`mapTotal`/`mapDetail`: semua proyek
    dilipat = 11 kartu; satu proyek terbuka = 20; **semua proyek terbuka = 78 kartu**;
    zoom-in (skala 0,9) hanya 7 dari 78 digambar, pan menjauh = 0 (culling bekerja);
    `mapDetail` ikut `minimal`→`full` pada ambang 0,6/0,35. **fps** (rAF 10 dtk, input
    sintetis CDP): pan 20 kartu **60,0**; zoom 29 kartu **60,1**; pan 78 kartu **59,7**;
    zoom 78 kartu **60,1**; pan 7 kartu detail penuh **59,8**. Tidak ada kartu hilang setelah
    pan/zoom kembali dan tidak berkedip.
- **Bug ditemukan: Ctrl+K membuka palet tapi tidak menutupnya.** `useMapKeyboard` dulu
  mendengarkan `keydown` di fase bubble `window`; saat palet terbuka, dialog palet
  memanggil `preventDefault()` sehingga cabang `!event.defaultPrevented` melewati tombol
  kedua. Diperbaiki: cabang Ctrl/⌘+K pindah ke listener **fase capture** sendiri (aturan
  murni `isPaletteToggle` di `map-interactions.ts`, +2 tes). Diverifikasi di jendela nyata:
  Ctrl+K 0 → 1 → 0 dialog, mengetik `fungu` di palet tetap menyaring, Esc tetap menutup.
- **Temuan kecil (belum diubah, sengaja):** klik tunggal di **judul** chat tidak membuka chat
  (hanya memilih) supaya klik 2× rename sempat; ini berbeda dari legacy yang panel chat-nya
  di samping kanvas. Alternatif bila user tidak suka: tunda buka 250 ms.
- State profil dikembalikan seperti semula: hanya proyek `Fungu` terbuka, `Beres ditampilkan`
  mati, kamera di-fit, aplikasi dev ditutup lewat `window.close()`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** resep uji cepat yang dipakai: `ZCODE_REACT_SCAN=0 pnpm
dev:desktop`, CDP `9229` (`/json`), `Input.dispatchMouseEvent` untuk klik/drag/wheel
(Ctrl+wheel = zoom di titik), jendela harus **terlihat** (`document.visibilityState ===
"visible"`) sebelum input sintetis diproses — kalau `hidden`, pulihkan dengan
`ShowWindow(hwnd, 9/3)`; skrip bantu sekali pakai ada di `%TEMP%\fungu-cdp`
(`cdp.mjs`, `drive.mjs`, `perf.mjs`). `mapDrawn < mapTotal` di `[data-map-world]` adalah
cara tercepat memastikan culling hidup.

---

## 2026-11-14 · S-2026-11-13-claude-peta-193-186

**Task:** T-186 (done; fps jendela nyata belum diukur — lihat di bawah).
**Yang dikerjakan:**
- **Melanjutkan draf subagent mati.** Subagent sebelumnya (±7 jam terkunci) sudah menulis
  culling viewport + LOD di working tree tapi mati sebelum verifikasi: 3 tes gagal di
  `viewport.test.ts`, `tsc` belum terverifikasi. Draf dilanjutkan, tidak dibuang. Akar masalah
  3 tes itu: (1–2) `-0` bocor dari `-camera.x - margin` saat kamera 0 (vitest `toEqual`
  membedakan `-0` dari `0`) — diperbaiki di `viewport.ts` dengan `0 - camera.x - margin`;
  (3) ekspektasi tes "divides the margin by the zoom" salah secara aritmetika (dengan k=2,
  margin=200, tepi kanan rect = (1000+200)/2 = 600 sehingga w=700, bukan 900 — nilai 900 itu
  memberi margin 600 px layar di kanan saja) — ekspektasi tes diperbaiki menjadi
  `{x:-100, y:-100, w:700, h:600}`. Implementasinya tidak ada bug lain.
- **Culling viewport** (`viewport.ts` + tes, murni): `mapCullRect` (rect dunia = viewport/k
  diperluas `MAP_CULL_MARGIN`=240 px skala layar; `null` sebelum kanvas terukur),
  `rectsIntersect`, `visibleCards` dengan `keep` (pilihan + rename + drag selalu digambar),
  `wireBounds` + `visibleWires` (kawat menyilang layar tetap digambar). Terpasang di
  `MapWorld.tsx`; `WorkspaceMap` hanya meneruskan `viewport` dari `useCanvasCamera` (781
  baris, masih di bawah 800).
- **Zoom berjenjang** (`detail-level.ts` + tes, murni): `full`/`compact`/`minimal` pada ambang
  0,6/0,35 — pratinjau mini, chip, baris detail/draf, ikon hover, waktu dilepas saat
  diperkecil; ukuran kartu tetap (tanpa re-layout). `ProjectNode`/`TaskNode` menerima `detail`.
- **Anti re-render kamera**: aksi kartu jadi bundle stabil per jenis (`MapProjectActions`/
  `MapTaskActions` baru di `card-parts.tsx`, ref + memo; label locale dihitung di kartu);
  `MapWires` jadi memo. Kartu baru fade-in sekali (`.fungu-card-enter` di `map-theme.css`),
  kartu yang kembali dari cull margin tidak mengulang animasi (pan tidak berkedip).
- **Telemetri ringan**: `data-map-drawn/total/wires/wires-total/detail` di `[data-map-world]`
  + `console.debug` dev-only; tanpa UI. Tes baru `viewport.test.ts` (14) dan
  `detail-level.test.ts` (17) didaftarkan di `scripts/engineering-test-files.json`.
- **Arsip otomatis TIDAK diimplementasikan** — butuh keputusan user; dicatat sebagai
  pertanyaan terbuka di PETA.md §7 T-186 + §11.
**Keputusan baru:** – (arsip otomatis sengaja ditunda ke keputusan user, bukan K-xx baru).
**Verifikasi:** tes workspace-map **301 lulus** (24 berkas); `tsc -b packages/ui --force` exit
0; `oxlint` 0 error (87 warning lama repo di luar workspace-map, nol di workspace-map);
`architecture:check --changed` 0 violation; oxfmt bersih pada semua berkas T-186 (cek lewat
salinan LF; CRLF worktree tetap membuat `--check` global merah).
**Belum selesai / lanjut dari:**
- **Ukur fps di jendela nyata** (langkah persis, ±10 menit):
  1. Jalankan aplikasi dev dan buka Peta dengan profil berisi data (ratusan chat; kalau profil
     kurang, buat chat draf/proyek sampai total kartu > 200 — telemetri `data-map-total`
     menunjukkan jumlahnya).
  2. Buka DevTools renderer (menu context → Inspect, atau remote debugging CDP). Semua angka
     di bawah juga terbaca via CDP `Runtime.evaluate` tanpa menyentuh UI.
  3. Cek culling dulu: `document.querySelector('[data-map-world]').dataset` → catat
     `mapDrawn`/`mapTotal`/`mapWires`/`mapWiresTotal`/`mapDetail`. Fit penuh lalu zoom-out
     (Ctrl+scroll) — `mapDrawn` harus jauh < `mapTotal`; geser jauh dari kartu — `mapDrawn`
     turun ke ~0 + margin.
  4. Ukur fps saat interaksi: jalankan di console
     `let f=0;const t0=performance.now();(function l(){f++;performance.now()-t0<10000?requestAnimationFrame(l):console.log("fps",f/10)})();`
     lalu **seret latar kanvas bolak-balik terus-menerus selama 10 detik** (jangan lepas),
     catat angka fps. Ulangi dengan **zoom-out penuh lalu Ctrl+scroll in/out terus-menerus**
     selama 10 detik. Target: mendekati 60; kalau jauh di bawah, cek tab Performance.
  5. Bandingkan dengan `mapDetail` yang berubah (`minimal` saat zoom-out) — transisi LOD tidak
     boleh membuat kartu melompat (ukurannya tetap).
- Pengecekan jendela nyata T-193/T-194/T-195 juga masih menunggu (entri di bawah).
**Catatan untuk sesi berikutnya:**
- Kalau profiling menunjukkan lambat, periksa dulu apakah `layoutMap` dihitung ulang per
  gerakan kamera (seharusnya tidak — kamera hanya membaca layout); telemetri
  `data-map-drawn` membedakan "banyak kartu" dari "render ulang".
- `MAP_CULL_MARGIN` 240 dan ambang LOD 0,6/0,35 konstanta murni di `viewport.ts`/
  `detail-level.ts` — kalau di jendela nyata terasa berkedip di tepi atau LOD berganti terlalu
  dini, naikkan konstantanya (tes sudah menautkan angka ambang, jadi ubah sekali di situ).

---

## 2026-11-13 · S-2026-11-13-claude-peta-193-186

**Task:** T-195 (done; pengecekan jendela nyata menyusul oleh orkestrator bersama T-193/T-194).
**Yang dikerjakan:**
- **Panel "Semua chat" jadi kolom** (`MapChatsColumn.tsx`), bukan overlay: `fungu-map-body` = flex row kanvas + kolom, lebar kolom dianimasikan 0↔440 px lewat `width` inline (`panelColumnWidth`) dengan transisi 0,4 dtk `--fungu-dur`, isi panel tetap selebar 440 px supaya baris tidak ikut menyempit, dan isinya baru dilepas 40 ms setelah transisi tutup. Aturan murni `panel-width.ts` (`MAP_PANEL_WIDTH`, `panelOpening` = pasang di lebar 0 lalu buka, `panelClosing`, `panelReleaseDelay`) + hook `useMapPanelWidth.ts` (dua `requestAnimationFrame`, hormati `prefers-reduced-motion`).
- **Kamera tidak melompat**: kanvas kini benar-benar menyempit; `ResizeObserver` di `useCanvasCamera` (T-100) menggeser kamera per frame agar titik dunia di tengah layar tetap di tengah. Tidak ada tween tambahan (K-09).
- **Keadaan kosong** (`MapEmptyState.tsx` + `map-empty.ts` murni): kartu 🍄/🔍 + judul + teks + CTA, fade-in 0,4 dtk. Tiga varian: `focus` (saringan Fokus hari ini → CTA "Matikan Fokus hari ini" hanya melepas `pinnedOnly`), `filtered` (saringan lain → "Tampilkan semua" mengembalikan `EMPTY_MAP_FILTERS`), `first-project` (tanpa proyek → "＋ Proyek pertama" membuka `ProjectCreation` lewat jalur T-181). Galat tetap ditampilkan sebagai teks biasa.
- **Hapus menawarkan "Arsipkan saja"** (`MapDeleteDialog.tsx`): dialog gaya peta (port `DialogHapus` legacy) dengan Batal / **Arsipkan saja** / Hapus selamanya. `useMapNodeActions` kini menyimpan `deletePrompt` + `cancelDelete`/`confirmDelete`/`archiveInstead`; arsip memakai `archiveTasks` yang sama dengan T-184 (toast Urungkan), bukan dialog `useConfirmDialog` lagi (dialog itu tetap dipakai untuk konfirmasi `addMissingRoot` saat pindah).
- **Chip kuota punya popover** (`MapQuotaPopover.tsx`): klik chip membuka rincian (bukan langsung Pengaturan), berisi meter per jendela (5 jam, 7 hari, token, kuota alat, lainnya) + persen sisa + waktu reset + tombol "Buka pengaturan pemakaian". `map-quota.ts` dapat `quotaRows` (deteksi jendela dari `type`/`unit`/`number`, buang bucket tanpa angka) dan `quotaTone` (ambang 50/20, token `--fungu-run/ask/err`). Tutup lewat klik luar atau Esc.
- **`MapWorld.tsx` baru**: lapisan dunia (garis + kartu + `+N`) dipindah dari `WorkspaceMap.tsx` supaya berkas itu tetap **780 baris** (sebelumnya sempat 856 setelah penambahan T-195). Props kartu dan label tetap sama; `WorkspaceMap` hanya meneruskan data + `actions`.
- Locale `map.emptyState.*`, `map.quota.{heading,kind.*,empty,openSettings}`, `map.confirm.{archiveInstead,cancel}` di `en-US` + `zh-CN`; `map.empty`/`map.empty.attention` dibuang (tidak terpakai lagi).
- Tes murni baru `panel-width.test.ts` (6) dan `map-empty.test.ts` (6), `map-quota.test.ts` +4 (`quotaTone` 1, `quotaRows` 3); ketiganya didaftarkan di `scripts/engineering-test-files.json`. CSS: `.fungu-map-body`, `.fungu-panel-col(-open)`, `.fungu-panel` 440 px, `.fungu-empty-*`, `.fungu-quota-*`, `.fungu-dialog-actions`/`.fungu-btn*`; `@keyframes fungu-panel-in` dibuang.
**Keputusan baru:** – (mengikuti legacy; popover kuota memakai gaya yang ada, tanpa mockup baru sesuai K-74).
**Verifikasi:** `tsc -b packages/ui --force` exit 0; tes workspace-map **270** lulus (22 berkas); `oxlint` 0 error (87 warning lama repo, nol di `workspace-map`); `architecture:check --changed` 0 violation (batas 800 baris lolos setelah `MapWorld.tsx`); oxfmt bersih pada semua berkas T-195 setelah `oxfmt --write` pada berkas itu (CRLF worktree tetap membuat `--check` global merah).
**Belum selesai / lanjut dari:** – (pengecekan jendela nyata bukan lingkup sesi ini).
**Catatan untuk sesi berikutnya:**
- **Pengecekan jendela nyata belum dilakukan** untuk T-193/T-194/T-195; orkestrator melakukannya setelah ketiganya selesai. Fokus untuk T-195: buka panel dari menu/`+N`/`✓ N` → kanvas menyempit 0,4 dtk tanpa lompatan kamera, tutup → kolom menyusut lalu isi hilang; keadaan kosong Fokus hari ini (chip Fokus) menampilkan kartu 🔍 dan CTA melepas saringan; dialog hapus 3 tombol dan "Arsipkan saja" memunculkan toast Urungkan; popover kuota (hanya muncul bila provider punya paket coding — profil uji biasanya tidak).
- Popover kuota memakai `width: 300px; max-width: calc(100vw - 32px)` dan menempel kanan chip; di jendela sangat sempit ia bisa menutupi sebagian bar. Itu yang perlu dilihat.
- `.fungu-panel` tetap 440 px di dalam kolom 440 px (border-box): border kiri 1 px memotong 1 px isi, sama seperti legacy (`kan-panel` + `kan-panel-isi`).

---

## 2026-11-13 · S-2026-11-13-claude-peta-193-186

**Task:** T-194 (done; pengecekan jendela nyata menyusul oleh orkestrator bersama T-193/T-195).
**Yang dikerjakan:**
- **Klik 2×** dipisah ke `useMapDoubleClick.ts` dengan aturan murni `map-interactions.ts` (`doubleClickIntent`): kartu proyek → bikin chat (`onCreateTask`, sama dengan ikon hover/menu "Tambah chat"), judul chat → rename inline, latar kosong → dialog `ProjectCreation` yang sama dengan chip "Proyek baru" (bukan dialog baru). Klik 2× melipat proyek **dihapus**; lipat hanya lewat chevron.
- **Kartu baru di titik klik** (trik legacy T-073): `worldPointAt` + `offsetToPoint`; `useMapProjectDialogs` menyimpan titik + kunci proyek yang sudah ada saat dialog dibuka, dan `WorkspaceMap` memasang offset begitu proyek baru muncul di pohon (timer 4 dtk bila proyeknya tersaring dari tampilan). Batal dialog membuang permintaan.
- **Klik tunggal di judul chat** hanya memilih (tidak membuka chat) supaya klik 2× rename sempat terjadi; klik di bagian lain kartu tetap membuka chat. Ini perubahan perilaku yang perlu dicek di jendela nyata.
- **Ctrl+klik latar** mempertahankan pilihan; **Ctrl+K** kini toggle buka/tutup palet (`toggledPaletteOpen`), bukan hanya membuka. Command Center upstream tetap tidak menerima Ctrl+K saat tampilan peta (`App.tsx`).
- **Bar atas**: chip **Butuh kamu** nonaktif saat hitungan 0 (tetap aktif bila saringan itu sedang menyala agar bisa dilepas), judul menjelaskan "Tidak ada chat yang butuh kamu"; **popover Tampilan** baru `MapViewPanel.tsx` — badge jumlah filter aktif, baris switch + subjudul, bagian **Tampilkan** (Fokus hari ini, Beres ditampilkan) dan **Posisi** (Rapikan posisi + subjudul sesuai ada/tidaknya kartu bergeser); label cari jadi "Cari grup, chat, isi percakapan…".
- **Multi-select**: pilihan kini menghitung kartu proyek juga, bilah aksi dapat tombol **Lipat** (proyek terpilih) memakai `foldKeys`/`foldProjects`; tombol chat (bintang/pindah/arsip/hapus) nonaktif bila seleksi tanpa chat. `expanded-store.ts` baru menampung `readExpanded`/`persistExpanded`/`collapsedKeys` (dipindah dari `WorkspaceMap.tsx`) + `foldKeys`.
- **Rename inline** (`TaskNode.tsx`): petunjuk "Enter simpan · Esc batal", input merah saat nama kosong/>200 dan Enter tidak menutup (blur = batal), `aria-invalid`, tooltip "Klik 2× untuk ganti nama" di judul.
- Tes murni baru `map-interactions.test.ts` (**10 tes**); `map-filters.test.ts` +2 (switch popover, badge); `node-actions.test.ts` disesuaikan untuk `fold`; `scripts/engineering-test-files.json` + entri baru. Locale `map.view.*`, `map.filter.attentionHint/None`, `map.selectionFold`, `map.renameHint/Save/Cancel`, `map.search.button` di `en-US` + `zh-CN`. CSS: chip nonaktif, kepala/subjudul menu, switch, rename merah + petunjuk, tombol bilah nonaktif.
- Berkas: `WorkspaceMap.tsx` **774 baris**, `useMapNodeActions.tsx` **693**, `WorkspaceToolbar.tsx` 198 (turun karena `ToolbarMenu` pindah), `TaskNode.tsx` 264, `MapViewPanel.tsx` 136 (baru), `useMapProjectDialogs.tsx` 121, `useMapDoubleClick.ts` 70 (baru), `map-interactions.ts` 87 (baru), `expanded-store.ts` 49 (baru).
**Keputusan baru:** – (perilaku mengikuti keputusan user 2026-11-13 + legacy).
**Verifikasi:** `tsc -b packages/ui --force` exit 0 (tanpa output galat); tes workspace-map **254** lulus (20 berkas); `oxlint` 0 error (warning lama repo 87, nol di `workspace-map` setelah import tak terpakai dibuang); `architecture:check --changed` 0 violation; oxfmt bersih pada semua berkas T-194 setelah dicek sebagai salinan LF (CRLF worktree Windows yang membuat `--check` global merah).
**Belum selesai / lanjut dari:** – (pengecekan jendela nyata bukan lingkup sesi ini).
**Catatan untuk sesi berikutnya:**
- **Pengecekan jendela nyata belum dilakukan** untuk T-193/T-194/T-195; orkestrator melakukannya setelah ketiganya selesai. Yang perlu dilihat: klik 2× proyek membuat chat (bukan lipat), klik 2× judul chat membuka rename (dan klik tunggal di judul tidak membuka chat), klik 2× latar membuka dialog Proyek baru lalu kartunya muncul dekat titik klik, Ctrl+klik latar tidak menghapus pilihan, Ctrl+K kedua menutup palet, chip Butuh kamu redup saat 0, popover Tampilan (badge, switch, bagian), tombol Lipat pada seleksi 2 proyek, dan petunjuk/merah saat rename nama kosong.
- Penempatan kartu proyek baru memakai offset layout (`fungu:project-map:layout`); "Rapikan posisi" mengembalikannya ke tata letak otomatis.
- Klik tunggal di judul chat sengaja tidak membuka chat demi klik 2× rename; kalau di jendela nyata terasa mengganggu, alternatifnya menunda buka chat ±250 ms (belum dipakai).
- Klik 2× pada `+N`, akar, dan badan kartu chat tidak melakukan apa-apa (legacy juga begitu); kontrol kartu (chevron, ⋯, ikon hover, input) dikecualikan lewat `data-no-drag`.

---

## 2026-11-13 · S-2026-11-13-claude-peta-193-186

**Task:** T-193 (done; pengecekan jendela nyata menyusul oleh orkestrator).
**Yang dikerjakan:**
- `workspace-map/WorkspaceNodes.tsx` (695 → 232 baris) dipecah: kartu proyek → `ProjectNode.tsx`, kartu chat → `TaskNode.tsx`, bagian bersama (warna status, pegangan resize, chip folder, ikon hover, tombol ⋯) → `card-parts.tsx`; `WorkspaceNodes.tsx` kini tinggal akar, `+N`, garis (`MapWires`), chip/legenda/tombol kanvas.
- **Kartu chat** (`TaskNode.tsx`): pill status untuk **semua** status (label "Ada kendala"), chat `done` redup 0,6, chat tanpa judul redup + miring (`isPlaceholderTitle`, tampil "Chat baru") dengan judul baru fade masuk (`useTitleReveal` memakai aturan murni baru `titleRevealOn`), baris ringkasan→info→draf sekaligus mengikuti urutan legacy, token pindah ke baris info, chip folder bertooltip jalur penuh + varian hilang, ikon hover **Arsipkan**/**Hapus…**.
- **Kartu proyek** (`ProjectNode.tsx`): chevron lipat hanya bila proyek punya chat, ikon hover **Bikin chat** (bila shell memberi `onCreateTask`) + **Fokus**, chip folder bertooltip, pratinjau terlipat = pohon mini SVG 212×70 (`preview.ts` ditulis ulang: batang proyek + batang chat + kurva) + keterangan "N chat di dalam · M punya draf", kartu terlipat minimum 160.
- `card-size.ts` (+tes): reservasi lebar pill untuk semua status, token tidak lagi di baris judul, tinggi isi menambah baris draf/detail + baris info 28 px, `FOLDED_PROJECT_MIN_HEIGHT` 160. `model.ts`: `layoutMap` menerima `drafts`, `MAP_PILLED_STATUSES` dihapus. `useMapNodeActions.tsx`: `runCardAction` (add-chat/enter-project/archive/delete) memakai ulang aksi menu. `map-theme.css`: gaya pill semua status, kartu redup, judul masuk, hover icons, tooltip chip, embed mini, draf fade. Locale `map.action.*`/`map.previewCaptionDrafts` + "Ada kendala" di `en-US`/`zh-CN`; `map.openTag` dihapus. `WorkspaceMap.tsx` meneruskan `drafts`/`draftCount`/`canCreateChat` dan aksi hover.
- WIP sesi sebelumnya (`S-2026-11-13-claude-peta-kartu`) dilanjutkan, bukan ditulis ulang. Tambahan dari sesi ini: urutan baris chat disamakan dengan legacy (ringkasan → info → draf), draf ikut fade seperti `kan-draf`, aturan judul-masuk diekstrak jadi `titleRevealOn` + 2 tes.
**Keputusan baru:** – (pill semua status adalah keputusan user 2026-11-13).
**Verifikasi:** `tsc -b packages/ui --force` exit 0; tes workspace-map **242** lulus (240 + 2 `titleRevealOn`); oxlint 0 error (87 warning lama repo, nol di `workspace-map`); `architecture:check --changed` 0 violation; oxfmt bersih pada berkas yang diubah setelah dicek sebagai salinan LF (CRLF worktree Windows yang membuat `--check` merah untuk `map-theme.css` + 2 locale).
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:**
- Pengecekan jendela nyata (gelap/terang, hover icon, pratinjau, pill, judul fade) **belum** dilakukan; orkestrator akan melakukannya setelah T-194/T-195 selesai.
- Ringkasan kartu chat tetap **satu baris** (bukan 2 baris seperti `kan-akhir-chat`) karena upstream tidak menyimpan `lastAssistantPreview` dan `card-size.ts` menghitung satu baris; ubah keduanya bersamaan bila mau 2 baris.
- Varian chip folder "warisan"/"terkunci" legacy tidak berlaku di peta: chip hanya digambar bila folder chat beda dari root proyek, dan chip bukan tombol (dialog folder sengaja tidak di-port, §3 PETA).
- `MAP_PROJECT_CARD_FOLDED.h` = 160 mengikuti `FOLDED_PROJECT_MIN_HEIGHT`; pratinjau memakai `previewLayout` baru (ada `naturalWidth/Height`, `wires`).

---

## 2026-11-13 · S-2026-11-13-claude-peta-geometri

**Task:** T-192 (done, dicek di jendela nyata).
**Yang dikerjakan:**
- `card-size.ts` (+tes): lebar 300, min 190×70, `cardContentHeight` dari nama terbungkus (pengukur kanvas 2D, perkiraan per huruf di tes) + baris detail/info; kartu `+N` 34.
- `layoutMap`: induk di tengah rentang anak, jarak chat 18, jarak proyek 24, akar di tengah proyek; `sizes` jadi `{w?,h?}` sehingga ukuran tersimpan tetap dihormati. `fitTransform`: maks 1,1, tengah dua sumbu, margin 100/120.
- `resizeBox` + `useMapPointer`: tinggi minimum = tinggi isi (lantai 70); pegangan resize chat disembunyikan saat rename. CSS: nama chat/proyek membungkus. `useTaskTokens` kini dipanggil sebelum layout.
**Keputusan baru:** – (jarak proyek 24 menggantikan 18, bukan ditambahkan).
**Verifikasi:** `tsc -b packages/ui --force` hijau; 225 tes workspace-map lulus; oxlint 0; oxfmt bersih pada berkas yang diubah.
**Jendela nyata** (`pnpm dev:desktop`, profil `ZCode Dev`, 10 proyek · 148 chat, CDP 9229): tema gelap dan terang (terang lewat melepas kelas `.dark` sementara, lalu dipasang lagi); 10 proyek rata dengan jarak 24 dan akar di tengah rentang; proyek "Fungu" dibuka → 8 chat + kartu `+N`, kartu 72 px (nama 2 baris) dan 90 px (3 baris), proyek terpusat di rentang chat; kartu terlipat 132 px; fit scale 0,95 di tengah; tak ada isi kartu yang terpotong (`scrollHeight` > `clientHeight` hanya karena pegangan resize absolut di luar tepi). **State T-191 bertahan**: "Beres ditampilkan" + Fungu terbuka tetap setelah buka chat lalu kembali ke Peta. Ukuran tersimpan user (akar 190, proyek Fungu 227) tetap dihormati. **Belum**: perbandingan berdampingan dengan app legacy (tidak dijalankan), uji drag resize dengan mouse.
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** `pnpm dev:desktop` sempat memakai `out/` yang terhapus oleh `pre-dev`; jangan jalankan dua instance sekaligus. Reservasi lebar pill/token di `card-size.ts` mengikuti anatomi sekarang; T-193 harus menyesuaikannya.

---

## 2026-11-13 · S-2026-11-13-claude-peta-state

**Task:** T-191 (done).
**Yang dikerjakan:**
- `view-state.ts` (+tes) menyimpan filter, proyek yang dimasuki, pilihan kartu, dan panel "Semua chat" beserta tabnya di memori modul selama satu sesi aplikasi; `useViewSlot.ts` = `useState` yang membaca/menulis ke sana. Peta yang di-unmount saat chat dibuka kini kembali dengan state yang sama. Kamera/layout/expanded tidak diubah.
- `useMapKeyboard.ts`: efek keyboard dipindah dari `WorkspaceMap.tsx` (785 → ±745 baris).
- `MapChatsPanel` dapat `onTabChange` + sinkron `initialTab`; `key` panel tidak lagi memuat tab. Efek reset `viewProjectKey` menunggu `loading` selesai supaya proyek yang dipulihkan tidak ter-reset sebelum pohon termuat.
**Keputusan baru:** – (state hanya sesi, tanpa localStorage, mengikuti legacy).
**Verifikasi:** `tsc -b packages/ui --force` hijau; tes workspace-map 219 lulus; oxlint 0.
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** `WorkspaceMap.tsx` ±745 baris. Tes `useTaskTokens` belum ada.

---

## 2026-11-13 · S-2026-11-13-claude-peta-draf

**Task:** T-190 (done).
**Yang dikerjakan:**
- Lima draf tak terlacak dari `f3ef867a` dinilai satu per satu. Empat **dihapus** atas keputusan user karena duplikat kode yang sudah dipakai: `display-rules.ts`+tes (= `applyFilters` + `MAP_CHAT_LIMIT`/`layoutMap` di `model.ts`), `useMapDrafts.ts` (= `useTaskDrafts.ts`; butuh API composer yang tidak ada), `map-cards.css` (= `fungu-card*` di `map-theme.css`).
- `useTaskTokens.ts` **dipasang**: `model.ts` (`MapTask.updatedAt`), `WorkspaceMap.tsx` (hook atas chat yang tergambar), `WorkspaceNodes.tsx` (prop `tokens`, cadangan `goalTokens`); fixture tes diperbarui.
- i18n en-US/zh-CN: `map.hint` dibuang, `map.moreHint` diperbaiki; komentar `WorkspaceMap.tsx` soal klik 2× diperbaiki.
**Keputusan baru:** – (hapus 4 draf = keputusan user, 2026-11-13).
**Verifikasi:** `tsc -b packages/ui --force` hijau; tes workspace-map 215 lulus; oxlint 0. `oxfmt --check` melaporkan berkas lama (CRLF) yang tidak saya sentuh. `WorkspaceMap.tsx` 785 baris.
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** `WorkspaceMap.tsx` tinggal 15 baris dari batas 800; T-191 harus memindahkan efek keyboard dulu. Tes `useTaskTokens` belum ada.

---

## 2026-11-13 · S-2026-11-13-claude-peta-rupa-legacy

**Task:** T-189 (done).
**Yang dikerjakan:**
- Pemicu: user menilai peta fork "jelek" dibanding Fungu legacy. Legacy (`app/`, data asli) dan fork (`pnpm dev:desktop`) dijalankan berdampingan lalu dibandingkan dari tangkapan layar.
- `workspace-map/model.ts`: `wirePath` sekarang kurva Bézier legacy (`jalurKurva`), berhenti `MAP_WIRE_ARROW_GAP` = 6 px sebelum anak untuk mata panah; `MAP_COLUMN_GAP` 42 → 80; `MAP_PROJECT_CARD.h` 56 → 66, `MAP_PROJECT_CARD_FOLDED.h` 118 → 132. Tes `wirePath` di `model.test.ts` ditulis ulang.
- `workspace-map/WorkspaceMap.tsx`: marker panah `#fungu-map-arrow` di SVG garis; legenda (Butuh kamu, Kendala, Lagi jalan, Nunggu, Beres) dirender di kiri bawah kanvas menggantikan teks petunjuk.
- `workspace-map/WorkspaceNodes.tsx`: kartu proyek mengikuti urutan legacy (nama, bintang, badge hitung, `✓ N`, lipat, ⋯) + baris `fungu-card-info` berisi chip folder / "folder hilang" / "offline"; bar status dan baris `N chat · folder` dihapus.
- `workspace-map/WorkspaceToolbar.tsx`: legenda dan teks meta dibuang dari bar; meta jadi `title` breadcrumb.
- `workspace-map/map-theme.css`: `--fungu-group: #999999` untuk tepi kartu akar/proyek, `.fungu-edge-arrow`, `.fungu-card-info`, `.fungu-mini-missing`, legenda absolut kiri bawah; gaya `.fungu-hint`, `.fungu-toolbar-meta`, `.fungu-card-bar*`, `.fungu-card-sub` dihapus.
**Keputusan baru:** K-77 (grup netral, warna hanya untuk status chat dan pilihan; chat tetap layar penuh).
**Verifikasi:**
- Tes workspace-map **215 lulus**; oxlint 0; oxfmt bersih. `tsc -b packages/ui --force` hanya melaporkan galat di berkas tak terlacak milik sesi lain (lihat catatan).
- Jendela nyata (profil `ZCode Dev`, 10 proyek · 148 chat, CDP 9229): tema gelap dan terang (terang lewat melepas kelas `.dark` sementara, lalu dipasang lagi); proyek "Fungu" dibuka dengan "Beres ditampilkan" → kartu chat + pratinjau mini proyek terlipat tampil benar; saringan dikembalikan ke default.
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:**
- **Chat membuka layar penuh itu sengaja** (user, 2026-11-13): supaya panel samping ZCode (browser, file tree) tetap ada. Jangan "memperbaiki" jadi panel kanan seperti legacy.
- Ada 5 berkas tak terlacak di `workspace-map/` (`display-rules.ts`, `display-rules.test.ts`, `map-cards.css`, `useMapDrafts.ts`, `useTaskTokens.ts`) yang tidak diimpor siapa pun dan gagal `tsc` (merujuk `MapProjectView`, `readV4ComposerDraftIndex`, `MapTask.updatedAt` yang tidak ada). Bukan milik sesi ini dan isinya tidak diubah, tetapi **atas permintaan user ikut di-commit** (`f3ef867a`, bersama 4 berkas `app/` legacy: `chat.css`, `Kanvas.tsx`, `kamera-simpan.ts` + tesnya) karena pre-push menolak folder kerja yang kotor. `tsc -b packages/ui` sekarang gagal di tiga berkas itu sampai pemiliknya menyelesaikan atau menghapusnya.
- Lapisan garis dipindah dari `WorkspaceMap.tsx` ke komponen `MapWires` di `WorkspaceNodes.tsx` (`852be3c2`): `architecture:check` menolak berkas di atas 800 baris, dan `WorkspaceMap.tsx` sempat 810.
- `pnpm dev:desktop` mengubah belasan `apps/zcode-cli/packages/node-repl-host/dist-types/*.d.ts` (hasil build); jangan ikut di-commit.
- Kunci locale `map.hint` sekarang tidak dipakai. Ikon aksi baris bawah kartu legacy (bikin chat, folder, fokus) belum diport; kartu chat masih memakai titik status + pill hanya untuk status yang perlu ditindak.
- Kalau user masih merasa "jelek", bandingkan lagi berdampingan: `cd app && npx electron-vite build && ./node_modules/.bin/electron .` untuk legacy.

## 2026-11-13 · S-2026-11-13-zcode-logo-startup

**Task:** T-188 (done).
**Yang dikerjakan:**
- `packages/ui/src/root/RootStartupLoading.tsx`: geometri ikon startup diperbaiki. Jamur Fungu berkotak isi x 160–864, y 220–830, tapi digambar dengan `viewBox="0 0 256 218"` + `translate(11.85 8.35) scale(0.33)` — tepi kanannya jatuh di x≈297 dan bawahnya di y≈278, jadi topi kanan dan batang terpotong. Sekarang `viewBox="160 220 704 610"` (ketat ke kotak jamur), `width/height` 704×610, `transform` `scale` dibuang, grup pembungkus dihapus. Berlaku untuk badge startup, onboarding, titlebar, dan logo pojok kiri jendela desktop karena semuanya memakai komponen ini.
- `packages/desktop/src/renderer/index.html`: bingkai `#loading` (yang tampil sebelum React siap) ternyata masih memuat tiga garis logo ZCode upstream — sisa T-178. Diganti jamur yang sama dengan `viewBox` identik supaya bingkai pertama dan badge React tidak lagi berbeda ikon.
- `docs/FORK.md`: baris `RootStartupLoading.tsx` diperbarui + baris baru untuk `packages/desktop/src/renderer/index.html`.
**Keputusan baru:** –
**Verifikasi:**
- Render headless Chrome atas markup akhir pada ukuran asli (56 px di kotak 96 px) dan 4× dengan garis tepi SVG: topi, tiga node, dan batang utuh; versi lama dirender berdampingan terlihat jelas terpotong. `tsc -b packages/ui --force` exit 0.
- Splash sungguhan tidak difoto: hanya muncul ±0,7 dtk saat jendela lahir, dan memicu reload jendela di profil asli untuk mengejarnya terlalu mengganggu. Geometri salah/benar sudah terbukti lewat render markup yang sama persis.
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:**
- Logo ZCode **masih ada** di `packages/desktop/src/main/aboutWindow.ts:179` dan `packages/ui/src/components/ui/ZCodeAboutLogo.tsx` (dialog About) — belum bagian T-178 maupun T-188; kalau mau seragam, jadikan task kecil sendiri.
- Kejadian nyata sesi ini: sesi T-185 yang sedang menutup task menyimpan perubahan kerja saya ke `git stash` ("WIP sesi lain") untuk membersihkan worktree sebelum push, lalu `git stash pop` saya pulihkan setelah commit mereka masuk. Kalau kerja di tree bersama: commit berkas sendiri secepatnya, jangan biarkan perubahan penting menggantung lama.

## 2026-11-13 · S-2026-11-13-zcode-peta-cari-saringan

**Task:** T-185 (done).
**Yang dikerjakan:**
- `workspace-map/map-search.ts` (**baru**): aturan palet — `searchChatsFromTree` (semua chat pohon, arsip ikut, nama proyek), `matchScore` (100/80/60/40: sama/awalan/awal kata/mengandung, semua kata kunci wajib cocok, yang terlemah menang), `searchMapHits` (proyek dulu, chat bisa cocok lewat nama proyek tapi selalu di bawah cocok judul, arsip tetap tercapai), `remoteSearchHits` (hasil `useGlobalTaskList` host-wide, dedupe dengan hasil lokal, tandai `contentOnly` + snippet), `groupHits`. Tes `map-search.test.ts` (**14 tes**).
- `workspace-map/map-filters.ts` (**baru**): `EMPTY_MAP_FILTERS`, `MAP_VIEW_FILTERS`, `activeFilterKeys` (hanya yang berbeda dari default → penanda), `toggleFilter`, `clearFilter`, `isDefaultFilters`. Tes `map-filters.test.ts` (**5 tes**).
- `workspace-map/map-quota.ts` (**baru**): `limitRemainingPercent` (balik `percentage` = porsi terpakai, fallback `usage`/`number`), `primaryQuotaLimit` (bucket **terketat** supaya chip memperingatkan paling awal), `mapQuotaView`, `quotaPercentText`. Tes `map-quota.test.ts` (**8 tes**).
- `workspace-map/MapPalette.tsx` (**baru**): palet Ctrl+K (cmdk `CommandDialog`, `shouldFilter=false`) — bagian Proyek/Chat/recent, highlight judul & snippet (`HighlightedMatchText`), badge Arsip, debounce 250 ms untuk pencarian upstream, baris terakhir "Cari di semua percakapan & file…" menyerahkan ke Command Center.
- `workspace-map/MapQuotaChip.tsx` (**baru**): chip kuota dari snapshot entitlement upstream (`useWorkspaceSidebarFooterUsageSummaryState`), warna run/ask/err menurut sisa, tooltip "paket · sisa % · reset", klik membuka Pengaturan. Tidak render apa pun bila provider tanpa paket.
- `workspace-map/WorkspaceToolbar.tsx`: ditulis ulang jadi **satu baris** — breadcrumb `Peta › Proyek`, tombol cari + `Ctrl K`, chip Butuh kamu (berhitung), slot kuota, popover **Tampilan** (`ToolbarMenu` memakai kelas `.fungu-menu`, item checkbox + Rapikan posisi), tombol Pengaturan, chip Proyek baru, legenda (disembunyikan <1120 px); baris **penanda saringan** yang bisa dilepas di bawah bar.
- `workspace-map/WorkspaceMap.tsx`: state `viewProjectKey` (**masuk proyek**) + `paletteOpen`; `layoutMap(..., { root: false })` untuk tampilan proyek; `useCanvasCamera(layout, viewProjectKey)`; Ctrl/⌘+K membuka palet (abaikan bila sudah `defaultPrevented`); `enterProject`/`goRoot`/`openSearchHit`/`openSettings`; meta menghitung tampilan yang sedang dibuka; palet + chip kuota dipasang; proyek yang hilang saat jadi tampilan otomatis kembali ke akar.
- `workspace-map/useCanvasCamera.ts`: efek ganti `viewId` — simpan kamera tampilan lama (lewat cleanup `[viewId]`), pulihkan kamera tampilan baru atau fit bila belum ada, dan lewati satu refit otomatis.
- `workspace-map/model.ts`: `MapFilters.pinnedOnly` + aturan Fokus hari ini di `applyFilters` (proyek berbintang utuh; proyek biasa hanya chat berbintang; cabang kosong hilang); `layoutMap` menerima `{ root?: boolean }`.
- `workspace-map/node-actions.ts` + `useMapNodeActions.tsx`: aksi **`enter-project`** ("Masuk proyek") sebagai entri pertama menu proyek, ikon `Maximize2`, opsi `canEnterProject`.
- `project-sidebar/index.tsx` + `app-shell/WorkspaceShellLayout.tsx`: meneruskan `onOpenCommandCenter` ke `<WorkspaceMap>` (peta utama dirender shell, bukan sidebar).
- `App.tsx`: `openCommandCenter` tidak didaftarkan saat `workspaceMainView === "map"` — palet peta yang memegang Ctrl+K dan menyerahkan balik lewat baris terakhir (menu `Ctrl+Shift+P` juga ikut tidak aktif di peta).
- Locale `map.crumb.label/search.*/view.button/filter.pinned/filter.showDoneShown/filter.remove/settings/menu.enter/quota.*` di `en-US.ts` + `zh-CN.ts`; `map-theme.css`: bar wrapper + tag saringan, breadcrumb, pencarian, menu popover, dan seluruh gaya palet (token `--fungu-*` dari `.fungu-dialog-surface`).
**Keputusan baru:** –
**Verifikasi:**
- Tes: workspace-map **215 lulus** (179 lama + 36 baru). `tsc -b packages/ui --force` exit 0; oxlint 0 warning/error; oxfmt bersih (dicek per konten LF karena worktree Windows CRLF); `architecture:check --changed` 0 violation.
- **Jendela nyata** (profil asli, 10 proyek, tema gelap, CDP 9229): **32/32 cek lulus** — bar lengkap (breadcrumb, cari, Butuh kamu, Tampilan, Pengaturan, Proyek baru; chip kuota tidak tampil karena provider tanpa paket), palet dari tombol cari (21 chat terakhir), cari "Fung" → 25 hasil termasuk snippet isi percakapan, baris serah-terima Command Center ada, Esc menutup, **Ctrl+K di kanvas membuka palet peta dan hanya ada 1 dialog**, menu kartu → "Masuk proyek" → breadcrumb "Fungu" + kartu akar hilang + 1 chat tampil + kunci `fungu:project-map:view:g…` tersimpan, breadcrumb kembali ke peta penuh dengan transform kamera akar identik (`translate3d(540px,24px,0px) scale(1)`), Fokus hari ini & Beres ditampilkan memasang penanda lalu bisa dilepas, Pengaturan terbuka dan kembali ke peta, nol banner galat.
- **State dipulihkan:** saringan kembali default (tanpa penanda), tampilan kembali ke akar, palet tertutup. Satu kunci kamera `:g…` baru tertinggal (kamera tampilan proyek "Fungu", bukan data uji).
- Catatan uji: `element.click()` dari CDP **tidak** memicu `pointerdown`, jadi popover Tampilan tidak tertutup seperti klik nyata; harness uji harus mengirim `PointerEvent('pointerdown', {bubbles:true})` lalu `click()`.
**Belum selesai / lanjut dari:** T-185 selesai. Berikutnya: **T-186** (skala besar: culling, arsip otomatis, zoom berjenjang), lalu **T-174** (grup bertingkat — prasyaratnya kini lengkap), lalu T-175 (sinkron upstream) dan T-180 (skin lapis 1, perlu scope ulang).
**Catatan untuk sesi berikutnya:**
- "Masuk proyek" sengaja lewat menu kartu, bukan klik 2×: klik 2× sudah dipakai melipat/buka (paritas T-173). Kalau T-174 memutuskan klik 2× = masuk, cukup ubah cabang `toggleProject` di `useMapPointer`.
- Ctrl+K di peta sekarang **milik peta**; jangan pasang handler global lain untuk kunci itu. `Ctrl+Shift+P` ikut mati di tampilan peta karena satu entri `openCommandCenter` menaungi dua binding default.
- `mapQuotaView` memilih bucket **terketat**; kalau kelak mau menampilkan jendela 5 jam seperti input chat, pakai `findCodingPlanQuotaLimit(limits, "TOKENS_LIMIT", 3, 5)`.
- Palet mengambil hasil isi percakapan dari `useGlobalTaskList({ kind: "all", scope: "host" })`; jangan menambah query pencarian sendiri — hook itu sudah menggabungkan lintas workspace dan memberi `searchSnippets`.

---

## 2026-11-13 · S-2026-11-13-zcode-peta-kelola-node

**Task:** T-184 (done).
**Yang dikerjakan:**
- `workspace-map/node-actions.ts` (**baru**): modul murni kelola node — `validMapName` (trim, tolak kosong/>200), `mapMenuEntries(kind, opsi)` (isi menu kartu + alasan item nonaktif: `later` untuk subgrup yang menunggu T-174, `unavailable` bila shell tidak memberi handler), `selectionPinState` (satu tombol bintang untuk banyak kartu), `MAP_SELECTION_ACTIONS`, `taskIdText`, `taskForAgentText`. Tes `node-actions.test.ts` (**16 tes**).
- `workspace-map/chat-list.ts` (**baru**): aturan panel — `chatTabOf` (arsip > beres > aktif), `countChatTabs`, `matchesChatQuery`, `chatsInTab` (terbaru dulu), `pageChats`/`remainingChats`/`mergeChatPage`/`withoutChat`/`decrementArchived`, `MAP_CHAT_PAGE`=30, debounce 250 ms. Tes `chat-list.test.ts` (**13 tes**). Keduanya didaftarkan di `scripts/engineering-test-files.json`.
- `workspace-map/MapNodeMenu.tsx` (**baru**): menu kartu (port `MenuNode.tsx` legacy) — posisi layar, dijepit ke jendela, ↑/↓ + Esc, klik luar menutup, ikon Lucide, `kbd` untuk F2/Del.
- `workspace-map/MapSelectionBar.tsx` (**baru**): kotak putus-putus + bilah aksi multi-select (port `KotakPilih.tsx`), digambar di ruang layar supaya tidak ikut mengecil saat zoom-out.
- `workspace-map/MapChatsPanel.tsx` (**baru**): panel "Semua chat di proyek" (port `PanelDaftarChat.tsx`) — tab Aktif/Beres/Arsip + hitungan, saring nama, 30 baris/halaman, tombol Pulihkan. **Paging lokal**: pohon upstream sudah memuat semua chat (termasuk arsip), jadi tidak ada query baru.
- `workspace-map/MapMoveDialog.tsx` (**baru**): pemilih proyek tujuan (Radix Dialog), proyek asal & host lain nonaktif, label "sekarang di sini"/"perangkat lain".
- `workspace-map/useMapNodeActions.tsx` (**baru**): semua aksi ke API upstream — `mutateProjectTask` (rename/pin/archive/delete), `IProjectService.moveTask` (+ `addMissingRoot` lewat konfirmasi), `saveProject` untuk bintang proyek, `navigator.clipboard` untuk salin, `useConfirmDialog` untuk hapus, `toast` untuk hasil + **Urungkan**. Mengembalikan state menu/panel/rename/move + `panelRows` (dari `tree.tasks`, arsip ikut).
- `workspace-map/useMapPointer.ts` (**baru**): gestur kanvas dipindah dari `WorkspaceMap.tsx` (pointer down/move/up, klik, klik 2×, **klik kanan → menu**), plus `defaultCardSize`. `WorkspaceMap` tetap 661 baris setelah ditambah wiring T-184.
- `WorkspaceMap.tsx`: memasang `useMapNodeActions` + `useMapPointer`, merender menu/panel/dialog, keyboard F2 (rename chat, atau buka editor untuk proyek), Del (arsip selected), Esc bertingkat (menu → panel → rename → lepas pilihan); `+N` membuka panel di tab yang benar (beres bila semua chat terlipat sudah beres), `✓ N` membuka tab Beres.
- `WorkspaceNodes.tsx`: kartu chat jadi `div role=button` (boleh berisi tombol ⋯), tombol **⋯** di kartu chat & proyek (`project-map-card-menu`), rename inline (`project-map-rename`, Enter/Esc/blur, `data-no-drag`), `MoreNode` jadi tombol yang membuka panel.
- `model.ts`: `MapChatRow` + `chatRowsForProject()` (baris panel, termasuk arsip). `map-theme.css`: gaya menu, rename, kotak/bilah pilih, panel, dialog pindah; token `--fungu-*` dipakai bersama `.fungu-dialog-surface` karena dialog hidup di portal Radix (di luar `.fungu-map`).
- Locale `map.cardMenu/untitled/moreOpen/selection*/menu.*/toast.*/confirm.*/panel.*/move.*` di `en-US.ts` + `zh-CN.ts`.
**Keputusan baru:** K-76 (kelola node lewat menu kartu; arsip pakai toast `info` agar tombol Urungkan muncul).
**Verifikasi:**
- Tes: workspace-map **179 lulus** (150 lama + 29 baru). `tsc -b packages/ui --force` exit 0; `oxlint` 0 warning/error; `oxfmt` bersih (dicek per konten LF karena worktree Windows memakai CRLF); `architecture:check --changed` 0 violation.
- **Jendela nyata** (profil asli, 10 proyek · 145 chat, tema gelap, CDP 9229): menu proyek (6 item, "Tambah subgrup" nonaktif + catatan "belum bisa", "Kembalikan posisi" nonaktif saat tak ada offset) dan menu chat (8 item + pintasan F2/Del); rename inline prefill + Esc batal + judul tetap; F2 lewat keyboard; salin ID (`sess_…`) dan teks agent ("Chat Fungu “…” · task … · folder …") masuk clipboard; bintang chat & proyek bisa dipasang/dilepas dan kembali seperti semula; **arsip 1 chat → toast "1 chat diarsipkan · Urungkan" → kartu kembali**, arsip massal 3 chat → Urungkan mengembalikan ketiganya; dialog hapus "Hapus 1 chat selamanya?" + Cancel aman; dialog pindah 9 proyek, proyek asal nonaktif "sekarang di sini"; panel tab Aktif 0 / Beres 36 / Arsip 3, "Muat 6 lagi · sisa 6" → 36 baris, saring "peta" → 6 baris, **Pulihkan** mengembalikan chat arsip; `+N` ("28 chat lainnya") membuka panel di tab Beres; multi-select Ctrl+klik → "2 dipilih" + kotak + 5 tombol, Lepas pilihan; klik kanan memilih kartu + membuka menu; Esc menutup menu/panel. Nol exception renderer (dua log `node action failed` = uji clipboard saat jendela tidak fokus, ditangani dengan toast).
- **Data & state dipulihkan:** Beres 36 · Arsip 3 (chat arsip sama seperti sebelum uji), `fungu:project-map:expanded` = `[]`, layout `{}`, bintang proyek/chat seperti semula, panel & menu tertutup, chip "Tampilkan beres" mati.
- Catatan uji: input sintetis (`new Event('input')` + setter) **tidak** memicu `onChange` React di app ini; pakai `Input.insertText`/`Input.dispatchKeyEvent` CDP. Klik kartu biasa **membuka chat** (paritas legacy), jadi seleksi untuk uji multi-select harus Ctrl+klik.
**Belum selesai / lanjut dari:** T-184 selesai; prasyarat T-174 kini lengkap (T-183 + T-181 + T-184). Berikutnya: **T-185** (cari & saringan: breadcrumb "masuk proyek", popover Tampilan/Pengaturan, palet Ctrl+K), T-186 (skala besar), **T-174** (grup bertingkat — "Tambah subgrup" di menu sudah menunggu), lalu T-180.
**Catatan untuk sesi berikutnya:**
- "Tambah subgrup" sengaja tetap di menu dengan catatan "belum bisa" supaya T-174 hanya perlu mengganti cabang `add-group` di `useMapNodeActions.runMenuAction` + membuang `disabled: "later"` di `mapMenuEntries`.
- Ganti nama **proyek** tidak dibuat inline: jalurnya dialog `ProjectEditor` upstream (menu "Ubah proyek"), karena `renameTask` hanya untuk chat.
- Tombol aksi toast hanya dirender untuk varian `info`/`warning`/`success`/`update`/`source-server-update`; varian `default` hanya mencetak teks. Ini jebakan nyata yang sempat membuat "Urungkan" tidak muncul.
- `MapChatsPanel` di-`key` dengan `${projectKey}:${tab}` di `WorkspaceMap` supaya membuka tab lain me-remount state lokal (search & halaman).
- Panel & dialog memakai token `--fungu-*`; dialog dipasang di portal Radix, jadi kelas `fungu-dialog-surface` ikut mendefinisikan token (bukan hanya `.fungu-map`).

---

## 2026-11-13 · S-2026-11-13-zcode-jalan-proyek

**Task:** T-181 (done).
**Yang dikerjakan:**
- `workspace-map/project-dialogs.ts` (**baru**): modul murni — `MapProjectDialogRequest` (`create` / `edit` + key), `findEditableProject` (key kartu → `VirtualProject` lewat `projectKey()`, jadi proyek remote dengan id sama tidak tertukar; baris `deleted` tidak pernah terbuka), `projectParentOptions` (daftar induk `ProjectEditor` tanpa proyek terpasang/terhapus). Tes `project-dialogs.test.ts` (**6 tes**, didaftarkan di `scripts/engineering-test-files.json`).
- `workspace-map/useMapProjectDialogs.tsx` (**baru**): satu-satunya tempat `ProjectCreation`/`ProjectEditor` upstream dipasang di peta — `openCreate`/`openEdit` + elemen `dialogs`; `onSaved`/`onDeleted` = `refresh` dari `useProjectDirectory()`. `onCreateTask` hanya diteruskan kalau shell menyediakannya (di peta tidak ada draf chat), `allowDeviceManagement` ikut desktop.
- `WorkspaceToolbar.tsx`: chip primer `Proyek baru` (`project-map-new-project`, `fungu-chip-action`, ikon `FolderPlus`) di kanan bar, di luar `.fungu-chips` supaya tetap tampil di jendela sempit.
- `WorkspaceNodes.tsx`: `ProjectNode` menerima `onEdit`; aksi pensil (`project-map-edit-project`, `.fungu-card-actions`/`.fungu-card-icon`) di ujung baris judul — posisi aksi baris kartu legacy, redup 0,35 → 1 saat hover/pilih/fokus, `data-no-drag`, `stopPropagation` supaya tidak memilih/melipat kartu.
- `WorkspaceMap.tsx`: prop opsional `onCreateTask`/`allowDeviceManagement`, memanggil hook, merender dialog (777 baris). `map-theme.css`: `.fungu-chip-action`, `.fungu-card-actions`, `.fungu-card-icon`.
- `WorkspaceShellLayout.tsx` + `project-sidebar/index.tsx`: meneruskan `onCreateTask`/`allowDeviceManagement` ke peta (desktop dan remote-control mobile).
- Locale `map.newProject` ("Proyek baru") + `map.editProject` ("Ubah proyek") di `en-US.ts` dan `zh-CN.ts`.
**Keputusan baru:** K-75 (jalan proyek di peta: chip toolbar + aksi kartu; titlebar tidak ditambah karena menu workspace komposer sudah punya jalur buat/ubah proyek; hapus tetap di dialog editor upstream).
**Verifikasi:**
- Tes: workspace-map **150 lulus** (6 baru). `tsc -b packages/ui --force` exit 0; `oxlint` file yang disentuh 0 error/0 warning (warning `handleCreateProjectDraft` di `WorkspaceShellLayout.tsx` sudah ada di HEAD, bukan dari perubahan ini); `pnpm lint` 87 warning lama repo, 0 error; `architecture:check --changed` 0 violation.
- **Jendela nyata** (profil asli, 10 proyek · 144 chat, tema gelap, CDP 9229): `project-map-new-project` membuka dialog **"Create project"**; pensil pada kartu **"Fungu"** membuka **"Edit project"** berisi folder Fungu, `Add folder`, **`Delete project`**, `Save`; Esc menutup keduanya; `aria-expanded` kartu tidak berubah dan `data-selected` tetap kosong setelah klik pensil (tidak fold/select); `getComputedStyle` aksi = `0.35` saat diam, `1` saat hover (dispatched `mouseMoved`); **`Save` tanpa perubahan** menutup dialog dan peta tetap 10 proyek (jalur `onSaved=refresh` benar). Tidak ada exception dari aplikasi; dua `Uncaught` yang terlihat berasal dari harness tes sendiri (`KeyboardEvent` Escape dikirim ke `document`, `target.closest` tidak ada).
- Alur **buat proyek end-to-end sengaja tidak dijalankan**: dialog membuka pemilih folder native dan penyimpanan akan menulis ke data asli; komponen dialognya upstream apa adanya dan `onSaved` sama dengan jalur sidebar lama.
**Belum selesai / lanjut dari:** T-181 selesai. Berikutnya: **T-184** (kelola node — prasyaratnya sekarang lengkap: T-183 + T-181), T-185 (cari/saringan), T-186, T-174; T-180 setelahnya.
**Catatan untuk sesi berikutnya:**
- Teks di dalam `ProjectCreation`/`ProjectEditor` masih bawaan upstream (Inggris/China). Yang Fungu tambahkan hanya label pembukanya. Kalau user minta seluruh dialog berbahasa Indonesia, itu pekerjaan terpisah yang menyentuh locale `project.*` upstream — catat sebagai task baru, jangan disisipkan ke task peta.
- `handleCreateProjectDraft` di `WorkspaceShellLayout.tsx` masih belum terpakai; kandidat kuat untuk **"tambah chat di proyek"** di T-184.
- Aksi pensil memakai posisi aksi baris kartu legacy (`.kan-aksi-kartu`). Saat T-184 menambah menu `⋯`/klik kanan, jangan menduplikasi ikon: ubah ini jadi pembuka menu, bukan menambah ikon kedua.
- Untuk uji jendela dengan data mirip asli tanpa menyentuh data user: salin `tasks-index.sqlite*` ke `ZCODE_DATA_BASE_DIR` **tidak cukup** — instance dengan profil baru berhenti di layar login ("Welcome to ZCode") karena gate `useProviderAvailabilityLoginEntryGuard`. Pakai profil `ZCode Dev` asli (tanpa `ZCODE_DATA_BASE_DIR`), dan jangan mengirim pesan dari dua jendela sekaligus.

## 2026-11-13 · S-2026-11-13-zcode-kulit-peta

**Task:** T-187 (done).
**Yang dikerjakan:**
- `workspace-map/map-theme.css` (**baru**): palet Fungu dari `app/src/renderer/tema/dasar.css` (terang + `.dark .fungu-map`) dan anatomi kartu dari `app/src/renderer/kanvas/kanvas.css` — border 2 px `var(--c)`, latar `color-mix(in srgb, var(--c) 10%, var(--fungu-node))`, radius 10, padding 8/12, hover ring 22 %, ring pilih accent 45 %, pill solid, badge hitung solid, chip `✓ N`, pratinjau mini (bingkai `line`, latar `bg`, caption 11,5 px), `+N` dashed, edge 1,6 px, dot grid `--fungu-dot`, toolbar/legenda/petunjuk/tombol panel, pulse `butuh kamu` 1,6 dtk (fallback ring statis saat `prefers-reduced-motion`).
- `WorkspaceNodes.tsx`: markup kartu memakai kelas `fungu-*`; `STATUS_COLOR` pindah ke token Fungu (`--fungu-run/ask/idle/done/err`); kartu proyek/akar memakai accent; hitungan status proyek jadi badge solid; pill status solid; root 20 px/800; nama root dapat tooltip.
- `WorkspaceMap.tsx`: root `fungu-map`, kanvas `fungu-canvas` (+`fungu-panning`), garis `fungu-edge`, kontrol `fungu-controls`, petunjuk `fungu-hint`, galat `fungu-map-error`, impor `map-theme.css`.
- `WorkspaceToolbar.tsx`: bar panel/line/ink dan chip gaya mockup (aktif = tint `--fungu-sel` + border accent); legenda `fungu-legend`.
- `gesture.ts`: `dotGridStyle` memakai `var(--fungu-dot)`; +1 tes di `gesture.test.ts` (total **144** tes workspace-map).
- **Temuan:** `styles.css` punya `*:focus { box-shadow: none !important }`, sehingga ring pilih hilang tepat setelah kartu diklik (kartu fokus). Ring pilih karena itu memakai `!important`; tanpa itu `data-selected` benar tetapi `box-shadow` terhitung `none`.
**Keputusan baru:** – (mengikuti K-74/K-73/K-45/K-69; tidak ada mockup baru).
**Verifikasi:**
- Tes: **144 lulus** (11 berkas workspace-map). `tsc -b packages/ui --force` exit 0; `oxlint` 0 warning/error; `oxfmt --check` bersih (6 berkas); `architecture:check --changed` 0 violation.
- `pnpm test:engineering` penuh: **1066 lulus**, 12 gagal di 6 berkas `packages/desktop/test/*` yang tidak menyentuh UI (`subagentConfigProxy`/`telemetryFieldContract` gagal `git init` karena `\\.\nul`, `e2eReporting*` gagal saat load, `powershell-command`). Bukan regresi dari perubahan ini.
- **Jendela nyata** (dev app repo, data asli 9 proyek · 162 chat, tema gelap lalu terang lewat kelas `.dark` yang dipulihkan): kartu proyek accent + tint, kartu chat merah `Kendala` dengan pill solid teks putih, badge hitung `1`/`2`, chip `✓ 20/65/42/…`, pratinjau mini + caption, `+N` dashed, hover ring 22 %, ring pilih 45 % meski kartu fokus, Ctrl+klik memilih tanpa membuka chat, klik 2× proyek lipat/buka, Esc membersihkan pilihan, toolbar/legenda/petunjuk/tombol kanvas bergaya panel, dot grid `#303030`/`#e3dbcd`, edge 1,6 px. Nol galat/exception konsol. Nilai transisi/animasi diukur dari computed style (`fungu-muncul 0,4 dtk`, `fungu-nadi 1,6 dtk`) karena jendela dev sedang `data-document-hidden` (upstream mematikan animasi saat dokumen tersembunyi).
- State uji dipulihkan: kelas tema, `fungu:project-map:expanded` (kembali 1 proyek terbuka), `fungu:project-map:layout` (`{}`), kamera, pilihan, fokus; kartu sintetis `+N` dihapus.
**Belum selesai / lanjut dari:** T-187 selesai. Task peta berikutnya: T-184 (kelola node), T-185 (cari/saringan), T-186 (skala), T-174 (grup bertingkat); T-180 memakai `map-theme.css` sebagai contoh token Fungu.
**Catatan untuk sesi berikutnya:**
- **Jangan menambah kelas visual Tailwind baru di kartu peta.** Semua warna/bentuk ada di `map-theme.css`; Tailwind hanya untuk posisi/ukuran/responsif.
- Palet gelap sengaja ditulis `.dark .fungu-map` karena upstream men-toggle `.dark` di `<html>` (`packages/ui/src/useTheme.ts`), bukan `prefers-color-scheme` langsung.
- Ring pilih wajib `!important` selama aturan global `*:focus { box-shadow: none !important }` masih ada. Kalau aturan upstream itu dihapus, `!important` boleh dibuang.
- Di jendela uji page zoom 110 %, border 2 CSS px dipetakan Chromium ke 1 device px (border snapping), jadi terlihat lebih tipis; itu bukan bug CSS. Cek di zoom 100 % untuk melihat 2 px penuh.
- Jendela dev yang dipakai untuk uji adalah instance repo yang sudah berjalan (port CDP 9229, Vite 5174); instance kedua kena single-instance lock. Untuk uji tanpa menyentuh data asli, siapkan `ZCODE_DATA_BASE_DIR` + `ZCODE_DESKTOP_USER_DATA_DIR` lalu jalankan instance pertama (port Vite bebas).

## 2026-11-13 · S-2026-11-13-zcode-peta-kartu

**Task:** T-183 (done).
**Yang dikerjakan:**
- `workspace-map/model.ts`: `MapTask` membawa `pinned`, `unread`, `lastError`, `goalTitle`, `goalTokens`; `MapProject` membawa `totalChats`, `doneCount`, `primaryPath`, `rootMissing`, `unassigned` (nama diambil dari locale). Filter `hideDone` diganti `showDone` — **chat beres disembunyikan secara default** (K-16) dan dihitung di chip `✓ N`. `layoutMap` membatasi 8 chat per proyek (`MAP_CHAT_LIMIT`) lalu menambah node `more` (`+N chat lainnya`), dan meninggikan proyek terlipat yang punya chat ke 118 px untuk pratinjau mini.
- Modul murni baru: `cards.ts` (detail kartu: `lastError` → objective goal; chip folder hanya bila beda dari root proyek; format token `12,4rb`), `preview.ts` (geometri pratinjau mini), `drafts.ts` (membaca `zcode-v4-composer-drafts:v1:*`), hook `useTaskDrafts.ts` (muat ulang saat fokus/`storage`/60 dtk).
- `WorkspaceNodes.tsx`: kartu proyek (counts, bilah, `✓ N`, sub `N chat · folder`/`folder hilang`/`offline`, pratinjau SVG, ikon chevron) dan kartu chat dua baris (pill status Fungu, baris `lastError`/goal/draf/meta, chip token goal, bintang pin, aksen amber butuh kamu, cincin aktif), plus `MoreNode`. Kartu chat kini 52 px; proyek terlipat 118 px.
- `WorkspaceToolbar.tsx` baru (dipisah dari `WorkspaceMap.tsx` agar < 800 baris): chip **Semua / Butuh kamu / Tampilkan beres** + legenda. `WorkspaceMap.tsx` memakai `useTaskDrafts`, merender `MoreNode`, dan chip `✓` mengaktifkan `showDone`.
- i18n `map.*` di `en-US.ts` + `zh-CN.ts`: `filter.showDone`, `chats`, `offline`, `folderMissing`, `doneChip*`, `previewCaption`, `moreChats`, `moreHint`, `tokens`, `draftAt`, `pinned`; `map.status.running` menjadi "Lagi jalan" (istilah AGENTS.md).
- `scripts/engineering-test-files.json`: `cards.test.ts`, `preview.test.ts`, `drafts.test.ts` didaftarkan.
**Keputusan baru:** – (mengikuti K-16/K-69/K-74; tidak ada mockup baru).
**Verifikasi:**
- Tes: **143 lulus** (11 berkas; 115 lama + 28 baru). `tsc -b packages/ui --force` exit 0; oxlint 0 warning/error; oxfmt bersih (dicek per konten; worktree Windows memakai CRLF sehingga `oxfmt --check` mentah selalu "gagal" di semua berkas); `architecture:check --changed` 0 violation.
- **Jendela nyata** (profil sementara + salinan `tasks-index.sqlite`, `setting.json` minimal, data 9 proyek · 161 chat): 15/17 cek pertama lulus (2 yang "gagal" adalah asumsi tes: tinggi terukur sudah terkena zoom, dan proyek terlipat belum punya chat hidup), lalu 4/4 cek pratinjau terlipat + chip `✓` lulus. Bukti: chip ✓ 41/18/8/65/5, pratinjau mini 1 batang + tinggi 118 px, kartu chat 52 px dengan baris "Kendala/user concurrency limit exceeded", `+N chat lainnya` 36/11/57/5 lalu hilang saat beres disembunyikan, filter Tampilkan beres 4→52 chat, badge "Draf tersimpan · now", klik chat membuka chat dan nav Peta kembali, nol galat konsol. Profil sementara & kunci uji dibersihkan.
**Belum selesai / lanjut dari:** ikon aksi hover di kartu proyek menunggu T-181/T-184; `+N` dan `✓ N` baru mengubah saringan, belum membuka panel "Semua chat" (T-184); token hanya tersedia untuk sesi `/goal`, biaya tidak ada, dan baris "ringkasan" memakai `lastError`/objective goal karena `lastAssistantPreview` tidak ikut di-join ke tree desktop — batasan dicatat di [PETA.md](PETA.md#t-183--kartu-dan-status-peta-fungu).
**Catatan untuk sesi berikutnya:**
- `showDone` sekarang **opt-in**; `MapFilters.hideDone` sudah tidak ada. Kalau ada kode lain yang menyusun `MapFilters`, ganti ke `{ attentionOnly, showDone }`.
- Tinggi kartu proyek terlipat dihitung `layoutMap` (118 px bila ada chat), jadi `defaultCardSize()` di `WorkspaceMap` tetap 56 px; jangan pakai tinggi hasil `getBoundingClientRect` untuk tes karena kamera bisa zoom.
- `WorkspaceMap.tsx` mendekati batas 800 baris; tambahan besar berikutnya sebaiknya masuk `WorkspaceToolbar.tsx`/`WorkspaceNodes.tsx`/modul murni baru.
- Draf dibaca dari `localStorage` renderer; bila kelak ada event upstream saat draf berubah, ganti interval 60 dtk di `useTaskDrafts`.



**Task:** T-173 (tetap `done`; koreksi paritas klik legacy).
**Yang dikerjakan:**
- Klik tunggal kartu **chat** sekarang langsung membuka chat (pindah tampilan, seperti legacy `Kanvas.tsx`/`KartuNode.tsx`), bukan menunggu klik 2×.
- Klik tunggal kartu **proyek** hanya memilih; klik 2× proyek lipat/buka. Ctrl/⌘+klik menambah/mengurangi pilihan (multi-select untuk T-184) tanpa membuka chat; klik pada pegangan resize tidak memilih/membuka.
- Seleksi kini berupa himpunan (`selectedKeys`); F2/Del hanya aktif saat tepat satu kartu terpilih. Modul murni baru `selection.ts` (+5 tes) untuk aturan pilih.
- i18n `map.hint` diperbarui: "Klik chat untuk buka · klik 2× proyek untuk lipat/buka · seret untuk geser · Ctrl+gulir untuk zoom" (en-US + zh-CN).
- `scripts/engineering-test-files.json`: `selection.test.ts` didaftarkan.
**Keputusan baru:** – (mengikuti K-74).
**Verifikasi:**
- Tes: **115 lulus** (8 berkas); `tsc -b packages/ui --force` exit 0; `oxlint` 0 warning/error; `oxfmt --check` bersih; `architecture:check --changed` 0 violation.
- **Jendela nyata** (profil sementara + provider dummy): **10/10 cek lulus** — hint benar, proyek klik tunggal = pilih (tidak lipat), klik 2× = buka, Ctrl+klik 2 chat = 2 terpilih tanpa membuka, Esc membersihkan, klik tunggal chat membuka chat (peta unmount), kembali ke peta OK. Tidak ada error/exception konsol. Profil sementara & kunci uji dibersihkan.
**Belum selesai / lanjut dari:** sama seperti entri T-173 di bawah (reset posisi per node menunggu T-184; kamera per tampilan menunggu T-185).
**Catatan untuk sesi berikutnya:** perilaku klik sekarang **sama dengan legacy**: chat sekali klik, proyek klik 2× untuk lipat/buka, Ctrl+klik untuk multi-select.

## 2026-11-12 · S-2026-11-12-zcode-peta-fungu (T-173 mesin kanvas)

**Task:** T-173 (done).
**Yang dikerjakan:**
- Port mesin kanvas legacy ke modul murni di `packages/ui/src/project-sidebar/workspace-map/`:
  - `gesture.ts` — `Camera {x,y,k}`, roda mouse vs trackpad (`isMouseWheel`), Ctrl/pinch zoom di titik kursor, Shift+roda horizontal, `adjustForResize`, `cameraFromFit`, `dotGridStyle`. Zoom 0,15–3 (K-17).
  - `camera.ts` — simpan `{x,y,k,w,h}` di `fungu:project-map:view`, kunci per tampilan (`:g<id>` untuk T-185), migrasi bentuk lama `{scale,x,y}`, `cameraFor` menggeser setengah selisih ukuran layar.
  - `animation.ts` — tween 0,4 dtk, ease in-out kubik, interpolasi zoom geometris, `prefersReducedMotion`.
  - `drag.ts` — ambang 3 px, `computeOffset` dibagi zoom, `applyNodeOffsets` (anak tidak ikut).
  - `resize.ts` — 8 sisi, lebar min 190, tinggi min = isi, `resizeOffset`, reset ukuran lewat klik 2× pojok kanan bawah.
  - `layout-store.ts` — `fungu:project-map:layout` hanya berisi offset/ukuran per node (bukan data proyek/chat), `clearOffset`/`clearAllOffsets`/`clearSize`.
  - `useCanvasCamera.ts` — pemilik state kamera: ukur viewport (`useLayoutEffect`, tanpa kedip), restore/fit pertama, refit beranimasi saat tata letak berubah (kecuali setelah resize), listener roda non-pasif, simpan saat unmount.
- `model.ts`: `layoutMap` menerima ukuran kartu opsional; proyek yang lebih lebar mendorong kolom chat-nya sendiri. Tes lama tetap lulus.
- `WorkspaceMap.tsx`/`WorkspaceNodes.tsx`: klik = pilih, klik 2× = buka/fold, Esc lepas pilihan, F2/Del disiapkan untuk T-184 (callback opsional), 8 pegangan resize tak terlihat, `⭯ Rapikan posisi`, transisi CSS 0,4 dtk untuk posisi/ukuran (dimatikan saat seret/resize, `motion-reduce`), grid titik ikut kamera. Klik setelah seret ditelan dengan jendela 350 ms dan tidak pernah menelan klik kontrol.
- i18n: `map.resetPositions`, `map.toggleProject`, hint "klik 2× untuk buka" di `en-US.ts` + `zh-CN.ts`.
- `scripts/engineering-test-files.json`: 6 berkas tes baru.
**Keputusan baru:** – (mengikuti K-74/K-09/K-17).
**Verifikasi:**
- Tes: **110 lulus** (7 berkas) — 77 tes baru + 33 model.
- `tsc -b packages/ui --force` exit 0; `oxlint` 0 warning/error; `oxfmt --check` bersih; `architecture:check --changed` 0 violation.
- **Jendela nyata** (`ZCODE_REACT_SCAN=0`, profil sementara + salinan `tasks-index.sqlite`, provider dummy tanpa kredensial asli): 10 proyek · 136 chat; **17/17 cek lulus** lewat CDP — roda geser, Ctrl+roda zoom menjaga titik kursor, seret menyimpan offset (dibagi zoom), `⭯` membersihkan offset dan mempertahankan ukuran, klik 2× proyek buka/tutup, resize pegangan `se` menyimpan `w/h` dan kartu tergambar sesuai ukuran×zoom, klik pilih + Esc, klik 2× chat membuka chat (peta unmount), kembali ke peta memulihkan kamera (`k` sama). Tidak ada error/exception konsol. Kunci uji (`view`/`layout`/`expanded`) dibersihkan setelah selesai.
**Belum selesai / lanjut dari:**
- Reset posisi **satu node** baru tersedia sebagai API (`clearOffset`); tombolnya menunggu menu kartu T-184.
- Kamera per tampilan sudah berkunci per `viewId`, tetapi hook belum mengganti tampilan (baru dipakai saat "masuk proyek" T-185).
**Catatan untuk sesi berikutnya:**
- Peta sekarang **tidak** lagi membuka di pojok kiri-atas: tanpa kamera tersimpan ia langsung `fit` (seperti legacy); perubahan tata letak (lipat/filter/chat baru) refit beranimasi 0,4 dtk.
- Klik tunggal pada kartu **memilih**, bukan membuka; buka/fold lewat klik 2× (chevron proyek tetap sekali klik). Ini perubahan perilaku dari T-179, sesuai lingkup T-173.
- `useCanvasCamera.ts` adalah satu-satunya pemilik kamera; jangan menambah state kamera kedua di komponen.
- Sisa WIP sesi lain (`app/src/renderer/kanvas/kamera-simpan.ts`, tesnya, `chat.css`, `Kanvas.tsx`) tidak disentuh/di-commit.

## 2026-11-12 · S-2026-11-12-zcode-peta-fungu (koreksi arah)

**Task:** T-182 (batal). T-173 siap dikerjakan sebagai port.
**Yang dikerjakan:**
- T-182 sempat menghasilkan mockup `design/acuan/Fungu Peta Fungu.html` + modul `packages/ui/src/fungu-theme/` (`aa18970c`, `4c33a05a`). User menolak: mockup jelek dan tidak interaktif, padahal kanvas legacy sudah lengkap dan sudah disetujui.
- Kedua commit di-revert; mockup + modul token dihapus; `architecture-policy.yaml`, `design/README.md`, `docs/FORK.md` kembali seperti semula.
- Arah dikoreksi lewat **K-74**: UI peta = **port kanvas legacy** (`app/src/renderer/kanvas/`, 33 berkas ±5.000 baris) + mockup `design/acuan/` yang sudah disetujui, bukan desain baru. Tugas peta = pasang komponen + fungsi murni legacy di atas data fork.
**Keputusan baru:** **K-74** — peta Fungu = pasang kanvas legacy; T-182 dibatalkan.
**Belum selesai / lanjut dari:** T-173 (mesin kanvas: gestur, kamera, animasi, seret, ukuran, rapikan) dikerjakan sebagai **port** dari `app/src/renderer/kanvas/`, bukan tulis ulang. Sesudahnya T-183/T-184/T-185/T-186 = pasang `KartuNode`/`MenuNode`/`DialogKelola`/`KotakPilih`/`PanelDaftarChat`/`BarAtas`/`PaletCari`/`aturan-tampil` yang sudah ada.
**Catatan untuk sesi berikutnya:**
- **Jangan membuat mockup baru untuk peta.** Semua permukaan kanvas sudah punya mockup disetujui di `design/acuan/`; pakai itu + `kanvas.css` legacy sebagai acuan visual.
- Kode legacy bergantung pada IPC `window.fungu` dan tabel `node`/`sesi`/`event`. Yang dipindah adalah komponen + fungsi murni; lapisan datanya diganti store upstream (proyek = grup/workspace, chat = task).
- Working tree masih kotor oleh WIP sesi lain (`app/src/renderer/kanvas/kamera-simpan.ts`, tesnya, `chat.css`, `Kanvas.tsx`); jangan ikut di-commit.

## 2026-11-12 · S-2026-11-12-zcode-peta-paritas (perencanaan)

**Task:** – (perencanaan; belum ada task yang dikerjakan). T-173, T-174, T-180, T-181 diperbarui; T-182–T-186 ditambahkan.
**Yang dikerjakan:**
- Membaca seluruh kanvas Fungu lama (`app/src/renderer/kanvas/`, 33 berkas) dan 38 commit riwayat `legacy-fungu` yang menyentuh kanvas: gestur, animasi, drag/ukuran node, lipat + pratinjau, aturan tampil K-16, panel daftar chat, menu kartu, multi-select, cari Ctrl+K, folder kerja, token/biaya, badge draf, kamera per tampilan.
- Membandingkan dengan peta fork sekarang (`packages/ui/src/project-sidebar/workspace-map/`): baru ada layout horizontal, geser/zoom, lipat proyek, kamera tersimpan, 3 saringan, legenda.
- Menyusun pemetaan data lama → upstream (proyek = grup, task = chat; status, pin, arsip, folder; posisi/ukuran/kamera di penyimpanan Fungu) dan menuliskannya di **`docs/PETA.md`**.
- Memecah pekerjaan menjadi task yang bisa dikerjakan di sesi terpisah: **T-182** (mockup + token visual Fungu), **T-173** (mesin kanvas), **T-183** (kartu/status), **T-181** (buat/ubah proyek), **T-184** (kelola node), **T-185** (cari/saringan), **T-186** (skala), **T-174** (grup bertingkat), **T-180** (skin seluruh aplikasi). Tiap task punya bagian rincian + kriteria selesai di PETA.md.
- `docs/FORK.md`: menambah ringkasan rencana paritas dan menandai bagian warna T-179 sebagai direvisi K-73.
**Keputusan baru:** **K-73** — UI milik Fungu sendiri (warna, tema, gaya, komponen), bukan memakai palet ZCode. Peta adalah permukaan pertama; tokennya dipromosikan ke seluruh aplikasi di T-180. K-72 bagian warna direvisi.
**Belum selesai / lanjut dari:** belum ada kode yang diubah. Langkah berikutnya **T-182**: buat `design/acuan/Fungu Peta Fungu.html`, tunjukkan ke user, lalu tulis token `--fungu-*` untuk peta.
**Catatan untuk sesi berikutnya:**
- Jangan menyalin kode legacy apa adanya; kode lama bergantung pada tabel `node`/`sesi`/`event` dan IPC `window.fungu` yang tidak ada di fork. Yang diport adalah perilaku + fungsi murni.
- `ProjectTree` hanya memuat task non-arsip; panel arsip butuh pembacaan terpisah.
- Status `running` yang tersimpan di upstream sengaja diabaikan `model.ts` (sisa crash). Jangan "memperbaiki".
- Working tree saat ini masih kotor oleh WIP sesi lain (`app/src/renderer/kanvas/kamera-simpan.ts`, tesnya, `chat.css`, `Kanvas.tsx`) dan derau CRLF `dist-types`. Jangan ikut di-commit.


**Task:** T-179 (done). Lanjutan dari S-2026-11-12-zcode-peta-utama: user sudah memilih **opsi C** (panel kiri dihapus, nav di titlebar), jadi mockup `design/acuan/Fungu Peta Utama.html` langsung dijadikan kode.
**Yang dikerjakan:**
- **Peta pindah ke `packages/ui/src/project-sidebar/workspace-map/`** (folder `project-sidebar/peta/` dihapus; tetap di modul `project-sidebar` karena membaca pohon proyeknya): `model.ts` (tata letak **horizontal**: kartu akar → kolom proyek → kolom chat; `wirePath` siku horizontal; `fitTransform` padding 24), `model.test.ts` (31 tes), `WorkspaceMap.tsx` + `WorkspaceNodes.tsx` (peta ukuran penuh: toolbar judul/meta/chip Semua·Butuh kamu·Sembunyikan beres + legenda, kanvas geser/zoom, tombol `+ ⛶ −`, petunjuk). Tanpa mode ⤢/▤; `peta-rail.css` dihapus. **Warna:** semua token upstream (`success`, `destructive`, `idle-task`, `foreground-subtlest`); amber = `--color-trajectory-tool-call` (sudah `#d97706`/`#f59e0b`) untuk cincin chat aktif + tanda `dibuka`.
- **`WorkspaceMainView` dapat `"map"`** (`app-shell/types.ts`) dan menjadi **tampilan awal** (`App.tsx`). Membuat chat / mengklik chat → `"chat"`; nav **Peta** dan tombol **← Peta** di header chat → `"map"`. Keluar dari Pengaturan kembali ke peta kalau dibuka dari peta (`handleExitWorkspaceSettings`).
- **Panel kiri dihapus di desktop** (`WorkspaceShellLayout`): blok `[data-workspace-sidebar-panel]` tidak dirender, `DesktopTopOverlay` diganti **`packages/ui/src/fungu-shell/`** (modul managed baru, `FunguTitleBar.tsx`, h-11, `absolute` di atas shell + `pt-11`): logo Fungu, kembali/maju task, nav **Chat baru (primer) / Peta / Automations / Plugin**, tombol update, Pengaturan, avatar, window controls Windows/Linux. Header task & panel terminal disembunyikan di peta. Sidebar upstream hanya tersisa untuk **home remote-control mobile** (di sana peta tampil layar penuh).
- **`WorkspaceHeader`** dapat prop opsional `reserveTopOverlaySpace`, `showInlineWindowControls`, `leadingSlot` — tanpa prop itu perilaku upstream tidak berubah. `project-sidebar/index.tsx` kini hanya merender `<WorkspaceMap>` (state `mapMode` dan lapisan ⤢ dibuang).
- **i18n:** `map.fullscreen/restore/hide/show/railHint` dibuang; ditambah `map.nav.*`, `map.filter.all`, `map.root`, `map.rootSummary`, `map.openTag`. Dua berkas locale (`en-US`, `zh-CN`) diisi string Indonesia yang sama (K-69).
- **Batas modul architecture:** `architecture:check` menolak berkas baru di luar modul managed; peta ditaruh di `project-sidebar/workspace-map/`, titlebar jadi modul `fungu-shell` via `architecture:adopt` (entri di `architecture-policy.yaml`). `WorkspaceNodes.tsx` dipecah supaya tiap berkas < 800 baris.
- **Kamera & lipatan tersimpan:** lipatan di `localStorage fungu:project-map:expanded` (sudah ada), kamera baru di `fungu:project-map:view` (debounce 300 ms). Peta **tidak** auto-scroll ke chat aktif saat pertama dibuka (dulu langsung melompat); setelah itu reveal tetap jalan.
- **Verifikasi:** `tsc -b packages/ui --force` exit 0; `oxlint` 0 error (1 warning lama: `handleCreateProjectDraft` di `WorkspaceShellLayout`, bukan dari perubahan ini); `oxfmt --check` bersih; tes model **31 lulus**. **Uji jendela nyata** (`ZCODE_DATA_BASE_DIR` sementara + `tasks-index.sqlite` disalin dari profil asli, profil sementara dihapus setelah selesai): peta tampil **10 proyek · 133 chat**, akar "Semua proyek" + kartu proyek + kolom chat horizontal, tema gelap & terang, klik chat → chat terbuka tanpa panel kiri dengan tombol **← Peta**, klik ← Peta / nav Peta kembali ke peta **dengan kamera & lipatan yang sama**, zoom + `⛶ Pas di layar` bekerja, gear → Pengaturan → "Back to workspace" kembali ke peta. react-scan dev dimatikan lewat `window.reactScan({enabled:false})` supaya tangkapan bersih.
**Keputusan baru:** – (K-72 sudah ada; bagian "Pelaksanaan (T-179)" ditambahkan di sana).
**Belum selesai / lanjut dari:**
- **T-181 (baru, todo):** dialog `ProjectCreation`/`ProjectEditor`/`RemoteProjectPicker` tidak punya jalan buka sejak panel kiri hilang — butuh tombol "proyek baru / ubah proyek" di peta atau titlebar. Sebelum T-179 pun pembukanya sudah hilang (T-172), jadi bukan regresi baru.
- Group bertingkat tetap T-174; port kanvas penuh T-173; prosedur sinkron upstream T-175.
- **Ctrl+B (toggle sidebar)** kini tidak mengubah apa pun di desktop. Kalau mengganggu, petakan ulang ke toggle peta di task baru.
- `DesktopTopOverlay` tidak lagi dipakai di desktop (masih dipakai shell remote mobile).
**Catatan untuk sesi berikutnya:**
- `react-scan` menyuntik skrip di dev (`packages/desktop/vite.config.ts`) dan **overlay kotak ungu** itu bukan kode Fungu; matikan lewat `window.reactScan({enabled:false})` di CDP kalau mengganggu tangkapan layar.
- Port CDP dev = `9229`; periksa DOM lewat `curl http://127.0.0.1:9229/json` + WebSocket global Node (tanpa dependensi).
- Peta memakai `useProjectDirectory()`; provider-nya ada di `WorkspaceShellLayout` (desktop) dan `Root` (mobile). Jangan pindahkan `WorkspaceMap` ke luar dua provider itu.

## 2026-11-12 · S-2026-11-12-zcode-peta-utama (T-179 sedang dikerjakan)

**Task:** T-179 (doing). Diminta user setelah mencoba peta di panel kiri: peta terasa sempit/"hancur", dan warna/rasa tidak nyambung dengan ZCode.
**Yang dikerjakan:**
- Diagnosis: peta 2D dipasang di slot daftar 264 px; `layoutMap` menyusun satu lajur vertikal dengan node 208–224 px; tombol fit mengecilkan teks sampai tak terbaca. Mode ⤢ (overlay) dan rel 60 px hanya kompromi. Palet mockup lama ditulis mati di `PetaProyek.tsx`, melanggar aturan token upstream (AGENTS.md).
- User memilih arah **peta jadi tampilan utama**; sidebar kembali daftar proyek/chat upstream. Dicatat sebagai **K-72** (menggantikan komposisi A di K-70).
- Mockup baru `design/acuan/Fungu Peta Utama.html`: peta di area utama, tree horizontal akar → proyek → chat, token warna ZCode, amber Fungu hanya untuk chat aktif, mode ⤢/rel dihapus. Dua keadaan `?view=map` / `?view=chat`; tema ikut OS (`?theme=light|dark` hanya pratinjau). `design/README.md` diperbarui.
- Diverifikasi dengan headless Chrome 1440×960 di terang, gelap, peta, dan chat. **Tidak ada kode aplikasi yang disentuh.**
**Keputusan baru:** **K-72** — peta = tampilan utama, bukan isi sidebar.
**Belum selesai / lanjut dari:** Implementasi T-179 belum mulai. Titik perubahan: `app-shell/types.ts` (+`"map"`), `WorkspaceShellLayout.tsx` (cabang `chatContent`, header task & terminal), `App.tsx` + `ProjectSidebarNavigation.tsx` (entri nav Peta), `project-sidebar/index.tsx` (kembalikan daftar upstream), `peta/model.ts` (layout horizontal + tes), `PetaProyek.tsx` (buang mode full/rail, token pass), hapus `peta-rail.css`, perbarui daftar patch `docs/FORK.md`.
**Catatan untuk sesi berikutnya:**
- Mockup belum disetujui eksplisit; tunjukkan dulu ke user sebelum menulis kode. Buka dengan `?view=map` dan `?view=chat`; tema otomatis ikut OS.
- Rekomendasi default: tanpa chat aktif tampilkan peta; kalau ada chat terakhir buka chat, dengan nav **Peta proyek** / tombol **← Peta** untuk kembali.
- Varian mobile cukup memakai chat; peta khusus desktop.
- Baris T-179 di `TASKS.md` sudah ikut ter-commit di `c4c08963` (commit sesi lain). Jangan menulis ulang commit itu.

## 2026-11-12 · S-2026-11-12-zcode-skin (T-180 dicatat, belum dikerjakan)

**Task:** T-180 (todo). Diminta user: "redesign ZCode supaya full UI milik Fungu, tapi fiturnya sudah tersedia dari ZCode jadi lebih mudah pasangnya". User lanjut mengerjakan di laptop lain.
**Yang dikerjakan:** analisis kelayakan, tanpa perubahan kode. Temuan:
- `@zcode/ui` memang lapisan yang bisa diganti: dipakai desktop **dan** web, `services` + `platform` disuntik lewat props (`App.tsx:96`, `desktop/src/renderer/src/main.tsx:345`), logika di `packages/services` (±258 ribu baris) + `zcode-cli`. Tidak ada router; navigasi = `tabStore` + `workspaceMainView`.
- Ukuran UI: 1.993 berkas / ±826 ribu baris. Settings 130 berkas (±57 ribu), `v4/` ±60 ribu, `ToolCallBlocks` ±16 ribu. Menulis ulang renderer = mengulang semua permukaan fitur dan mematikan sinkron UI upstream.
- Tema terpusat dan siap di-override: `DESIGN.md` token, `styles.css:145` (`@theme` + `.dark` + `.theme-zai-light/dark`), diterapkan `useTheme.ts:67`. Pemakaian token semantik ±4.000, warna palet mentah cuma 180.
- Rekomendasi 3 lapis: (1) skin token global — ±1–2 sesi, patch 1–2 berkas; (2) ambil alih shell per permukaan — beberapa sesi per permukaan, patch puluhan berkas; (3) tulis ulang renderer — ditolak.
**Keputusan baru:** – (belum jadi K; menunggu mockup Lapis 1 disetujui user).
**Belum selesai / lanjut dari:** T-180 belum mulai. Langkah pertama: mockup tema Fungu terang + gelap di `design/acuan/`, daftar token yang diganti, tunjukkan ke user, baru sentuh `styles.css`.
**Catatan untuk sesi berikutnya:**
- Baca `DESIGN.md` sebelum mengubah token; `text-ui-*` wajib, jangan pakai `text-sm`/`text-xs` atau font-size arbitrer.
- `System/Light/Dark` dipetakan ke Zai Light/Dark, jadi skin Fungu paling murah = meng-override nilai `.theme-zai-light`/`.theme-zai-dark` (plus fallback `:root`/`.dark`), bukan tema baru dengan nama sendiri.
- Yang tidak ikut token: teks UI (locale 8.500 baris, baru `map.*` yang Indonesia — K-69) dan Plugin UI/Gen UI di sandbox (tema dari host context, tidak otomatis mewarisi palet Fungu).
- Tiap permukaan di Lapis 2 tetap wajib mockup `design/acuan/` dulu (aturan UI AGENTS.md); catat tiap berkas di daftar patch `docs/FORK.md`.

## 2026-11-11 · S-2026-11-11-zcode-ikon (T-178 selesai)

**Task:** T-178 (done). Diminta user saat mau mencoba Fungu: "rubah dulu iconnya supaya aku bisa bedakan mana fungu mana zcode".
**Yang dikerjakan:**
- Ikon fork diganti dari huruf **Z** (ZCode) menjadi **jamur amber + node tree** milik Fungu. Sumbernya SVG yang sudah ada: `design/ikon/fungu-ikon.svg` (1024×1024, 3 warna).
- Render: headless Chrome (`--headless=new --default-background-color=00000000`) → PNG 1024 transparan; sisanya Pillow (Lanczos) ke 16/24/32/48/64/128/256/512/1024 di `packages/desktop/build/icons/`, plus `icon.png`, `icon_windows.png`, `icon_installer.png`, dan ICO multi-ukuran `icon.ico` + `icon_installer.ico`.
- Jendela dev Windows membaca `packages/desktop/build/icon_windows.png` (`src/main/index.ts:333`), jadi ikon taskbar berubah tanpa mengubah kode.
- Logo **di dalam aplikasi** juga diganti, karena titlebar kiri atas memakai `logo-zai.svg` (huruf Z). Aset baru `packages/ui/src/assets/fungu-logo.svg` (18×18, jamur di kotak gelap); `App.tsx` → `appLogoUrl`, `ZCodeAppLogo.tsx` (logo mobile) memakainya; isi `ZCodeStartupLogo` (`root/RootStartupLoading.tsx`, badge startup/onboarding) diganti path jamur. `logo-zai.svg` dibiarkan karena masih dipakai ikon provider Z.ai (`lib/oauthProviderIcon.tsx`).
- `icon.icns`/`icon_installer.icns` (macOS) **dibiarkan** — Pillow tidak menulis ICNS. Semua berkas dicatat di daftar patch FORK.md.
- **Verifikasi:** tangkapan jendela dev (`PrintWindow`, pid 6156) sebelum/sesudah HMR — pojok kiri atas berubah dari Z putih ke jamur amber. Jendela dev tetap jalan untuk uji user.
**Keputusan baru:** – (branding mengikuti K-68/K-69; bukan keputusan produk baru).
**Belum selesai / lanjut dari:** ikon macOS belum diganti; `app/build/icon.ico` legacy tidak disentuh.
**Catatan untuk sesi berikutnya:** `pnpm dev:desktop` dijalankan setelah perubahan ini untuk uji user. Kalau Windows masih menampilkan ikon lama di taskbar, itu cache ikon Explorer — tutup jendela lalu jalankan lagi, bukan masalah build.

## 2026-11-11 · S-2026-11-11-zcode-rel (T-177 selesai)

**Task:** T-177 (done). Ditemukan saat uji nyata T-172 di laptop-1.
**Yang dikerjakan:**
- **Temuan:** mode rel (▤) hanya mengosongkan isi panel; sidebar tetap 264 px, padahal mockup `Fungu Peta Proyek v2.html` memakai 60 px. Lebar panel diatur `WorkspaceShellLayout` (`--workspace-sidebar-panel-width`), bukan oleh isi sidebar.
- **Perbaikan tanpa menyentuh berkas upstream:** `peta/peta-rail.css` baru berisi `[data-workspace-shell]:has([data-map-rail]) [data-workspace-sidebar-panel] { width: 60px }` + mematikan drag handle selama rel. `PetaProyek.tsx` diberi `data-map-rail`/`data-testid="project-map-rail"`, seluruh rel bisa diklik untuk membuka peta, dan label tegak `map.railHint` ("Buka peta") di bawah.
- `project-sidebar/index.tsx`: saat `mapMode === "rail"`, `ProjectSidebarNavigation` dan `WorkspaceSidebarFooter` tidak dirender — label "New task/Automations/Plugin Marketplace" dan footer terpotong di lebar 60 px.
- `i18n/locales/{en-US,zh-CN}.ts`: +1 entri `map.railHint` (23 `map.*` total).
- **Verifikasi:** `tsc -b packages/ui` exit 0; `oxlint` 0 warning; `oxfmt --check` bersih; 30 tes model lulus. Uji jendela nyata: panel **60 px** saat rel (sebelumnya 264), nav/footer hilang, klik rel membuka peta lagi → **264 px**, ⤢/Esc tetap jalan. Jendela dev ditutup lagi.
- **Bootstrap di laptop-1:** kali ini dijalankan di root `Fungu/` (bukan worktree) — `pnpm bootstrap` exit 0 dengan shim `tar.exe`, cache `D:\.pnpm-store` terpakai. `pnpm dev:desktop` berikutnya tidak perlu install ulang.
**Keputusan baru:** – (mengikuti K-70/K-71).
**Belum selesai / lanjut dari:** T-173 (port logika kanvas), T-174 (grup bertingkat), T-175 (prosedur sinkron upstream untuk `main` gabungan). Rel belum punya animasi 420 ms seperti mockup — sekarang mengikuti transisi width bawaan shell (200 ms).
**Catatan untuk sesi berikutnya:** `:has()` dipakai karena panel sidebar milik `WorkspaceShellLayout`; kalau upstream mengganti struktur `[data-workspace-shell]`/`[data-workspace-sidebar-panel]`, aturan di `peta-rail.css` harus ikut disesuaikan. Label `react-scan` yang muncul di mode dev bukan bagian peta.



**Task:** – (pemeriksaan serah-terima; T-172 dan T-176 `done`).
**Yang dikerjakan:**
- **Cek commit/push:** `origin/main` = `f9fa5450`, `origin/zcode-fork` = `b81de9d1`; worktree fork dan repo main bersih. Isi kode peta di `main` **identik** dengan `zcode-fork` (`git diff main zcode-fork -- packages/ui/src/project-sidebar packages/ui/src/i18n` kosong).
- **Temuan dari merge agent lain:** `97f0346b` merge `zcode-fork` → `main`; `f9fa5450` menandai T-176 `done`. Tapi (a) tidak ada entri PROGRESS untuk T-176, dan (b) `AGENTS.md`, `README.md`, `CLAUDE.md`, `docs/FORK.md`, banner `docs/TASKS.md` **masih menyatakan "main hanya dokumen, kode di worktree zcode-fork"** — bertentangan dengan keadaan repo.
- **Disapu:** AGENTS.md (arah, peta folder, tempat menulis kode, alur sesi, arah commit, aturan sinkron), README.md, CLAUDE.md, docs/FORK.md (tabel tiga hal, alur perubahan, kenyataan per mesin, cara menyelaraskan, sumber, aturan sinkron), banner TASKS, dan deskripsi **T-175** (kini: tentukan prosedur sinkron untuk `main` gabungan).
- **Aturan yang ditegaskan:** kerja kode sekarang di `main` (`apps/`, `packages/`); `zcode-fork` hanya riwayat sampai `b81de9d1`; prosedur sinkron `upstream/main` untuk `main` **belum ditetapkan** → jangan rebase/merge dulu sampai T-175.

**Keputusan baru:** **K-71** — bentuk final repo: `main` = kode fork + dokumen; `zcode-fork` hanya riwayat; aturan "main hanya dokumen" adalah aturan transisi yang tidak berlaku lagi. Aturan sinkron upstream tetap menunggu T-175.
**Belum selesai / lanjut dari:** T-175 (prosedur sinkron), T-173/T-174 (kanvas lanjutan), penghapusan `app/` legacy (task terpisah yang disebut di baris T-176).
**Catatan untuk sesi berikutnya:** di mesin lain cukup `git pull --ff-only origin main`; tidak perlu worktree fork. Kalau worktree `zcode-fork` lama masih ada dan punya commit lokal, bandingkan dengan `origin/main` sebelum apa pun — jangan force-push.

## 2026-11-11 · S-2026-11-11-zcode-peta (T-172 selesai)

**Task:** T-172 (done).
**Yang dikerjakan:**
- **Peta Proyek dipasang di fork.** `packages/ui/src/project-sidebar/peta/` baru: `model.ts` (status task, pohon proyek→task, tata letak turun ke bawah, garis siku, filter, fit), `PetaProyek.tsx` (judul + meta, saringan "Butuh kamu"/"Sembunyikan beres", kanvas geser + Ctrl+gulir zoom, tombol +/⛶/−, node proyek dengan bilah status + lencana, node task dengan pill status, rel ▤, lapisan layar penuh ⤢, Esc), `model.test.ts` (29 tes).
- `project-sidebar/index.tsx`: region daftar Projects/Tasks diganti `<PetaProyek>`; state `mapMode` + lapisan layar penuh. Jalur home-only (saklar relai `webRemoteControlWorkspaceSwitcher`) **tetap** memakai daftar relai. Impor/state daftar yang tinggal tak terpakai dilepas.
- `i18n/locales/{en-US,zh-CN}.ts`: 22 entri `map.*` berisi teks **Indonesia** (K-69) — dua berkas locale itu satu-satunya yang ada.
- `scripts/engineering-test-files.json`: mendaftarkan `peta/model.test.ts`; sebelumnya paket `@zcode/ui` **nol tes** di daftar ini, jadi tes UI tidak pernah jalan lewat `pnpm test:engineering`.
- **Verifikasi:** `tsc -b packages/ui --force` exit 0; `oxlint` 0 warning/0 error; `oxfmt --check` bersih; `vitest run --project engineering .../peta/model.test.ts` **30 lulus**. Jendela dev dibuka sungguhan (`ZCODE_DATA_BASE_DIR` + shim tarfix) dengan profil akun disalin sementara, lalu diuji: peta tampil dengan data asli **9 proyek · 152 chat**; klik kartu proyek membuka 15 chat-nya; klik chat membuka chat itu (transkrip termuat, peta tetap di kiri); ⤢ menutupi seluruh jendela dan **Esc** kembali; ▤ menyusutkan peta jadi rel bertombol. Jendela ditutup, profil sementara dihapus.
- **Commit fork:** `ab1b1ebe` di branch `zcode-fork`, **sudah di-push** ke `origin/zcode-fork` (branch ini sebelumnya belum ada di remote).
- **Jebakan baru (dicatat di FORK.md):** (1) push dari klon shallow ditolak GitHub (`did not receive expected object`); obatnya `git fetch --unshallow --no-tags upstream main` — 17 detik, riwayat upstream cuma 8 commit. (2) Pre-push hook fork menolak push selama worktree kotor karena derau CRLF 14 `.d.ts`; berkas itu dikembalikan dengan `git checkout --` sebelum push. (3) `tsc -p packages/ui/tsconfig.json --noEmit` selalu TS6305; pakai `tsc -b packages/ui`.

**Keputusan baru:** – (K-70 sudah ada; detail teknis pasang dicatat di FORK.md#titik-sisip-peta-proyek-k-70-t-172)
**Belum selesai / lanjut dari:**
- **Layar penuh menutupi seluruh jendela** (chat ikut tertutup) karena lapisan `absolute inset-0` diposisikan terhadap shell, bukan panel sidebar — sudah diuji. Kekurangannya: tata letak peta tetap vertikal, sedangkan mockup menggambar layar penuh dengan pohon ke kanan.
- **Jalan yang hilang** bersama daftar lama: tombol `+` per proyek, pilihan tampilan Projects/Grouped/Timeline/Unread, lipat/sematkan/urutkan proyek, menu-kanan proyek, pengelolaan arsip. Chat baru tinggal dari tombol `+` di header.
- **Grup bertingkat** belum ada (upstream tidak punya grup proyek); kosakata `MapNode.parent`/`depth` sudah disiapkan untuk T-173/T-174.
- Task lanjutan berikutnya: T-173 (port logika kanvas), T-174 (grup bertingkat), T-175 (skrip sinkron), T-176 (pindah `main`).

**Catatan untuk sesi berikutnya:**
- **Port CDP 9229 sering dipakai proses lain** (`workerd` dari proyek Sair/Cloudflare). Kalau begitu CDP mati dan jendela harus diperiksa lewat tangkapan layar.
- **Klik sintetis butuh jendela benar-benar foreground.** `SetForegroundWindow`/`AppActivate` gagal karena foreground lock; yang berhasil: `ShowWindow(SW_MINIMIZE)` lalu `ShowWindow(SW_RESTORE)`. Untuk klik: `SetCursorPos` + `mouse_event` (koordinat window 1:1 dengan hasil `PrintWindow` di mesin ini).
- **Profil dev** (`ZCODE_DATA_BASE_DIR=…/Temp/zcode-dev-home`) tidak punya akun → onboarding. Untuk melewati: salin `config.json`, `credentials.json`, `setting.json`, `provider_config.json`, `onboarding-record.json`, `tasks-index.sqlite*` dari `~/.zcode/v2` ke `<profil>/.zcode/v2/`, lalu **hapus seluruh profil** setelah selesai.
- **Overlay kotak ungu berlabel nama komponen** yang muncul di jendela dev itu React DevTools (highlight rerender), bukan kode Fungu.

---

## 2026-11-11 · S-2026-11-11-zcode-peta (penutup)

**Task:** T-172 (doing — berhenti di tengah, lanjut di sesi baru).
**Yang dikerjakan:**
- **`docs/FORK.md` ditulis ulang** supaya konsep fork tidak lagi bikin bingung: Fungu = ZCode yang diganti sebagian; tiga hal yang mudah tertukar (repo `main` = dokumen saja · kode fork = branch `zcode-fork` + worktree · `legacy-fungu` = read-only); alur satu perubahan Fungu; **kenyataan per mesin** + tabel kondisi laptop-1 & laptop-2 + cara menyelaraskan; tabel "Daftar berkas patch Fungu" sudah diisi.
- Mesin ini: branch `zcode-fork` dibuat dari tag `v3.17.2` (`a9fe401e`), worktree `C:/Users/zihad/Documents/Claude/zcode-fork-site` (masuk `.git/info/exclude`). `pnpm bootstrap` **lulus, exit 0**.
- Dicatat di FORK.md: `WorkspaceSidebar.tsx` cuma pembungkus 3 baris → ganti isi `ProjectSidebar` cukup, tanpa menyentuh pengimpor.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** `packages/ui/src/project-sidebar/peta/model.ts` sudah ditulis tetapi **belum di-commit dan belum dites**; komponen `PetaProyek.tsx` belum ada. Prompt serah-terima untuk sesi baru sudah diserahkan user.
**Catatan untuk sesi berikutnya:** laptop-1 punya `zcode-fork` yang belum di-push — selaraskan lewat `origin/zcode-fork` sebelum dua mesin menulis kode peta bersamaan. Jangan `du -sh node_modules` (lambat). Derau CRLF di 14 `.d.ts` `node-repl-host/dist-types` bukan perubahan Fungu.

## 2026-11-11 · S-2026-11-11-zcode-peta (lanjutan)

**Task:** T-172 (doing).
**Yang dikerjakan:** mockup ditulis ulang jadi **`design/acuan/Fungu Peta Proyek v2.html`** memakai skill `claude-design`. Papan 5–6 opsi lama terlalu padat (diarsipkan bersama eksperimen pertama di `design/arsip/`).
- Aturan dari user: daftar Projects/Tasks di panel kiri **dihapus** dan diganti kanvas node; klik chat membuka chat + panel kanan; peta bisa layar penuh.
- Isi v2: satu file, 3 komposisi (`?o=a|b|c`, tombol 1–3): **A** peta selalu di kiri · **B** peta layar penuh, menutup saat chat dibuka · **C** peta mengecil jadi rel. Grup = proyek (▫ + jumlah chat + bar status), daun = chat (· + pill status). Warna status satu keluarga; tema ikut sistem (K-45); transisi 420 ms (K-09).
- Diverifikasi headless Chrome untuk opsi a/b/c: nol galat konsol, tiga tangkapan layar diperiksa.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** menunggu user memilih komposisi (A/B/C). Setelah dipilih: tulis K-70, lalu kode `map` di worktree fork — yang **masih belum ada** (`D:/Dev/Claude/Projects/zcode-fork` tidak ada, `zcode-fork` tidak ada di `origin`).
**Catatan untuk sesi berikutnya:** cara termurah memasang peta = mengganti isi komponen `ProjectSidebar` (`packages/ui/src/project-sidebar/index.tsx`), bukan menambah view baru — daftar importer tidak perlu disentuh. Ambil data dari `useProjectTree` + `activity` yang sudah ada; jangan bikin tabel baru.

## 2026-11-11 · S-2026-11-11-zcode-peta

**Task:** T-172 (doing, tahap 1 selesai: mockup).
**Yang dikerjakan:** klaim T-172 + **mockup `design/acuan/Fungu Peta Proyek.html`**, menunggu pilihan user.
- **Isi mockup:** satu kanvas berisi semua workspace (grup = workspace ZCode: 📁 path · ⎇ branch) dengan task sebagai daun (💬 + pill status dari `liveStatus`). Agregat per grup dihitung dari task (`activity.phase`/`pendingInteractions`): lencana `2 1 2` (butuh kamu · kendala · jalan) + bar status. Klik grup = panel workspace (tab Butuh kamu / Semua, tombol Buka workspace, Chat baru); klik task = buka task. Lipat grup = pratinjau mini. Saringan 🙋 Butuh kamu / ⭐ Fokus / sembunyikan yang beres. Sidebar upstream disembunyikan otomatis saat Peta aktif. Animasi 420 ms + easing; tarik & zoom ikut mouse (K-09). Tema ikut sistem (K-45).
- **Papan 3 varian bar atas** di dalam satu file (pemilih di tengah bawah): **A tab** (paling murah, satu tombol di `tabStore`), **B chip workspace** dengan titik status, **C bar tipis + `Ctrl+Shift+M`** (bar atas tetap milik workspace aktif). Rekomendasi saya: **A** — perubahan paling kecil ke upstream, dan status tetap terlihat di Peta itu sendiri.
- Diuji di Chrome lewat `python -m http.server` (bukan file://): klik grup → panel, lipat/buka pratinjau, saringan butuh kamu, varian A/B/C, tema gelap & terang (`?theme=light`), nol galat konsol. Server test sudah dimatikan.
- Nama di kode mockup sudah Bahasa Inggris (`group`, `task`, `layout`, `visibleTasks`), teks UI Indonesia (K-69).

- **Koreksi arah dari user (2026-11-11):** Peta **menggantikan sidebar kiri**, bukan panel tengah. Konsepnya: fork ZCode, ubah hanya bagian yang perlu supaya pindah-pindah konteks tidak lagi jadi pain point. Mockup ditulis ulang: kerangka = UI ZCode asli (bar atas tetap, panel tengah tetap chat), sidebar diganti kanvas pohon turun ke bawah ala sidebar. Papan varian bar atas (A/B/C) **dibatalkan** — tidak relevan lagi.
- **Catatan teknis:** keputusan lama di FORK.md memilih view baru karena "mengganti sidebar merembet ke 93 berkas pengimpor". Itu catatan T-171 yang bisa dilewati: cara paling murah = mengganti isi `ProjectSidebar` (`packages/ui/src/project-sidebar/index.tsx`) untuk menampilkan kanvas, sambil tetap memakai `useProjectTree` + `openWorkspace` yang sama. Daftar importer jadi tidak perlu disentuh.

**Keputusan baru:** – (arah sidebar dari user belum ditulis sebagai K-nomor; perlu K-70 kalau disetujui).
**Belum selesai / lanjut dari:** **menunggu user memilih varian bar atas + menyetujui mockup.** Setelah itu kode view `"map"` ditulis di worktree fork — **yang sekarang belum ada**: `D:/Dev/Claude/Projects/zcode-fork` tidak ada (drive D: tidak terpasang) dan branch `zcode-fork` tidak ada di `origin`.
**Catatan untuk sesi berikutnya:** mockup ini sengaja **tidak** memakai tabel `node`/`sesi` Fungu lama — data berasal dari daftar workspace + daftar task upstream. Port modul kanvas (`tree`, `layout`, `gesture`, …) baru di T-173; mockup ini hanya acuan tampilan. Kalau file dibuka langsung dari disk, Remora menolak klik; sajikan lewat `python -m http.server` di folder `design/acuan`.

## 2026-11-11 · S-2026-11-11-zcode-bahasa

**Task:** – (aturan, bukan task papan)
**Yang dikerjakan:** mencatat aturan bahasa baru, **K-69: label UI Bahasa Indonesia, kode Bahasa Inggris**.
- `AGENTS.md` bagian **Bahasa**: teks yang dilihat user (label, tombol, menu, galat, placeholder) = Indonesia santai; nama variabel/fungsi/tipe/berkas/tes dan komentar = Inggris; dokumen & pesan commit = Indonesia. Teks upstream yang tidak diubah dan legacy `app/` dibiarkan.
- `docs/KEPUTUSAN.md` K-69 (alasan + batas). `docs/FORK.md` aturan sinkron butir 6: layar Fungu wajib pakai entry locale Fungu, jangan string di komponen.

**Keputusan baru:** K-69.
**Belum selesai / lanjut dari:** tidak ada task. Lanjutan kerja tetap **T-172** (view "Peta Proyek"), tapi **worktree fork `D:/Dev/Claude/Projects/zcode-fork` tidak ada di mesin ini** (drive D: tidak terpasang, branch `zcode-fork` juga tidak ada di remote) — harus dibuat ulang + `pnpm bootstrap` sebelum kode fork bisa ditulis.
**Catatan untuk sesi berikutnya:** di fork, teks Indonesia masuk lewat berkas locale (2 berkas i18n per fitur, lihat FORK.md titik sisip #4), bukan hardcode. Nama identitas di kode tetap Inggris: `peta`, `kanvas`, `node`, `grup` → `map`, `canvas`, `node`, `group`.

## 2026-11-10 · S-2026-11-10-zcode-fork

**Task:** T-170 (doing). Keputusan arah baru: **K-68**.
**Yang dikerjakan:** arah pengembangan dipindah dari "tulis Fungu dari nol" ke **fork `zai-org/ZCode`**.

- **Temuan pemicu:** ZCode open source — Apache-2.0, monorepo TypeScript (`apps/zcode-cli`, `packages/{desktop,ui,client,server,services,rpc,provider,provider-node,web,shared,zcode-server-cli}`), rilis `v3.17.2` (`a9fe401e`). Instalasi ZCode di mesin ini adalah build dari repo itu (`resources/glm/packages` cocok dengan `packages/*`). Sisa 26 task di papan semuanya task paritas ZCode — semuanya jadi mubazir kalau harness dipakai dari upstream.
- **Repo:** remote `upstream` = `zai-org/ZCode`; riwayat Fungu disimpan di branch `legacy-fungu` (sudah di-push); kerja fork di branch `zcode-fork` lewat worktree **di luar repo**: `D:/Dev/Claude/Projects/zcode-fork`. `main` **belum** dipindah — menunggu T-170/T-171 lulus.
- **Dokumen:** `KEPUTUSAN.md` K-68 (arah, alasan menolak thin-client, bentuk repo, aturan sinkron, atribusi Apache-2.0). `TASKS.md`: banner arah baru, milestone **MF · Fork ZCode** (T-170–T-176), dan 26 task paritas ditandai `batal` (T-112, T-141–T-160, T-164–T-169).
- **T-171 selesai → `docs/FORK.md`.** Temuan yang mengubah rencana: satu jendela ZCode **boleh** memegang banyak workspace (`packages/ui/src/store/tabStore.ts:113` `tabs: WindowTabState[]`; `desktop/src/main/index.ts:676` `windowWorkspaceMap: Map<number, Set<string>>`). Invarian sebenarnya: satu jendela = satu Window Host proses, satu `workspaceKey` = satu proses `zcode-cli` per Host. Tidak ada router; navigasi = `tabStore` + `workspaceMainView` (`app-shell/types.ts:211`). Status per task sudah tersedia gratis (`liveStatus` `controller.ts:105`, `activity.phase`/`pendingInteractions` lewat `windowControllerTaskListRegistry` → `useProjectTree`); agregat status per workspace belum ada dan harus dihitung Fungu sendiri. Jalur termurah: view baru `"peta"` (3–6 berkas) — **bukan** mengganti sidebar (merembet ke 93 berkas pengimpor, 33 berkas `workspaceTabs`).
- **T-170 selesai.** `pnpm bootstrap` exit 0 (2.688 paket) dan `pnpm dev:desktop` membuka jendela **ZCode** — dibuktikan lewat `MainWindowTitle` proses electron (pid cocok dengan log `[main] 创建主窗口`), nol galat di log; instance dev ditutup lagi supaya tidak bentrok dengan ZCode terpasang. Dua penghalang yang harus dilewati, keduanya lingkungan (bukan kode): GNU tar Git Bash membaca `D:/…` sebagai host remote → pakai shim `bsdtar`; dan `ECONNRESET` saat mengunduh `npm-12.2.0.tgz` → diunduh manual ke `node_modules/.cache/zcode-bundled-npm/` (sha512 diverifikasi skrip). Resepnya ada di `docs/FORK.md#perintah-harian`.
- **Sedang jalan:** tidak ada proses latar yang tertinggal; semua build/bootstrap sudah selesai.

- **Semua dokumen disapu supaya sesuai arah baru:** `README.md` (arah + tabel isi repo), `AGENTS.md` (bagian "Arah sekarang", peta folder dengan worktree fork, FORK.md masuk daftar wajib baca, aturan kode/dok/git per branch, aturan skema milik upstream, debug chat ditandai legacy), `docs/VISI.md` (bagian "Cara membangunnya" + provider ikut upstream), `docs/ARSITEKTUR.md` (dipecah: arsitektur fork di atas, arsip Fungu lama di bawah), `docs/GAP-FITUR.md` (banner ARSIP), `app/README.md` + `scripts/README.md` + `design/README.md` (tanda legacy/peran baru), `CLAUDE.md` (folder kerja kode di worktree fork).

**Keputusan baru:** K-68.
**Belum selesai / lanjut dari:** **T-172 belum dimulai** — dan karena itu perubahan UI, urutannya mockup di `design/acuan/` dulu lalu tunjukkan ke user (aturan AGENTS.md), baru tulis view `"peta"`. T-175 (skrip sinkron) dan T-176 (pindah `main` ke fork) juga belum.
**Catatan untuk sesi berikutnya:** task berstatus `batal` jangan diambil. Perubahan kode Fungu ke depan masuk ke worktree fork, bukan `app/` di repo ini — dan **setiap** berkas yang disentuh wajib dicatat di tabel "Daftar berkas patch Fungu" di `docs/FORK.md`. Jangan `du -sh node_modules` di worktree fork (lambat, >2 menit). Bootstrap bisa dilanjutkan dengan `pnpm bootstrap` ulang; pnpm melanjutkan unduhan yang ada. Jangan percaya asumsi "ZCode satu workspace per jendela" — itu salah dan sudah dikoreksi di FORK.md.

## 2026-11-10 · S-2026-11-10-zcode-mcpcepat

**Task:** T-168 (done). Lanjutan jadi T-169.
**Yang dikerjakan:** jalur cepat memasang server MCP, desain dari `design/acuan/Fungu Server MCP.html` (dialog + tombol impor ditambahkan ke mockup yang sama).

- **Tempel JSON** — `app/src/renderer/pengaturan/mcp-tempel.ts` (murni, tanpa React): `uraiTempelJson` menerima `{ "mcpServers": {…} }`, objek tunggal `{ "nama": {…} }`, potongan README `"nama": {…}` tanpa kurung kurawal, dan blok JSON yang dikelilingi kalimat dokumentasi. `type: "sse"` → HTTP + catatan; entri tanpa `command`/`url` dilewati dengan catatan; nama ganda dalam satu tempelan jadi `-2`.
- **Tempel satu baris perintah** — `uraiTempelPerintah`: `npx -y @scope/paket`, `uvx paket`, `node path/berkas.js`, dan `claude mcp add <nama> [-e K=V]… [--transport http|sse] [--] <cmd|url> [args…]` (juga `--env=`, `-H/--header`, `-s/--scope`). Nama diusulkan dari nama paket (`@scope/server-github` → `github`, `mcp-server-git` → `git`, `figma-mcp.js` → `figma`), disanitasi ke `POLA_NAMA_MCP`.
- **Rahasia otomatis** — heuristik `kunciRahasiaMcp` pindah ke `shared/mcp.ts` (dipakai main juga): kunci yang namanya mengandung TOKEN/KEY/SECRET/PASS/CREDENTIAL/AUTH jadi 🔒; nilainya masuk Credential Manager lewat jalur `simpanMcp` yang sudah ada, database hanya menyimpan `ref`.
- **Impor dari CLI** — `main/mcp/dari-cli.ts` kini mengembalikan `isian` (perintah, argumen, url, env) di samping ringkasan, dengan **nilai rahasia selalu `null`**; `isianMentahServerCli` (main saja) membaca nilai asli untuk dipindah ke Credential Manager. `main/mcp/impor.ts` menyusun data simpan; kanal baru `mcp:impor` (`ipc/mcp.ts`, preload, `ApiFungu`). Impor = **salinan**: konfigurasi CLI tidak diubah, nama selalu dapat akhiran (`balong` → `balong-2`) karena nama yang sama dengan server CLI memang ditolak (K-66), cakupan global.
- **UI** — `DialogTempel.tsx` baru (satu dialog, isi dideteksi otomatis; baris hasil dengan centang, jenis, jumlah 🔒, catatan; mode impor tanpa kotak teks), dua tombol `⤓ Tempel JSON`/`⤓ Tempel perintah`, tombol `Impor` per baris + `Impor semua`, gaya di `pengaturan.css`.
- **Test:** `tests/pengaturan/mcp-tempel.test.ts` (20), `tests/mcp/impor.test.ts` (4), `tests/mcp/dari-cli.test.ts` +3 → **1145 lulus / 6 dilewati**; typecheck/lint/build bersih.
- **Uji Electron nyata** (build produksi, `--user-data-dir` sementara, CDP, server MCP palsu `mcp-palsu.mjs`): tempelan 2 server → tersimpan dengan `env.nilai = null` + `ada_nilai true`; tes koneksi `ok`, 2 tool, protokol 2025-06-18; env rahasia (`tok-999`) benar-benar sampai ke proses server (file penanda) sementara `grep` di `fungu.db`, `fungu.db-wal`, dan `rahasia.bin` tidak menemukan nilai itu; impor `balong` → `balong-2`; tempelan rusak memunculkan galat dan mematikan tombol; nol galat konsol.
**Keputusan baru:** K-67.
**Belum selesai / lanjut dari:** preset/katalog server populer → **T-169**. OAuth MCP tetap T-167, layar hook tetap T-166.
**Catatan untuk sesi berikutnya:** `McpDariCli.isian` kini wajib — kalau ada kode lain yang menyusun `McpDariCli` manual, tambahkan `isian` atau ambil dari `serverDariCli()`. Tombol Pengaturan di bar atas adalah dropdown: klik `aria-label="Pengaturan"` lalu item `Sumber AI` baru layar terbuka (jebakan yang sama saat menulis skrip CDP). Dialog tempel memakai overlay `.set-lapis` dan Esc fase capture; jangan menambah Esc handler global yang menutup panel di belakangnya.


**Task:** T-140 (done). Hook dipisah jadi T-166, OAuth MCP jadi T-167.
**Yang dikerjakan:** fitur server MCP untuk Fungu, mengikuti mockup `design/acuan/Fungu Server MCP.html`.

- **Data:** tabel `mcp_server` di `schema.sql` + migrasi v11 (`VERSI_SKEMA` 9 → 11, v10 sudah dipakai `aturan_izin`): `nama` (unik, jadi kunci `mcpServers` dan awalan `mcp__<nama>__`), `jenis` (`stdio`|`http`), `perintah`/`argumen`, `url`, `env` (JSON), `folder_kerja`, `aktif`, `uji` (JSON hasil tes). Repo baru `app/src/main/db/mcp-repo.ts`.
- **Penyusunan config:** `app/src/main/mcp/konfig.ts` (murni) — validasi nama, cakupan folder, redup env/header rahasia, `argumenConfigMcp`. `app/src/main/mcp/aktif.ts` menyambungkannya ke repo + simpanan kunci. `app/src/main/agent/claude/adapter.ts`: `OpsiAdapter.mcpConfig` → `--mcp-config <json>` (tanpa `--strict-mcp-config`). `pengelola-sesi.ts`: `pasangPenyusunMcp` (default tanpa MCP) dipakai `pengelola-tunggal.ts` supaya config disusun per folder kerja chat sebelum spawn.
- **Deteksi server dari CLI:** `app/src/main/mcp/dari-cli.ts` membaca `~/.claude.json` (global + `projects[...]`) dan `<folder>/.mcp.json`, read-only.
- **Tes koneksi:** `app/src/main/mcp/uji.ts` — `initialize` + `tools/list` sungguhan, stdio (spawn, JSON-RPC baris-per-baris) dan http (POST, jawaban JSON atau SSE, sesi `mcp-session-id` dipakai ulang), pagination `nextCursor`, proses mati/timeout jadi pesan jelas, hasil disimpan ke `mcp_server.uji`.
- **IPC & preload:** kanal `mcp:daftar`, `mcp:simpan`, `mcp:hapus`, `mcp:uji` (`app/src/main/ipc/mcp.ts`); nilai rahasia langsung dipindah ke Credential Manager (`refMcp` baru di `rahasia/simpanan.ts`), UI hanya melihat `ada_nilai`. `shared/mcp.ts` (baru) menyimpan aturan nama & kunci folder untuk main + renderer.
- **UI:** layar Pengaturan sekarang bertab **Sumber AI · Server MCP** (`PanelPengaturan.tsx`), tab baru `app/src/renderer/pengaturan/PanelMcp.tsx` + helper murni `mcp-aturan.ts` + gaya di `pengaturan.css` (+230 baris). Isinya: daftar punya Fungu (titik status, ringkasan `stdio · N tool · global`), grup “Dari CLI” read-only, isian nama/jenis/perintah+argumen/URL, env atau header (tombol 🔒), cakupan global atau satu folder (dialog folder bawaan), saklar nyala/mati, kotak hasil tes (jumlah tool + nama tool), Simpan/Tes/Hapus.
- **Dokumen:** ARSITEKTUR.md (baris `mcp_server` + bagian “Server MCP”), KEPUTUSAN K-66, GAP-FITUR D02 → `ada`, D03 → `sebagian` (+ ringkasan jumlah), TASKS.md (T-140 selesai, T-166/T-167 baru).
- Test: `tests/mcp/konfig.test.ts` (12), `tests/mcp/uji.test.ts` (10), `tests/mcp/dari-cli.test.ts` (4), `tests/db/mcp-repo.test.ts` (5), `tests/agent/mcp-sesi.test.ts` (3), `tests/pengaturan/mcp-aturan.test.ts` (14), `tests/agent/claude/adapter.test.ts` +1, `tests/db/migrasi.test.ts` disesuaikan ke v11. Setelah penggabungan dengan `main` (T-132–T-139): total **1109** lulus, 6 dilewati; typecheck/lint/build bersih.
  **Keputusan baru:** K-66.
  **Belum selesai / lanjut dari:** OAuth server MCP HTTP belum ada (T-167); layar hook belum ada (T-166). Belum dikerjakan juga: tombol "impor server dari CLI ke Fungu", cakupan per chat, dan header khusus per server di luar env.
  **Catatan untuk sesi berikutnya:** uji Electron nyata jalan (build produksi, `--user-data-dir` sementara, CDP) dengan server MCP palsu (`mcp-palsu.mjs` di folder temp): simpan server + env rahasia → `env` dikembalikan sebagai `{nilai: null, rahasia: true, ada_nilai: true}`, rahasia benar-benar sampai ke server (tool `rahasia_tok-123`), tes koneksi `ok` 2–3 tool/protokol 2025-06-18, nav jadi `stdio · 3 tool · global`, grup “Dari CLI” memuat 7 server asli user (`balong`, `chrome-devtools`, `maestro`, `remora`, `seraapp`, `seraapp-local`, `seraqa-local`). **Chat nyata juga sudah diuji:** chat baru + folder kerja sementara, kirim pesan “panggil tool mcp__palsu__halo” → `tool_use` `mcp__palsu__halo` benar-benar terpanggil tanpa perlu izin khusus. Jebakan CLI 2.1.321: (1) tool MCP **tidak** ada di baris `init` — CLI memuat lewat pencarian tool, jadi jangan simpulkan apa pun dari `init`; (2) server `--mcp-config` disambung asinkron dan di mode `-p` sekali-jalan giliran selesai sebelum server siap (di Fungu aman karena satu proses hidup per chat); (3) server tanpa `inputSchema` per tool ditolak CLI walau `initialize` sukses; (4) `claude mcp list` hanya menampilkan connector claude.ai, server user-scope tetap perlu dibaca dari `~/.claude.json`. `npm run format:check` hanya menyisakan derau `release/win-unpacked/` (T-163 sudah merapikan dua berkas main).

## 2026-11-10 · S-2026-11-10-zcode-subagent-t139

**Task:** T-139 (done)
**Yang dikerjakan:** subagent & tugas latar C18/C19/C20, desain dari mockup `design/acuan/Fungu Subagent.html`.
- Temuan CLI: tidak ada event subagent khusus — teks/thinking/tool subagent keluar sebagai `assistant`/`user` biasa dengan `parent_tool_use_id` terisi; induk = tool_use `Task`/`Agent`. Tidak ada event tugas latar (`task_*` tidak ada di stream 2.1.x).
- C18: `pesan.ts` merangkai event `parent_tool_id` jadi `sublangkah` kartu induk (bukan lagi balon "dari subagent" mandiri — label C17 tergantikan lipatan C18); `Gelembung.tsx` KartuTool: spinner "N langkah" saat jalan + blok sub-langkah teks/mikro/tool.
- C19/C20: `chat/subagent.ts` (murni: `langkahDariBlok`, `tambahLangkah`, `tugasDariItems`, `ringkasHasilTugas`, durasi, teks chip); PanelChat: chip 🤖 jalan/total + panel mengambang (nama, status, durasi, hasil ringkas). Task/Agent → subagent, Bash `run_in_background: true` → tugas latar.
- Hentikan per tugas tidak mungkin (CLI tak punya kanalnya) → tombol "■ Hentikan agent" global + catatan jujur di kaki panel.
- Test: 14 baru → **1060** lulus / 6 skipped; typecheck/lint hijau.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** C21 (workflow dinamis) tidak ada padanannya di CLI Claude — sengaja tidak dibuat, bukan tertunda. Panel tugas hanya mencerminkan event yang sudah dimuat (batas 50/halaman dari B09). Kalau CLI keluar versi dengan event `task_*`, `tugasDariItems` perlu diperbarui.

## 2026-11-10 · S-2026-11-10-zcode-todorencana-t138

**Task:** T-138 (done, sisa jadi T-165)
**Yang dikerjakan:** todo & rencana C12/C13/C15, desain dari mockup `design/acuan/Fungu Todo Rencana.html`.
- Temuan CLI: `TodoWrite` datang sebagai `tool_use` biasa (input `todos` {content,status,activeForm}, status pending/in_progress/completed); `ExitPlanMode` lewat alur izin `control_request can_use_tool` dengan `input.plan` — jadi C13 memakai `izin:jawab` yang sudah ada, `butuh_kamu` otomatis.
- C12: `chat/todo.ts` (murni: `todosDariMasukan`, `todosTerakhir`, `progresTodo`, `teksProgres`); PanelChat: chip "📋 2/5" kepala panel + panel mengambang di `.chat-aliran-wadah`; riwayat tetap kartu tool biasa.
- C13: `Gelembung.tsx` `KartuRencana` khusus ExitPlanMode (pratinjau terlipat + Setujui/Tolak); `izin-claude.ts`: ringkasan & `detail` kini berisi teks plan apa adanya.
- C15: dialog rencana lengkap (gulir + salin).
- Test: 12 baru → **1046** lulus / 6 skipped; typecheck/lint hijau.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** elicitation MCP (C16) & panel status chat (E32) ditunda → **T-165**; elicitation saat ini dijawab galat agar CLI tidak menggantung.
**Catatan untuk sesi berikutnya:** panel todo dibaca dari riwayat kartu tool — kalau nanti kartu tool berubah bentuk, `todosDariMasukan` ikut. Rencana bisa panjang & sensitif; tidak disalin ke commit.

## 2026-11-10 · S-2026-11-10-zcode-izin-t137

**Task:** T-137 (done, sisa jadi T-164)
**Yang dikerjakan:** izin lanjutan C03/C04/C05/C10, desain dari mockup `design/acuan/Fungu Izin Lanjutan.html`.
- C03: tabel `aturan_izin` (folder, alat, pola wildcard) — skema **v10** + migrasi + repo + dialog kelola (`DialogAturanIzin.tsx`, dibuka dari kartu izin); tombol "Selalu izinkan untuk proyek ini" menulis aturan (shell = 2 kata pertama + ` *`). `ARSITEKTUR.md` bagian model data diperbarui di commit yang sama.
- C10: "Selalu izinkan (chat ini)" — set in-memory per node di main, semua izin dijawab otomatis selama proses hidup; reset saat `batalkanIzin`.
- C04: `shared/izin-aturan.ts` — 12 pola berbahaya, multi-baris & `&&`/`;`/`|` dicek per potongan; kartu merah + "Tetap bolehkan"; **tidak pernah dijawab otomatis** walau cocok aturan.
- C05: jawaban otomatis tidak membuat kartu; event `izin_jawab` berisi `otomatis: 'aturan'|'sesi'` → catatan "Diizinkan otomatis — aturan proyek: …" di aliran.
- Alur: `pasangPemeriksaOtomatis` di `main/index.ts` → `izin/otomatis.ts`: pertanyaan agent → user dulu, berbahaya → user dulu, selalu-izinkan sesi, lalu aturan folder kerja.
- Test: 20 baru → **1039** lulus; typecheck/lint hijau.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** folder tambahan (C09) & sandbox (C11) ditunda → **T-164**.
**Catatan untuk sesi berikutnya:** aturan dijawab otomatis hanya jika folder kerja chat jelas (`folderEfektif`); pola wildcard sederhana (`npm test *`), bukan regex. Skema kini v10 — cek `docs/ARSITEKTUR.md` sebelum migrasi berikutnya.

## 2026-11-10 · S-2026-11-10-zcode-galat-t136

**Task:** T-136 (done)
**Yang dikerjakan:** galat & status agent B23–B25, desain opsi A dari mockup `design/acuan/Fungu Banner Galat.html`.
- B23: banner galat di ujung aliran — klasifikasi 6 kategori (`kredensial`, `kuota`, `jaringan`, `perintah`, `cli`, `lain`), pesan asli + detail lipat + Salin detail + Hentikan (bila proses hidup); balon galat mentah TERBARU disembunyikan (cocokkan id `e<id>`), galat lama tetap balon kecil.
- B24: banner amber "Proses agent terputus" saat event `error` berbentuk `{kode, sinyal, stderr}` (keluar tanpa `result`); ↻ Coba lagi = kirim ulang pesan user belum terjawab (`pesanBelumTerjawab`); tanpa pesan belum terjawab → ket "Kirim pesan lagi untuk melanjutkan" karena CLI `--resume` wajib pesan. Banner hilang saat `result` datang / pesan user baru.
- B25: baris "✂ Konteks diringkas · 97rb → 9rb" di titik `compact_boundary` (angka pre/post_tokens, fallback label saja) — item baru `'ringkas'` di `pesan.ts`.
- File: murni `chat/banner-galat.ts` + `chat/BannerGalat.tsx`; `konteks.ts` (`ringkasCompact`, `teksPenandaRingkas`, `tokenPendek`), `pesan.ts`, `Gelembung.tsx`, `PanelChat.tsx`, `chat.css`.
- Test: 19 baru → **1018** lulus / 6 skipped; typecheck/lint hijau.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** banner hanya menangkap galat lewat event `error`; galat `result` bertipe `error_*` tetap jalur status `kendala` T-031. Resume-tanpa-pesan sengaja tidak diwujudkan — kalau mau, perlu kanal kirim khusus. Belum diuji di jendela Electron nyata. Mockup opsi B (banner di atas komposer) & C (inline balon) masih di berkas papan.

## 2026-11-10 · S-2026-11-10-zcode-checkpoint-t135

**Task:** T-135 (done)
**Yang dikerjakan:** checkpoint berkas B21/B22, desain opsi A dari mockup `design/acuan/Fungu Checkpoint Berkas.html`.
- B21: kartu ringkasan per giliran dari item tool berkas yang `ok` (Edit/Write/MultiEdit), diffstat perkiraan dari old/new string, status M/A.
- B22: snapshot in-memory folder kerja saat giliran mulai (`main/agent/checkpoint.ts`: pindai node_modules/.git, batas 2 MB/berkas, 64 MB, 2000 berkas; fire-and-forget, galat pindai = giliran tanpa checkpoint); urungkan via IPC `sesi:urungkan` — hanya giliran terakhir, sekali, tolak saat agent jalan, catatan sistem `urungkan_giliran`. Alasan bukan git checkout: bisa membuang perubahan user sendiri.
- File: murni `chat/checkpoint.ts` + `main/agent/checkpoint.ts`, `chat/KartuCheckpoint.tsx`, `PanelChat.tsx`, `pengelola-sesi.ts` (`pasangPengamatAwalGiliran`), `pengelola-tunggal.ts`, `ipc/sesi.ts`, `shared/ipc.ts`, `shared/tipe.ts`, `preload`, `konteks.ts`, `chat.css`.
- Test: 20 baru → **999** lulus / 6 skipped; typecheck/lint hijau.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** keterbatasan disengaja — perubahan via Bash/git apply tidak dilacak; NotebookEdit tidak masuk diff; status `A` tebakan. Kalau nanti butuh checkpoint lintas giliran, snapshot in-memory harus naik ke disk (`userData/checkpoint/`). Mockup opsi B (chip kepala balon) & C (titik di rail) masih di berkas papan.

## 2026-11-10 · S-2026-11-10-zcode-tampilan-t134

**Task:** T-134 (done)
**Yang dikerjakan:** tampilan pesan B15/B17/B18/B19, desain opsi A dari mockup `design/acuan/Fungu Kartu Tool.html` (3 opsi, verifikasi headless Chrome dua tema, 0 galat konsol).
- B15 thinking: lama berpikir dari timestamp event (pertama → berikutnya non-thinking); streaming terbuka "💭 Lagi berpikir…", selesai otomatis terlipat dengan chip lama. B17: kartu khusus Bash, Edit/Write/MultiEdit/NotebookEdit (`+N −M`), Read, Grep/Glob (pola + N hasil dari keluaran), Task/Agent; Skill tetap; lainnya generik 🔧. B18: WebSearch → poin (judul+domain+snippet), WebFetch → kutipan + baris "Pertanyaan:"; isi mentah tetap di lipatan. B19: delta input tool progresif — `pesan.ts` `DeltaChat` baru + `uraiDelta`/`tambahDelta` untuk delta `alat`.
- File: murni `chat/berpikir.ts`, `chat/kartu-alat.ts`, `chat/hasil-web.ts`; `pesan.ts` (item thinking `lama`, `ringkasAlat` delegasi ke `ringkasKartu`, delta alat), `Gelembung.tsx` (KartuTool + thinking baru), `chat.css`.
- Test: +68 → **979** lulus / 6 skipped; typecheck (node+web) & lint hijau.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** `ringkasAlat` kini delegasi ke `ringkasKartu` di `kartu-alat.ts` — ringkasan beberapa test lama berubah ekspektasinya. Mockup opsi B (kartu berwarna per kategori) & C (baris tipis) masih di berkas papan.

## 2026-11-10 · S-2026-11-10-zcode-navchat-t133

**Task:** T-133 (done)
**Yang dikerjakan:** navigasi percakapan B06–B10, desain opsi A dari mockup `design/acuan/Fungu Navigasi Chat.html`.
- B06 chip `waktu-chat.ts` (durasi per giliran, jeda antar giliran tidak dihitung). B07 rail `peta-giliran.ts` (1 titik = 1 pesan user, pratinjau ≤120 kar, >30 giliran jadi segmen pipih). B08 `cari-chat.ts` (tidak peka huruf, hitungan "3/17", ↑↓/Enter/Esc, sorot = outline balon via kelas DOM, TIDAK `<mark>` supaya markdown aman). B10 `gulir-simpan.ts` (`fungu:gulir:<id>`).
- B09: `event-repo.daftarEventSebelum` + `event:daftar` kini mendukung `sebelum` (batch sebelum id) & `akhir` (N terakhir) di `shared/tipe.ts`; buka chat = 50 event terakhir, tombol "Muat pesan sebelumnya" menjaga posisi gulir (scrollTop = scrollHeight − tinggi awal).
- File: `db/event-repo.ts`, `ipc/event.ts`, `shared/tipe.ts`, `chat/PanelChat.tsx` (aliran pindah ke `.chat-aliran-wadah`), `chat.css`, modul murni di `chat/`.
- Test: 19 baru → **954** lulus / 6 skipped; typecheck/lint hijau.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** pencarian hanya pada pesan yang sudah dimuat (disebut di UI); durasi/waktu dihitung dari event yang dimuat — chat dengan event tidak lengkap tidak menampilkan chip. Mockup opsi B (popover) & C (toolbar tunggal) masih di berkas papan.

## 2026-11-10 · S-2026-11-10-zcode-aksipesan-t132

**Task:** T-132 (done)
**Yang dikerjakan:** aksi pesan B01/B02/B03/B05, desain opsi A dari mockup `design/acuan/Fungu Aksi Pesan.html` (3 opsi penempatan, verifikasi headless Chrome).
- Baris ikon hover di bawah balon: **Salin** (markdown mentah, pola A18 ✓ hijau 1,4 dtk), **Edit** (hanya pesan user → kirim pesan baru, CLI `--resume` tak bisa menulis ulang riwayat), **Ulangi** (hanya pesan user terakhir → giliran baru), **Fork** (semua balon percakapan). Aksi edit/ulangi mati saat agent jalan; balon tool/diff/izin tanpa aksi.
- Fork: node chat **sebaya** di grup sama (fallback parent = chat asli), potongan percakapan ≤6.000 kar (dipangkas dari depan) disisipkan sebagai pesan user pertama `[Pesan otomatis Fungu] Dilanjutkan dari chat "X" — jangan dibalas dulu`. Alasan: `claude --resume <sid>` melanjutkan seluruh sesi, tidak bisa dipotong.
- File: `chat/aksi-pesan.ts` (murni), `chat/DialogFork.tsx`, `Gelembung.tsx` (BarisAksi + EditInline + `data-chat-item`), `PanelChat.tsx` (jalankanAksi/simpanEdit/buatFork), `chat.css`. Efek samping: pemetaan popover kutipan A29 pindah dari indeks anak ke `data-chat-item`.
- Test: 8 baru → **935** lulus / 6 skipped; typecheck/lint hijau.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** Edit tidak menghapus pesan lama — riwayat memang tidak bisa ditulis ulang lewat CLI. Kalau user ingin "edit sejati", itu perlu riset resume-with-truncation CLI. Mockup opsi B (⋯ menu) & C (klik kanan) masih di berkas papan.

## 2026-11-10 · S-2026-11-10-zcode-lampiran-t162

**Task:** T-162 (done)
**Yang dikerjakan:** pratinjau lampiran non-gambar di balon user terkirim, desain **opsi A** dari mockup `design/acuan/Fungu Lampiran Terkirim.html` (papan 3 opsi, diverifikasi headless Chrome).
- `chat/Gelembung.tsx`: `GelembungUser` merender chip gaya komposer (kotak jenis PDF/MP4/TXT + nama + ukuran) di dalam balon; klik → `PratinjauLampiran` yang sama persis dengan komposer (dialog lapis terkunci, Esc/✕).
- `chat/lampiran-ui.ts`: `bisaPratinjauTersimpan()` (murni) — klik hanya bila `jalur` ada dan jenis pdf/video/teks.
- `chat/pesan.ts`: `LampiranTampil.mime` dari `LampiranMeta` event `pesan_user` supaya chip tetap muncul dari riwayat (data lama tanpa mime dapat `''`).
- Main: IPC baru `lampiran:baca` (`ipc/sesi.ts`) — baca dari `userData/lampiran`, tolak di luar folder, batas 12 MB; kanal + tipe + preload (`shared/ipc.ts`, `shared/tipe.ts`, `preload/index.ts`).
- `chat.css`: `.chat-saya-lampiran*` adaptasi di atas latar aksen balon (terang/gelap), jalur gambar T-081 tidak disentuh.
- Test: +4 (`lampiran-ui.test.ts`, `pesan.test.ts`) → total **927** lulus / 6 skipped; typecheck (node+web) & lint bersih.
**Keputusan baru:** – (opsi A; user tidak menjawab papan 3 opsi, orkestrator memakai rekomendasi)
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** lampiran tersimpan sebagai `LampiranMeta[]` di event `pesan_user` dengan `jalur` ke `userData/lampiran/<nodeId>/` — isi base64 TIDAK disimpan di event, pratinjau membaca dari disk lewat `lampiran:baca`. Jenis tak didukung (zip/exe) chip tetap tampil tapi klik diam + tooltip. Mockup opsi B/C tetap ada di berkas papan kalau mau ganti gaya.

## 2026-11-10 · S-2026-11-10-zcode-drafbadge-t161

**Task:** T-161 (done)
**Yang dikerjakan:** penanda draf di kanvas, desain **opsi C** dari mockup `design/acuan/Fungu Badge Draf Opsi.html` (dipilih user): baris kecil "✏ Draf tersimpan · N mnt lalu" di bawah kartu chat, caption grup dilipat jadi "… · N punya draf". Mockup papan 3 opsi dibuat dulu dan diverifikasi headless Chrome.
- `kanvas/draf-kanvas.ts` (baru): fungsi murni (`petaDraf`, `hitungPunyaDraf`, `teksBarisDraf`, `captionGrupDraf`) + hook `useDrafKanvas` — membaca draf `localStorage` `fungu:draf:<id>` (format `{teks, waktu}` dari T-127), segar via siaran DOM `fungu:draf-ubah`, event `storage`, fokus, dan interval 1 menit.
- `chat/komposer.ts`: `EVENT_DRAF_UBAH`; `PanelChat.tsx`: `umumkanDrafUbah()` di 3 titik (simpan/buang draf, tombol buang, pembersihan kedaluwarsa).
- `kanvas/KartuNode.tsx` (baris `kan-draf`, juga di kartu "Beres"), `Kanvas.tsx` (memo `hitungPunyaDraf`), `ikon-kartu.tsx` (ikon pensil), `kanvas.css` (`.kan-draf`, 0,4 dtk, hormat reduced-motion).
- Test: `tests/kanvas/draf-kanvas.test.ts` 7 test → total **923** lulus; typecheck (node+web) & lint bersih.
**Keputusan baru:** – (desain opsi C dipilih user lewat papan mockup)
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** hitungan grup memakai aturan sama dengan `jumlahChat` (sedalam apa pun, tanpa arsip). Mockup opsi A (`Fungu Badge Draf.html`) tidak dipakai — jangan dihapus dulu tanpa tanya, bisa jadi referensi. `fungu:draf-ubah` adalah event DOM biasa, bukan IPC; kalau nanti draf naik ke main, jalur ini ikut diganti.

## 2026-11-10 · S-2026-11-10-zcode-format-t163

**Task:** T-163 (done)
**Yang dikerjakan:** `prettier --write` pada `app/src/main/agent/openai/adapter.ts` (1 hunk, +1/−1) dan `app/src/main/ipc/folder.ts` (2 hunk, +6/−2). Tanpa perubahan logika.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** `npm run format:check` kini hanya menandai derau `release/win-unpacked/` (berkas build, tidak untuk dirapikan); jika ingin benar-benar hijau total, tambahkan `release/` ke `.prettierignore`.


## 2026-11-09 · S-2026-11-09-zcode-komposer-t131

**Task:** T-131 (done)
**Yang dikerjakan:** GAP-FITUR A42–A45 (model & konteks di komposer), mengikuti mockup `design/acuan/Fungu Komposer Gap.html` yang sudah disetujui user.

- `app/src/renderer/chat/konteks.ts` (baru, murni): `konteksDariHasil` (token prompt `usage` + `modelUsage[].contextWindow`), `konteksDariRiwayat` (melewati hasil subagent; sesudah `/compact` memakai `compact_boundary.post_tokens`), `tokenPascaCompact`, `hitungKonteks`, ambang `AMBANG_PERINGATAN` 80 / `AMBANG_BLOKIR` 95 (`perluPengaman`, `bolehTetapGanti`, `tingkatKonteks`), teks chip/judul/rincian, `teksCatatanModel`, `catatanDariSistem`, `jamCatatan`.
- `app/src/renderer/chat/pilih-cari.ts` (baru, murni): `saringOpsi` (semua kata cocok di nama/keterangan/nilai), `indeksPilih`, `geserPilih` (berputar), `teksJumlah`.
- `app/src/renderer/chat/PilihChip.tsx`: kolom cari + kepala jumlah + kaki pintasan, sorotan ↑↓ dengan `scrollIntoView`, Enter memakai, Esc menutup (stopPropagation supaya agent tidak ikut berhenti), pencarian dikosongkan saat ditutup. Prop baru `satuan`, `cari`, `ket` di `OpsiPilih`.
- `app/src/renderer/chat/IndikatorKonteks.tsx` (baru): chip persen + bilah (merah ≥80%, kelas `penuh` di atas 95%), popover rincian (`role="dialog"`, Esc capture + klik luar), baris "Total token chat" dari `pemakaian` (T-051).
- `app/src/renderer/chat/DialogKonteks.tsx` (baru): "Konteks hampir penuh (N%)", saran `/compact`, tombol Batal (fokus) / Jalankan `/compact` / Tetap ganti (hilang di atas 95%).
- `app/src/renderer/chat/PanelChat.tsx`: `konteks` (useMemo), `gantiModel` → `terapkanModel` (optimistik + `window.fungu.sesi.catat`), `jalankanCompact` (kirim `/compact`, atau isi kotak bila agent jalan), chip konteks di baris chip, dialog dipasang di lapisan panel, chip token kumulatif di kepala panel dihapus, `dialogKonteks` direset saat ganti chat.
- `app/src/renderer/chat/pesan.ts`: `ItemChat` jenis `catatan` (teks + waktu), event `sistem` `ganti_model` → baris catatan, `suntikanCli` menyaring ringkasan `/compact` & `<local-command-*>` (lanjutan T-117). `Gelembung.tsx`: menggambar `chat-catatan` + jam. `komposer.ts`: `PilihanModel.ket` (deskripsi CLI / batas konteks model custom). `chat.css`: +190 baris (kolom cari, kaki, kosong, chip konteks + popover, baris catatan, saran dialog).
- Main/preload/shared: kanal `sesi:catat` (`shared/ipc.ts`, `preload/index.ts`, `main/ipc/sesi.ts` → `catatSesi` + `tambahEvent`, jenis `sistem`, ditolak bila chat belum punya sesi), tipe `CatatanSesi` (`shared/tipe.ts`). `schema.sql` **tidak** diubah.
- Test: `tests/chat/konteks.test.ts` (21), `tests/chat/pilih-cari.test.ts` (10), `tests/chat/pesan.test.ts` +1, `tests/chat/komposer.test.ts` +`ket`. Total **917** lulus, 6 dilewati; typecheck/lint/build bersih.
  **Keputusan baru:** K-65.
  **Susulan sesi orkestrator:** label `docs/GAP-FITUR.md` A01–A04, A08, A14–A16, A18, A23, A24, A27–A29, A42–A45 diperbarui jadi `ada` beserta catatan sisanya; lanjutan kecil dicatat sebagai T-161 (badge draf di kanvas), T-162 (pratinjau lampiran terkirim), T-163 (format dua berkas main).
  **Belum selesai / lanjut dari:** tidak ada yang tertinggal dari lingkup task. Yang sengaja tidak dikerjakan: kolom cari di dropdown mode izin (4 pilihan tetap); indikator untuk provider tanpa angka (mis. `openai_compat`) — chip memang tidak muncul supaya tidak menebak; membatalkan otomatis antrean saat model diganti.
  **Catatan untuk sesi berikutnya:** uji Electron nyata jalan (build produksi, `--user-data-dir` sementara berisi salinan `fungu.db`, CDP). Bukti yang terlihat: chip `12%` dari hasil CLI asli (Haiku, 116.892/1.000.000), rincian `Terpakai 116.892 · Total 1.000.000 · Sisa ±883.108 · 12%`; cari "opus" 12 → 5 model; ↑↓ dua kali → Opus 4.8, Enter memilih, muncul `Model diganti dari Haiku 5.5 ke Opus 4.8 · 18.42` dan tetap ada setelah panel ditutup-dibuka (event `sistem` id 256 di DB); dialog `Konteks hampir penuh (86%)` dengan 3 tombol, Esc/Batal tidak mengubah model, `Tetap ganti` mengubah + mencatat; pada 97% tombol `Tetap ganti` hilang; `Jalankan /compact` benar-benar menjalankan perintah di CLI (`status: compacting` → `compact_result: success`, `pre_tokens 42.992 → post_tokens 9.765`) dan chip turun jadi 5%. Cara mensimulasikan konteks tinggi: hentikan app, sisipkan event `hasil` buatan (usage ≈ 86% / 97% dari `contextWindow`) ke salinan DB, jalankan lagi — angkanya dibaca renderer dari baris `result`. **Jebakan:** `node.diarsip` harus NULL (bukan `'0'`) untuk memunculkan chat arsip di kanvas; `result` sesudah `/compact` tidak membawa `usage` (angka aslinya di `compact_boundary`), dan `/compact` menyuntik ringkasan sebagai pesan `user` biasa. `npm run format:check` masih gagal karena `src/main/agent/openai/adapter.ts`, `src/main/ipc/folder.ts`, dan derau `release/` (bukan dari task ini).

## 2026-11-09 · S-2026-11-09-zcode-komposer-t130

**Task:** T-130 (done)
**Yang dikerjakan:** GAP-FITUR A27 (`#` sisip chat lain, `$` skill) dan A28 (mention bergrup Berkas · Subagent · Plugin), mengikuti mockup `design/acuan/Fungu Komposer Gap.html` yang sudah disetujui user.

- `app/src/renderer/chat/pemicu.ts`: `JenisPemicu` jadi `'/' | '@' | '#' | '$'`; `bacaPemicu` mengenali `#`/`$` di awal kata dan **tidak** memicu bila langsung diikuti angka (`#1`, `$5`); `sisipkanKata` (mengganti kata pemicu dengan teks apa pun) jadi dasar `sisipkanPilihan`; `saringSkill`, `saringSubagent`, `saringChat`, `teksRujukanChat` (`rujukan chat “Nama” (#12)`), `entriPerintah`/`entriSkill`/`entriChat`/`susunMention` (semua menghasilkan `EntriMenu` bergrup), `LABEL_STATUS`, `cuplik`.
- `app/src/renderer/chat/usePemicu.ts`: satu jalur data per jenis (`perintah` untuk `/` `$` dan `@`-plugin, `subagent`, `chat`, `berkas`), `keadaan.entri` menggantikan `perintah`/`berkas`; `masukkan` memakai `entri[i].sisip`.
- `app/src/renderer/chat/MenuPemicu.tsx`: satu daftar generik bergrup, judul per jenis (Perintah, Skill, Chat lain, Sisipkan); `app/src/renderer/chat/PanelChat.tsx` hanya meneruskan `entri`.
- `app/src/main/db/node-repo.ts`: `daftarChatRujukan(kecualiId, batas)` (CTE jalur grup, chat tidak diarsip, tanpa chat ini, status dari `sesi`). `app/src/main/ipc/pemicu.ts`: kanal `pemicu:chat` dan `pemicu:subagent`. `app/src/shared/{tipe,ipc}.ts` + `app/src/preload/index.ts`: tipe `ChatRujukan`/`SubagentClaude` dan dua kanal baru.
- `app/src/main/agent/claude/daftar-perintah.ts`: `uraiBarisSubagent` dari `agents`, `uraiBarisPemicu` (perintah + subagent sekali baca), cache bersama supaya `/`, `$`, dan `@` tidak menjalankan CLI berkali-kali.
- `design/acuan/Fungu Komposer Gap.html`: keterangan A27/A28 diperbarui (bentuk sisipan, isi rujukan, batasan CLI), chip `#`/`$` di kotak tulis dibuang, pertanyaan A27 di bagian "Perlu keputusan" ditandai sudah diputuskan.
- Test: `app/tests/chat/pemicu-ujung.test.ts` (18), `app/tests/db/chat-rujukan.test.ts` (3), `tests/agent/claude/daftar-perintah.test.ts` +4. Total 886 lulus, 6 dilewati; typecheck/lint/build bersih.
  **Keputusan baru:** K-64.
  **Belum selesai / lanjut dari:** tidak ada yang tertinggal dari lingkup task. Yang sengaja tidak dikerjakan: tombol `#`/`$` di kotak tulis (K-57); ringkasan isi chat lain di rujukan (user memilih judul + id saja); menyaring plugin atau subagent untuk provider non-Claude (datanya memang tidak ada).
  **Catatan untuk sesi berikutnya:** uji jendela Electron nyata jalan (build produksi, `--user-data-dir` sementara, CDP). `#`: 2 chat contoh → kepala grup `Pribadi`/`Kerjaan Kantor`, status `Nunggu`, Enter/↓+Enter memilih chat kedua, teks jadi `rujukan chat “Rapikan kartu chat” (#4) `, Esc menutup menu tanpa menghentikan agent, `prioritas #1 dan harga $5` tidak memicu menu. `$`: 30 skill asli dari `claude` 2.1.318 (`claude-design`, `create-icon`, `graphify`, …), pilih → `… lalu /claude-design `. `@`: 18 hasil bergrup (berkas dari worktree + subagent `claude`/`Explore`/`general-purpose`/… + plugin `engineering:*`), ketik `@engineering` → 8 plugin, pilih → `/engineering:architecture `. Temuan uji: daftar berkas di repo yang punya `.claude/worktrees` memenuhi menu, jadi tanpa ketikan berkas dibatasi 4 baris; deskripsi subagent dari CLI panjang, dipotong 120 karakter. **Batas yang perlu diingat:** `/nama` hanya dijalankan CLI kalau ia seluruh isi pesan (dibuktikan: `claude -p "/context"` menjalankan, `tolong /context` tidak) — di tengah kalimat skill/plugin hanya jadi teks yang menyebut namanya. `npm run format:check` masih gagal karena `src/main/agent/openai/adapter.ts`, `src/main/ipc/folder.ts`, dan derau `release/` (bukan dari task ini).

## 2026-11-09 · S-2026-11-09-zcode-komposer-t129

**Task:** T-129 (done)
**Yang dikerjakan:** GAP-FITUR A23 (pratinjau lampiran PDF/video/teks), A24 (teks tempelan), A29 (kutip potongan percakapan), mengikuti mockup `design/acuan/Fungu Komposer Gap.html` yang sudah disetujui user.

- `app/src/renderer/chat/pratinjau-lampiran.ts` (baru, murni): `jenisPratinjau` (gambar/pdf/video/teks/lain, MIME dulu lalu ekstensi), `labelJenisBerkas` (`PDF`/`MP4`/`TXT`), `byteDariBase64`, `isiTeksLampiran` (batas 1 MB, byte nol/UTF-8 tak sah = biner), `kenaTeksTempelan` (>1.200 karakter atau >30 baris), `catatanTempelan`.
- `app/src/renderer/chat/kutipan.ts` (baru, murni): `BATAS_KUTIPAN = 8`, `rapikanKutipan` (potong 2.000 karakter), `tambahKutipan` (kembar & batas ditolak dengan pesan), `buangKutipan`, `labelSumber` (`Kamu · 14.02`), `idEventDariItem`/`waktuEventKeMs` (waktu SQLite UTC → jam lokal), `susunKutipanMarkdown`/`gabungKutipan` (blok `> **sumber**` di atas pesan), `adaIsiKirim`.
- `app/src/renderer/chat/PratinjauLampiran.tsx` (baru): dialog di dalam panel (pola `PratinjauGambar`), Esc capture + klik latar menutup. PDF `<iframe>` ke `blob:` (penampil bawaan Chromium), video `<video controls>` dari `blob:`, teks `<pre>` monospace bergulir, jenis lain/`kebesaran`/`biner` diberi pesan.
- `app/src/renderer/chat/KutipanKomposer.tsx` (baru): `PopoverKutip` ("Tambah ke komposer", "Salin", pesan batas) dan `BarisKutipan` (chip isi + sumber + ✕ + `N dari 8`).
- `app/src/renderer/chat/PanelChat.tsx`: chip lampiran berjenis + klik = pratinjau, ganti nama lampiran teks (Enter simpan / Esc batal), `onPaste` teks panjang → `tambahTempelan`, deteksi pilihan teks di balon (`saatPilihTeks` di `.chat-aliran`, popover diposisikan relatif panel, ditutup saat menggulir), state `kutipan`/`pilihKutip`, kirim lewat `gabungKutipan` (kirim, antre, sisip, jawab dialog antrean), kutipan dibersihkan saat buang draf & pindah chat. **Esc panel dipindah ke fase capture** + `stopPropagation` untuk pemicu/riwayat/kutipan: sebelumnya Esc lapisan ikut melepas pilihan node kanvas sehingga panel chat tertutup.
- `app/src/renderer/chat/lampiran-ui.ts` (field `catatan`), `chat/komposer.ts` (`sasaranEsc` dapat `kutipan`), `chat/chat.css` (+296 baris: chip jenis/nama/isian, pratinjau, kutipan, popover) dan `user-select: text` untuk balon percakapan (body aplikasi `user-select: none`).
- `app/src/main/index.ts`: `webPreferences.plugins: true` supaya penampil PDF bawaan Chromium hidup. `app/electron.vite.config.ts`: CSP dev & produksi ditambah `media-src 'self' blob:; frame-src 'self' blob:` (tidak ada direktif lain yang dilonggarkan).
- Test: `app/tests/chat/pratinjau-lampiran.test.ts` (13) + `app/tests/chat/kutipan.test.ts` (18, termasuk urutan Esc). Total 861 lulus, 6 dilewati; typecheck/lint/build bersih; `prettier --check` bersih untuk semua file yang disentuh.
  **Keputusan baru:** K-63.
  **Belum selesai / lanjut dari:** tidak ada yang tertinggal dari lingkup task. Yang sengaja tidak dikerjakan: pratinjau non-gambar untuk lampiran yang **sudah terkirim** (balon user masih chip nama + 📄); pratinjau jenis lain (zip, exe) hanya diberi pesan; kutipan hanya dari pilihan dengan mouse (bukan Shift+panah).
  **Catatan untuk sesi berikutnya:** uji Electron nyata jalan (build produksi, `--user-data-dir` sementara, CDP): chip `PDF`/`MP4`/`TXT`, pratinjau PDF 2 halaman bergulir (penampil Chromium + nomor halaman), video 30 dtk 1920 px `readyState 4` tanpa galat, teks 240 baris bergulir & monospace, Esc hanya menutup pratinjau (panel & lampiran tetap), klik latar menutup. A24: `ClipboardEvent` dengan `DataTransfer` (paste disimulasikan) → chip `Teks tempelan.txt` + `64 baris · 3.254 karakter · dari papan klip`, kotak tulis tetap kosong, ganti nama → `galat-aplikasi.txt`, Esc batal (nama tidak berubah, agent tidak berhenti), pratinjau 64 baris. A29: pilih teks → popover, chip `Agent · 17.37` / `Kamu · 17.37`, `2 dari 8`, buang satu, pesan kembar/8 tampil di popover, Esc hanya menutup popover, lalu kirim → balon berisi `> **Kamu · 17.37**` + teks pesan dan chip 0. Tanpa galat konsol/CSP. Jebakan: `body` aplikasi `user-select: none`, jadi tanpa `.chat-aliran .chat-bot/.chat-saya { user-select: text }` pilihan teks tidak pernah jadi dan A29 tidak mungkin dipakai. Jebakan kedua: Esc lapisan dulu tidak memakai `stopPropagation`, jadi pendengar Esc kanvas ikut melepas pilihan dan menutup panel — sekarang capture + stop. `npm run format:check` masih gagal karena `src/main/agent/openai/adapter.ts`, `src/main/ipc/folder.ts`, dan derau `release/` (bukan dari task ini).

## 2026-11-09 · S-2026-11-09-zcode-komposer-t128

**Task:** T-128 (done)
**Yang dikerjakan:** GAP-FITUR A08, A14–A16, A18 di komposer, mengikuti mockup `design/acuan/Fungu Komposer Gap.html` yang sudah disetujui user.

- `app/src/renderer/chat/komposer.ts`: helper murni baru — `pindahAntre`/`indeksJatuh`/`geserAntre` (urut antrean), `PREFIKS_TINDAKLANJUT`/`kunciTindakLanjut`/`bacaTindakLanjut`/`modeTindakLanjut` (mode Enter per chat), `alasanGalat`/`cuplikGagal`/`judulHapusAntre` (banner gagal), `saranPrompt` (kartu saran). `aksiEnter` dapat parameter mode keempat (bawaan `antre`, jadi pemanggil lama tidak berubah).
- `app/src/renderer/chat/PanelChat.tsx`: pegangan seret 6 titik per item antre + garis jatuh absolut yang mengikuti pointer (urutan baru dipakai saat dilepas, K-09) dan jalur papan ketik Alt+↑/↓ dengan fokus ikut item; dialog konfirmasi hapus antrean (tombol Kosongkan, dan kirim biasa saat masih ada antrean); segmented `Enter: Antre/Sisip` tersimpan per chat; banner "Pesan gagal terkirim" (Kirim ulang / Salin / ✕) menggantikan galat satu baris; kartu saran di chat kosong (4 kartu, isi berbeda bila chat punya folder kerja) yang mengisi kotak tulis + fokus tanpa mengirim. `kirimTeks` sekarang mengembalikan `{ ok, alasan }` supaya pemanggil yang menentukan isi banner.
- `app/src/renderer/chat/DialogAntre.tsx` (baru): dialog ringkas "Hapus N pesan antrean?" mengikuti bentuk `DialogHapus` kanvas (tirai, Esc/klik luar, Batal fokus). `chat.css`: +339 baris untuk pegangan/garis jatuh, segmented, banner, kartu saran, dialog.
- Test: `app/tests/chat/antrean-tindaklanjut.test.ts` (13 test). Total 830 lulus, 6 dilewati; typecheck/lint/build bersih; `prettier --check` bersih untuk file yang disentuh.
  **Keputusan baru:** K-62.
  **Belum selesai / lanjut dari:** tidak ada yang tertinggal. Yang sengaja tidak dikerjakan: galat dari agent sendiri (event `error`, mis. kunci API kosong) tetap tampil sebagai kartu galat di percakapan, bukan banner A18 — itu bagian T-136. Banner dan antrean sama-sama hidup di memori, jadi hilang kalau panel ditutup (hanya "Salin" yang menyelamatkan isinya).
  **Catatan untuk sesi berikutnya:** uji jendela Electron nyata sudah jalan (build produksi, `--user-data-dir` sementara, CDP): A08 4 kartu → klik mengisi kotak + fokus, A18 banner muncul saat `sesi:kirim` menolak (dipicu pesan 21.000 karakter), A16 menyimpan `fungu:tindaklanjut:<id>` dan tombol Sisip mati untuk provider `openai_compat`, A14 seret mengubah urutan (`satu,dua,tiga` → `dua,tiga,satu`, garis jatuh ungu 2 px) dan Alt+↓ memindah + memindahkan fokus, A15 dialog muncul dengan fokus di Batal, Esc membatalkan, "Hapus antrean" mengosongkan. Jebakan saat uji: mengisi kotak tulis lewat CDP `Input.insertText` untuk teks sangat panjang tidak selalu sampai ke state React — pakai setter `HTMLTextAreaElement.prototype.value` + event `input`. Jebakan lain: memanggil `window.fungu.sesi.kirim` langsung dari CDP ikut menjalankan agent sungguhan, jadi status chat berubah `jalan` dan pesan berikutnya masuk antrean. `npm run format:check` masih gagal karena `src/main/agent/openai/adapter.ts`, `src/main/ipc/folder.ts`, dan derau `release/` (bukan dari task ini).

## 2026-11-09 · S-2026-11-09-zcode-komposer-t127

**Task:** T-127 (done)
**Yang dikerjakan:** GAP-FITUR A01–A04 di komposer, mengikuti mockup `design/acuan/Fungu Komposer Gap.html` yang sudah disetujui user.

- `app/src/renderer/chat/komposer.ts`: helper murni baru — `kunciDraf`/`kunciRiwayat`, `drafUntukDisimpan`, `bacaDraf` (kedaluwarsa 30 hari), `bacaRiwayat`/`tambahRiwayat` (30 terakhir, teks sama dipindah), `drafTerlama` (buang draf terlama saat kuota penuh), `labelWaktu`, `bolehAmbilRiwayat`, `pindahRiwayat`, `sasaranEsc`.
- `app/src/renderer/chat/PanelChat.tsx`: draf per chat di `localStorage` (simpan ber-debounce 400 ms, dibuang saat terkirim/kotak dikosongkan, tahan kuota) + penanda `Draf tersimpan · waktu · Buang draf`; riwayat prompt per chat (dicatat setelah `sesi:kirim` sukses); fokus otomatis saat chat dibuka dengan caret di akhir draf (tidak mencuri fokus bila jendela tidak aktif, ada lapisan terbuka, ada teks terpilih, atau user di isian lain); Esc berlapis (pemicu → riwayat → dialog/pratinjau → hentikan agent → diam) dan petunjuk `Esc hentikan` hanya saat agent jalan.
- `app/src/renderer/chat/RiwayatPrompt.tsx` (baru): popup riwayat di atas kotak tulis, waktu relatif, kaki `↑ ↓ pilih · Enter masukkan · Esc tutup · disimpan per chat`.
- `app/src/renderer/chat/usePemicu.ts`: ekspos `tutup()` supaya Esc panel bisa menutup menu `/` `@`. `chat.css`: gaya `.chat-riwayat*` dan `.chat-draf*`.
- Test: `app/tests/chat/draf-riwayat.test.ts` (12 test). Total 817 lulus, 6 dilewati; `typecheck`, `lint`, `build` bersih.
  **Keputusan baru:** K-61.
  **Belum selesai / lanjut dari:** penanda `Draf` di kartu kanvas (bagian mockup A01) belum dibuat — area `kanvas/` di luar T-127. Jalur "Esc menghentikan agent" belum dicoba dengan agent yang benar-benar jalan (urutan prioritasnya ada di `sasaranEsc` + unit test; handler memanggil `hentikan()` yang sama dengan tombol ■).
  **Catatan untuk sesi berikutnya:** uji jendela Electron nyata sudah jalan (build produksi, `--user-data-dir` sementara, CDP): draf tersimpan/pulih/terhapus, riwayat ↑↓/Enter/Esc, fokus otomatis + cincin fokus, tanpa galat runtime. Jebakan yang ditemukan saat uji: popover kanvas tertutup tetap ada di DOM (`role="menu"` + `inert` + `aria-hidden`), jadi deteksi "lapisan terbuka" (`adaLapisanTerbuka` di `PanelChat.tsx`) wajib menyaring `inert`/`aria-hidden`/tanpa kotak — kalau tidak, fokus otomatis dan Esc-agent ikut mati. `npm run format:check` masih gagal karena `src/main/agent/openai/adapter.ts` dan `src/main/ipc/folder.ts` (bukan dari task ini, sengaja tidak dirapikan) plus derau `release/`. Draf/riwayat memakai `localStorage`, jadi tidak ikut backup DB dan hilang kalau cache Electron dibersihkan.

## 2026-11-09 · S-2026-11-09-claude-tray

**Task:** T-126 (done)
**Yang dikerjakan:** tray untuk Fungu, gap H18 di `docs/GAP-FITUR.md`. Mockup `design/acuan/Fungu Tray.html` menawarkan dua perilaku tombol X; user memilih **B** (X tetap menutup Fungu) plus "tanya sekali" saat keluar. Kode: `app/src/main/tray/index.ts` (ikon tray, klik kiri buka jendela, menu Buka Fungu / status / Keluar Fungu), `tray/ringkas.ts` (teks murni: tooltip, baris status, pesan keluar), `app/src/main/keluar.ts` (satu jalur keluar untuk X dan menu tray, `close` ditahan lalu `dialog.showMessageBox`), `db/sesi-repo.hitungStatusChat()` (chat diarsip tidak dihitung), dan `index.ts` (pasang tray, segarkan saat status berubah, `second-instance` memakai `tampilkanJendela()`).
**Keputusan baru:** K-60.
**Belum selesai / lanjut dari:** tidak ada yang tertinggal di task ini. Belum ditelusuri: kenapa versi terpasang bisa meninggalkan proses tanpa jendela (kandidat bug, belum jadi task).
**Catatan untuk sesi berikutnya:** uji nyata memakai salinan DB di folder data sementara (`--user-data-dir`) dengan satu chat ditandai `jalan`; dialog terverifikasi lewat `PrintWindow` dan penutupan lewat `BM_CLICK` pada tombol Keluar. Jebakan: chat contoh di DB asli semuanya `diarsip`, jadi `hitungStatusChat()` bernilai 0 dan dialog keluar tidak muncul — bukan bug. Tray memakai `resources/icon.ico` di build terpasang, jadi kalau ikon tray terlihat buram, tambahkan PNG 32 px ke `extraResources`.

## 2026-11-09 · S-2026-11-09-claude-shortcutnpm

**Task:** T-125 (done)
**Yang dikerjakan:** shortcut Desktop "Fungu (npm)" untuk membuka Fungu versi sumber tanpa jendela terminal. `scripts/jalankan-fungu.vbs` dipanggil `wscript.exe` dari shortcut, menjalankan `cmd /c cd app && npm run dev` dengan window style 0 dan menulis log ke `%TEMP%\fungu-npm-dev.log`; ada penjaga yang menampilkan pesan kalau `Fungu.exe` (versi terpasang) sedang jalan. Ikon shortcut memakai `app/build/icon.ico`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** versi npm dan versi terpasang memakai folder data sama (`%APPDATA%\fungu`) sehingga tidak bisa jalan bersamaan (kunci satu-instance di `app/src/main/index.ts`); belum diputuskan apakah versi npm kelak diberi folder data sendiri (mis. `fungu-dev`) supaya bisa jalan berdampingan.
**Catatan untuk sesi berikutnya:** penjaga versi pertama salah: hanya memberi pesan "tutup dulu" dan memblokir, padahal versi terpasang bisa tertinggal **tanpa jendela** (3 proses `Fungu.exe` sejak 09:57, tak terlihat user) — kini ditawari Ya/Tidak untuk menutupnya lewat WMI `Terminate`. Uji akhir: shortcut Desktop diklik → jendela "Fungu" terbuka tanpa terminal, data asli. Uji lain memakai `electron.exe . --user-data-dir=…` sementara (jendela "Fungu" tampil, log `mulai (dev)` tertulis, proses dibersihkan lagi). Folder `D:\Dev\Claude\Projects\Fungu` jangan di-rename: path-nya tertanam di `.vbs` dan shortcut `.lnk`. Belum ditelusuri: kenapa versi terpasang meninggalkan proses tanpa jendela (kandidat bug, belum jadi task).

## 2026-11-09 · S-2026-11-09-claude-gapzcode

**Task:** T-124 (done)
**Yang dikerjakan:** inventaris fitur repo ZCode v3.17.2 (di-clone ke folder sementara di luar repo, tidak di-commit) lewat 5 subagent per area: komposer, sesi/workspace, izin/tool, panel samping, pengaturan/desktop. Hasilnya dicocokkan dengan kode dan keputusan Fungu, ditulis di `docs/GAP-FITUR.md`: 221 fitur, 40 ada, 28 sebagian, 136 belum, 17 sengaja-tidak. Beberapa label saya cek ulang lewat grep (tray, jaga-bangun, auto-update, Esc stop, ingat chat terakhir: memang tidak ada).
**Keputusan baru:** –
**Belum selesai / lanjut dari:** pilihan dibalik atas permintaan user (semua belum/sebagian dikerjakan, user hanya mencoret yang tidak mau: A05, A06, A07, A09, B11; "anggap acc semuanya"). Tray (H18) sudah T-126. Sisanya dikelompokkan jadi 34 task T-127..T-160 (todo) di TASKS.md, tiap task menyebut ID GAP-FITUR-nya. UI baru wajib mockup dulu; area panel samping (T-143..T-149) butuh keputusan tata letak K-08/K-21.
**Catatan untuk sesi berikutnya:** label dari baca kode, belum dicoba di app; ragu-ragu: A03 fokus otomatis, A42 cari model, E09 MCP browser lewat CLI. Terminal biasa belum pernah diputuskan (K-59 hanya menolak terminal `claude`). Pane samping (area E) butuh keputusan tata letak dulu (K-08, K-21).

## 2026-11-09 · S-2026-11-09-claude-revert-sdk

**Task:** T-121, T-122, T-123 (batal, dikembalikan)
**Yang dikerjakan:** user memutuskan daftar gap berbasis tipe Agent SDK terlalu sempit (hanya pesan protokol CLI, tidak mencakup fitur produk seperti edit pesan, draf tersimpan, browser internal). Empat commit dibalik dengan `git revert` (tanpa menulis ulang riwayat): tipe SDK + `tipe-sdk.ts`, mockup dan kartu cadangan `cli_lain`, `docs/GAP-CLI.md`.
**Keputusan baru:** – (K-59 tetap berlaku; T-119/T-120 tidak disentuh)
**Belum selesai / lanjut dari:** gap dicari lewat inventaris fitur repo ZCode (github.com/zai-org/ZCode), dicocokkan dengan Fungu. Tiru fiturnya, jangan salin kodenya.
**Catatan untuk sesi berikutnya:** `node_modules` lokal mungkin masih berisi `@anthropic-ai/claude-agent-sdk`; `npm install` membersihkannya. Isi `GAP-CLI.md` masih bisa dibaca di commit 07ddd2a kalau butuh daftar pesan protokolnya.

## 2026-11-09 · S-2026-11-09-claude-spikesdk (lanjutan)

**Task:** T-120 (done); T-121, T-122, T-123 (baru, todo)
**Yang dikerjakan:** keputusan arah adapter Claude dicatat bersama user.

- `docs/KEPUTUSAN.md`: K-59 baru, plus catatan "diperjelas oleh K-59" di K-01.
- `docs/VISI.md`: bagian "Untuk siapa" kini menyebut Fungu akan dipublikasikan (tetap satu pengguna per pemasangan, tanpa server).
- `docs/TASKS.md`: T-120 ditutup; T-121 (tipe SDK + pemetaan pesan), T-122 (kartu cadangan), T-123 (daftar gap) ditambahkan.
  **Keputusan baru:** K-59.
  **Belum selesai / lanjut dari:** kerjakan T-121 dulu; T-122 dan T-123 butuh hasilnya.
  **Catatan untuk sesi berikutnya:** user memutuskan tidak bertanya ke Anthropic soal dukungan langganan sebelum rilis. Jangan jadikan itu task. Tipe SDK hanya untuk waktu pengembangan: jangan impor `@anthropic-ai/claude-agent-sdk` dari kode yang ikut jalan di aplikasi (K-59).

## 2026-11-09 · S-2026-11-09-claude-spikesdk

**Task:** T-119 (done), T-120 (baru, todo)
**Yang dikerjakan:** spike Claude Agent SDK resmi (`@anthropic-ai/claude-agent-sdk` 0.3.319) sebagai calon pengganti protokol stream-json buatan sendiri di `AdapterClaude`. Latar: user kewalahan mengejar gap Claude CLI ↔ Fungu, sempat menimbang fork ZCode / Hermes Agent.

- Fork ditolak: ZCode punya runtime agent sendiri (gap pindah tempat, tidak hilang). Hermes Agent mendukung "Claude langganan" dengan meminjam token `~/.claude/.credentials.json` dan login OAuth tiruan Claude Code, jadi melanggar K-03. Integrasi Claude Code-nya cuma skill `claude -p` / tmux.
- User tidak mau terminal `claude` di node chat; UI sendiri tetap jalan.
- Uji SDK di scratchpad (tidak di-commit), memakai `pathToClaudeCodeExecutable` ke binary user dan login langganan, tanpa API key. Semua lulus: daftar perintah dan skill, daftar model, info akun, `canUseTool` (dengan `suggestions`), `setPermissionMode` di proses hidup, gambar, `interrupt`, delta stream. Rinciannya ada di kolom Hasil T-119.
- Hanya `docs/TASKS.md` dan `docs/PROGRESS.md` yang berubah.
  **Keputusan baru:** – (diserahkan ke T-120)
  **Belum selesai / lanjut dari:** T-120: pilih (a) tetap protokol sendiri, (b) pakai tipe `sdk.d.ts` saja sebagai acuan + tampilan cadangan untuk event tak dikenal, atau (c) SDK penuh.
  **Catatan untuk sesi berikutnya:**
- Aturan Anthropic ([legal-and-compliance](https://code.claude.com/docs/en/legal-and-compliance)) mengarahkan "produk berbasis Agent SDK" ke API key. Pengecualiannya: login langganan sendiri ke binary Claude Code yang tidak dimodifikasi. Pemakaian pribadi tidak disebut, jadi opsi (c) abu-abu. Cara Fungu sekarang (spawn binary langsung) lebih dekat ke pengecualian itu.
- Kalau agent menjalankan `claude` dari dalam sesi Claude lain, env `CLAUDE*`/`ANTHROPIC*` warisan (mis. `ANTHROPIC_BASE_URL`) membuat login gagal ("OAuth session expired"). Buang dulu variabel itu. Login CLI user juga sempat kedaluwarsa; user login ulang sendiri.
- Paket SDK menarik binary bawaan 329 MB lewat optionalDependencies. Pakai `--omit=optional` kalau binary user yang dipakai.

## 2026-11-08 · S-2026-11-08-zcode-pratinjaulampiran

**Task:** T-118 (done)
**Yang dikerjakan:** gambar yang ditempel/diunggah di panel chat sekarang bisa diklik untuk dilihat besar.

- `renderer/chat/lampiran-ui.ts`: helper murni `gambarPratinjauLampiran` (isi penuh `data:` dari memori), `gambarPratinjauTersimpan` (berkas asli di folder data Fungu lewat `urlDariJalur`, thumbnail sebagai cadangan), dan `daftarPratinjau` (menyusun daftar + indeks gambar yang diklik).
- `renderer/chat/Markdown.tsx`: `PratinjauGambar` diekspor, ditambah prop `berkas` (dipakai di luar konteks balon) dan `bolehUnduh` (tombol Unduh disembunyikan untuk lampiran tersimpan).
- `renderer/chat/Gelembung.tsx`: thumbnail di balon user jadi `<button>`; membuka pratinjau dengan `bolehUnduh={false}`.
- `renderer/chat/PanelChat.tsx`: thumbnail di chip komposer jadi `<button>`; pratinjau memakai `berkasChat` sehingga Unduh jalan lewat `data:`.
- `renderer/chat/chat.css`: `.chat-lampiran-gambar`, `.chat-saya-gambar-satu` (kursor `zoom-in`, sorotan saat hover/fokus).
- `design/acuan/Fungu Lampiran dan Mode Izin.html`: gambar contoh bisa diklik, dialog pratinjau + petunjuk "klik gambar untuk lihat besar".
- Test: `tests/chat/lampiran-ui.test.ts` (8 test); 790 test total, typecheck/lint/prettier/build bersih.
  **Keputusan baru:** K-51 (tambahan: pratinjau lampiran, tanpa Unduh untuk lampiran tersimpan).
  **Belum selesai / lanjut dari:** belum dicoba di jendela Electron nyata (tempel gambar → klik thumbnail → zoom/Esc, lalu kirim dan klik gambar di balon). Perlu dipastikan `file://` ke folder `%APPDATA%/fungu/lampiran` benar-benar dimuat CSP produksi saat aplikasi dijalankan.
  **Catatan untuk sesi berikutnya:** pratinjau lampiran tersimpan sengaja tanpa tombol Unduh: berkasnya di luar folder kerja chat, dan kanal `berkas:unduh-gambar` di main menolak path di luar folder kerja. Kalau nanti user minta Unduh di situ, tambahkan izin baca untuk folder `lampiran` di main (jangan longgarkan aturan folder kerja). Di mode `dev` (http://localhost) gambar `file:` diblokir CSP — sama seperti gambar jawaban agent; uji tampilan gambar harus lewat build produksi.

## 2026-11-08 · S-2026-11-08-zcode-suntikanskill

**Task:** T-117 (done)
**Yang dikerjakan:** memanggil skill (mis. `claude-design`) tidak lagi memunculkan isi skill sebagai balon pesan user yang panjang di panel chat.

- Sebab: Claude CLI menyuntikkan isi skill lewat pesan `user` berisi blok teks (`[{type:'text',...}]`). Parser menganggapnya `pesan_user`, jadi tersimpan begitu dan digambar sebagai balon kanan.
- Berubah: `main/agent/claude/parser.ts` (jenis baru `suntikan` untuk pesan `user` berblok yang bukan `tool_result`), `renderer/chat/pesan.ts` (`uraiEvent` melewati `suntikan` **dan** baris lama `pesan_user` yang isinya berupa blok; `ringkasAlat('Skill')` jadi "Muat skill <nama>").
- Test: 3 baru (`tests/agent/claude/parser.test.ts`, `tests/chat/pesan.test.ts`); typecheck/lint/prettier bersih.
  **Keputusan baru:** –
  **Belum selesai / lanjut dari:** isi skill yang terlanjur tersimpan tetap ada di database (jenisnya `pesan_user`), hanya tidak digambar lagi. Kalau mau bersih, perlu skrip pembersih sekali jalan.
  **Catatan untuk sesi berikutnya:** ketikan user selalu disimpan Fungu sendiri (`adapter.kirimPesan` → `pesan_user` dengan content string) dan CLI tidak memantulkan pesan user, jadi aturan "pesan `user` berblok = suntikan CLI" aman. Jangan tampilkan isi skill lagi; kartu tool `Skill` sudah cukup jadi penanda. `judul-otomatis` dan `cari-repo` hanya membaca `pesan_user`, jadi tidak lagi tersentuh isi skill.

## 2026-11-08 · S-2026-11-08-zcode-jendela

**Task:** T-116 (done)
**Yang dikerjakan:** jendela utama kini mengingat posisi, ukuran, dan maksimal antar sesi, jadi Fungu terbuka di tempat yang sama seperti saat terakhir ditutup.

- Baru: `main/jendela/keadaan.ts` (murni: baca/tulis `jendela.json` + `rapikanKeadaan`), `main/jendela/pasang.ts` (pemasangan ke Electron), `tests/jendela/keadaan.test.ts` (12 test).
- Berubah: `main/index.ts` (keadaan dibaca sebelum `new BrowserWindow`, penyimpan dipasang, `maximize()` sebelum `show()`), `app/README.md` (folder `jendela/`).
  **Keputusan baru:** K-58.
  **Belum selesai / lanjut dari:** belum dicoba dengan menutup lalu membuka aplikasi sungguhan. `jendela.json` baru muncul setelah jendela dipindah/diubah ukurannya atau ditutup. Exe terpasang perlu `npm run pasang`, atau cukup `npm run dev`.
  **Catatan untuk sesi berikutnya:** minimize sengaja tidak dipulihkan (jendela yang terbuka langsung tersembunyi terlihat seperti gagal jalan); yang diingat hanya posisi, ukuran, dan maksimal. Posisi "minimize" Windows (-32000) dan keadaan yang jatuh di monitor yang sudah dicabut dibuang. Keadaan dicatat dari `getNormalBounds()` supaya ukuran sebelum maximize tidak tertimpa ukuran layar penuh.

## 2026-11-08 · S-2026-11-08-claude-pemicu-komposer

**Task:** T-106 (done)
**Yang dikerjakan:** menu `/` (perintah, skill, plugin) dan `@` (berkas) di kotak tulis panel chat, sesuai mockup `design/acuan/Fungu Komposer Pemicu.html`. Riset ZCode: yang terbaca hanya dokumentasi CLI-nya (skill dari `.agents/skills`, perintah plugin `/nama`), UI komposernya tidak terdokumentasi, jadi bentuk menu mengikuti Claude Code.

- Baru: `main/agent/claude/daftar-perintah.ts`, `main/ipc/pemicu.ts`, `main/ipc/pemicu-aturan.ts`, `renderer/chat/pemicu.ts`, `usePemicu.ts`, `MenuPemicu.tsx`.
- Berubah: `claude/daftar-model.ts` (`tanyaInisialisasi` umum), `shared/ipc.ts`, `shared/tipe.ts` (`PerintahClaude`), `preload/index.ts`, `ipc/index.ts`, `PanelChat.tsx` (+ ~30 baris), `chat.css`.
- Test: 24 baru (`tests/chat/pemicu.test.ts`, `tests/ipc/pemicu-aturan.test.ts`, `tests/agent/claude/daftar-perintah.test.ts`); 779 lulus, 6 dilewati; typecheck/lint bersih.
  **Keputusan baru:** K-57.
  **Belum selesai / lanjut dari:** belum dicoba di jendela Electron nyata (ketik `/` dan `@` di chat Claude; jalankan ulang aplikasi). Bentuk balasan `initialize` sudah dicek dengan `claude` asli (128 entri `commands`: `name`, `description`, `argumentHint`, `builtin`). `petunjuk` argumen belum ditampilkan di menu.
  **Catatan untuk sesi berikutnya:** working tree dipakai banyak sesi sekaligus; hanya hunk T-106 yang di-commit, hunk T-115 di `PanelChat.tsx` (import `daftarModeIzin`) dibiarkan untuk sesinya.

## 2026-11-08 · S-2026-11-08-zcode-izinloop

**Task:** T-115 (done)
**Yang dikerjakan:** chip mode izin tidak muncul untuk provider `openai_compat` (mis. DataByte), jadi loop Fungu selalu menanya tulis/jalankan tanpa bisa diatur. Kini mode izin per chat juga berlaku di loop Fungu.

- Baru: `main/agent/mode-izin.ts` (daftar mode sesi netral, dipakai Claude, commandcode, dan loop Fungu), `openai/alat.ts` + `keputusanIzin(mode, alat)`.
- Berubah: `openai/adapter.ts` (`modeIzin` + `aturModeIzin`, tolak mode Plan dengan `PESAN_TOLAK_RENCANA`), `pengelola-sesi.ts` (meneruskan `sesi.mode_izin`), `claude/izin-claude.ts` (mengekspor ulang dari modul baru), `chat/mode-izin.ts` (`DAFTAR_MODE_IZIN_LOOP`, `daftarModeIzin(jenis)`), `chat/PanelChat.tsx` (chip tampil untuk `openai_compat`, judul menyesuaikan).
- Test: 9 baru (`tests/agent/openai/alat.test.ts`, `adapter.test.ts`, `tests/chat/mode-izin.test.ts`); 755 lulus, 6 dilewati; typecheck/lint bersih.
  **Keputusan baru:** K-56.
  **Belum selesai / lanjut dari:** belum dilihat di jendela Electron nyata (buka chat DataByte → chip Manual/Auto/Accept edits/Plan muncul dan berlaku). Aplikasi perlu dijalankan ulang (`npm run dev` / shortcut Desktop) supaya chip baru tampil.
  **Catatan untuk sesi berikutnya:** sesi `zcode-gulirchat` (T-114) berjalan bersamaan dan commit `4ed3d0a` ikut membawa setengah perubahan `PanelChat.tsx` milik task ini (referensi `daftarModeIzin` tanpa import, `mode/izin.ts` belum ada) — commit `T-115` ini melengkapinya. Kalau mengerjakan `renderer/chat/` saat ada sesi lain di folder yang sama, commit file secara selektif (`git apply --cached`), jangan `git add` seluruh berkas.

## 2026-11-08 · S-2026-11-08-zcode-gulirchat

**Task:** T-114 (done)
**Yang dikerjakan:** keluhan user "sedang membaca ke atas, layar melompat ke bawah tiap agent memanggil tool atau menjawab" diperbaiki. Penyebabnya satu efek di `PanelChat.tsx` yang selalu menyetel `scrollTop = scrollHeight` begitu `items`, `jalan`, atau `memuat` berubah, jadi tiap delta teks dan kartu tool menyeret layar.

- Baru: `chat/gulir.ts` (`diDasar`, toleransi 24 px) + `tests/chat/gulir.test.ts` (4 test).
- Berubah: `chat/PanelChat.tsx` (`tempelBawah` ref, `onScroll` pada `.chat-aliran`, efek tempel jadi bersyarat, tempel dipaksa saat buka chat lain dan saat kirim pesan).
  **Keputusan baru:** –
  **Belum selesai / lanjut dari:** belum dicoba di jendela Electron nyata (gulir ke atas sambil agent menulis). Tampilan tidak berubah, jadi tidak ada mockup baru.
  **Catatan untuk sesi berikutnya:** perilaku yang disengaja: buka chat lain → langsung di bawah; kirim pesan → langsung di bawah. Selain itu posisi gulir milik user. Area `chat/` juga dipakai T-106 yang masih `doing`; perubahan ini hanya `PanelChat.tsx`, tidak menyentuh komposer.

## 2026-11-08 · S-2026-11-08-claude-kartutanya (lanjutan)

**Task:** T-113 (done)
**Yang dikerjakan:** kartu pertanyaan agent kini punya kotak "Tulis jawabanmu sendiri…" di bawah pilihan, supaya user bisa menjawab di luar pilihan agent.

- Berubah: `chat/Gelembung.tsx` (state `tulis`, textarea, Enter = lanjut/kirim), `chat/chat.css` (`.chat-tanya-bebas`), `chat/pesan.ts` (`jawabanPertanyaan`, `ringkasJawaban`), `tests/chat/pesan.test.ts` (+2 test), mockup `Fungu Kartu Pertanyaan.html`.
  **Keputusan baru:** –
  **Belum selesai / lanjut dari:** belum dilihat di jendela Electron nyata. Ringkasan setelah dijawab memisahkan ketikan dari pilihan dengan mencocokkan label; ketikan yang kebetulan sama persis dengan sebuah label akan tampil sebagai pilihan.
  **Catatan untuk sesi berikutnya:** jawaban ke CLI tetap satu string per pertanyaan (pilihan + ketikan dipisah koma), tanpa perubahan di main.

## 2026-11-08 · S-2026-11-08-claude-kartutanya

**Task:** T-110 (done)
**Yang dikerjakan:** kartu pertanyaan agent (`AskUserQuestion`) dirapikan sesuai mockup `design/acuan/Fungu Kartu Pertanyaan.html`: satu pertanyaan per layar dengan tab langkah, pilihan bertanda bulat/kotak, lencana "Disarankan", footer satu baris, ringkasan setelah dijawab.

- Berubah: `chat/Gelembung.tsx` (`KartuPertanyaan`), `chat/chat.css` (blok `.chat-tanya*` diganti), `chat/pesan.ts` (`pecahSaran`), `tests/chat/pesan.test.ts` (2 test).
  **Keputusan baru:** –
  **Belum selesai / lanjut dari:** belum dilihat di jendela Electron nyata (terang & gelap, auto-lanjut, pilih banyak). Pilihan "Other" (teks bebas) dari CLI belum ada di kartu; keterangan lama yang menyebut "lewat Other" masih bergantung pada agent.
  **Catatan untuk sesi berikutnya:** jawaban ke CLI tetap memakai label asli (termasuk akhiran "(Recommended)"); hanya tampilan yang memisahkannya. Area `chat/` juga dipakai T-106 (menu `/` dan `@`), bagian yang disentuh berbeda.

## 2026-11-08 · S-2026-11-08-claude-jejakui

**Task:** T-111 (done)
**Yang dikerjakan:** laporan "toast muncul saat klik beres di chat #11" tidak bisa dilacak karena kejadian UI tidak terekam. Kini renderer mencatat jejak UI ke log harian yang sama.

- Baru: `shared/jejak-ui.ts` (susun/baca pesan + `jejakUi()`), 2 berkas test.
- Berubah: `main/log/pasang.ts` (console renderer berawalan `[jejak-ui]` jadi entri INFO `ui chat #id`), `Kanvas.tsx` (catat teks toast dan penolakan `tandaiBeres`), `scripts/bedah-chat.js` (bagian jejak UI per chat + `--ui [N]`), AGENTS.md.
  **Keputusan baru:** –
  **Belum selesai / lanjut dari:** baru toast kanvas dan `tandaiBeres` yang tercatat. Aksi lain dan panel chat belum. Belum dicoba di jendela Electron nyata. Penyebab asli toast di chat #11 belum terbukti; build ini akan merekamnya kalau terulang.
  **Catatan untuk sesi berikutnya:** untuk laporan UI, jalankan `node scripts/bedah-chat.js <id>` lalu `--ui`. Jejak hanya berisi angka/boolean, jangan memasukkan isi chat. Jejak baru muncul setelah aplikasi di-build ulang (`npm run pasang`).

## 2026-11-08 · S-2026-11-08-claude-providers-json

**Task:** T-109 (done), T-112 (todo, baru)
**Yang dikerjakan:** config provider & model kini juga berupa berkas `providers.json` di folder data Fungu yang bisa diubah agent luar; API key tetap hanya di `rahasia.bin`.

- Baru: `main/provider-berkas/sinkron.ts` (murni) dan `pantau.ts` (pemantau berkas); `main/ipc/provider-masukan.ts` (validator dipindah dari `ipc/provider.ts`).
- Berubah: `ipc/provider.ts` (tulis ulang berkas setelah buat/ubah/hapus), `main/index.ts` (mulai pemantau), `app/README.md` (daftar folder).
- `tests/provider-berkas/sinkron.test.ts`: 13 test baru; 719 lulus, typecheck/lint/prettier bersih.
  **Keputusan baru:** K-55.
  **Belum selesai / lanjut dari:** belum dicoba di jendela Electron nyata (edit berkas saat app jalan). UI Pengaturan belum menyegarkan daftar otomatis saat berkas berubah (T-112). Perlu dokumentasi singkat di ARSITEKTUR.md bagian provider kalau user setuju formatnya.
  **Catatan untuk sesi berikutnya:** `providers.json` baru dibuat saat Fungu dijalankan dengan build ini (`npm run pasang` untuk exe terpasang). Working tree saat sesi ini penuh perubahan sesi lain (T-106 dkk., juga di TASKS/KEPUTUSAN), jadi commit hanya boleh memuat file milik T-109.

## 2026-11-08 · S-2026-11-08-claude-loginclaude

**Task:** T-108 (done)
**Yang dikerjakan:** chat gagal dengan "OAuth token revoked". Penyebabnya login `claude` CLI di mesin ini hilang (`claude auth status` → loggedIn false), bukan bug Fungu. Dibuat kartu login supaya user tidak perlu ke terminal.

- Mockup `design/acuan/Fungu Galat Login Claude.html`: v1 berparagraf ditolak user ("terlalu banyak teks"), v2 satu baris disetujui.
- `shared/login-claude.ts` (deteksi + tautan), `main/agent/claude/login.ts`, `main/ipc/login.ts`, kanal di `shared/ipc.ts` + `preload/index.ts` + `ipc/index.ts`.
- `renderer/chat/`: `KartuLoginClaude.tsx`, `login-claude.css`, `pesan.ts` (`jenis: 'login'`, `pesanBelumTerjawab`), `Gelembung.tsx`, `PanelChat.tsx` (hanya prop kartu).
- 14 test baru (`tests/agent/claude/login.test.ts`, tambahan `tests/chat/pesan.test.ts`); 704 lulus, typecheck/lint/prettier bersih.
- **Susulan (laporan user):** kartu terus "Menunggu login" padahal login beres, karena `claude auth login` tidak keluar (menunggu paste kode). Kini `login.ts` memeriksa `claude auth status` tiap 2 dtk dan menghentikan proses yang menggantung (+2 test, 706 total).
  **Keputusan baru:** K-54.
  **Belum selesai / lanjut dari:** belum diuji dengan login sungguhan di jendela Fungu: exit code 0 dari `claude auth login` dianggap berhasil dan belum terbukti. Exe terpasang perlu `npm run pasang` agar kartunya muncul. Tab terminal "Login Claude" (pembuka sesi ini) mungkin masih menunggu kode: user menyelesaikannya atau Ctrl-C.
  **Catatan untuk sesi berikutnya:** penanda galat auth ada di event `teks` (asisten sintetis), bukan di event `error`; event `hasil` ikut `is_error: true`, `terminal_reason: api_error`. Chat lain yang gagal karena token yang sama tidak ikut disegarkan otomatis (tiap chat punya kartunya sendiri).

## 2026-11-08 · S-2026-11-08-claude-kuncifolder

**Task:** T-107 (done)
**Yang dikerjakan:** folder kerja chat dikunci setelah chat berjalan; ganti folder dari panel chat dihapus.

- `main/ipc/sesi.ts`: tiap `sesi:kirim` menyalin folder efektif (warisan grup) ke `node.folder_kerja` chat bila kosong (snapshot).
- `main/ipc/node.ts`: `pastikanFolderBolehDiubah` menolak `folder_kerja` baru untuk chat yang punya sesi dan folder.
- `renderer/chat/PanelChat.tsx` + `chat.css`: chip folder jadi teks, `pilihFolder` dan state `folder` dibuang. Hanya bagian folder yang disentuh; file ini punya perubahan sesi lain yang belum di-commit.
- `renderer/kanvas/`: `Kartu.folderKunci` (`pohon.ts`, `aturan-tampil.ts`), `KartuNode.tsx` (chip bukan tombol), `MenuNode.tsx` + `Kanvas.tsx` (butir menu nonaktif "Terkunci"), `kanvas.css`.
- Typecheck, lint, 691 test bersih (1 test baru di `folder-kartu.test.ts`).
  **Keputusan baru:** K-53.
  **Belum selesai / lanjut dari:** belum dilihat di jendela nyata; guard `node:ubah` belum punya test (handler terikat `ipcMain`). "Lanjutkan di folder lain" (fork chat) belum dibuat; jadikan task baru bila user mau. Exe terpasang perlu `npm run pasang`.
  **Catatan untuk sesi berikutnya:** chat lama baru ter-snapshot pada pesan berikutnya, jadi sebelum itu folder grup masih memengaruhinya. Mockup tidak dibuat karena ini penghapusan kontrol, bukan tampilan baru.

## 2026-11-08 · S-2026-11-08-zcode-lampiran-izin

**Task:** T-103 (done), T-104 (done)
**Yang dikerjakan:** dua permintaan user di panel chat.

- **Lampiran (T-103).** Mockup `design/acuan/Fungu Lampiran dan Mode Izin.html`; user memilih simpan di folder data Fungu. Baru: `shared/lampiran.ts`, `main/agent/lampiran.ts`, `renderer/chat/lampiran-ui.ts`, `tests/shared/lampiran.test.ts`, `tests/agent/lampiran.test.ts`. Diubah: `ipc/sesi.ts` (kirim lampiran + sesi baru mewarisi mode izin), `agent/pengelola-sesi.ts` + `agent/claude/adapter.ts` (blok `image` di stdin, event `pesan_user` hanya berisi keterangan + thumbnail), `shared/tipe.ts`, `renderer/chat/PanelChat.tsx` (tempel Ctrl+V, tombol klip kertas, seret berkas, chip lampiran, antrean menyimpan lampiran), `komposer.ts`, `pesan.ts`, `Gelembung.tsx`, `chat.css`.
- **Mode izin di node (T-104).** Skema v9 (`node.mode_izin`, `db/schema.sql`, `db/migrasi`, `VERSI_SKEMA` 9), `db/node-repo.ts`, kanal `node:mode-izin`/`node:mode-izin-simpan`, preload, `ipc/node.ts`, `ipc/sesi.ts`, chip panel chat.
- 685 test lulus + 5 dilewati (sebelum sesi ini 666 lulus). Typecheck, lint, prettier, build bersih. Uji CLI asli: `claude -p --input-format stream-json` menerima blok `image` (jawaban "ok", biaya $0,0066). Uji asap Electron dengan `--user-data-dir` sementara: DB v9 terbentuk, log tanpa galat.
  **Keputusan baru:** K-51 (lampiran), K-52 (mode izin di grup).
  **Terpasang:** `npm run pasang` → `app/release/Fungu-Setup-0.1.0.exe`, dipasang diam-diam (`/S`) setelah Fungu yang berjalan ditutup (tidak ada chat `jalan`/`butuh_kamu` saat itu). DB user v8 → v9 sendiri saat aplikasi dibuka; log berisi `Fungu 0.1.0 mulai (terpasang)`.
  **Belum selesai / lanjut dari:** belum dicoba di jendela nyata untuk tempel/seret/unggah (hanya uji unit + CLI asli). Untuk provider non-Claude, gambar hanya disebut path-nya (belum dikirim sebagai `image_url`). Thumbnail lampiran tidak bisa diklik untuk pratinjau besar; berkas di balon juga belum bisa dibuka dari nama.
  **Catatan untuk sesi berikutnya:** lampiran ditulis ke `%APPDATA%/fungu/lampiran/<node_id>/` dengan awalan cap waktu; keterangan di event `pesan_user` memakai `lampiran: [{nama, mime, ukuran, jalur, gambar, thumb}]` dan `message.content` tetap teks asli ketikan user. Jangan kirim base64 penuh ke database. Sesi lain (`ikon-komposer`) sempat commit T-105 (chip tanpa emoji) saat sesi ini berjalan; komponen yang disentuh sesi ini sudah mengikuti K-50 (klip kertas memakai SVG).

## 2026-11-08 · S-2026-11-08-zcode-ikon-komposer

**Task:** T-105 (done)
**Yang dikerjakan:** user menilai chip komposer "terlalu banyak ikon". Audit `claude-design` menunjukkan masalahnya bukan jumlah, tapi tiga bahasa ikon bercampur (emoji berwarna, glyph teks, SVG asli). Sesuai pilihan user ("buang semua ikon chip"): `PilihChip.tsx` kehilangan prop `ikon`; `PanelChat.tsx` tidak lagi memasang `🤖` / `🧠` / ikon mode izin, dan membuang `💬` (kepala panel), `📁` (chip folder), `⚠️` (galat kirim); `mode-izin.ts` tidak lagi menyimpan `ikon`; `tests/chat/mode-izin.test.ts` disesuaikan. Mockup `design/acuan/Fungu Komposer Antrean.html` diperbarui lebih dulu, diperiksa lewat Chrome headless (terang, konsol bersih).
**Keputusan baru:** K-50
**Belum selesai / lanjut dari:** tema gelap mockup belum ditangkap (Chrome headless selalu terang tanpa klik tombol tema); perubahan hanya membuang emoji, warna chip tidak berubah. Emoji di gelembung percakapan (`Gelembung`, `TautanBerkas`, `Markdown`) sengaja dibiarkan.
**Catatan untuk sesi berikutnya:** `npm test` di sesi ini gagal 1: `tests/db/migrasi.test.ts` ("expected 9 to be 8") karena sesi `S-2026-11-08-zcode-lampiran-izin` menambah migrasi v9 `mode_izin` di `src/main/db/` yang belum di-commit dan test-nya belum diperbarui. Bukan dari T-105; jangan ikut di-commit dari sesi ini.

---

## 2026-11-08 · S-2026-11-07-claude-kamerapanel

**Task:** T-100 (done)
**Yang dikerjakan:** kamera kanvas ikut bergeser saat panel chat dibuka, ditutup, atau ditarik lebarnya. `kanvas/gestur.ts` (`sesuaikanUkuran`, murni), `kanvas/Kanvas.tsx` (`ResizeObserver` pada `elLayar`), test di `tests/kanvas/gestur.test.ts`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** belum dilihat di jendela Electron nyata. Kalau tween kamera (pas-layar) sedang berjalan persis saat panel membuka, pergeseran dari panel tertimpa tween itu; belum dihandel.
**Catatan untuk sesi berikutnya:** pergeseran memakai setengah selisih lebar (titik tengah layar tetap). Kalau user ingin isi bergeser penuh sebesar lebar panel (tepi kanan tetap terlihat), ganti `/ 2` di `sesuaikanUkuran`. Ada juga opsi memastikan chat yang dibuka tetap terlihat.

---

## 2026-11-08 · S-2026-11-08-claude-izinpilihan-menu

**Task:** lanjutan T-102 (selesai)
**Yang dikerjakan:** daftar mode izin disamakan dengan menu Claude (Auto, Manual, Accept edits, Plan, Bypass); izin-claude.ts, adapter.ts, mode-izin.ts, tes.
**Keputusan baru:** K-49 diperbarui (mode Bypass kini ada).
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** mode Auto bergantung pada ketersediaan di CLI user; Bypass tanpa tanya sama sekali.

## 2026-11-07 · S-2026-11-07-claude-izinpilihan

**Task:** T-101 (done), T-102 (done)
**Yang dikerjakan:** laporan "agent mengedit padahal kartu izin belum diklik" (chat #3) ternyata salah baca tampilan, bukan alat yang lolos. Bukti: disk tidak berubah saat kartu terbuka; CLI asli memproses Write/Edit paralel satu per satu dan hanya bertanya untuk yang terdepan. Aturan allow user (~/.claude/settings.json) tidak ada hubungannya. Perbaikan: item diff di `renderer/chat/pesan.ts` punya `keadaan`, `Gelembung.tsx` + `chat.css` menampilkannya redup dengan label "belum diterapkan" sampai `tool_result` datang. Tes baru di `tests/chat/pesan.test.ts` dan uji CLI asli di `tests/agent/claude/izin-asli.test.ts`.
**T-102 (pilihan izin, opsi A):** baru `renderer/chat/mode-izin.ts`, `tests/chat/mode-izin.test.ts`. Diubah: `claude/izin-claude.ts` (`pilihanDariSaran`, `barisJawabIzin` + `updatedPermissions`, `barisGantiMode`, `modeCliAwal`), `claude/adapter.ts` (`mintaIzinPilihan`, `aturModeIzin`), `izin/index.ts` (`pilihan`, `terus`), `pengelola-sesi.ts` (mode awal, `ubahModeIzin`), `ipc/sesi.ts` + `ipc/izin.ts` + preload, `chat/pesan.ts`, `Gelembung.tsx`, `PanelChat.tsx` (chip mode), `chat.css`.
**Keputusan baru:** K-49
**Belum selesai / lanjut dari:** belum dilihat di jendela Electron nyata (alur dibuktikan dengan CLI asli + test). Mode "Bebas" sengaja tidak ada. Saran `addRules` untuk Bash belum pernah teramati dari CLI asli (`git status` tidak minta izin); jalurnya hanya diuji dengan data buatan.
**Catatan untuk sesi berikutnya:** perbaikan T-101 dan T-102 belum terpasang di Fungu user (butuh `npm run pasang`, jangan saat ada chat jalan). Karena Edit paralel bertanya satu per satu, user melihat kartu muncul bergantian.

---

## 2026-11-07 · S-2026-11-07-claude-pasangcoba

**Task:** T-097, T-099 (uji nyata + dua perbaikan kecil; keduanya tetap done)
**Yang dikerjakan:** `npm run pasang` (installer `app/release/Fungu-Setup-0.1.0.exe`) lalu dipasang diam-diam (`/S`) ke `%LOCALAPPDATA%\Programs\fungu` setelah Fungu yang berjalan ditutup (tak ada chat yang sedang jalan). Diuji dengan instance terpisah (`--user-data-dir` sementara + `--remote-debugging-port`, skrip CDP di scratchpad): chat dibuat lewat API, kartu dan tombol diklik lewat DOM, layar ditangkap. Hasil: kartu izin Write muncul (status `butuh_kamu`, chip `#id` tampil), Boleh → `halo.txt` berisi `halo`, Jangan dulu → `tidak.txt` tidak dibuat; log berisi `Fungu 0.1.0 mulai (terpasang)`. Diubah: `main/log/pasang.ts` (`gagalMuatPerluDicatat`: ERR_ABORTED -3 bukan galat), `renderer/chat/chat.css` (path panjang di kartu izin turun baris), `tests/log/log.test.ts`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** Fungu yang terpasang dibangun SEBELUM dua perbaikan kecil di atas; `npm run pasang` berikutnya membawanya. Kartu izin memakai satu kartu per permintaan; `permission_suggestions` ("izinkan semua edit di sesi ini") belum dipakai. Pengendali uji ada di scratchpad sesi, bukan di repo.
**Catatan untuk sesi berikutnya:** `--user-data-dir` terpisah aman dipakai untuk uji nyata tanpa menyentuh `%APPDATA%\fungu`. Pasang tanpa dialog: tutup Fungu, jalankan installer dengan `/S`.

---

## 2026-11-07 · S-2026-11-07-claude-izinclaude

**Task:** T-099 (done)
**Yang dikerjakan:** jembatan izin untuk chat Claude (penyebab chat #3 tak bisa menulis kode). Baru: `main/agent/claude/izin-claude.ts`, `tests/agent/claude/izin.test.ts` (17 test), `tests/agent/claude/izin-asli.test.ts` (uji CLI asli, hanya jalan dengan `FUNGU_UJI_CLI_ASLI=1`). Diubah: `claude/adapter.ts` (`--permission-prompt-tool stdio`, `tanganiKontrol`, `tanyaIzinUser`, batalkan saat keluar/dihentikan), `izin/index.ts` (`id` opsional, `batalkanIzinPermintaan`), `docs/ARSITEKTUR.md`.
**Keputusan baru:** K-48.
**Belum selesai / lanjut dari:** kartu izin belum dilihat di jendela Electron nyata (alur sampai `izin_jawab` terbukti dengan CLI asli; tampilan kartunya dari T-033). `permission_suggestions` ("izinkan semua edit di sesi ini") belum dipakai: tiap Write/Edit/Bash akan bertanya satu per satu, bisa terasa cerewet.
**Catatan untuk sesi berikutnya:** setelah `npm run pasang`, minta agent menulis berkas di chat Claude: kartu "Boleh / Jangan dulu" harus muncul. Kalau chat lama masih membuka proses `claude` lama (tanpa flag baru), kirim pesan baru setelah memulai ulang aplikasi. Bug bawaan T-033: ditandai `done` padahal hanya terpasang di adapter `openai`.

---

## 2026-11-07 · S-2026-11-07-claude-namachat

**Task:** T-098 (done)
**Yang dikerjakan:** alur chat baru tanpa isian nama (opsi A dari mockup `design/acuan/Fungu Nama Chat Baru 3 Opsi.html`). Baru: `renderer/kanvas/judul-masuk.ts` (`judulBaruDatang`, `useJudulMasuk`), `tests/kanvas/judul-masuk.test.ts`. Diubah: `kanvas/Kanvas.tsx` (chat baru → fokus kotak pesan, kabar judul + "Ganti nama", klik 2× nama chat), `KartuNode.tsx` + `kanvas.css` (nama bawaan redup, animasi judul), `ToastUrungkan.tsx` (tombol aksi), `chat/PanelChat.tsx` + `chat.css` (`fokusAwal`, `onGantiNama`, nama redup), `shared/konstanta.ts` + `main/agent/claude/judul.ts` (nama bawaan dipakai bersama).
**Keputusan baru:** K-47.
**Belum selesai / lanjut dari:** nama sementara dari potongan prompt (ada di mockup) tidak dibuat; tombol "Urungkan" di kabar judul dibuang karena maknanya tidak jelas.
**Catatan untuk sesi berikutnya:** diuji di app nyata dengan `electron . --user-data-dir=<temp> --remote-debugging-port` (DB user tidak tersentuh); judul dari CLI asli datang ±10 detik setelah jawaban. Folder data uji ada di scratchpad sesi, aman dihapus.

---

## 2026-11-07 · S-2026-11-07-claude-logproses

**Task:** T-097 (done)
**Yang dikerjakan:** log diagnostik proses utama ke berkas. Baru: `main/log/` (`redaksi.ts`, `format.ts`, `log.ts`, `pasang.ts`), `tests/log/` (15 test). Diubah: `main/index.ts` (`mulaiLog` + `pasangLogProses` paling awal, `pasangLogJendela` per jendela), `app/README.md` (folder `log/` terdaftar), `scripts/bedah-chat.js` (`--log [N]`, entri log chat di laporan), `scripts/README.md`, `AGENTS.md`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** belum dicoba di jendela Electron nyata (hook console/proses hanya diuji dengan test + event palsu). `console.log` dan stdout agent sengaja tidak dicatat. Penyamaran rahasia berbasis pola, bukan jaminan mutlak.
**Catatan untuk sesi berikutnya:** setelah `npm run pasang`, buka aplikasi lalu `node scripts/bedah-chat.js --log 5` harus menampilkan baris `Fungu … mulai`. Sesi `namachat` punya perubahan belum di-commit di `KartuNode.tsx`, `kanvas.css`, `chat.css`, `judul.ts`, `konstanta.ts`; tidak ikut commit T-097.

---

## 2026-11-07 · S-2026-11-07-claude-idchat

**Task:** T-096 (done)
**Yang dikerjakan:** UI untuk menyalin ID chat agar bisa ditempel ke agent (pasangan `scripts/bedah-chat.js`, T-095). Mockup `design/acuan/Fungu ID Chat.html` disetujui user. Baru: `renderer/chat/id-chat.ts` (teks murni), `chat/salin.ts` (`salinTeks` dipindah dari `Markdown.tsx`), `chat/ChipIdChat.tsx`, `tests/chat/id-chat.test.ts`. Diubah: `kanvas/MenuNode.tsx` (aksi `salin-id`, `salin-agent` hanya untuk chat), `kanvas/Kanvas.tsx` (`salinIdChat` + toast), `chat/PanelChat.tsx` (chip), `chat/chat.css`, `chat/Markdown.tsx`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** belum dicoba di jendela Electron nyata (hanya typecheck, lint, 616 test). Panel chat tidak punya toast, jadi tanda salin hanya perubahan chip (mockup juga menampilkan toast). T-097 (log file proses utama) masih todo.
**Catatan untuk sesi berikutnya:** `design/README.md` punya tiga baris mockup dari sesi lain yang belum di-commit; hanya baris `Fungu ID Chat.html` yang ikut commit T-096.

---

## 2026-11-07 · S-2026-11-07-claude-bedahchat

**Task:** T-095 (done); T-096, T-097 ditambah (todo)
**Yang dikerjakan:** mekanisme agar agent bisa memeriksa chat Fungu user secara internal. Baru: `scripts/bedah-chat.js` (salin DB + wal/shm ke folder sementara, baca read-only, cetak info chat, event `error`, dan N event terakhir diringkas). Diubah: `scripts/README.md`, `AGENTS.md` (aturan "Debug chat di Fungu"), `docs/TASKS.md`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** user belum punya cara melihat/menyalin id chat di UI (T-096, butuh mockup); belum ada log file proses utama (T-097). Ringkasan event `thinking` kadang jatuh ke JSON mentah.
**Catatan untuk sesi berikutnya:** saat uji, chat #3 ("Viewport node tidak geser saat panel chat dibuka") berakhir dengan "izin tulis ke gestur.ts ditolak". Kemungkinan masalah alur izin/mode_izin; belum diselidiki. Satu folder `fungu-bedah-*` sisa uji gagal mungkin masih ada di folder temp, aman dihapus.

---

## 2026-11-06 · S-2026-11-06-claude-judulchat

**Task:** T-094 (done)
**Yang dikerjakan:** judul chat otomatis. Baru: `main/agent/claude/judul.ts` (prompt, pembersih, panggilan CLI), `main/agent/judul-otomatis.ts` (pendengar event `hasil`). Diubah: `main/index.ts` (pasang + siaran), `shared/ipc.ts` + `preload/index.ts` (`node:berubah`, `node.dengarkanBerubah`), `renderer/kanvas/Kanvas.tsx` (perbarui nama). Test `tests/agent/judul.test.ts` (613 total).
**Keputusan baru:** K-46.
**Belum selesai / lanjut dari:** belum dicoba dengan CLI asli: `claude` di mesin ini menjawab "OAuth session expired" saat dites, jadi hanya diuji dengan proses palsu. Provider lain tidak dapat judul otomatis.
**Catatan untuk sesi berikutnya:** kirim pesan pertama di chat baru ("Chat baru") dan lihat nama berganti beberapa detik setelah jawaban selesai. Kalau tidak berganti, cek login `claude`.

---

## 2026-11-06 · S-2026-11-06-claude-temasistem

**Task:** T-093 (done)
**Yang dikerjakan:** tema mengikuti sistem. `tema/tema.ts` (`temaSistem`), `tema/pasang-tema.ts` (`bacaTema`, `ikutiTemaSistem`), `main.tsx`, `BarAtas.tsx` (tombol tema dihapus), `main/index.ts` + `shared/konstanta.ts` (`WARNA_LATAR_GELAP`), test `tema.test.ts`. Lima mockup T-090/T-092 diubah ikut sistem; aturan ditambah di `AGENTS.md`.
**Keputusan baru:** K-45.
**Belum selesai / lanjut dari:** CSS `.kan-seg` di `bar-atas.css` kini tak dipakai. Mockup lama (Node Tree, Kelola Node, dll.) masih punya tombol tema.
**Catatan untuk sesi berikutnya:** perubahan tema saat app terbuka belum teruji otomatis; pengaturan OS gelap sudah terbukti memasang `data-theme='gelap'`.

---

## 2026-11-06 · S-2026-11-06-claude-ukurannode

**Task:** T-092 (done)
**Yang dikerjakan:** ukuran kartu diatur dengan mouse. Mockup `design/acuan/Fungu Ukuran Node.html`. DB: `schema.sql` + migrasi v8 (`node.lebar/tinggi`), `node-repo.ts`, `ipc/node.ts` (validasi), `shared/tipe.ts`, `shared/konstanta.ts`. Renderer: `kanvas/ukuran-node.ts` (murni), `ukur-teks.ts` (ukur teks nyata + `hitungBaris`), `tata-letak.ts` (lebar 300, `tinggiIsi`, `ruangJudul`), `KartuNode.tsx` (8 pegangan, `min-height`), `Kanvas.tsx` (tarik, simpan, reset), `kanvas.css` (nama turun baris, pegangan, `margin-top:auto` baris bawah). Test: `ukuran-node.test.ts`, repo, tata letak disesuaikan (601).
**Keputusan baru:** K-44.
**Belum selesai / lanjut dari:** anak-anak baru bergeser setelah tarikan dilepas (selama menarik hanya kartu itu yang berubah); belum dicoba di tema gelap setelah resize dan pada grup dilipat.
**Catatan untuk sesi berikutnya:** `dblclick` tidak bisa dipakai di pegangan karena pointer ditangkap kanvas; reset memakai deteksi tekan ganda 400 ms. `PanelChat.tsx`, `TautanBerkas.tsx`, `ipc/berkas.ts` masih punya perubahan sesi lain yang tidak ikut commit.

---

## 2026-11-06 · S-2026-11-06-claude-flowchat

**Task:** T-090 (done)
**Yang dikerjakan:** alur bikin node/chat diringkas. Mockup: `design/acuan/Fungu Alur Bikin Node.html`, `Fungu Ikon Hover 3 Opsi.html` + `v2`, `Fungu Teks Panjang.html`. Kode: `kanvas/KartuNode.tsx` (baris bawah chip + ikon aksi, tooltip), `ikon-kartu.tsx`, `KotakPilih.tsx` (baru), `Kanvas.tsx` (klik 2× kartu grup = chat, popup node baru, multi-select, aksi massal), `DialogKelola.tsx` (`DialogFolderBaru`, pindah/hapus banyak), `MenuNode.tsx` (buang "Jadikan chat"), `kelola-node.ts` (`potongTengah`, `daftarTujuan` banyak, `hitungIsiChat`), `tata-letak.ts` (semua kartu punya baris bawah, lebar min 300), `kanvas.css`, `main/ipc/node.ts` (tolak chat tanpa induk). Test lama disesuaikan, 592 lulus.
**Keputusan baru:** K-43.
**Belum selesai / lanjut dari:** dialog folder Windows asli belum diklik sampai Simpan (tidak bisa diotomatisasi); pindah/hapus/arsip massal belum dicoba dengan data nyata; ikon "beres" di kartu chat hanya muncul bila chat sudah punya sesi.
**Catatan untuk sesi berikutnya:** `PanelChat.tsx`, `TautanBerkas.tsx`, `ipc/berkas.ts` punya perubahan belum di-commit dari sesi lain; tidak ikut commit T-090. Kanal `node:jadikan-chat` sudah tak dipakai UI, boleh dibuang. Susulan setelah dicek visual: kelas ikon kartu semula `kan-ikon` bentrok dengan ikon bar atas (merusak ikon Pengaturan), sekarang `kan-aksi-kartu`; chip folder tanpa garis; ringkasan "Belum ada pesan." dibuang; kartu chat tanpa ringkasan lebih pendek (74). Mockup `Fungu Alur Bikin Node.html` sempat rusak (fungsi `tengah` hilang) dan sudah diperbaiki.

---

## 2026-11-06 · S-2026-11-06-claude-sumberinduk

**Task:** T-091 (done)
**Yang dikerjakan:** pilihan provider/model/effort terakhir disimpan di grup induk. Skema v7 (`node.sumber_*`, `schema.sql`, `migrasi/index.ts`), `node-repo.ts` (`ambilSumberTerakhir`, `simpanSumberTerakhir`), kanal `node:sumber-terakhir` (`shared/ipc.ts`, preload, `ipc/node.ts`), `ipc/sesi.ts` mencatat saat kirim, `komposer.ts` `sumberAwal(…, induk)`, `PanelChat.tsx` memuatnya. Test di `node-repo.test.ts`, `komposer.test.ts`, `migrasi.test.ts`.
**Keputusan baru:** –
**Belum selesai / lanjut dari:** pilihan baru tercatat saat pesan dikirim, bukan saat dropdown diganti.
**Catatan untuk sesi berikutnya:** `PanelChat.tsx` juga punya perubahan belum di-commit dari sesi lain (chip folder warisan); hanya bagian sumber yang ikut commit T-091.

---

## 2026-11-06 · S-2026-11-06-claude-menukanvas

**Task:** T-089 (done)
**Yang dikerjakan:** menu kanvas dirapikan. Mockup `design/acuan/Fungu Menu Kanvas.html` (disetujui). Baru: `kanvas/BarAtas.tsx`, `bar-atas.css`, `ikon.tsx`, `saringan.ts` (+ `jumlahAktif`, test `app/tests/kanvas/saringan.test.ts`). Diubah: `Kanvas.tsx` (pasang `BarAtas`, daftar `closest` jadi `.kan-ctl`), `ChipKuota.tsx` (ikon + persen + batang mini), `kanvas.css` (buang crumbs/chip/alat lama, legenda tanpa kotak). Dihapus: `SaringanKanvas.tsx`, `tema/TombolTema.tsx`.
**Keputusan baru:** K-42.
**Belum selesai / lanjut dari:** tombol Butuh kamu belum dilihat menyala dengan chat butuh_kamu sungguhan. `labelTema`/`judulTema`/`temaBerikut` di `tema/tema.ts` kini tidak dipakai UI (masih ada test), boleh dibuang.
**Catatan untuk sesi berikutnya:** `Kanvas.tsx`, `TautanBerkas.tsx`, `ipc/berkas.ts` punya perubahan belum di-commit dari sesi lain sebelum sesi ini; yang ikut ter-commit hanya `Kanvas.tsx` (termasuk `gayaTitik` milik sesi lain).

---

## 2026-11-06 · S-2026-11-06-claude-mermaid

**Task:** T-083 (done)
**Yang dikerjakan:** diagram Mermaid di jawaban AI. `app/src/renderer/chat/DiagramMermaid.tsx`, `diagram-mermaid.ts`, `Markdown.tsx` (`PreAtauDiagram`, `KonteksHidup`), `chat.css`, test `app/tests/chat/diagram-mermaid.test.ts`, dependensi `mermaid@11`, mockup `design/acuan/Fungu Format Jawaban.html`.
**Keputusan baru:** K-41 (CSP tidak perlu dilonggarkan).
**Belum selesai / lanjut dari:** diagram belum bisa diklik untuk pratinjau besar/zoom, belum ada tombol salin kode sumber. Bundel renderer bertambah chunk Mermaid (±1 MB per chunk besar, dimuat malas).
**Catatan untuk sesi berikutnya:** menutup app uji jangan pakai `taskkill /IM electron.exe` (mematikan Electron lain); cari proses lewat `--user-data-dir` lalu `Stop-Process` per PID.

---

## 2026-11-06 · S-2026-11-06-claude-antrean

**Task:** T-088 (done; sempat bernomor T-086, bentrok dengan sesi aksigambar)

**Yang dikerjakan:** komposer panel chat. Mockup `design/acuan/Fungu Komposer Antrean.html` (disetujui). `PanelChat.tsx`: tombol bulat Kirim/Hentikan + chip di dalam satu bingkai kotak, daftar antrean di atas kotak (ubah/batal/sisipkan), hint tombol; `komposer.ts`: `aksiEnter`, `bisaSisip`, `tambahAntre/ubahAntre/buangAntre`, `saatnyaKirimAntre`; `chat.css` hanya blok komposer. Diuji CLI Claude asli lebih dulu (lihat K-40), lalu app Electron nyata lewat CDP: antre 2 pesan terkirim berurutan, Ctrl+Enter menulis ke proses hidup.

**Keputusan baru:** K-40
**Belum selesai / lanjut dari:** antrean hanya di memori panel (hilang bila panel ditutup); kalau perlu bertahan, pindahkan ke main. Opencode/commandcode hanya antre. Penyisipan di tengah tool belum dilihat dengan mata (hanya tanpa tool).
**Catatan untuk sesi berikutnya:** worktree butuh `npm ci` + `node node_modules/electron/install.js` (skrip pasang diblokir). `src/main/ipc/berkas.ts` gagal `prettier --check` sejak sebelum sesi ini (bukan dari T-088).

---

## 2026-11-06 · S-2026-11-06-claude-aksigambar

**Task:** T-086 (done), T-087 (done)

**Yang dikerjakan:** ikon Unduh + Explorer di pojok gambar (`chat/AksiGambar.tsx`, `Markdown.tsx`, `chat.css`). Mockup 4 opsi gambar scratchpad: `design/acuan/Fungu Gambar Aksi dan Scratchpad.html`; user memilih C → kartu Izinkan (T-087, K-39): `main/ipc/izin-luar.ts`, kanal `berkas:izinkan`, `GaleriLuar`/`KartuGambarLuar` di `Markdown.tsx`.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** dialog simpan asli dan klik Explorer belum dicoba sungguhan. Izin hilang saat Fungu ditutup (sengaja); kalau ingin permanen, simpan di DB lewat main.
**Catatan untuk sesi berikutnya:** sesi lain mengerjakan komposer panel chat (antrean/steer, tombol kirim di dalam kotak); jangan bentrok di `chat.css`.

---

## 2026-11-06 · S-2026-11-06-zcode-mdgambar (tampilan)

**Task:** T-085 (done)

**Yang dikerjakan:** permintaan "perbaiki tampilannya" (semua bagian gambar, validasi terang & gelap). Tangkapan app nyata di dua tema menunjukkan tombol pratinjau dan tombol ▾ chip berlatar putih di tema gelap: `<button>` tanpa reset (mockup punya reset global, app tidak). Perbaikan di `chat.css`: reset tombol, varian `.utama`, `.chat-md-grup`; kepala pratinjau disusun ulang di `Markdown.tsx`; keterangan gambar dipusatkan; label galeri sans; ubin 88px; area gambar hasil tool; keterangan hasil tool = ringkasan tool (`Gelembung.tsx` → `GambarHasilAlat keterangan`). Mockup disinkronkan.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** Unduh sampai dialog simpan asli belum dicoba; agent Claude sungguhan belum diuji membaca gambar.
**Catatan untuk sesi berikutnya:** reset `<button>` global kini ada di `tema/dasar.css` (sama dengan mockup), jadi tombol tanpa gaya sendiri tidak lagi putih di tema gelap; kelas tombol tetap boleh mengatur gayanya sendiri. Uji tampilan selalu di dua tema: tema di app = atribut `data-theme='gelap'` pada `<html>`.

---

## 2026-11-06 · S-2026-11-06-claude-modelcli

**Task:** T-085 (done)

**Yang dikerjakan:** (1) Haiku tidak menampilkan pilihan effort karena aturan lama di `komposer.ts`; Haiku 5.5 ternyata mendukungnya, aturan dihapus. (2) Dropdown model hanya alias tanpa versi. Sekarang daftar diambil dari CLI: `app/src/main/agent/claude/daftar-model.ts` (permintaan `initialize`, cache), kanal `provider:model-claude` (`shared/ipc.ts`, `preload`, `main/ipc/provider.ts`), tipe `ModelClaude` (`shared/tipe.ts`), `komposer.ts` + `PanelChat.tsx` memakai daftar itu dengan alias lama sebagai cadangan. Tes: `tests/agent/claude/daftar-model.test.ts`, `tests/chat/komposer.test.ts`. Diuji dengan CLI asli: 12 model dalam ±1,5 dtk.

**Keputusan baru:** K-38
**Belum selesai / lanjut dari:** tampilan dropdown di jendela Electron belum dicek dengan mata. Provider `cli_claude_custom` tetap memakai daftar model miliknya sendiri.
**Catatan untuk sesi berikutnya:** nilai alias (`opus`) selalu menunjuk versi terbaru; model lama berupa nama penuh. Chat lama yang menyimpan nama penuh di luar daftar tetap tampil dan memakai 5 level effort.

---

## 2026-11-06 · S-2026-11-06-zcode-mdgambar (lanjutan)

**Task:** T-084 (done)

**Yang dikerjakan:** temuan dari uji user: agent diminta menampilkan gambar, tapi hanya menulis path dan membaca gambar lewat tool Read, jadi tidak ada `![]()`. Dibandingkan dengan ZCode (`docs/ui/shared-image-preview-dialog.md`, `assistant-preview-cards.md`), lalu dikerjakan **C** (gambar hasil tool jadi thumbnail di kartu tool: `pesan.ts` `gambarDariHasilAlat`, `Markdown.tsx` `GambarHasilAlat`, `Gelembung.tsx`) dan **A** (path gambar dalam folder kerja jadi thumbnail: `galeri-gambar.ts` `gambarDariJalurDalamBlok`, `Markdown.tsx` `GaleriJalur`). 566 test; uji Electron nyata lulus.

**Keputusan baru:** – (tambahan di K-37)
**Belum selesai / lanjut dari:** B (petunjuk ke agent) tidak dikerjakan. Dialog simpan asli belum dicoba.
**Catatan untuk sesi berikutnya:** path absolut di luar folder kerja tetap tidak tampil (beda dengan ZCode); kalau user ingin itu, butuh kanal main yang membaca berkas lalu mengirim `data:` dengan izin per berkas, bukan melonggarkan CSP. Jebakan: heredoc/Python di Windows menelan backslash; tulis path Windows di test dengan `String.raw`, dan skrip bantu lewat file.

---

## 2026-11-06 · S-2026-11-06-zcode-mdgambar

**Task:** T-081 (done)

**Yang dikerjakan:**

- **Murni:** `shared/gambar.ts` (data URL, ekstensi/MIME, nama berkas, batas 32 MB), `main/ipc/gambar-aturan.ts` (`siapkanGambar`, memakai `selesaikanBerkas` dari T-082), `renderer/chat/galeri-gambar.ts` (klasifikasi sumber, perapatan gambar berurutan, zoom, nomor galeri).
- **Kanal `berkas:unduh-gambar`** (`shared/ipc.ts` → `preload` → `main/ipc/berkas.ts`): dialog simpan, hasil `batal`/`tersimpan`/`gagal`.
- **UI** di `Markdown.tsx` + `chat.css`: `GaleriGambar`, `GambarSatu`, `PratinjauGambar` (zoom, geser, ‹ ›, Unduh, Esc). Mockup `design/acuan/Fungu Format Jawaban.html` diperbarui.
- Test baru: `tests/shared/gambar.test.ts`, `tests/ipc/gambar-aturan.test.ts`, `tests/chat/galeri-gambar.test.ts`. Total **560** lulus; typecheck, lint, build bersih.

**Keputusan baru:** K-37
**Belum selesai / lanjut dari:** hanya dialog simpan asli (klik Unduh sampai berkas tertulis) yang belum dicoba. Uji jendela Electron nyata sudah: galeri, `file://`, zoom/geser/‹ ›/Esc, penolakan kanal. Bug ditemukan & diperbaiki: `react-markdown` membuang `src` `data:` → `urlTransform`. Dua catatan kecil sudah dibereskan: keterangan gambar kini di baris sendiri di bawah bilah pratinjau (judul tak terpotong), dan pesan "di luar folder kerja chat" tidak lagi berakhiran "tidak dibuka". Zoom tetap dipertahankan saat pindah gambar (hanya geseran yang direset).
**Catatan untuk sesi berikutnya:** `img-src` tidak perlu diubah. Berikutnya: T-083 (Mermaid, uji CSP dulu).

---

## 2026-11-05 · S-2026-11-05-zcode-mdberkas

**Task:** T-082 (done)

**Yang dikerjakan:**

- **Kanal baru `berkas:buka`** (`shared/ipc.ts` → `preload` → `main/ipc/berkas.ts`). Payload: `node_id`, `path`, `baris?`, `mode` (`editor` | `explorer`), `editor?` (perintah pilihan user). Balasan `{ cara: 'editor' | 'explorer' | 'sistem', path }`.
- **`shared/berkas.ts` (murni, dipakai renderer dan main).** `bacaTautanBerkas` mengenali path di `href`: absolut Windows (`C:\…`, `C:/…`), posix (`/…`), atau relatif yang jelas berisi folder (`src/main/index.ts`), boleh berakhiran `:12`, `:12:5`, atau `#L12`; membuka `%20` dan membuang kurung autolink. Ditolak: URL berskema (`http:`, `mailto:`, `fungu:`), jangkar `#…`, nama berkas tanpa folder (`README.md`), path berakhir pemisah, dan karakter `<>"|?*`. Mode `ketat` (untuk kode sebaris) masih minta nama berkasnya ada titik atau nomor baris. `diDalamFolder` membandingkan pemisah yang diseragamkan + drive huruf kecil, tidak peka huruf besar/kecil untuk path Windows, dan tidak tertipu folder tetangga (`/a/proyek-lain` vs `/a/proyek`). `gabungJalur` menyelesaikan `..` tanpa menelan akar.
- **Validasi di main** (`main/ipc/berkas-aturan.ts`, murni + `selesaikanBerkas`): folder kerja dari view `node_folder` wajib ada dan lolos `validasiFolderKerja` (K-20); path relatif diselesaikan terhadap folder itu, path absolut diterima hanya bila masih di dalamnya; berkas harus ada dan `isFile()`; `realpath` keduanya dicek ulang supaya symlink tidak melarikan diri. Pesan galat menyebut path asli seperti yang ditulis agent (`BerkasError` dengan kode `folder`/`di_luar`/`tidak_ada`/`bukan_berkas`/`jalur`/`gagal`).
- **Editor**: `PERINTAH_EDITOR_BAWAAN = ['code', '-g']`, perintah user dipecah jadi argv (`pecahPerintahEditor`: maks 4 token, tanpa karakter shell, isian aneh kembali ke bawaan, bukan menolak). Program dicari seperti shell Windows tapi tanpa shell: `cariProgram` menelusuri `PATH` × `PATHEXT`, lalu `exeDariShim` menerjemahkan `bin\code.cmd` → `Code.exe` di folder atasnya — Windows tidak bisa `spawn` `.cmd` tanpa `shell: true` (terbukti: `spawn('code')` di mesin ini `ENOENT` karena PATH hanya punya `code.cmd`). Dijalankan `spawn(exe, argv, { detached, stdio: 'ignore', windowsHide })`, menunggu `spawn`/`error`, lalu `unref()`. Gagal/tidak ketemu → `shell.openPath`. Explorer → `shell.showItemInFolder`.
- **Renderer**: `Markdown.tsx` dapat dua konteks kecil (`KonteksBerkas`, `KonteksBlokKode`) dan dua komponen modul-level (`TautanA`, `Kode`) supaya identitas komponennya tetap saat streaming. Path di tautan `a` jadi chip; **kode sebaris yang isinya persis path juga jadi chip** (agent hampir selalu menulis path di backtick, dan teks biasa tidak pernah jadi tautan di GFM) — dicatat sebagai tambahan di luar rancangan papan. Blok kode tetap utuh karena `BlokKode` membungkus `<pre>` dengan `KonteksBlokKode` (kelas `language-*` tetap diteruskan). Chip: klik = editor, klik kanan = Explorer, `▾` = menu (buka editor, Explorer, **Ubah perintah editor…** dengan isian + Simpan). Path di luar folder kerja diberi kelas `.luar` (merah, garis putus-putus), tooltip "Di luar folder kerja chat…", dan kliknya berhenti di renderer. Preferensi editor di `localStorage` (`fungu:perintah-editor`) lewat `chat/berkas-chat.ts` — tidak ada kolom DB/skema baru.
- **Prop `folderKerja`** mengalir `Kanvas.tsx` (`cariFolder` pada pohon) → `PanelChat` → `Gelembung` → `IsiMarkdown`, jadi penanda "di luar folder" memakai folder efektif termasuk warisan grup, bukan hanya `node.folder_kerja`.
- Gaya chip/menu di `chat.css` (token tema, ikut terang/gelap, animasi 0,4 dtk dimatikan saat `prefers-reduced-motion`).

**Keputusan baru:** K-36

**Belum selesai / lanjut dari:** tidak ada yang tersisa. **Terbukti di aplikasi hasil build** (jendela tersembunyi, `--user-data-dir` temp, DB baru, folder kerja temp): (1) lewat kanal asli — `../luar.ts` ditolak "di luar folder kerja", path absolut di luar ditolak, berkas hilang ditolak, folder ditolak ("bukan berkas"), chat tanpa folder ditolak; `src/a.ts` baris 3 **diterima** dan menghasilkan `cara: 'editor'` (memakai `editor: 'cmd /c exit'` supaya tidak ada editor yang benar-benar terbuka). (2) di DOM panel chat — `src/a.ts:3` di backtick jadi chip berlabel `src/a.ts` + `:3`; `[berkas luar](../luar.ts)` jadi chip `.luar`; `dan/atau` tetap `<code>` biasa; isi blok kode tetap di dalam `<pre>` tanpa chip; `https://example.com/x` tetap `<a target="_blank">`; klik chip luar hanya menampilkan "Di luar folder kerja chat, jadi tidak dibuka."

**Catatan untuk sesi berikutnya:** (1) `spawn` tanpa shell memang tidak bisa menjalankan `.cmd/.bat` — jangan "diperbaiki" dengan `shell: true`. Kalau suatu editor punya shim dengan nama berbeda dari `.exe`-nya (bukan pola `bin\x.cmd` → `x.exe`), tambahkan ke `exeDariShim`, jangan longgarkan aturannya. (2) Chip hanya muncul untuk path berisi folder; `README.md` sendirian sengaja tidak dijadikan chip. (3) Mockup `design/acuan/Fungu Format Jawaban.html` **tidak** diperbarui (deviasi disetujui di instruksi task: tampilannya cuma chip kecil di dalam teks); kalau nanti chip dirombak, buat mockup dulu.

## 2026-11-05 · S-2026-11-05-zcode-mdtabel

**Task:** T-080 (done)

**Yang dikerjakan:**

- **Toolbar di kepala tabel** (`chat/Markdown.tsx` → `Tabel`), mengikuti pola `BlokKode`: label `Tabel · N kolom · M baris`, tombol **Salin**, **Unduh CSV**, dan **⤢** pratinjau. Tombol kecilnya dipakai bersama: `.chat-md-blok-tombol` diganti nama jadi **`.chat-md-tombol`** (dipakai juga oleh kepala blok kode), dan komponen `TombolSalin` + `salinTeks` diangkat supaya satu pola "Tersalin" untuk keduanya.
- **`chat/tabel-rapi.ts` (baru, murni, 14 test).** `bacaTabel(node)` membaca simpul `hast` yang **sudah diberikan `react-markdown`** lewat prop `node` pada komponen `table` — jadi tidak ada parse ulang teks markdown. Baris diambil dari `thead`/`tbody`, tiap sel dari `th`/`td`, teks di dalam `code`/`strong`/`a` ikut, `<br>` jadi spasi, spasi berlebih dirapatkan, baris yang selnya kurang digenapkan. `markdownDariTabel` menulis GFM utuh (kepala + pemisah `| --- |` + semua baris, pipa di dalam sel di-escape `\|`), `csvDariTabel` membungkus **semua** sel dengan kutip ganda, `"` → `""`, akhir baris CRLF + satu CRLF penutup, dan `namaBerkasCsv(saat)` memberi nama `fungu-tabel-YYYYMMDD-HHMM.csv`.
- **Unduh CSV** lewat Blob + anchor `download` di renderer, tanpa kanal main baru; kegagalan dibungkus `try` supaya tidak melempar ke UI.
- **Kepala tabel lengket.** Badan tabel jadi wadah gulir sendiri (`max-height: 340px`, `overflow: auto`), `thead th` diberi `position: sticky; top: 0` plus latar **solid** (`--hover`) dan `box-shadow: inset 0 -1px 0 var(--line)` — `border-collapse` tidak selalu menggambar batas sel lengket. Tabel pendek tidak berubah tampilannya; yang panjang bergulir dua arah dengan kepala menempel.
- **Pratinjau besar** = dialog `position: absolute; inset: 0` **di dalam panel chat**, dirender **di luar** bingkai `.chat-md-tabel` (bingkai itu `overflow: hidden`). Bertumpuk penuh pada panel karena `.chat-panel` sudah `position: relative` dan leluhurnya tidak ber-`position`. Isinya `<table>{children}</table>` (elemen yang sama, digambar ulang), bisa digeser dua arah, kepala tabelnya juga lengket.
- **Esc hanya menutup pratinjau.** Pendengar `keydown` dipasang di **fase capture** dengan `stopPropagation()`; tanpa itu pintasan Esc kanvas ikut jalan dan panel chat-nya ikut tertutup (tertangkap saat uji jendela nyata — versi pertama benar-benar menutup chat).
- Mockup `design/acuan/Fungu Format Jawaban.html` diperbarui: tabel 3 kolom × 8 baris berkepala tombol + wadah gulir 190 px, dialog pratinjau di dalam panel (tombol ⤢ membuka, Esc/klik latar menutup), dua tema.

**Keputusan baru:** K-35

**Belum selesai / lanjut dari:** tidak ada yang tersisa di sisi kode. **Belum diverifikasi secara visual**: tangkapan layar jendela tersembunyi mengembalikan frame lama (Chromium tidak melukis ulang saat jendela tidak pernah ditampilkan, walau `transition`/`animation` dimatikan), jadi warna dan bentuk diperiksa lewat `getComputedStyle` — kepala tabel solid `rgb(244,239,230)` di terang dan `rgb(51,51,51)` di gelap, garis bawah ikut `--line`, `position: sticky` di keduanya. Yang belum dicoba: tabel dengan pipa `\|` di dalam sel, tabel super lebar di panel sempit, dan tema gelap dilihat mata.

**Catatan untuk sesi berikutnya:** uji asap memakai aplikasi hasil build yang dijalankan dengan `--user-data-dir` sementara + jendela disembunyikan (pola lama, skripnya sementara dan tidak masuk repo). Jebakan yang ketemu: (1) di jendela tersembunyi **transisi CSS tidak pernah jalan**, jadi lebar panel tetap 0 dan ukuran ikut 0 — matikan transisi (`transition: none`) saat mengukur; (2) `fetch()` ke URL `blob:` diblokir CSP `connect-src`, jadi isi CSV diperiksa dari objek `Blob` yang ditangkap, bukan lewat fetch; (3) `window.dispatchEvent(new KeyboardEvent('keydown'))` membuat `e.target = window` dan meledak di `e.target.closest(...)` milik kanvas — pakai `document.body`. Kalau nanti ingin uji visual sungguhan, satu-satunya jalan adalah jendela dengan `webPreferences.offscreen` atau jendela yang ditampilkan sesaat.

## 2026-11-05 · S-2026-11-05-zcode-mdrapi

**Task:** T-079 (done)

**Yang dikerjakan:**

- **`chat/markdown-rapi.ts` → `rapikanSetengahJadi(teks)`** (murni, idempoten): perapian markdown yang belum selesai saat jawaban mengalir. Menutup pagar blok kode (` ``` ` / `~~~`) yang belum ditutup, menggenapkan `**` dan `~~` yang jumlahnya ganjil (termasuk yang baru setengah diketik, `**tebal*` → `**tebal**`), melengkapi tabel GFM yang belum punya baris pemisah `| --- |`, dan menggenapkan jumlah sel baris terakhir tabel yang masih setengah. Satu lintasan baris (tanpa pola bersarang, aman dipanggil tiap render), jalur cepat kalau teks tidak punya penanda apa pun, dan tidak pernah menyentuh isi blok kode maupun rumus blok `$$…$$`.
- Penutup penekanan ditempel di **baris teks terakhir di luar kode dan rumus**, bukan di ujung teks — kalau ditempel di ujung, `**` bisa masuk ke dalam blok kode atau menempel di pembatas `$$` dan merusaknya.
- **`Markdown.tsx`**: `IsiMarkdown` dapat prop `hidup` (default `false`); perapian hanya jalan saat `hidup`, setelah `rapikanMathBlok`. **`Gelembung.tsx`**: balon `teks` mengirim `hidup={item.id === ID_HIDUP}` — pesan yang sudah utuh tetap lewat jalur lama, jadi riwayat tidak berubah saat digambar ulang.
- Penekanan tunggal `*` dan `_` sengaja dilewati (bentrok dengan butir daftar dan `snake_case`).
- **12 test baru** di `tests/chat/markdown-rapi.test.ts` (pagar terbuka, `**`/`~~` ganjil, tabel tanpa pemisah, tabel setengah baris, isi kode utuh, penutup tidak jatuh ke kode/rumus, penutup menempel di baris yang benar, idempoten, teks utuh tidak berubah, pipa dalam kode sebaris). File itu sekarang 19 test; total **465 test**. `typecheck`, `lint`, dan `build` bersih.

**Keputusan baru:** K-34

**Belum selesai / lanjut dari:** tidak ada yang tersisa di sisi logika. **Belum diverifikasi di jendela nyata**: hasilnya belum dilihat langsung saat streaming (tidak ada DOM test karena test di repo berjalan di `environment: 'node'`, tanpa jsdom; menambah jsdom berarti dependensi baru). Cara cepat memeriksa: buka chat mana saja, minta agent menulis blok kode panjang / tabel — tanda mentah seharusnya tidak lagi berkedip.

**Catatan untuk sesi berikutnya:** perapian hanya untuk balon `ID_HIDUP`; kalau nanti ada keadaan "balon lama yang masih tumbuh" (mis. riwayat yang dimuat ulang saat agent masih jalan), penanda `hidup` perlu diturunkan dari sesuatu selain id. Kalau tanda mentah masih muncul, tersangka pertama adalah kasus yang sengaja dilewati: `*miring*` tunggal dan `_miring_`. Urutan lanjutan berikutnya tetap: T-080 (toolbar tabel), T-082 (tautan berkas), T-081 (galeri gambar), T-083 (Mermaid — uji CSP dulu).

## 2026-11-05 · S-2026-11-05-zcode-markdown

**Task:** T-077 (done), T-078 (done)

**Yang dikerjakan:**

- **T-077 — balon jawaban AI dirender sebagai Markdown.** `chat/Markdown.tsx` (baru): `IsiMarkdown` membungkus `react-markdown` + `remark-gfm`. `Gelembung.tsx` memakai komponen itu untuk `jenis: 'teks'`; balon user, kartu tool, cara mikir, diff, dan izin tidak berubah. HTML mentah tidak dirender (tanpa `rehype-raw`), tautan diberi `target="_blank"` supaya dibuka browser lewat `setWindowOpenHandler` di main. Tabel dibungkus `div.chat-md-tabel` agar bisa digeser ke samping. Gaya di `chat.css` (`.chat-md …`), token `--kode` ditambahkan ke tema terang; `.chat-bot` dari `white-space: pre-wrap` jadi normal.
- **T-078 — bandingkan dengan ZCode** (`github.com/zai-org/ZCode`): ZCode memakai Streamdown 2.5 + `@streamdown/{code,math,mermaid,cjk}`, komponen sendiri untuk tabel/kutipan/daftar/gambar, ± 20 format. Celah Fungu: sorot kode, rumus, Mermaid, sitasi berkas, galeri gambar, toolbar tabel/kode, perapian streaming. Dikerjakan yang risikonya kecil lebih dulu (K-33).
- **T-078 — sorot kode**: `rehype-highlight` + warna token sendiri di `chat.css` (memakai token tema, ikut terang/gelap). Kepala blok kode: label bahasa, tombol bungkus baris, tombol **Salin** (clipboard + cadangan `execCommand` karena halaman `file://`).
- **T-078 — rumus**: `remark-math` + `rehype-katex`, CSS & font KaTeX ikut dibundel (tetap `font-src 'self'`). `chat/markdown-rapi.ts` (murni, 7 test) memecah `$$…$$` satu baris jadi bentuk blok — tanpa itu `remark-math` membacanya sebagai inline (terbukti dari uji DOM: `.katex-display` = 0). Isi blok kode tidak disentuh. **Daftar tugas** (kotak centang) dan **catatan kaki** GFM digayakan.
- Mockup `design/acuan/Fungu Format Jawaban.html` diperbarui: toggle **Mentah / Berformat**, ganti tema, kepala blok kode + warna token, rumus, daftar tugas, catatan kaki.

**Keputusan baru:** K-32, K-33

**Belum selesai / lanjut dari:** uji jendela nyata lulus dua kali (DB disalin ke folder temp, event markdown buatan ditambahkan, panel chat dibuka lewat klik kartu): T-077 — judul, tebal/miring/coret, kode baris, blok kode, daftar, tabel, kutipan, tautan, `hr`, tanpa `**` tersisa; T-078 — token kode berwarna, label bahasa `ts`, tombol Salin menyalin kode utuh (clipboard dibaca balik), 3 kotak centang, catatan kaki, `katex-display` muncul. Belum dicoba: teks bertahap saat streaming, balon super panjang (puluhan ribu karakter).

**Catatan untuk sesi berikutnya:** bundle renderer 1,32 → 2,17 MB (KaTeX font + highlight.js). Urutan lanjutan yang disarankan: (1) perapian markdown saat streaming (tutup pagar/penekanan yang belum selesai) — murni, bisa ditest; (2) toolbar tabel (salin Markdown/CSV) + pratinjau; (3) galeri + pratinjau gambar; (4) Mermaid — **uji CSP dulu**, `script-src 'self'` tanpa `unsafe-eval` bisa menolak; (5) tautan ke berkas workspace (`path:baris`) supaya bisa dibuka di editor. `react-markdown` mem-parse ulang seluruh balon tiap render; kalau streaming terasa berat, bungkus `IsiMarkdown` dengan `memo` atau tunda parse sampai pesan selesai. Dependensi baru ada di `app/package.json` + `package-lock.json` — sesi lain yang menjalankan `npm install` perlu ikut. Sesi paralel T-075/T-076 sempat meng-commit baris klaim T-077 di `docs/TASKS.md` (satu working tree); baris itu tetap dipakai, hanya statusnya yang diubah.

## 2026-11-05 · S-2026-11-05-zcode-customcli

**Task:** T-075 (done), T-076 (done), T-064 (batal)

**Yang dikerjakan:**

- **Jenis provider baru `cli_claude_custom`**: `shared/tipe.ts`, CHECK di `schema.sql`, dan **migrasi v6**. CHECK tidak bisa diubah di SQLite, jadi v6 membangun ulang tabel `provider`. Migrasi itu wajib jalan dengan `PRAGMA foreign_keys = OFF` (kalau menyala, `DROP TABLE provider` menghapus `provider_model` lewat CASCADE) — `Migrasi` sekarang punya penanda `tanpaFk` dan `koneksi.ts` mematikannya di luar transaksi. `VERSI_SKEMA` = 6.
- **`agent/claude/env-custom.ts`** (murni, 4 test): `baseUrlCli()` membuang `/` ujung dan `/v1`; `envProviderCustom()` membuang semua `ANTHROPIC_*`/`CLAUDE_CODE_*`/`CLAUDE_*` warisan terminal (kredensial langganan tidak boleh ikut ke gateway, K-03) lalu memasang base URL, kunci, `ANTHROPIC_MODEL`, keempat `ANTHROPIC_DEFAULT_*_MODEL`, `ANTHROPIC_SMALL_FAST_MODEL`, `CLAUDE_CODE_MAX_CONTEXT_TOKENS` (dari kolom konteks model), dan `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`.
- **`AdapterClaude`** menerima `env` (diteruskan ke `spawn`) dan `sumber` (dicatat di `pemakaian`; `cli_claude` tetap default). Jalur langganan tidak berubah: tanpa `env`, env Fungu diwarisi apa adanya.
- **Pabrik `cli_claude_custom`** di `pengelola-sesi.ts`: butuh base URL, model (sesi → model pertama provider), dan kunci dari `rahasia.bin`; yang kurang jadi `kendala` berpesan jelas. `--effort` hanya diteruskan bila levelnya dikenal CLI (`LEVEL_EFFORT_CLI` di `shared/konstanta.ts`), level lain milik gateway diabaikan.
- **IPC/renderer**: `JENIS` di `ipc/provider.ts`; `ipc/sesi.ts` memilih model pertama provider custom dan mempertahankan percakapan saat ganti model (sama seperti `cli_claude`); komposer menampilkan model + effort provider custom; ⚙️ Sumber AI punya pemilih **jalur** (Lewat Claude CLI / Langsung OpenAI-compatible, default yang pertama) dan label base URL lane Anthropic. `pemakaian` menghitung token provider custom di "hari ini".
- **Tombol "Tes alat" (T-076)**: `agent/claude/uji-provider.ts` — `ujiProvider()` menulis berkas berisi token acak di folder sementara, menjalankan `claude -p … --allowedTools Read --output-format json` dengan env provider yang sama seperti chat, lalu memutuskan `siap` (token muncul = `tools` diteruskan) / `alat_dibuang` (menjawab tanpa membaca berkas) / `gagal` (kode keluar, `is_error`, atau keluaran tak dikenali). Kanal `provider:tes`; main memakai pengaturan **tersimpan** dan membaca kunci dari `rahasia.bin`. Tombol + kotak hasil di ⚙️ Sumber AI, hanya untuk provider `cli_claude_custom`. Pembersihan folder sementara dibuat best-effort (Windows masih mengunci folder sesaat setelah proses anak keluar).
- **T-064 dibatalkan** atas permintaan user; baris basi T-070 di "Sedang dikerjakan" dibersihkan.

**Keputusan baru:** –

**Belum selesai / lanjut dari:** sudah diuji ujung-ke-ujung dengan gateway sungguhan: `ujiProvider` (kode yang sama dengan tombol Tes, env yang sama dengan chat) ke Databyte lane `/anthropic` + `MiniMax-M3` → `siap`, berkas uji terbaca lewat tool `Read`, ~20 detik. Migrasi v6 juga dicoba pada **salinan database asli** user (v5 → v6, semua baris provider/model/sesi/event utuh, `foreign_key_check` bersih). 446 test, typecheck, lint, build bersih. Yang **belum**: tampilan tombol/kotak hasil belum dilihat di jendela nyata; chat sungguhan lewat provider `cli_claude_custom` dari panel chat belum dicoba (butuh provider custom disimpan dulu di ⚙️ Sumber AI).

**Catatan untuk sesi berikutnya:** `app/package.json` + `package-lock.json` sedang diubah sesi lain (`react-markdown`, T-077), jangan ikut di-commit. Model yang dipakai provider custom = `sesi.model`; kalau kosong, model pertama provider — jadi tambahkan model di ⚙️ Sumber AI sebelum chat pertama. Uji alat butuh ±20 detik per provider (bukan macet).

---

## 2026-11-05 · S-2026-11-05-zcode-flownode

**Task:** T-073 (done)

**Yang dikerjakan:**

- **Klik 2× di latar kanvas = node baru tepat di kursor.** `kanvas/titik-node.ts` (murni, 5 test): `titikDunia` (layar → dunia) dan `offsetKeTitik` (offset supaya pusat kotak di titik itu). `Kanvas.tsx`: `saatKlikDua` membuat node `grup` "Node baru" (di dalam grup jadi isi grup itu, di "Semua" jadi akar), langsung mode isi nama; `posisiBaru` menaruh kartu di titik klik sejak frame pertama, lalu `geser_x/y` disimpan; kamera sengaja tidak pas-layar ulang sekali (`lewatiPas`) supaya titik klik tidak bergeser.
- **Node kosong bisa jadi chat, sekali jalan.** `kelola-node.ts`: `bisaJadiChat` + `NAMA_NODE_BARU`. Kartu grup kosong menampilkan `💬 Jadikan chat` (menggantikan `＋ 💬 Chat`), menu ⋯ menambah butir yang sama dengan catatan "sekali jalan". Kanal baru `node:jadikan-chat` (shared/preload/ipc) → `node-repo.jadikanChat` (tolak grup berisi, termasuk isi terarsip; panggilan ulang aman). Tanpa dialog, sesuai pilihan user; panel chat langsung terbuka. Tidak ada jalan balik chat → grup.
- Grup berisi tidak punya pilihan chat sama sekali (tombol maupun menu). Klik 2× pada tombol alat/menu tidak lagi memicu "masuk grup".
- Mockup `design/acuan/Fungu Klik Dua Node.html` (diperbarui: kotak di titik klik). K-29.

**Keputusan baru:** K-29

**Belum selesai / lanjut dari:** uji jendela nyata lulus — pusat kartu baru vs titik klik selisih 0 px, isian nama fokus, grup kosong menampilkan "Jadikan chat" sedangkan grup berisi tidak, dan setelah diklik jenis di DB jadi `chat` + panel terbuka. Belum dicoba: klik 2× saat grup sedang dilipat, dan grup yang isinya hanya chat terarsip (akan ditolak main dengan pesan, sudah ada test repo).

**Catatan untuk sesi berikutnya:** posisi hasil klik 2× disimpan sebagai offset `geser_x/y`, jadi ia bisa bergeser kalau susunan pohon berubah banyak — sama seperti node hasil seret; `⭯ Rapikan posisi` mengembalikannya ke tata letak. Saat mengerjakan T-073 bersamaan dengan T-074, file `Kanvas.tsx`/`kanvas.css` sempat dipakai dua sesi; perubahan saya parkir di folder temp sampai T-074 commit.

---

## 2026-11-05 · S-2026-11-05-claude-komposer

**Task:** T-074 (done)

**Yang dikerjakan:**

- **Lebar panel chat:** hover tepi kiri panel → kursor `col-resize`, tarik untuk mengubah lebar (320 px … 70% jendela, maks 900). `chat/lebar-panel.ts` (murni) + pegangan `chat-pegangan` di `PanelChat.tsx`; lebar dipasang sebagai `--lebar-panel` di `.kan-panel` dan diingat di `localStorage`. Aturan lebar 440 px milik `kanvas.css` ditimpa dari `chat.css` (`.kan-tata > .kan-panel.buka`) supaya **tidak menyentuh `app/src/renderer/kanvas/`** — sesi T-073 sedang memakai folder itu.
- **Dropdown sumber AI:** `chat/PilihChip.tsx` (chip + daftar sendiri, buka ke atas, rapat ke kanan bila mepet tepi). Menggantikan `<select>` provider/model/effort yang daftarnya tidak ikut tema.
- **Nama tegas:** "Model bawaan"/"Effort bawaan" dihapus. Claude tanpa pilihan → `sonnet` + `high` (dikirim eksplisit; sudah diuji `claude -p --model sonnet --effort high` → jalan). Gateway → `high` bila modelnya punya level itu. `labelModel` menampilkan nama penuh tercatat sebagai "Sonnet 5.5".
- Hint kotak tulis selalu "Tulis pesan ...".

**Keputusan baru:** K-30

**Belum selesai / lanjut dari:** uji asap Electron lulus (chips "Claude (langganan)/Sonnet/High", tanpa kata "bawaan", placeholder benar, tarik 440→560 px tersimpan). Belum dicoba di trackpad/mouse sungguhan dan belum dicoba dengan provider `openai_compat` yang punya level effort.

**Catatan untuk sesi berikutnya:** sesi `S-2026-11-05-zcode-flownode` (T-073) sedang mengerjakan `app/src/renderer/kanvas/` pada saat yang sama — jangan commit file kanvas miliknya. Mockup HTML terpisah tidak dibuat untuk perubahan ini; tampilan diverifikasi lewat tangkapan jendela Electron nyata.

---

## 2026-11-05 · S-2026-11-05-claude-modeleffort

**Task:** T-072 (done)

**Yang dikerjakan:**

- Bug cwd: `ipc/sesi.ts` memanggil `pengelolaSesi.kirim` tanpa `folderKerja`, jadi `claude` jalan di folder instalasi. Sekarang `kirimDiFolderKerja` (folder chat/grup, divalidasi). Chat tanpa folder: agent CLI jalan di `userData/ngobrol`; `openai_compat` tetap tanpa folder (alat menolak).
- Model & effort: skema v5 (`sesi.effort`), `susunArgumen` menambah `--model`/`--effort`, `openai_compat` mengirim `reasoning_effort`. Komposer (`chat/komposer.ts`, `PanelChat.tsx`) punya dropdown model dan effort. Adapter tidak menimpa `sesi.model` bila user sudah memilih model.
- Ganti model/effort saat proses Claude masih hidup: proses dihentikan lalu pesan jalan lewat `--resume` (percakapan terjaga).

**Keputusan baru:** –

**Belum selesai / lanjut dari:** belum dilihat di jendela nyata. Chip folder di panel chat masih hanya membaca folder milik chat sendiri, bukan yang diwarisi dari grup.

**Catatan untuk sesi berikutnya:** daftar alias model Claude ada di `MODEL_CLAUDE` (komposer.ts); tambah di sana bila ada model baru.

---

## 2026-11-05 · S-2026-11-05-claude-bugkanvas

**Task:** T-071 (done)

**Yang dikerjakan:**

- `kanvas/Kanvas.tsx`: `setPointerCapture` pindah dari `saatTekan` ke `saatGerak` (setelah lewat ambang seret). Sebelumnya klik kartu dialihkan ke kanvas, jadi panel chat tak pernah terbuka.
- `kanvas/kanvas.css`: `.kan-tools::after` jadi jembatan hover supaya `＋ Chat` / `＋ Grup` tidak hilang saat mouse menuju tombol.

**Keputusan baru:** –

**Belum selesai / lanjut dari:** belum dicoba manual di jendela nyata; exe terpasang perlu dibangun ulang (`npm run pasang`) agar bug hilang di sana.

**Catatan untuk sesi berikutnya:** jangan menangkap pointer saat menekan elemen yang masih butuh `click`.

## 2026-11-05 · S-2026-11-05-claude-ikon

**Task:** T-070 (done)

**Yang dikerjakan:**

- Ikon: `design/ikon/fungu-ikon.svg` (jamur amber di latar gelap hangat, 3 bintik krem = node tree mini; 3 warna dari palet acuan). Terbaca sampai 16 px.
- `scripts/bikin-ikon.js`: render SVG → `app/build/icon.ico` (16–256) + `icon.png` + pratinjau di `design/ikon/`.
- `app/package.json`: devDependency `electron-builder`, skrip `npm run pasang`, blok `build` (NSIS satu-klik, per-user, tanpa admin).
- Dipasang ke laptop ini lewat `Fungu-Setup-0.1.0.exe /S` → `%LOCALAPPDATA%\Programs\Fungu`, pintasan Start Menu + Desktop; app dibuka dan proses jalan.

**Keputusan baru:** –

**Belum selesai / lanjut dari:** ikon belum dipasang ke `BrowserWindow` untuk mode dev (hanya exe terpasang yang berikon). Belum ada tanda tangan kode dan auto-update.

**Catatan untuk sesi berikutnya:** AppUserModelID sekarang `com.zihad.fungu.desktop` (sama dengan `appId` installer). ID lama `com.zihad.fungu` terlanjur dikenali Windows dengan ikon electron di taskbar, jadi diganti. Ikon jendela juga diset eksplisit (`icon` di `BrowserWindow`, `resources/icon.ico`). data aplikasi ada di folder userData Electron, jadi pasang ulang tidak menghapus chat. Tutup Fungu dulu sebelum menjalankan installer baru. `app/build/` terdaftar di app/README.

---

## 2026-11-05 · S-2026-11-05-claude-todo3

**Task:** T-052, T-051, T-069 (ketiganya done)

**Yang dikerjakan:**

- **Mockup:** `design/acuan/Fungu Biaya dan Folder.html` (biaya/kuota = Monitor, folder = Configure), disetujui user. T-052 memakai mockup Ctrl K di `Fungu Chat Menumpuk.html` (K-16).
- **T-069** `pohon.ts` (`cariFolder`, `Kartu.folder`/`perluFolder`), `KartuNode.tsx` (`ChipFolder`), `MenuNode.tsx` ("Atur folder kerja…"), `DialogKelola.tsx` (`DialogFolder`), kanal `folder:ada` (`folderYangAda` di `agent/folder-kerja.ts`), `tata-letak.ts` (baris info +24 px, lebar min 270).
- **T-051** skema **v4** (`pemakaian`, `schema.sql` + migrasi), `agent/pemakaian.ts` (pengurai murni), `db/pemakaian-repo.ts` (`catatPemakaian`, `ringkasPemakaian`, `kuotaTerakhir`), hook di 4 adapter, kanal `pemakaian:ringkas`, `kanvas/pemakaian.ts` (pemformat), `ChipKuota.tsx`, chip biaya/token di kartu, ringkasan di kepala `PanelChat`.
- **T-052** `db/cari-repo.ts`, kanal `node:cari`, `PaletCari.tsx` + `cari.ts`, chip `🔍 Cari` di `SaringanKanvas`, Ctrl K global di `Kanvas.tsx`.
- 405 test (39 file), `typecheck`, `lint`, `format:check`, `build` bersih.

**Keputusan baru:** K-27 (pemakaian), K-28 (folder dari kartu + Ctrl K)
**Belum selesai / lanjut dari:** T-064 (butuh `commandcode login` oleh user). Mockup menampilkan "hari ini" di kartu grup; di kode tampil bila biaya hari ini > 0 (grup tanpa biaya hari ini hanya menampilkan Σ). Biaya per grup untuk "hari ini" memakai `biayaHariIni` per chat yang dijumlahkan di renderer.
**Catatan untuk sesi berikutnya:** `total_cost_usd` Claude kumulatif per proses, jadi jangan dijumlahkan langsung (K-27). Uji asap nyata (Electron + profil sementara + CDP, data diisi lewat API dan SQLite): kartu `$0,42`/`12,4rb token`, "tanpa biaya" untuk provider tanpa harga, chip folder hilang, chip kuota `86%` dengan rincian, Ctrl K menemukan kata di isi chat lalu Enter membuka panel yang benar, klik chip folder membuka dialog. Jebakan yang tertangkap lewat screenshot (tidak terlihat di tes teks): chip angka ikut menyusut jadi "$…" (sekarang `flex: none`), dan popover kuota tertimpa kartu karena `.kan-alat` tanpa `z-index`. Pemakaian sebelum v4 tidak ada di tabel baru. Belum dicoba: biaya dari model sungguhan lewat UI penuh (adapter dites dengan bentuk event nyata Claude, fixture opencode/commandcode), dan pencarian di database besar.

---

## 2026-11-04 · S-2026-11-04-zcode-provider

**Task:** T-068, T-033, T-041 (ketiganya done)

**Yang dikerjakan:**

- **T-068** `sesi:kirim` + `sesi:hentikan` (`ipc/sesi.ts`): sesi dibuat otomatis pada pesan pertama, provider/model dipilih per chat, ganti provider mengosongkan `engine_session_id`. `main/agent/pengelola-tunggal.ts` = satu `PengelolaSesi` untuk seluruh aplikasi (kunci API dibaca dari `rahasia/` lewat `pasangPembacaKunci`, jadi `pengelola-sesi.ts` tetap bisa diimpor test tanpa Electron). Panel chat: kotak tulis hidup (Enter kirim, Shift+Enter baris baru), dropdown sumber AI + model, tombol **Hentikan**, chip folder kerja (`folder:pilih` → dialog Windows → `node:ubah`).
- **T-033** `agent/izin/`: `mintaIzin` menyimpan event `izin` + status `butuh_kamu`; `jawabIzin` menyimpan `izin_jawab` lalu melanjutkan promise; `batalkanIzin` saat agent dihentikan. Kanal `izin:jawab`, kartu izin di panel chat (Boleh / Jangan dulu, lalu tanda jawabannya).
- **T-041** `agent/openai/`: `parser.ts` (SSE + delta, murni), `alat.ts` (`baca_berkas`/`tulis_berkas`/`daftar_berkas`/`jalankan_perintah`, path dijaga di dalam folder kerja), `riwayat.ts` (percakapan disusun ulang dari tabel `event`, jadi konteks tidak hilang setelah aplikasi ditutup), `adapter.ts` (loop API → alat → API, maks 24 langkah, `AbortController`). Tulis & jalankan perintah selalu lewat izin; tanpa folder kerja, alat menolak dengan pesan jelas.
- 327 test (33 file), `typecheck`, `lint`, `format:check`, `build` bersih.

**Keputusan baru:** K-26
**Belum selesai / lanjut dari:** T-051 (tampilkan token/biaya `usage`), T-069 (folder kerja dari kartu kanvas), alat openai masih 4 (belum ada edit/patch/grep).
**Catatan untuk sesi berikutnya:** uji asap nyata: Electron + **gateway palsu lokal** (`POST /chat/completions` SSE) → kirim dari UI, teks bertahap, tool `tulis_berkas`, kartu izin (`butuh_kamu`) → Boleh → berkas benar-benar tertulis, status akhir `nunggu`; chip folder tampil "Atur folder". Jebakan: menutup Electron dengan `kill` membuat `Local State` tidak ter-flush, sehingga kunci `safeStorage` yang ditulis di run itu **gagal didekripsi** di run berikutnya — tutup dengan `window.close()` saat uji. Dua giliran pertama uji asap sempat jalan di provider Claude bawaan karena `provider_id` tidak dikirim; `sesi:kirim` sekarang memakai provider tersambung pertama hanya bila user tidak memilih.

---

## 2026-11-04 · S-2026-11-04-zcode-m2 (lanjutan: T-040)

**Task:** T-040 (done)

**Yang dikerjakan:**

- **Mockup & keputusan tampilan:** papan `design/acuan/Fungu Sumber AI 3 Opsi.html` (A daftar–detail, B folder, C kartu bertingkat). User memilih **A**.
- **Skema v3** (`schema.sql` + migrasi `provider aktif + effort berupa daftar`): `provider.aktif`, dan `provider_model.effort` sekarang JSON daftar level (mis. `["low","med","high"]`, `["on","off"]`) — bukan satu nilai. Tabel `provider_model` ikut `VERSI_SKEMA = 3`.
- **Main:** `db/model-repo.ts` (`uraiLevel`/`tulisLevel`, `gantiModel` transaksi), `db/provider-repo.ts` (`aktif`), `ipc/provider.ts` (validasi nama/base URL/token/level effort, `provider:daftar/buat/ubah/hapus`, kunci tidak pernah dikirim ke renderer), `rahasia/` (`safeStorage` → `rahasia.bin`), provider bawaan otomatis saat aplikasi baru.
- **Renderer:** `pengaturan/PanelPengaturan.tsx` (daftar–detail: nav kiri provider, pane kanan isi), `pengaturan/aturan.ts` (urai/tampil token + level effort, susun model), `pengaturan/pengaturan.css`, dan tombol `⚙️ Sumber AI` di kanan atas kanvas (selalu tampil, termasuk saat kanvas kosong).
- 299 test lulus; `typecheck`, `lint`, `build`, `format:check` bersih.

**Keputusan baru:** K-25 (provider bawaan hanya sambung/putus, custom = daftar provider + banyak model, effort = daftar level). K-24 diperbarui ke `safeStorage`.
**Belum selesai / lanjut dari:** pemilihan model & effort per chat (dipakai T-068), `sesi.model` masih teks bebas.
**Catatan untuk sesi berikutnya:** uji asap Electron nyata lolos (profil temp `ud5`): nav menampilkan Claude bawaan + provider custom, pane Claude hanya `Putuskan`/`Sambungkan`, tambah provider "Databyte Uji" + model `glm-4.6` dengan effort `low, med, high, xhigh, max` tersimpan rapi (`effort` jadi array, `ada_kunci: true`, `ref_kunci` terisi), tombol putuskan mengubah `aktif` jadi 0. Jebakan yang tertangkap: `ubahProvider` di IPC sempat tidak meneruskan `aktif` (sudah diperbaiki).

---

## 2026-11-04 · S-2026-11-04-zcode-m2

**Task:** T-062, T-065 (keduanya done)

**Yang dikerjakan:**

- **T-062** baris panel daftar chat membuka panel chat (`kan-baris-buka`, `judulBuka`, `bukaChat` + state `chatLuar` untuk chat arsip lewat `node:ambil`).
- **T-065** `main/ipc/chat.ts` (kanal `chat:dibuka` & `chat:buka`, satu variabel `chatTerbuka`), `pasangNotifikasi` memakai `chatSedangDibuka` dan klik memanggil `mintaBukaChat`; preload `window.fungu.chat.dengarkanBuka/laporkanTerbuka`; `Kanvas.tsx` berlangganan + melaporkan chat yang terbuka.
- 265 test lulus; `typecheck`, `lint`, `build`, `format:check` bersih.

**Keputusan baru:** K-23 (main tahu chat yang terbuka), tambahan di K-22 (buka chat dari panel daftar)
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** uji asap Electron (DB sementara di temp, jendela disembunyikan) lolos: laporan chat terbuka `null → 3 → null`, `chat:buka` dari main membuka "Chat Aktif 2" di panel. Notifikasi Windows sendiri belum dicoba (masih batasan T-050). Lanjut yang siap: T-040 (pengaturan provider, butuh mockup + persetujuan user), T-033 (alur izin), T-051 (biaya/kuota), T-052 (cari cepat Ctrl K).

**Task:** T-032 (done), T-068 (baru, todo)

**Yang dikerjakan:**

- `renderer/chat/pesan.ts` (murni): `uraiEvent` (event mentah → balon user/teks/thinking/kartu tool/diff/galat), `susunPesan` (menempelkan `tool_result` ke kartu tool lewat `tool_use_id`, keluaran dipotong 4000 karakter), `diffBaris` (LCS sederhana, batas 600 baris) + `diffDariTool` untuk `Edit`/`MultiEdit`, `uraiDelta`/`tambahDelta` untuk teks bertahap.
- `renderer/chat/PanelChat.tsx`, `Gelembung.tsx`, `chat.css`: kepala (nama, status, jalur grup), aliran pesan, lipatan thinking/kartu tool/diff, indikator "sedang mengerjakan…", kotak tulis mati + catatan T-040.
- IPC: kanal `event:daftar` (`ipc/event.ts`) dan siaran `event:baru` ke jendela; bus baru `agent/arus-event.ts` dipanggil dari ketiga adapter (Claude, opencode, commandcode) — termasuk delta `stream` yang tidak disimpan.
- `Kanvas.tsx`: aside kanan menampilkan panel chat bila ada chat terpilih, selain itu panel daftar chat. Klik kartu chat = buka, ✕/Esc = tutup.
- 19 test baru (`tests/chat/pesan.test.ts`), total 263. `typecheck`, `lint`, `build`, `format:check` bersih.

**Keputusan baru:** K-22 (satu aside untuk dua panel, panel chat hanya membaca, kartu diff, balon `hidup` dari delta)
**Belum selesai / lanjut dari:** pengiriman pesan (T-068) menunggu provider (T-040). Baris panel daftar chat belum membuka panel chat (T-062).
**Catatan untuk sesi berikutnya:** uji asap di jendela Electron tersembunyi lolos: `window.fungu.event.daftar/dengarkan` terpasang, klik kartu chat membuka panel, riwayat (user, thinking, tool+diff, teks) tergambar, dua delta `text_delta` tumbuh jadi satu balon "Halo dunia" + indikator ngetik, console bersih. Mockup diff tidak digambar terpisah; bentuknya mengikuti gaya `<details>` di `Fungu Node Tree.html`.

---

## 2026-11-04 · S-2026-11-04-zcode-m2

**Task:** T-026, T-027, T-066 (done), T-067 (baru, done). T-062 sengaja belum: `buka chat` butuh T-032

**Yang dikerjakan:**

- Mockup baru `design/acuan/Fungu Kanvas Lanjutan.html` (disetujui user): chip saringan di kiri atas, tombol tema + rapikan di kanan atas, tombol `Pulihkan` di tab Arsip.
- **T-026** `kanvas/SaringanKanvas.tsx` + opsi `fokus`/`hanyaButuhKamu` di `aturan-tampil.ts` lewat fungsi murni `saring()`. Saringan mati bawaan; keadaan kosong membedakan "belum ada node" dan "disembunyikan saringan".
- **T-027** `tema/tema.ts` (murni), `tema/pasang-tema.ts` (localStorage `fungu-tema`), `tema/TombolTema.tsx`. Palet gelap di `tema/dasar.css`; tema dipasang di `main.tsx` sebelum React menggambar.
- **T-066** `⭯ Kembalikan posisi` di menu ⋯ (mati bila belum pernah digeser) + `⭯ Rapikan posisi` global; kamera pas-layar dihitung ulang sesudahnya. `seret-node.ts`: `adaOffset`, `yangDigeser`.
- **T-067** tombol `Pulihkan` di tab Arsip panel daftar chat → `node:pulihkan`, baris hilang, angka tab turun, kabar muncul, kanvas memuat ulang (`muatUlang` di `Kanvas.tsx`). `daftar-chat.ts`: `tanpaBaris`, `pesanPulih`.
- 244 test lulus; `typecheck`, `lint`, `build`, `format:check` bersih.

**Keputusan baru:** K-21 (saringan kanvas, tema di localStorage, dua jalur reset posisi)
**Belum selesai / lanjut dari:** T-062 tinggal bagian "baris panel membuka panel chat" — menunggu T-032 karena `src/renderer/chat/` masih kosong.
**Catatan untuk sesi berikutnya:** uji asap Electron nyata (jendela disembunyikan) lolos: chip muncul, tema terang→gelap, `geser` jadi `0,0` sesudah Rapikan, saringan Fokus mengosongkan kanvas, console bersih.

---

## 2026-11-04 · S-2026-11-04-claude-kelola

**Task:** T-023 (done)

**Yang dikerjakan:**

- Mockup `design/acuan/Fungu Kelola Node.html` disetujui user, lalu dikodekan.
- `kanvas/kelola-node.ts` (murni): `namaValid`, `namaBawaan`, `idTurunan`, `hitungIsi`, `daftarTujuan`, `tanpaTurunan`. Test: `tests/kanvas/kelola-node.test.ts` (8).
- Komponen baru: `MenuNode.tsx`, `DialogKelola.tsx` (`DialogPindah`, `DialogHapus`), `ToastUrungkan.tsx`. `KartuNode.tsx`: tombol `＋ Chat/Grup`, `⋯`, isian nama (`IsianNama`), klik kanan. `Kanvas.tsx`: tambah, simpan/batal nama, arsip + urungkan, pindah, hapus, bintang, pintasan F2/Del/Esc. Kanvas kosong punya tombol "Grup pertama". CSS di `kanvas.css`.
- `aturan-tampil.ts`: opsi `paksa` supaya node yang sedang diedit tidak hilang ke "+N lainnya".
- Backend IPC (`node:buat/ubah/pindah/arsip/hapus`) sudah ada, tidak diubah. `lint`, `typecheck`, 234 test, `build`, `format:check` bersih.

**Keputusan baru:** – (klik 2× grup tetap "masuk" (T-025), jadi ganti nama lewat F2/menu; pindah → offset seret direset dan tujuan dibuka kalau dilipat)
**Belum selesai / lanjut dari:** belum dicoba di jendela Electron nyata (komponen tanpa test DOM). Chat baru tidak punya baris `sesi` karena belum ada provider (T-040): sesi dibuat saat pesan pertama (T-032). Arsip grup hanya menandai grup itu; anaknya ikut hilang karena tidak terjangkau dari pohon. Tidak ada seret-untuk-pindah.
**Catatan untuk sesi berikutnya:** coba manual: tambah, F2, Esc, pindah ke grup dilipat, arsip + urungkan, hapus grup berisi.

---

## 2026-11-04 · S-2026-11-04-claude-masuk

**Task:** T-025 (done)

**Yang dikerjakan:** `Kanvas.tsx`: state `tampilId`; klik 2× kartu grup (bukan tombol lipat/chip) memasuki grup, yang jadi akar tampilan (`parent_id` null, `dilipat` 0, warna warisan tetap). Breadcrumb `kan-crumbs` (🍄 Semua › jalur) memakai `masukGrup`. Panel daftar chat ditutup saat pindah. Kamera pas ulang lewat tween. Keterangan "klik 2× untuk masuk" di kartu dilipat. `lint`, `typecheck`, 226 test, `build` bersih.

**Keputusan baru:** – (tombol "Semua" ditambah karena akar bisa lebih dari satu)
**Belum selesai / lanjut dari:** belum dilihat di jendela nyata; tidak ada test unit (logika di komponen). Mockup membesarkan kartu akar tampilan (58 tinggi) — belum diikuti.
**Catatan untuk sesi berikutnya:** T-023 butuh mockup menu/rename/pindah/arsip dulu.

---

## 2026-11-04 · S-2026-11-04-claude-lipat

**Task:** T-024 (done)

**Yang dikerjakan:**

- `pohon.ts`: `Kartu` punya `dilipat`, `pratinjau`, `jumlahChat`.
- `aturan-tampil.ts`: grup berkolom `dilipat` (bukan akar, punya isi) → `anak` kosong, isi masuk `pratinjau`, `jumlahChat` tanpa chat arsip.
- `tata-letak.ts`: grup dilipat 136 tinggi, lebar min 250. `PratinjauMini.tsx`: SVG pohon mini memakai `susunTataLetak` lagi.
- `KartuNode.tsx`: tombol ▾/▸ (`kan-tog`) + kotak pratinjau + keterangan. `Kanvas.tsx`: `lipatGrup` menyimpan `dilipat` lewat `node:ubah`; tombol tidak memulai seret node. CSS di `kanvas.css`.
- Test: 6 baru di `tests/kanvas/aturan-tampil.test.ts`. `lint`, `typecheck`, `test` (226), `build`, `format:check` bersih.

**Keputusan baru:** – (akar tidak bisa dilipat, ikut mockup)
**Belum selesai / lanjut dari:** belum dilihat di jendela Electron nyata. Node yang hilang saat dilipat langsung dilepas (tanpa animasi menyusut ke induk seperti mockup). Keterangan "klik 2× untuk masuk" ditunda sampai T-025.
**Catatan untuk sesi berikutnya:** T-023 (tambah/ganti nama/pindah/arsip) butuh mockup untuk menu & tombol `＋ Chat/Grup` (belum ada di `design/acuan/`); tampilkan ke user dulu sebelum kode.

---

## 2026-11-04 · S-2026-11-04-claude-seret

**Task:** T-061 (done), T-066 (baru, todo)

**Yang dikerjakan:**

- `kanvas/seret-node.ts` (murni): `lewatAmbang` (3 px, seperti mockup), `hitungGeser` (gerak layar ÷ zoom), `bulatkanGeser`, `terapkanGeser` (offset per node ke kotak tata letak).
- `Kanvas.tsx`: tekan di kartu grup/chat mulai seret node; di latar tetap geser kamera (T-021). Selama menyeret offset ada di state lokal (mengikuti mouse, transisi CSS node/garis dimatikan lewat `.menyeret-node`, K-09); saat lepas disimpan lewat `node:ubah`. Klik susulan ditelan. Kartu "+N" dan chip `✓ N` tidak bisa diseret.
- Kamera pas-layar kini mengikuti ukuran tata letak **dasar** (tanpa offset), jadi menyeret/menyimpan tidak menarik kamera.
- `ipc/node.ts`: `geser_x/y` ditolak bila bukan angka atau lebih dari `BATAS_GESER` (100.000, `shared/konstanta.ts`). `KartuNode` punya `data-node-id`.
- Test: `tests/kanvas/seret-node.test.ts` (9). `lint`, `typecheck`, `test` (220), `build`, `format:check` bersih.

**Keputusan baru:** – (ikut mockup: offset per node, anak tidak ikut bergeser)
**Belum selesai / lanjut dari:** T-066 reset posisi (tidak ada di mockup). Belum dicoba di jendela Electron nyata.
**Catatan untuk sesi berikutnya:** offset tidak ikut dihitung di ukuran kamera pas-layar. Node yang dipindah induk (T-023) sebaiknya mereset offsetnya.

---

## 2026-11-04 · S-2026-11-04-claude-notif

**Task:** T-050 (done), T-065 (baru, todo)

**Yang dikerjakan:**

- `notif/keputusan.ts`: `putuskanNotifikasi` (murni: hanya `butuh_kamu`/`kendala`, tanpa duplikat, diam bila jendela fokus + chat itu terbuka) dan `susunNotifikasi` (nama chat + alasan umum; isi pesan/galat agent sengaja tidak ikut).
- `notif/pengelola-notif.ts`: `mulaiNotifikasi` berlangganan `padaStatusBerubah`, mengingat status terakhir per chat; penampil dan pengecek fokus disuntik.
- `notif/index.ts`: `pasangNotifikasi` memakai Electron `Notification`; klik memfokuskan jendela. Dipasang di `main/index.ts`.
- Test: `tests/notif/notif.test.ts` (15). `lint`, `typecheck`, `test` (211), `build`, `format:check` bersih.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** T-065: `chatDibuka` masih `() => null` (panel chat belum ada), klik belum membuka chat tertentu. Belum dicoba memunculkan notifikasi di Windows sungguhan.
**Catatan untuk sesi berikutnya:** Notifikasi Windows butuh AppUserModelId (sudah di-set `com.zihad.fungu`); saat `npm run dev` toast kadang tampil dengan nama Electron. Status `butuh_kamu` baru muncul setelah T-033 memanggil `izin_diminta`.

---

## 2026-11-04 · S-2026-11-04-claude-lintas-provider

**Task:** T-063 (done)

**Yang dikerjakan:**

- `agent/pengelola-sesi.ts`: `PengelolaSesi` membaca `provider.jenis` sesi lalu memilih pabrik adapter (`pabrikBawaan`: Claude, opencode, commandcode; bisa ditimpa lewat konstruktor untuk test). Antarmuka bersama `AdapterAgent`; adapter yang sudah ada tidak diubah.
- Claude memakai proses hidup via `kirimPesan`; opencode/commandcode satu proses per giliran, jadi pesan saat giliran berjalan melempar `GiliranBerjalanError`.
- Jenis tanpa adapter (`openai_compat`) atau provider hilang: event `pesan_user` + `error` berpesan jelas, status `kendala`, `onKeluar` dipanggil.
- `sesi.model` (atau `provider.model_default`) diteruskan sebagai `--model` ke opencode/commandcode.
- Test: `tests/agent/pengelola-lintas-provider.test.ts` (7). `lint`, `typecheck`, `test` (196), `build`, `format:check` bersih.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** belum didaftarkan ke IPC/UI. Pengelola mengembalikan `AdapterAgent` (bukan `AdapterClaude`) dan `onEvent` bertipe `(event, tersimpan | null)`.
**Catatan untuk sesi berikutnya:** UI perlu menangani `GiliranBerjalanError` (mis. menonaktifkan kotak kirim saat status `jalan` untuk opencode/commandcode). `modeIzin` hanya diteruskan ke Claude dan commandcode (bila nilainya `standard`/`plan`/`auto-accept`); belum dipetakan dari `sesi.mode_izin`.

---

## 2026-11-04 · S-2026-11-04-claude-commandcode

**Task:** T-043 (done), T-064 (baru, todo)

**Yang dikerjakan:**

- `agent/commandcode/parser.ts`: `parseBarisCommandcode` (murni, toleran, hasil `EventClaude`), `pesanGalat`, `galatBelumLogin`. `text_delta` → `stream`, `tool_queued` → `tool_use`, `tool_completed/errored/denied` → `tool_result`, `run_error` → `error`, baris `result` → `hasil`. `run_end` → `sistem` (supaya tidak menimpa `kendala` setelah `run_error`); `nextState` (riwayat pesan) dibuang sebelum disimpan.
- `agent/commandcode/adapter.ts`: `AdapterCommandcode` (satu proses per giliran, pesan lewat **stdin** karena `-p -- -x` dan `-p -x` gagal di CLI, `--session` untuk lanjut, `--model`, `--permission-mode`, `--trust`, `hentikan()`). Belum login → satu event `error` `{galat:'belum_login', pesan}` + status `kendala`.
- `agent/commandcode/perintah.ts`: `cariCommandcode` (Windows: shim `commandcode.cmd` → `node` + `dist/index.mjs`, tanpa shell).
- Test: `tests/agent/commandcode/` (17 test). `lint`, `typecheck`, `test` (189), `build`, `format:check` bersih.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** T-064 (verifikasi dengan login asli). Belum dipasang ke pengelola sesi (T-063) dan IPC/UI.
**Catatan untuk sesi berikutnya:**

- Satu-satunya keluaran asli yang direkam: belum login (`run_start` … `run_error` 401, `run_end`, `result` `subtype:"error"`, kode keluar 3, stderr `Authentication failed. Please run "cmdc login" first.`). Fixture lain di `tests/agent/commandcode/fixture.ts` disusun dari ARSITEKTUR.md dan ditandai belum diverifikasi.
- Tidak ada login/credential yang dicoba. `--trust` hanya aktif lewat opsi `percaya` (default mati); belum dicek apakah headless menggantung tanpa `--trust` di folder baru.
- Tidak ada deteksi biaya: usage token ada di `result`/`run_end`, belum ada kolom/rumus biaya.

---

## 2026-11-04 · S-2026-11-04-claude-opencode

**Task:** T-042 (done)

**Yang dikerjakan:**

- `agent/opencode/parser.ts`: `parseBarisOpencode` (murni, toleran, hasil bentuk `EventClaude`), `biayaLangkah`.
- `agent/opencode/adapter.ts`: `AdapterOpencode` (satu proses per giliran, `--session` untuk lanjut, `--` sebelum pesan, simpan ke `event`, isi `engine_session_id`/`model`/`biaya_usd`, `hentikan()`), `susunArgumenOpencode`.
- `agent/opencode/perintah.ts`: `cariOpencode` (Windows: ambil `.exe` dari shim npm `opencode.cmd`, tanpa shell).
- `agent/status.ts`: event `error` → `kendala` (hanya opencode yang mengirimnya lewat pemetaan).
- Test: `tests/agent/opencode/` (parser, adapter, fixture; 18 test baru). `lint`, `typecheck`, `test` (171), `build`, `format:check` bersih.
- Satu-satunya pemanggilan `opencode` asli: sesi tidak ada (tanpa model, tanpa biaya) → baris `error`, kode keluar 1. Uji asap dengan model dilewati karena memakai login langganan user.

**Keputusan baru:** – (K-19 diperluas: `error` → `kendala`)
**Belum selesai / lanjut dari:** belum ada pengelola sesi lintas provider (T-063) dan belum ada IPC/UI. Teks bertahap dan izin interaktif opencode butuh mode `serve` (SSE), belum dikerjakan.
**Catatan untuk sesi berikutnya:**

- Fixture `step_start`/`text`/`tool_use`/`step_finish` mengikuti ARSITEKTUR.md, bukan rekaman asli; cocokkan saat ada uji asap sungguhan.
- Alasan `step_finish` selain `tool-calls` dianggap akhir giliran; kalau ada alasan lain yang berarti lanjut, ubah `langkahTerakhir` di parser.
- `modeIzin` opencode hanya `--auto` (`otomatis`); belum dipetakan dari `sesi.mode_izin`.

---

## 2026-11-04 · S-2026-11-04-claude-folder

**Task:** T-035 (done)

**Yang dikerjakan:**

- `agent/git.ts`: `JalankanGit` (runner bisa diganti), `lokasiWorktree`, `akarRepo`, `buatWorktree`, `keadaanWorktree`, `bersihkanWorktree` (hasil `dibuang` / `butuh_konfirmasi` / `gagal`).
- `agent/folder-kerja.ts`: `validasiFolderKerja`, `tentukanFolderKerja` (via `node_folder`), `siapkanFolderKerja` (pakai/buat worktree, simpan ke `sesi.worktree`), `FolderKerjaError`.
- `pengelola-sesi.ts`: `kirimDiFolderKerja` (menentukan `cwd` lalu `kirim`; `kirim` lama tidak berubah).
- Test: `tests/agent/folder-kerja.test.ts` (23 test: runner palsu, DB, repo git sementara). `lint`, `typecheck`, `test` (153), `build`, `format:check` bersih.

**Keputusan baru:** K-20
**Belum selesai / lanjut dari:** belum ada IPC/UI untuk memilih "pakai worktree" atau menjawab `butuh_konfirmasi` (bagian T-023/T-032). Mengatur `folder_kerja` grup juga belum punya UI.
**Catatan untuk sesi berikutnya:**

- Pola `--exclude` pada `git rev-list --branches` dicocokkan TANPA awalan `refs/heads/` (sempat salah, tertangkap test repo asli).
- Pemanggil produksi harus memakai `kirimDiFolderKerja`, bukan `kirim` langsung, supaya validasi berlaku.
- Menghapus node chat belum membersihkan worktree-nya; panggil `bersihkanWorktree` dulu di alur hapus/arsip.

---

## 2026-11-04 · S-2026-11-04-claude-resume

**Task:** T-034 (done)

**Yang dikerjakan:**

- `claude/adapter.ts`: opsi `lanjutDari` (→ `--resume`), `bunuhFn`, `bunuhPohonAsli` (taskkill `/T /F`, cadangan `kill`), `hentikan()`, getter `hidup`. Dihentikan user: tanpa event `error`, keluar dilaporkan `kode: null` → status `nunggu`.
- `agent/pengelola-sesi.ts`: `PengelolaSesi` (`kirim`, `hentikan`, `hentikanSemua`, `sedangJalan`), satu proses per chat, resume otomatis dari `sesi.engine_session_id`.
- Test: `tests/agent/claude/resume-hentikan.test.ts` (9 test, proses palsu). `lint`, `typecheck`, `test` (130), `build`, `format:check` bersih.
- Uji asap `claude` asli dilewati (tanpa biaya); `taskkill` asli belum dicoba.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** `PengelolaSesi` belum dipasang ke IPC/`index.ts` (satu instance, panggil `hentikanSemua` saat app ditutup). Itu bagian T-032/T-033.
**Catatan untuk sesi berikutnya:**

- T-033: izin lewat proses yang sama; jika proses dihentikan saat `butuh_kamu`, status jadi `nunggu`.
- T-035: `folderKerja` diteruskan lewat opsi `kirim`; resume CLI butuh folder kerja yang sama dengan sesi awal.
- `modeIzin` CLI belum dipetakan dari `sesi.mode_izin` (`tanya_dulu` bukan nilai CLI).

---

## 2026-11-04 · S-2026-11-04-claude-status

**Task:** T-031 (done)

**Yang dikerjakan:**

- `agent/status.ts`: `petakanStatus(sekarang, kejadian)` murni, mengembalikan status baru atau `null`. Kejadian: `event`, `pesan_user`, `izin_diminta`, `izin_dijawab`, `keluar`.
- `agent/perubahan-status.ts`: `terapkanStatus(nodeId, kejadian)` membaca sesi, memetakan, menyimpan lewat `ubahStatus` (mengisi `aktif_terakhir`), lalu mengumumkan. `padaStatusBerubah(fn)` mengembalikan fungsi berhenti.
- `claude/adapter.ts`: memanggil `terapkanStatus` di `kirimPesan`, tiap event, dan `akhiri` (proses keluar).
- Test: `tests/agent/status.test.ts` (satu cek per baris tabel + DB/pemancar) dan 4 test status di `adapter.test.ts`. `lint`, `typecheck`, `test` (121), `build`, `format:check` bersih.

**Keputusan baru:** K-19
**Belum selesai / lanjut dari:** pemancar `padaStatusBerubah` belum dipakai siapa pun; belum ada pengelola sesi yang membuat `AdapterClaude`.
**Catatan untuk sesi berikutnya:**

- T-050 (notifikasi): `padaStatusBerubah` lalu saring `ke === 'butuh_kamu' | 'kendala'`.
- T-033 (izin): panggil `terapkanStatus(nodeId, { tipe: 'izin_diminta' })` dan `izin_dijawab`.
- T-034: bila proses di-kill user, kirim `keluar` dengan kode/galat yang sesuai agar tidak jadi `kendala`.
- Renderer belum diberi tahu saat status berubah (IPC push belum ada).

---

## 2026-11-04 · S-2026-11-04-claude-adapter

**Task:** T-030 (done)

**Yang dikerjakan:**

- `agent/claude/parser.ts`: `parseBaris`, `PemecahBaris` (murni, toleran baris rusak/tipe asing).
- `agent/claude/adapter.ts`: `AdapterClaude` (spawn bisa disuntik untuk test), `susunArgumen`, `barisPesanUser`. Menyimpan event ke tabel `event`, mengisi `engine_session_id` + `model` dari `system/init`.
- Test: `tests/agent/claude/` (parser, adapter, fixture; 28 test baru). `lint`, `typecheck`, `test` (103), `build`, `format:check` bersih.
- Uji asap dengan `claude` 2.1.314 asli (model haiku, satu pesan "balas ok"): 14 baris NDJSON, semua terurai; selain tipe di ARSITEKTUR juga muncul `system/status` dan `system/post_turn_summary` (masuk jenis `sistem`). Proses keluar kode 0 saat stdin ditutup.

**Keputusan baru:** – (catatan desain: delta `stream_event` tidak disimpan ke DB, lihat ARSITEKTUR.md "Adapter `cli_claude`")
**Belum selesai / lanjut dari:** adapter belum dipasang ke IPC/pengelola sesi (siapa yang membuat instance, mengirim event ke renderer). Itu bisa digabung ke T-031/T-032.
**Catatan untuk sesi berikutnya:**

- T-031: pakai `onEvent` dengan `event.jenis === 'hasil'` → `nunggu`; `onKeluar` dengan kode ≠ 0 → `kendala`. Pakai `ubahStatus` agar `aktif_terakhir` terisi.
- Biaya sengaja tidak dihitung: belum jelas apakah `total_cost_usd` kumulatif per proses hidup. Cek sebelum memakai `tambahBiaya` (T-051).
- T-034: `--resume` perlu parameter baru di `susunArgumen`; `tutupInput()` baru menutup stdin, belum ada kill.
- Tidak ada pesan user yang di-replay CLI, jadi `kirimPesan` menyimpan sendiri event `pesan_user`.

---

## 2026-11-04 · S-2026-11-04-claude-arsip

**Task:** T-060 (done)

**Yang dikerjakan:**

- `node-repo.arsipkanBeresLama(sekarang?, hari = 7)`: chat `beres` dengan `aktif_terakhir` lebih tua dari batas diisi `diarsip`. `pulihkanDariArsip(id)`: kosongkan `diarsip`, `beres` jadi `nunggu` + jam baru.
- `sesi-repo.ubahSesi` kini mengisi `aktif_terakhir` saat `status` berubah (sumber waktu beres).
- `db/arsip-otomatis.ts` (`mulaiArsipOtomatis`) dipanggil di `main/index.ts`: sekali saat mulai, lalu tiap jam. Konstanta di `shared/konstanta.ts`.
- IPC `node:pulihkan` (`window.fungu.node.pulihkan`).
- Test: `tests/db/arsip-otomatis.test.ts` (8). `lint`, `typecheck`, `test` (75), `build`, `format:check` bersih.

**Keputusan baru:** K-18
**Belum selesai / lanjut dari:** tombol "Pulihkan ke kanvas" di panel daftar chat tetap di T-062. Kanvas belum memuat ulang otomatis setelah arsip berkala (baru terlihat saat pohon dimuat ulang).
**Catatan untuk sesi berikutnya:**

- Adapter agent (T-030/T-031) harus memakai `ubahStatus`/`ubahSesi` agar `aktif_terakhir` tetap terisi; chat beres tanpa jam tidak pernah diarsip.
- Urutan tab Beres/Arsip di `daftarChatGrup` sudah memakai `aktif_terakhir`, cocok dengan K-18.

---

## 2026-11-04 · S-2026-11-04-claude-panel

**Task:** T-059 (done), T-062 (baru)

**Yang dikerjakan:**

- DB: `node-repo.daftarChatGrup` (CTE rekursif turun dari grup, sedalam apa pun). Tab `aktif` (bukan beres, tidak diarsip), `beres`, `arsip` (`diarsip` terisi). Saringan nama pakai `LIKE ... ESCAPE` (`%`, `_` dianggap huruf biasa). `LIMIT 30 OFFSET`. Mengembalikan `baris`, `total` (ikut saringan), `hitung` per tab (tanpa saringan). Tidak ada perubahan skema.
- IPC: kanal `node:daftar-chat` (`KANAL.nodeDaftarChat`, `window.fungu.node.daftarChat`), argumen divalidasi di main. Tipe di `shared/tipe.ts`, `CHAT_PER_HALAMAN` di `shared/konstanta.ts`.
- UI: `kanvas/PanelDaftarChat.tsx` (panel samping, lebar dianimasikan 0,4 dtk, Esc menutup, saringan ditunda 250 ms, "Muat N lagi"), logika murni di `kanvas/daftar-chat.ts`. Chip `✓ N` membuka tab Beres, kartu "+N chat lainnya" membuka tab Aktif. Kanvas dibungkus `.kan-tata` (flex) supaya panel berdampingan.
- Test: `tests/db/daftar-chat.test.ts` (8), `tests/kanvas/daftar-chat.test.ts` (11). `lint`, `typecheck`, `test` (67), `build`, `format:check` bersih. Dicoba di Electron nyata dengan DB contoh 75 chat aktif (data sementara, bukan data user): buka/tutup, ganti tab, saring, muat halaman berikutnya.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** baris belum bisa diklik (panel chat ada di T-032) dan belum ada tombol "Pulihkan ke kanvas" (T-060); dicatat sebagai T-062.
**Catatan untuk sesi berikutnya:**

- Urutan tab Beres/Arsip memakai `aktif_terakhir` sebagai pengganti "kapan beres"; ganti kalau T-060 menambah kolom waktu beres.
- Chat yang ada di dalam grup yang diarsip tetap dihitung (hanya bendera `diarsip` milik chat sendiri yang dilihat).
- Kamera tidak di-fit ulang saat panel menyempitkan kanvas (sengaja, seperti mockup).

---

## 2026-11-04 · S-2026-11-04-claude-k16

**Task:** T-058 (done)

**Yang dikerjakan:**

- `kanvas/aturan-tampil.ts` (baru): `terapkanAturanTampil(hutan, {batas, tampilkanBeres})`, fungsi murni. Node diarsip dan chat beres tidak digambar; grup menyimpan `beres` (chip `✓ N`); maksimal 8 chat per grup, urut `butuh_kamu` → `kendala` → `jalan` → `nunggu` lalu `aktif_terakhir` terbaru; sisanya satu kartu "+N chat lainnya" (`Kartu.lainnya`, id node negatif).
- `pohon.ts`: `Kartu` dapat `aktifTerakhir`, `beres`, `lainnya`. `tata-letak.ts`: kartu lainnya 270×44, grup +50px bila ada chip. `KartuNode.tsx`, `kanvas.css`, `Kanvas.tsx` (memakai aturan) menyesuaikan.
- Test: `tests/kanvas/aturan-tampil.test.ts` (12). `lint`, `typecheck`, `test` (48), `build`, `format:check` bersih.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** chip `✓ N` dan kartu "+N" belum membuka apa-apa (panel di T-059). Opsi `tampilkanBeres` sudah ada untuk tombol filter T-026. Belum dilihat di jendela Electron nyata.
**Catatan untuk sesi berikutnya:** `hitung` (badge status grup) tetap dihitung dari semua chat, termasuk yang tidak digambar. Query kanvas masih mengambil semua node; pemfilteran `diarsip` di DB ada di T-060.

---

## 2026-11-04 · S-2026-11-04-claude-animasi

**Task:** T-022 (done)

**Yang dikerjakan:**

- `kanvas/animasi.ts`: easing in-out kubik (sama dengan mockup), `kemajuan`, `campurKamera` (zoom geometris), 400 ms. Test: `tests/kanvas/animasi.test.ts` (7).
- `Kanvas.tsx`: kamera dianimasikan saat pohon berubah (pas pertama tetap langsung). Gestur roda dan seret latar membatalkan tween lalu mengikuti input langsung (K-09).
- `kanvas.css`: node bertransisi `left/top/width/height`, node baru muncul memudar; `GarisSambung.tsx` memakai `style.d` supaya bentuk garis ikut bergeser (transisi `d`). `prefers-reduced-motion` mematikan semuanya.
- `lint`, `typecheck`, `test` (36), `build`, `format:check` bersih.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** belum dilihat di jendela Electron nyata (animasi `d` mengandalkan Chromium).
**Catatan untuk sesi berikutnya:**

- T-061 (seret node): matikan transisi `left/top` selama drag (mis. kelas `.menyeret-node`), supaya node langsung mengikuti mouse.
- Tombol "pas layar" nanti cukup memanggil `animasikanKamera`.

---

## 2026-11-04 · S-2026-11-04-claude-gestur

**Task:** T-021 (done, bagian geser/zoom), T-061 (baru, seret node)

**Yang dikerjakan:**

- `app/src/renderer/kanvas/gestur.ts`: aturan gestur murni (`terapkanRoda`, `zoomDi`, `rodaMouse`).
- `Kanvas.tsx`: listener roda non-pasif, seret latar (pointer capture), kamera di `ref` dan dipasang ke state sekali per frame, isi dunia di-`useMemo` supaya kartu tidak dirender ulang saat kamera bergerak. Kamera tidak lagi di-reset saat jendela di-resize.
- `kanvas.css`: `touch-action: none`, kursor `grabbing`, `will-change: transform`.
- Test baru `app/tests/kanvas/gestur.test.ts` (8). `lint`, `typecheck`, `test` (29) bersih.

**Keputusan baru:** K-17
**Belum selesai / lanjut dari:** seret node + simpan `geser_x/y` dipecah ke T-061.
**Catatan untuk sesi berikutnya:**

- Belum diuji di trackpad/mouse sungguhan (tidak ada perangkatnya di sesi ini). Kalau ada yang salah tebak (mouse terbaca trackpad atau sebaliknya), ubah `rodaMouse`.
- Tombol "pas layar" belum ada; kamera pas-layar hanya saat data dimuat.

---

## 2026-11-04 · S-2026-11-04-claude-skala

**Task:** T-057 (done, diambil alih dari S-2026-11-04-zcode-skala atas izin user)

**Yang dikerjakan:**

- Mockup baru `design/acuan/Fungu Chat Menumpuk.html` (turunan dari `Fungu Node Tree.html`, ±1.100 chat contoh):
  - chat beres tidak digambar, dan grup menampilkan chip `✓ N`;
  - batas 8 chat per grup, sisanya jadi kartu "+N chat lainnya" yang membuka panel daftar, bukan memperluas kanvas;
  - panel "Semua chat di grup" dengan tab Aktif / Beres / Arsip, saring, dan 30 per halaman;
  - cari cepat Ctrl K, termasuk arsip, dengan tombol "Pulihkan ke kanvas";
  - Tweaks untuk batas per grup, lama sebelum diarsip, dan tombol uji "+1.000 chat aktif".
- Diuji di browser pane: dengan 2.143 chat, kanvas tetap menggambar 16 chat. Konsol bersih.
- `design/README.md`: mockup terdaftar sebagai acuan. `docs/KEPUTUSAN.md`: K-16. `docs/TASKS.md`: T-057 done, task baru T-058 sampai T-060, T-026 dan T-052 disesuaikan.

**Keputusan baru:** K-16 (kanvas hanya menggambar chat yang masih hidup)
**Belum selesai / lanjut dari:** implementasi di T-058 (aturan tampil), T-059 (panel daftar), dan T-060 (arsip otomatis).
**Catatan untuk sesi berikutnya:**

- Untuk T-060, `sesi` belum punya waktu kapan chat jadi beres. Pilih antara memakai `aktif_terakhir` atau menambah kolom baru, lalu perbarui `schema.sql` dan ARSITEKTUR.md dalam perubahan yang sama.
- Hitungan badge grup (`grup_status`) sudah mengabaikan node yang diarsip, jadi sejalan dengan K-16.

---

## 2026-11-04 · S-2026-11-04-zcode-kanvas

**Task:** T-020 (done)

**Yang dikerjakan:**

- `app/src/renderer/kanvas/pohon.ts`: `bangunPohon` — model tampilan kartu dari `Node[]` + `Sesi[]`: status & ringkasan chat dari sesi, warna warisan induk terdekat, jumlah chat per status di bawah grup (sedalam apa pun). Anak diurutkan dari `urutan`, `id`.
- `app/src/renderer/kanvas/tata-letak.ts`: port algoritme tata letak kiri→kanan dari mockup (GX 80, GY 18, ekstra 24 antar cabang paling atas, ukuran kartu chat/grup sama dengan mockup) + `jalurKurva` untuk garis sambungan.
- Komponen: `Kanvas.tsx` (muat data lewat `window.fungu`, kamera "pas layar" saat muat/resize, legenda status, keadaan kosong), `KartuNode.tsx`, `GarisSambung.tsx` (SVG + mata panah), `kanvas.css` (prefiks `kan-`).
- `App.tsx` kini langsung menampilkan Kanvas; `App.css` dihapus (gaya `muncul` pindah ke kanvas.css).
- Test baru `app/tests/kanvas/kanvas.test.ts` (11 test, murni tanpa DB).
- Skrip bantu `scripts/isi-contoh.js`: isi/hapus (`--bersih`) data contoh di DB dev, terdaftar di `scripts/README.md`.
- Verifikasi: `lint`, `typecheck`, `test` (21 lulus), `build` semuanya bersih; uji visual jendela nyata dengan data contoh — keadaan kosong dan pohon 15 node tampil sesuai mockup (warna warisan, badge grup, pill chat, kurva + panah).

**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:**

- Saat dev lewat binary Electron mentah, `userData` memakai nama "Electron", jadi DB jatuh di `%APPDATA%/Electron/fungu.db`; setelah dipaketkan pindah ke `%APPDATA%/fungu`. `scripts/isi-contoh.js` sudah cek kedua lokasi. Data contoh masih tertinggal di DB dev — hapus dengan `node scripts/isi-contoh.js --bersih`.
- Kanvas masih baca-saja. `dilipat` sengaja diabaikan dulu (semua grup digambar terbuka) — lipat + pratinjau mini di T-024, geser/zoom/seret di T-021, tween di T-022, klik node di T-025/T-032.
- Node paling atas (`parent_id` NULL) digambar sebagai hutan tanpa kotak akar virtual — mockup punya kotak "Second Brain" karena datanya statis; di aplikasi, "Second Brain" adalah grup biasa buatan user.
- Kamera "pas layar" saat ini instant (satu kali saat muat/resize); tween kamera menyusul di T-022.

---

## 2026-11-03 · S-2026-11-03-zcode-tooling

**Task:** T-014 (done)

**Yang dikerjakan:**

- Dev dependensi baru: `eslint`, `@eslint/js`, `typescript-eslint`, `prettier`, `vitest`.
- `app/eslint.config.mjs` (flat config, `no-explicit-any` = error), `app/.prettierrc.json` (tanpa titik koma, kutip tunggal, 100 kolom), `app/.prettierignore`.
- `app/vitest.config.mts`: alias `@shared`, environment `node`, pola `tests/**/*.test.ts`.
- Test baru: `app/tests/db/node-repo.test.ts` (6 test) dan `app/tests/db/sesi-event.test.ts` (4 test) — semuanya `:memory:`.
- Skrip `package.json`: `lint`, `format`, `format:check`, `test`, `test:watch`. `tsconfig.node.json` sekarang mencakup `tests/**` dan `vitest.config.mts`.
- Prettier dijalankan ke seluruh `app/` (beberapa berkas ikut dirapikan). `npm run lint`, `typecheck`, `test`, `build`, `format:check` semuanya bersih.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:**

- Vitest menangani impor `schema.sql?raw` karena lewat Vite; jadi test DB tidak perlu menyalin skema.
- Setiap test DB wajib `bukaDb(':memory:')` di `beforeEach` dan `tutupDb()` di `afterEach` — cache pernyataan ikut dibersihkan oleh `tutupDb()`.
- Config vitest harus `.mts` (bukan `.ts`): Vite memperingatkan sintaks ESM di berkas yang dianggap CommonJS.
- `npm install` sekarang menarik lebih banyak paket; 11 kerentanan "moderate" dari rantai dev tooling, belum ditindak.

---

## 2026-11-03 · S-2026-11-03-zcode-ipc

**Task:** T-013 (done)

**Yang dikerjakan:**

- `app/src/shared/ipc.ts`: `KANAL` (nama kanal) + `ApiFungu` (bentuk `window.fungu`).
- `app/src/main/ipc/`: `validasi.ts` (id/teks/objek/pilihan), `node.ts`, `sesi.ts`, `index.ts` (`daftarkanIpc()`).
- `app/src/preload/index.ts`: `window.fungu` sekarang punya `node.*` dan `sesi.*`; tiap fungsi memanggil satu kanal tetap, jadi renderer tidak bisa memilih kanal.
- `app/src/main/index.ts`: `daftarkanIpc()` dipanggil setelah `bukaDb()`.
- Uji lewat aplikasi hasil build + `executeJavaScript` di renderer: buat grup + chat, `pohon`, `ambil`, `statusGrup`, hapus (ikut anak), nama kosong ditolak, chat tidak bisa jadi induk. Semua sesuai.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:**

- Kanal baru: tambahkan di `KANAL`, tipe di `ApiFungu`, handler di `main/ipc/`, lalu satu fungsi di preload. Jangan pernah meneruskan nama kanal dari renderer.
- Galat dari handler muncul di konsol main sebagai "Error occurred in handler for …". Itu normal; pesannya sampai ke renderer lewat reject.
- Kolom sesi yang boleh diubah UI sekarang baru `status`, `ringkasan`, `model`. Perubahan provider/model penuh menyusul di T-040.
- T-014 (lint/test) masih kosong; uji DB/IPC sejauh ini masih skrip sementara di folder temp.

---

## 2026-11-03 · S-2026-11-03-zcode-db

**Task:** T-012 (done)

**Yang dikerjakan:**

- `app/src/main/db/koneksi.ts`: buka SQLite (`node:sqlite`), pragma `foreign_keys`/`busy_timeout`/WAL, migrasi lewat `PRAGMA user_version`, pembantu `transaksi`, `barisSatu`, `barisBanyak`, `jalankan` (pernyataan di-cache per SQL).
- `schema.sql` diimpor sebagai teks (`schema.sql?raw` + `sql-raw.d.ts`), jadi ikut masuk bundel main.
- `app/src/main/db/migrasi/index.ts`: daftar migrasi bernomor; v1 = `schema.sql`, daftarnya masih kosong.
- Repo: `node-repo.ts` (pohon, buat/ubah/pindah/arsip/hapus, `folderEfektif`, `statusGrup`), `sesi-repo.ts` (buat/ubah/status/biaya), `event-repo.ts` (tambah/daftar/hapus).
- `app/src/shared/tipe.ts`: tipe `Node`, `Sesi`, `EventChat`, `Provider`, `StatusChat`, dst.
- `app/src/main/index.ts`: DB dibuka sebelum jendela, ditutup saat `will-quit`.
- Uji: 19 cek lewat harness Node (trigger pohon, sesi hanya untuk chat, event, view, hapus berantai) + cek berkas nyata (WAL, `user_version` tetap 1 setelah dibuka ulang, data bertahan). `npm run build` lulus, skema terbukti ada di `out/main/index.js`.

**Keputusan baru:** K-15 (`node:sqlite`, bukan `better-sqlite3`)
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:**

- Repo memakai `db()` dari `koneksi.ts`; pemanggil cukup `bukaDb()` sekali (sudah ada di `main/index.ts`).
- Harness uji masih sementara di folder temp, belum masuk repo. T-014 yang membuat test permanen — pakai `bukaDb(':memory:')`.
- `event.isi` disimpan sebagai teks JSON apa adanya; parsing ada di adapter provider (T-030), bukan di repo.
- T-013 (IPC) bisa langsung memakai tipe di `shared/tipe.ts` dan repo yang sudah ada.

---

## 2026-11-03 · S-2026-11-03-zcode-riset

**Task:** T-007 (done)

**Yang dikerjakan:**

- User menjawab pertanyaan status: memilih usulan K-11.
- `docs/KEPUTUSAN.md`: K-11 berubah dari "Usulan" jadi **Berlaku** — agent selesai (`result`) → `nunggu`, `beres` hanya kalau user menandai sendiri, agent tidak menutup chat sendiri.
- Tabel status di `docs/ARSITEKTUR.md` sudah sesuai, tidak perlu diubah.

**Keputusan baru:** K-11 dikonfirmasi (Berlaku)
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** saat menulis pemetaan event → status (T-031), event `result` **tidak boleh** menghasilkan `beres`, hanya `nunggu`.

---

## 2026-11-03 · S-2026-11-03-zcode-riset

**Task:** T-056 (done)

**Yang dikerjakan:**

- `app/src/renderer/index.html`: CSP tidak lagi ditulis langsung, tinggal penanda `%CSP%`.
- `app/electron.vite.config.ts`: plugin `fungu-csp` mengisi `%CSP%` — versi dev tetap longgar (`'unsafe-inline'` + `ws://localhost` untuk hot reload), versi build produksi ketat:
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`
- `app/README.md`: aturan singkat soal penanda `%CSP%`.
- Diuji: `npm run build` → CSP ketat masuk ke `out/renderer/index.html`; uji asap jendela tersembunyi → judul, teks, dan `window.fungu` terbaca, **nol pesan error**. Dev server (`localhost:5173`) dicek: CSP longgar masih terpasang.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:**

- `style-src` sengaja masih `'unsafe-inline'` karena React menulis atribut style langsung. Kalau nanti mau lebih ketat, ganti ke CSS module/kelas lalu buang.
- `frame-ancestors` tidak dipakai: Chrome mengabaikannya kalau CSP lewat `<meta>` (sempat muncul sebagai error di uji asap, lalu dibuang).
- Uji asap jendela tersembunyi belum ada file-nya di repo; skripnya masih sementara. Kalau mau dipakai rutin, jadikan task (mis. `app/tests/uji-asap.mjs`).

---

## 2026-11-03 · S-2026-11-03-zcode-riset

**Task:** T-009 (done)

**Yang dikerjakan:**

- Cek langsung `claude --help` + satu percobaan jalan dengan `--input-format stream-json` di mesin dev (**claude 2.1.314**).
- `docs/ARSITEKTUR.md` bagian "Claude lewat CLI resmi": semua tanda ⚠️ dihapus dan diganti hasil verifikasi.
  - `--input-format stream-json` ada, hanya berlaku dengan `--print`; satu pesan user = satu baris JSON di stdin, proses tetap hidup.
  - Teks subagent: `--forward-subagent-text`.
  - `--permission-mode` pilihannya `acceptEdits`/`auto`/`bypassPermissions`/`manual`/`dontAsk`/`plan`; ada juga `--permission-prompts host|none`.
  - Hook `PermissionRequest` ada, jawabannya `hookSpecificOutput.decision.behavior` (`allow`/`deny`), exit code 2 tidak dipakai.
  - Event tambahan yang terlihat: `system`/`hook_started`, `system`/`hook_response`, `rate_limit_event` (sisa kuota). Baris `result` memuat `total_cost_usd`, `duration_api_ms`, `stop_reason`.
  - `--bare` terbukti melewati keychain dan OAuth → tetap dilarang (K-03).

**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:**

- Proses yang dibiarkan hidup: pakai `--input-format stream-json`, tulis satu baris per pesan, jangan tutup stdin.
- `rate_limit_event` bisa dipakai untuk T-051 (tampilan kuota) tanpa hitung sendiri.
- Izin: pilih **satu** jalur saja — `--permission-prompt-tool` (MCP) atau hook `PermissionRequest`. Hook lebih sederhana karena tidak butuh server MCP, tapi jawabannya harus lewat JSON hook, bukan exit code.

---

## 2026-11-03 · S-2026-11-03-zcode-riset

**Task:** T-008 (done)

**Yang dikerjakan:**

- Riset format output CLI **opencode** (v2.0.18, terpasang di mesin) dan **commandcode** (v1.47.0, terpasang).
- `docs/ARSITEKTUR.md` bagian "Provider lain" sekarang punya subbagian `### opencode` dan `### commandcode`: perintah headless, bentuk baris NDJSON, daftar event, cara izin/hentikan, dan catatan biaya/token.
- Bukti diambil langsung dari CLI-nya: `opencode run --format json` (sample nyata: `step_start`, `text`, `tool_use`, `step_finish`), `commandcode -p … --output-format json` (sample: `run_start`, `run_error`, `result`), plus daftar event dari kode `dist/cli.mjs` dan binary opencode.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:**

- opencode: `run --format json` mengirim teks **utuh per blok**. Kalau butuh teks bertahap, pakai `opencode serve` + SSE `GET /event` (`message.part.updated`, `session.idle`, `permission.asked/replied`).
- opencode punya `sesi` ID sendiri (`ses_…`) di setiap baris → cocok untuk `sesi.engine_session_id`.
- commandcode **wajib login** dulu (`cmd login`); tanpa itu langsung `401`. Model defaultnya lewat gateway mereka (`meituan/LongCat-2.0:free` saat dites).
- commandcode adalah satu-satunya provider yang memberi **delta teks & thinking** tanpa server tambahan (`text_delta`, `thinking_delta`), plus event `tool_queued/running/completed`.

---

## 2026-11-03 · S-2026-11-03-zcode-fondasi

**Task:** T-011 (done), T-056 (task baru)

**Yang dikerjakan:**

- Scaffold di `app/`: electron-vite 6 + Electron 45 + React 19 + TypeScript 5.9. Tidak ada `"type": "module"`; main/preload keluar sebagai CJS di `out/`.
- Konfigurasi: `app/package.json`, `electron.vite.config.ts` (alias `@shared`, `@renderer`), `tsconfig.json` + `tsconfig.node.json` + `tsconfig.web.json`.
- Proses main `app/src/main/index.ts`: single instance, jendela 1280×800 (min 900×600), `contextIsolation` + `sandbox` aktif, `nodeIntegration` mati, tautan luar dibuka di browser, jendela baru tampil setelah `ready-to-show`.
- Preload `app/src/preload/index.ts` + `index.d.ts`: mengekspos `window.fungu` (namaApp, platform, versiElectron). Belum ada IPC domain; itu T-013.
- Renderer: `index.html`, `main.tsx`, `App.tsx` (kartu pembuka sementara), `tema/dasar.css` (token warna terang dari mockup acuan, animasi masuk 420 ms).
- Uji asap: build lalu buka jendela tersembunyi, `window.fungu` dan teks judul terbaca. Lulus.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:**

- Perintah di `app/`: `npm run dev`, `npm run build` (typecheck + build), `npm start` (preview hasil build), `npm run typecheck`.
- `App.tsx` cuma penanda; akan diganti kanvas di T-020. Token warna sengaja ditaruh di `tema/dasar.css` supaya T-027 tinggal menambah tema gelap.
- CSP di `index.html` masih longgar (`'unsafe-inline'`, localhost) karena hot reload Vite. T-056 untuk mengeraskannya.
- Task berikutnya yang siap: T-012 (lapisan DB) dan T-013 (IPC). T-012 lebih enak dikerjakan dulu.

---

## 2026-11-03 · S-2026-11-03-video-demo (lanjutan)

**Task:** T-053 (done, diperbarui)

**Yang dikerjakan:**

- Video demo diganti jadi 30 detik: `media/fungu-demo-30s.mp4` (1920×1080, 30 fps). File 15 detik dihapus.
- Tiga bagian, ada label di atas dan caption di bawah:
  - **Gambaran besar:** pohon proyek dan status agent.
  - **Pindah chat:** Diskon bertingkat → Notif pintu ke HP → Mockup node tree, lalu "butuh kamu" → Boleh.
  - **Kelola prioritas:** Sembunyikan yang beres → Fokus hari ini → masuk Olsera POS → balik ke Second Brain.
- `scripts/rekam-demo.js` diperbarui. `fit()` ditimpa khusus video supaya pohon tidak tertutup caption.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** naskah (waktu, kursor, caption) ada di fungsi `STORY`, di array `moves`, `clicks`, `caps`, dan `secs`.

---

## 2026-11-03 · S-2026-11-03-claude-desain (git)

**Task:** T-010, T-055 (done)

**Yang dikerjakan:**

- `git init` dengan branch `main`.
- `.gitignore`: node_modules, hasil build `app/out|dist|release`, file database `*.db`/`*.sqlite`, `.env`, log, setelan lokal.
- `.gitattributes`: teks selalu LF, mp4/png biner.
- Repo GitHub **privat** `zihadrizkyef/fungu` dibuat, commit pertama di-push ke `main`.

**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:**

- Commit/push tetap hanya kalau user minta (AGENTS.md).
- Task berikutnya: T-011 scaffold di `app/`.

---

## 2026-11-03 · S-2026-11-03-claude-desain (lanjutan)

**Task:** T-054 (done)

**Yang dikerjakan:**

- `AGENTS.md` sekarang jadi panduan utama untuk semua agent. `CLAUDE.md` tinggal `@AGENTS.md` + tambahan khusus Claude.
- Folder dirapikan:
  - `app/` (ketat, aturannya di `app/README.md`; kerangka folder `src/main`, `src/preload`, `src/renderer`, `tests` sudah dibuat);
  - `design/acuan/` + `design/arsip/`;
  - `scripts/` (berisi README).
- `schema.sql` pindah ke `app/src/main/db/schema.sql`.
- `media/rekam-demo.js` milik sesi video-demo pindah ke `scripts/`. Path mockup di dalamnya sudah disesuaikan ke `design/acuan/`.
- Path di semua dokumen sudah diperbarui. README root baru.

**Keputusan baru:** K-12, K-13
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:**

- Scaffold (T-011) dibuat **di dalam `app/`**, bukan di root. Folder kosong di `app/` ditandai `.gitkeep`; hapus `.gitkeep` kalau foldernya sudah berisi.
- Nama sesi sekarang menyertakan agent: `S-<tanggal>-<agent>-<topik>`.

---

## 2026-11-03 · S-2026-11-03-video-demo

**Task:** T-053 (done)

**Yang dikerjakan:**

- Membuat video demo 15 detik, 1920×1080, 30 fps: `media/fungu-demo-15s.mp4`.
- Isinya: kartu pembuka, buka grup, "butuh kamu" → izinkan migrasi, Fokus hari ini, masuk grup Olsera POS, ganti tema terang, kartu penutup.
- Skrip perekamnya: `media/rekam-demo.js` (sekarang `scripts/rekam-demo.js`) (puppeteer-core + Chrome + ffmpeg, memakai jam virtual supaya animasi mulus).

**Keputusan baru:** –
**Belum selesai / lanjut dari:** –
**Catatan untuk sesi berikutnya:** untuk rekam ulang, pasang `puppeteer-core` dulu, lalu `node scripts/rekam-demo.js <output.mp4>`. Naskah adegan ada di fungsi `STORY`.

---

## 2026-11-03 · S-2026-11-03-desain

**Task:** T-001 sampai T-006 (done)

**Yang dikerjakan:**

- Riset cara memakai langganan Claude lewat CLI resmi, plus format stream-json. Hasilnya: semua info (thinking, tool, biaya) tetap bisa didapat.
- Membuat mockup di `design/`:
  - gaya teknis;
  - 5 opsi gaya ramah;
  - node view;
  - **node tree ala Obsidian**. Ini yang dipilih user. Panel kiri dihapus atas permintaan user, lalu animasi halus ditambahkan.
- Menulis `design/schema.sql`: tabel `node` (pohon), `sesi`, `event`, `provider`, ditambah trigger dan view. Sudah dites di SQLite in-memory.
- Menulis CLAUDE.md, `docs/` (VISI, ARSITEKTUR, KEPUTUSAN, TASKS, PROGRESS), dan `design/README.md`.

**Keputusan baru:** K-01 sampai K-10 (berlaku), K-11 (usulan)

**Belum selesai / lanjut dari:** belum ada kode aplikasi. Folder ini juga belum jadi repo git.

**Catatan untuk sesi berikutnya:**

- Mulai dari T-010 (git init, minta izin user) lalu T-011 (scaffold). T-007 dan T-009 bisa dikerjakan paralel karena tidak menyentuh kode.
- User berkomunikasi dalam Bahasa Indonesia santai dan suka melihat hasil visual. Setiap perubahan UI perlu ditunjukkan lewat mockup atau preview.

