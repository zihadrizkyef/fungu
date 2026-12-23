# Papan kerja: kanvas nyaman

> Papan progres untuk [kanvas-nyaman.md](kanvas-nyaman.md), **satu-satunya sumber status**.
> Satu task = satu subagen `sonnet-worker` (model `claude-agent/sonnet$medium`). Orkestrator meninjau diff,
> memperbarui papan, commit, menguji jendela, dan push.

## Aturan untuk subagen

1. Kerjakan **hanya** task yang diberikan. Baca spec-nya dulu. Jangan mengubah papan ini.
2. Jangan menjalankan git yang mengubah keadaan (`add`/`commit`/`push`/`stash`/`checkout`) atau
   `pnpm dev:desktop*`.
3. Folder kode: `packages/ui/src/project-sidebar/canvas/`. Komentar Bahasa Indonesia, ikuti gaya sekitar.
   Maks 800 baris per berkas; `CanvasView.tsx` sudah 784, jadi logika baru masuk hook sendiri.
4. Teks UI baru ditambahkan di 5 locale: `packages/ui/src/i18n/locales/{en-US,zh-CN,ja-JP,ko-KR,ru-RU}.ts`.
5. Jangan menambah test App (AGENTS.md). Jangan memakai timer untuk menutupi masalah urutan.
6. Sebelum lapor jalankan `pnpm typecheck`, `pnpm lint`, `pnpm architecture:check --changed`.

## Ringkasan status

| ID | Task | Tahap | Status | Bergantung |
| --- | --- | --- | --- | --- |
| K1 | Riwayat Urungkan + Ctrl+Z untuk aksi tata letak, Rapikan, pohon, catatan | 1 | done (2026-12-23) | - |
| K2 | Urungkan untuk Arsipkan, Lepas fokus, Selesaikan | 1 | done (2026-12-23) | K1 |
| K3 | Muat semua dan zoom menghormati panel chat | 1 | done (2026-12-23) | K1 |
| K4 | Lebar node mengikuti nama, elipsis, dan ukuran tombol node | 1 | done (2026-12-23) | K3 |
| K5 | Geser dengan tombol tengah dan Spasi | 1 | done (2026-12-23) | K4 |
| K6 | Ganti nama chat langsung di node | 3 | done (2026-12-23) | K12 |
| K7 | Warna catatan dan kelompok | 3 | done (2026-12-23) | K6 |
| K8 | Tempel teks menjadi catatan | 3 | done (2026-12-23) | K7 |
| K9 | Mockup interaktif tahap 2 | 2 | done (2026-12-23) | - |
| K10 | Tata letak kontrol: HUD ringkas, zoom kanan bawah, tidak hilang saat digeser | 2 | done (2026-12-23) | K5 |
| K11 | Bar bawah Catatan · Chat · Kelompok dan klik dua kali latar | 2 | done (2026-12-23) | K10 |
| K12 | Menu latar dan project, sorot tanpa redup, istilah "chat" | 2 | done (2026-12-23) | K11 |
| K13 | Mockup tampilan untuk banyak project | 4 | done (2026-12-23) | - |
| K14 | Pohon ringkas untuk banyak project | 4 | done (2026-12-23) | K13, K8 |

Urutan: K1 → K2 → K3 → K4 → K5 → K10 → K11 → K12 → K6 → K7 → K8 → K14, karena berkasnya bertumpuk. K9 dan K13 paralel
karena hanya menyentuh `design/`.

## K1 — Riwayat Urungkan

**Berkas:** `canvas-history.ts` (baru), `CanvasView.tsx`, `canvas-tidy.ts`, `canvas-node-drag.ts`,
`canvas-tree-actions.ts`, `canvas-note-actions.ts`, i18n.

- `useCanvasHistory()` memberi `record(undo: () => void): () => void` (identitas stabil). Nilai baliknya
  menjalankan `undo` sekali dan mengeluarkan langkah itu dari riwayat; setelah dibatalkan lewat jalur mana
  pun, pemanggilan berikutnya tidak berefek. Maks 50 langkah, yang tertua dibuang.
