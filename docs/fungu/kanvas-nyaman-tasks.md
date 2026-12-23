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
| K2 | Urungkan untuk Arsipkan, Lepas fokus, Selesaikan | 1 | dikerjakan | K1 |
| K3 | Muat semua dan zoom menghormati panel chat | 1 | todo | K1 |
| K4 | Elipsis nama dan ukuran tombol node | 1 | todo | K3 |
| K5 | Geser dengan tombol tengah dan Spasi | 1 | todo | K4 |
| K6 | Ganti nama chat langsung di node | 3 | todo | K5 |
| K7 | Warna catatan dan kelompok | 3 | todo | K6 |
| K8 | Tempel teks menjadi catatan | 3 | todo | K7 |
| K9 | Mockup interaktif tahap 2 | 2 | done (2026-12-23) | - |
| K10 | Implementasi tahap 2 (dipecah setelah mockup disetujui) | 2 | menunggu user | K9 |

K1–K8 berurutan karena berkasnya bertumpuk. K9 paralel karena hanya menyentuh `design/`.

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

## K4 — Elipsis dan ukuran tombol node

**Berkas:** `canvas.css`, `canvas-nodes.tsx`, `canvas-group-node.tsx`.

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
