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