- Hook memasang `keydown` window untuk `Ctrl/Cmd+Z` tanpa Shift/Alt. Abaikan bila `defaultPrevented`, target
  input/textarea/select/contenteditable, atau ada dialog modal (selector sama dengan `canvas-palette-seed.ts`;
  ekspor dan pakai ulang helper-nya, jangan menyalin). Panggil `preventDefault` hanya bila ada langkah.
- Semua `onAction` Urungkan di `canvas-tree-actions.ts` dan `canvas-note-actions.ts` memakai hasil `record`.
- `groupNodes`: langkahnya didaftarkan saat nama selesai (`commitGroupName`), karena Esc sudah membatalkan.
  Kelompok kosong baru yang selesai diberi nama juga menjadi satu langkah (undo = hapus kelompok).
- Geser: satu langkah per seretan, dari `session.before`. Bila melepasnya memindah induk/mengelompokkan
  (`applyPlan` melakukan perubahan), cukup langkah milik aksi itu; jangan mendaftar dua kali. Aksi itu sudah
  mengembalikan posisi. Rencana `into`/`stay` ke induk yang sama tetap langkah geser.
- Ubah ukuran: simpan ukuran tersimpan (atau ketiadaannya) dan posisi sebelum mulai, satu langkah per seretan.
  Catatan memakai geometri di store-nya, termasuk `auto`.
- Klik tanpa bergeser tidak menambah langkah.
- Rapikan: simpan posisi, ukuran, dan geometri catatan yang diubah, juga kamera. Tampilkan toast
  `project.canvasTidied` ("Layout reset") dengan Urungkan 7 detik, pola sama dengan `undoToast`.
- Undo menulis lewat jalur state yang sudah ada (ref + setState bersama), jangan membuat jalur simpan kedua.

## K2 — Urungkan untuk aksi menu

**Berkas:** `canvas-node-menu.tsx`, `canvas-task-menu-items.tsx`, `CanvasView.tsx`, i18n; baca
`../useProjectTaskActions.ts` dan `../projectTaskMutation*`.

- Selesaikan chat: `onAction` memakai `record` dari K1.
- Lepas fokus: toast "{name} removed from focus" + Urungkan (`onSetProjectFocused(project, true)`).
- Arsipkan: setelah **berhasil**, toast "{title} archived" + Urungkan yang mengirim
  `{ kind: "archive", archived: false }` lewat jalur mutasi yang sama lalu refresh. `archive()` membalik
  nilai `task.archived` dari closure, jadi jangan dipanggil ulang untuk Urungkan. Komponen item menu sudah
  unmount saat Urungkan ditekan; pastikan tetap berjalan. Bila arsip gagal, jangan tampilkan toast sukses.
- Ubah berkas di luar folder kanvas sesedikit mungkin.

## K3 — Muat semua dan zoom menghormati panel chat

**Berkas:** `canvas-fit.ts`, `canvas-zoom.ts` (baru), `CanvasView.tsx`.

- Pindahkan `zoomAt`, efek `wheel`, dan `zoomFromCenter` dari `CanvasView.tsx` ke hook `canvas-zoom.ts` tanpa mengubah
  perilaku, supaya ada ruang untuk K5-K8 (berkas itu 792 dari maksimal 800 baris).

- `cameraForModel` selalu memakai `readCanvasReservedRightPx`, bukan hanya di dalam cabang.
- Panel yang ditutup dengan X tetap ter-mount (`data-chat-panel-hidden`) dan digeser lewat transform:
  pastikan lebarnya terhitung 0 saat tersembunyi, juga di tengah animasinya.
- `zoomFromCenter` memakai tengah area yang terlihat.

## K4 — Lebar node mengikuti nama, elipsis, dan ukuran tombol

**Berkas:** `canvas.css`, `canvas-nodes.tsx`, `canvas-group-node.tsx`, `canvas-build.ts`, `canvas-model.ts`.

- Lebar bawaan project dan kelompok mengikuti panjang nama: 170 sampai 300 px, dihitung di `canvas-build.ts` dengan
  fungsi murni dan deterministik (perkiraan lebar huruf, bukan mengukur DOM). Node yang ukurannya pernah diubah user
  tidak tersentuh. Node seinduk memakai lebar terbesar di antara saudaranya supaya kolom di kanannya tetap rata.
