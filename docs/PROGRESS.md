# Catatan progres

Ini catatan serah-terima antar sesi. **Entri terbaru selalu di paling atas.** Di awal sesi, cukup baca 3 entri teratas.

File ini hanya menyimpan **paling banyak 8 entri**. Kalau lebih, pindahkan entri terbawah ke **paling atas** [PROGRESS-ARSIP.md](PROGRESS-ARSIP.md). Arsip hanya dibuka kalau perlu riwayat (cari dengan grep, jangan baca seluruhnya).

Format tiap entri:

```
## <tanggal> · <nama sesi>
**Task:** T-xxx, T-yyy (status akhirnya)
**Yang dikerjakan:** poin singkat, sebutkan file yang berubah
**Keputusan baru:** K-xx (atau "–")
**Belum selesai / lanjut dari:** apa yang tersisa dan di mana berhentinya
**Catatan untuk sesi berikutnya:** jebakan, hal yang perlu ditanyakan ke user, dll.
```

`<nama sesi>` mengikuti AGENTS.md: `T-<nomor> · <judul task>` (mis. `T-243 · Hapus proyek dari peta`). Sesi tanpa task memakai judul biasa, mis. `Riset kanvas legacy`.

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