- Angka 0 tidak ditampilkan; tempatnya dipakai nama.

- Kata tunggal panjang ("RuangBelanja" di node 170 px) harus muat atau berakhir "…", bukan terpotong mentah.
- `.fungu-canvas-create`, `.fungu-canvas-enter`, `.fungu-canvas-count`, dan centang: area klik ≥ 20 px layar pada
  zoom ≥ 0,5, dengan `--fungu-canvas-k` (pola `--fungu-canvas-pick-size`). Boleh lewat pseudo-element agar
  tampilan tidak membesar, tetapi area klik antar tombol tidak boleh tumpang tindih.
- Tombol `+` yang belum tampil tidak boleh memakan tempat nama; saat hover ia boleh menutupi ujung nama
  dengan latar node. Pada node berukuran bawaan tidak boleh ada tombol yang keluar dari node.

## K5 — Geser dengan tombol tengah dan Spasi

**Berkas:** `canvas-node-drag.ts`, `canvas-pointer-drag.ts`, `canvas-window-keys.ts`, `CanvasView.tsx`, `canvas.css`.

- Tombol tengah, atau tombol kiri saat Spasi ditahan, selalu memulai mode `pan`, juga di atas node, tombol node,
  dan saat alat Buat kelompok aktif. Tidak pernah dianggap klik (tidak melepas pilihan, tidak membuka chat).
- Cegah autoscroll tombol tengah dan `auxclick` di kanvas.
- Spasi ditahan: kursor `grab`. Diabaikan di kotak teks. Spasi singkat pada node yang fokus tetap mengaktifkan
  node seperti sekarang, tetapi tidak bila dipakai untuk menggeser. Lepas status saat `blur` jendela.

## K10 — Tata letak kontrol

**Berkas:** `CanvasHud.tsx`, `canvas-scene.tsx` (`CanvasToolbar`), `CanvasView.tsx`, `canvas-branch-bar.tsx`, `canvas.css`, i18n.
Acuan: mode Usulan di [design/kanvas-nyaman.html](../../design/kanvas-nyaman.html), disetujui user 2026-12-23.

- Kiri atas hanya **Chat baru** dan **Cari** (berlabel). Zoom dan **Muat semua** di kanan bawah area yang terlihat, memakai
  `--fungu-canvas-safe-right`.
- HUD, zoom, dan gear tidak lagi menghilang saat kanvas digeser; hapus `useCanvasHudAutoHide` beserta pemakaiannya.
- Tombol Fokus, Rapikan, dan Buat kelompok hilang dari HUD. Fokus sudah ada di menu latar; tambahkan **Rapikan** ke menu
  latar di task ini juga supaya tidak pernah tak terjangkau. Alat Buat kelompok dipakai lagi oleh K11.

## K11 — Bar bawah dan klik dua kali

**Berkas:** `canvas-dock.tsx` (baru), `canvas-node-interactions.ts`, `canvas-grouping-overlay.tsx`, `CanvasView.tsx`, `canvas.css`, i18n.

- **Catatan · Chat · Kelompok** di bawah tengah area yang terlihat. Klik = dibuat di tengah area terlihat, tidak menimpa node.
  Seret = dibuat di titik lepas; di atas kelompok/project = masuk ke sana. Chat memakai jalur `createChatIn`/`onCreateTask`.
- Klik Kelompok saat ada node dicentang = kelompokkan yang dicentang; tanpa centang = alat kotak **Buat kelompok** yang ada.
- Zona lepas dan bar pilihan menggantikan bar bawah selama tampil, tidak menumpuk.
- Klik dua kali latar = catatan baru di titik itu, langsung mengetik. Tidak berlaku saat ada pilihan atau alat aktif.

## K12 — Menu, sorot, dan istilah

**Berkas:** `canvas-node-menu.tsx`, `canvas-tree-menu.tsx`, `canvas-node-interactions.ts`, `canvas-scene.tsx`, `CanvasView.tsx`,
`canvas.css`, i18n.

- Menu latar: Catatan, Chat, Kelompok baru di sini, pemisah, Fokus…, Rapikan, Muat semua.
- Menu project: Chat baru, Catatan, Kelompok | Masuk ke cabang, Pindahkan ke… | Tandai nanti, Lepas fokus | Hapus project.
- Klik project/kelompok hanya menyorot node itu. Redup karena kartu baca draf dan tanda Nanti tetap.
- Teks di kanvas selalu "chat"; pakai kunci i18n kanvas sendiri, jangan mengubah kunci upstream `taskList.*`.

## K13 — Mockup tampilan untuk banyak project

**Berkas:** `design/kanvas-banyak-project.html` (baru, satu berkas).

- Data rekaan dengan bentuk seperti kanvas user: 3 kelompok utama, 4 tingkat, ±20 project, ±10 chat, sebagian besar project
  tanpa chat, nama 5-22 huruf.
- Tiga tampilan yang bisa diganti dan diseret: **Sekarang**, **Pohon ringkas** (lebar ikut nama; project tanpa chat menjadi
  chip kecil berjejer di bawah kelompoknya), **Bingkai** (kelompok = kotak berisi project, bertingkat, ala Obsidian).

## K14 — Pohon ringkas

**Berkas:** `canvas-build.ts`, `canvas-model.ts`, `canvas-compact.ts` (baru), `canvas-nodes.tsx`, `canvas-scene.tsx`,
`canvas-node-drag.ts` bila perlu, `canvas.css`; selaraskan §Tata letak di `pohon-kanvas.md`.
Aturan produk: Tahap 4 di spec. Acuan: tampilan **Pohon ringkas** (`treeLayout("tree")`, `flow`) di mockup K13.

- Bentuk chip ditentukan di `buildCanvasModel` (misalnya `compact: boolean` di node project), murni dan deterministik.
  Lebar chip memakai `canvasCharEm`, bukan mengukur DOM.
- Ukuran: chip tinggi 26, jarak 6, mulai 7 px di bawah kelompok; kelompok tinggi 38, project 40; jarak tingkat 40 dari
  kelompok dan 32 dari project; antarsaudara 12, antarchat 6, antarblok akar 26.
- Tinggi dan lebar blok chip ikut dihitung: anak lain mulai di kanan blok chip, saudara di bawahnya tidak tertimpa. Garis
  dari kelompok lurus sampai melewati blok chip sebelum membelok, supaya tidak mencoret chip.
- Chip berposisi tersimpan tetap memakai posisinya dan tetap memesan slotnya, sama seperti node lain yang diseret.
- Hover/fokus menampilkan `+` Chat baru dengan area klik sesuai K4. Masuk ke cabang lewat menu dan `Alt+→`.
- Kelompok yang dilipat dan hanya berisi project kosong tetap punya tombol untuk membukanya.

## K6 — Ganti nama chat langsung di node

**Berkas:** `canvas-nodes.tsx`, `canvas-node-interactions.ts`, `canvas-node-menu.tsx`, `canvas-task-menu-items.tsx`,
`canvas-scene.tsx`, `CanvasView.tsx`, `canvas.css`.

- Editor mengikuti pola `CanvasGroupNameEditor` (sekali commit, IME, Esc). F2 pada node chat atau menu
  **Ganti nama** membukanya. Simpan lewat `useProjectTaskActions(...).rename`; gagal = toast yang ada.
- Judul baru langsung tampil sambil menunggu refresh; kembali ke judul lama bila gagal.
- Dialog rename kanvas (`CanvasRenameTaskDialog`) dihapus bila tidak dipakai lagi. `TaskRenameDialog` bersama tetap.

## K7 — Warna catatan dan kelompok

**Berkas:** `canvas-note-store.ts`, `canvas-tree-store.ts`, `canvas-tree-menu.tsx`, `canvas-node-menu.tsx`,
`canvas-nodes.tsx`, `canvas-group-node.tsx`, `CanvasView.tsx`, `canvas.css`, i18n.

- Field opsional `color?: "red" | "orange" | "green" | "blue" | "purple"`; nilai tak dikenal dianggap bawaan.
- Satu baris 6 bulatan di menu catatan dan kelompok, dengan `aria-label`, `aria-pressed`, dan nama warna di 5 locale.
- Catatan mewarnai kertasnya (tetap terbaca), kelompok mewarnai blok lembutnya. Terang dan gelap. Gaya terpilih menang.
- Perubahan warna memakai `record` dari K1.

## K8 — Tempel teks menjadi catatan

**Berkas:** `canvas-paste.ts` (baru), `canvas-note-actions.ts`, `CanvasView.tsx`.

- Dengarkan event `paste` window (bukan membaca clipboard sendiri). Abaikan bila target kotak teks, ada dialog modal,
  `defaultPrevented`, atau tidak ada `text/plain`. Pastikan composer tidak ikut menerima teks yang sama.
- Titik = posisi mouse terakhir di atas kanvas, atau tengah area terlihat (pakai K3). Menempel ke grid.
- Catatan langsung tersimpan dan terpilih, tidak masuk mode edit. Tinggi menyesuaikan jumlah baris dalam batas
  ukuran node. `Ctrl+Z` menghapusnya.

## K9 — Mockup interaktif tahap 2

**Berkas:** `design/kanvas-nyaman.html` (baru, satu berkas, tanpa dependensi atau jaringan).

- Meniru layar Fungu nyata: bar atas 40 px, kanvas penuh bertitik 22 px, panel chat mengambang di kanan 30%, node
  project/chat/kelompok/catatan dengan warna dari `canvas.css`. Tema gelap bawaan + tombol tema terang.
- Semua butir Tahap 2 di spec **berfungsi**: geser, zoom, seret node, bar bawah (klik dan seret), klik dua kali latar =
  catatan yang bisa langsung diketik, menu klik kanan latar dan project, tutup/buka panel chat.
- Sakelar **Sekarang / Usulan** untuk membandingkan. Teks Bahasa Indonesia, singkat. Tidak ada instruksi panjang.
- Zoom dan bar bawah ikut bergeser saat panel chat dibuka/ditutup, tidak pernah tertutup panel.

## Log

- 2026-12-23: papan dibuat.
- 2026-12-23: K9 selesai. Diuji di Edge headless dengan input mouse: klik dua kali, bar bawah (klik dan seret), geser
  termasuk tombol tengah, menu latar/project, tutup panel chat, kedua mode, tema terang. Menu latar mode Sekarang
  dibetulkan agar sama dengan aplikasi. Belum dicoba: jendela sempit.
- 2026-12-23: K1 selesai. Diff ditinjau; typecheck, lint, dan architecture:check lulus (TS6305 di `packages/desktop` ternyata
  cache `tsconfig.app-navigation.tsbuildinfo` yang basi). Uji jendela menyusul bersama K2-K8.
- 2026-12-23: user menyetujui mockup K9; K10 dipecah menjadi K10-K12. K4 diperluas karena nama project terpotong di
  kanvas user. K13 ditambahkan untuk menjawab kanvas dengan banyak project.
- 2026-12-23: K2 selesai. Orkestrator menambah pemulihan tanda Nanti saat Urungkan dan menyelaraskan `chat-nanti.md`.
- 2026-12-23: K13 selesai dan diuji dengan input mouse. Muat semua di jendela 1920x1080 dengan panel chat terbuka: Sekarang
  54%, Pohon ringkas 89%, Bingkai 92%.
- 2026-12-23: K3 selesai; `CanvasView.tsx` turun ke 738 baris. Ketiga pemeriksaan lulus.
- 2026-12-23: K4 selesai. Orkestrator membetulkan lebar saudara yang menyempit saat satu node di-resize. Uji jendela:
  periksa node yang melebar terhadap anak berposisi manual, dan handel resize atas/bawah yang kini di luar border.
- 2026-12-23: K5 selesai. K1-K5 diuji di Fungu Dev dengan input mouse/keyboard CDP dan lulus: Urungkan untuk geser, ubah
  ukuran, pindah induk, Rapikan, Selesaikan, Lepas fokus, dan Arsipkan; `Ctrl+Z` di composer tidak menyentuh kanvas; Muat
  semua dengan panel terbuka dan tertutup; geser tombol tengah dan Spasi di atas node; Spasi singkat tetap membuka chat.
  Belum diuji di jendela: Urungkan untuk kelompokkan, keluarkan, hapus kelompok, dan hapus catatan.
- 2026-12-23: K10 selesai, diff ditinjau, ketiga pemeriksaan lulus. Uji jendela digabung dengan K11. Alat Buat kelompok
  sementara tidak punya tombol sampai K11.
- 2026-12-23: berhenti atas permintaan user, dilanjutkan di laptop lain. K11 belum ada kodenya. Lanjutkan dari K11 sesuai
  urutan: satu subagen Sonnet effort medium per task, di background. Sisa di luar task: uji jendela K10 (belum pernah) dan
  Urungkan untuk kelompokkan, keluarkan, hapus kelompok, hapus catatan; baris fitur di `README.md` dan `README.en.md`. K14
  menunggu user memilih Pohon ringkas (saran) atau Bingkai di `design/kanvas-banyak-project.html`.
- 2026-12-23: dilanjutkan dari K11. User memilih Pohon ringkas untuk K14; aturannya ditulis di spec Tahap 4.
- 2026-12-23: K11 selesai, diff ditinjau, ketiga pemeriksaan lulus; uji jendela K10-K12 digabung. Chat baru tidak punya node
  sampai pesan pertama, jadi yang disimpan hanya induknya, bukan titik lepasnya. Kelompok lewat keyboard langsung membuat
  kelompok kosong karena alat kotak butuh mouse.
- 2026-12-23: K12 selesai, diff ditinjau, ketiga pemeriksaan lulus. Dialog Fokus masih memakai `taskList.untitled` karena
  dipakai bersama sidebar.
- 2026-12-23: K10-K12 diuji di Fungu Dev dengan input mouse CDP dan lulus: klik dua kali latar, bar bawah (klik, seret ke
  latar dan kelompok, Esc), bar bawah berganti dengan zona/alat/pilihan, isi ketiga menu, sorot tanpa redup, panel chat
  terbuka dan tertutup, tema terang. Urungkan untuk kelompokkan, keluarkan, hapus kelompok, dan hapus catatan juga lulus.
  Belum diuji: jendela sempit dan chat baru yang benar-benar dikirim dari bar bawah.
- 2026-12-23: K6 selesai, diff ditinjau, ketiga pemeriksaan lulus. Judul berisi mention diedit dalam bentuk ringkas dan link
  penuhnya dipulihkan saat disimpan. Uji jendela K6, K7, K8, dan K14 digabung di akhir.
- 2026-12-23: K7 selesai, diff ditinjau, ketiga pemeriksaan lulus. Teks pudar dan tautan di kertas kuning bawaan ikut
  digelapkan karena kontras lamanya di bawah 4,5:1.
- 2026-12-23: K8 selesai, diff ditinjau, ketiga pemeriksaan lulus. Tempelan di atas 50.000 karakter ditolak utuh dengan toast
  karena gagal simpan ke localStorage tidak memberi tanda. Penentuan titik kosong dipindah ke `canvas-place.ts`.
- 2026-12-23: K14 selesai, diff ditinjau, ketiga pemeriksaan lulus.
- 2026-12-23: K6, K7, K8, dan K14 diuji di Fungu Dev dengan input CDP dan lulus: 20 project rekaan (disisipkan di halaman, tidak
  ke DB) tanpa tumpang tindih; seret chip dan kelompok, lipat, chat dilepas di chip, beserta Urungkan; ganti nama lewat menu
  dan F2, Esc, tanpa kedip; warna dan Urungkan, tema terang; tempel di latar, di cabang, dan di composer (event paste buatan,
  `Ctrl+V` asli hanya dipastikan sampai ke kanvas). Belum diuji: jendela sempit, chat pertama yang benar-benar dikirim dari
  chip atau bar bawah, warna setelah reload, dan gagal simpan nama. Papan selesai.
