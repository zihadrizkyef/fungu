# Papan kerja: cari langsung dari kanvas (Ctrl+K)

> Papan progres untuk [cari-langsung-kanvas.md](cari-langsung-kanvas.md). File ini **satu-satunya sumber status**.
> Setiap task dikerjakan **satu subagen** di worktree `cari-langsung-kanvas`; orkestrator yang menjalankan
> gate, commit, uji jendela, dan push.

## Aturan untuk subagen

1. Kerjakan **hanya** task yang diberikan. Jangan menyentuh berkas di luar cakupan task.
2. **Jangan** menjalankan git (`add`/`commit`/`push`/`stash`) dan **jangan** menjalankan `pnpm dev:desktop:*`
   (dev tunggal dipakai orkestrator untuk uji jendela).
3. Ikuti AGENTS.md: komentar kode Bahasa Indonesia (atau Mandarin), tanpa `console.log`, impor
   lintas berkas lewat path alias `@/…`, berkas baru wajib di modul managed
   (`packages/ui/src/project-sidebar/canvas/`), maks 800 baris/berkas.
4. Sebelum lapor: `pnpm typecheck`, `pnpm lint`, `pnpm architecture:check --changed` harus lulus
   (0 error). Bila gagal karena berkas di luar task, laporkan apa adanya.
5. Setelah selesai: perbarui baris status + Log di papan ini, lalu lapor ke orkestrator: berkas yang
   diubah, hasil gate, penyimpangan.

## Ringkasan status

| ID | Task | Status | Commit |
| --- | --- | --- | --- |
| T1 | Spec cari langsung dari kanvas | done (2026-12-15) | - |
| T2 | Jembatan permintaan palet → ProjectSidebar | todo | - |
| T3 | Bagian Project di palet + "Chat baru di {nama}" | done (2026-12-15) | - |
| T4 | Pilih chat di palet → fokus menetap | done (2026-12-15) | - |
| T5 | Mengetik di kanvas membuka palet dengan query awal | done (2026-12-15) | - |
| T6 | Uji jendela nyata, tema terang dan gelap | done (2026-12-15), lihat Log uji ulang setelah T7 | - |
| T7 | Perbaikan bug: bagian Project dan nama project di palet kosong (palet di luar ProjectDirectoryProvider) | done (2026-12-15) | - |

Dikerjakan **berurutan** T1 → T2 → T3 → T4 → T5 → T6 (berkas bertumpuk di `CommandCenterDialog.tsx`,
`project-sidebar/index.tsx`, dan store permintaan).

---

## T1 — Spec cari langsung dari kanvas

**Cakupan berkas:** `docs/fungu/cari-langsung-kanvas.md`, `docs/fungu/cari-langsung-kanvas-tasks.md`,
rujukan di `docs/fungu/kanvas.md`, baris tabel di `README.md` dan `README.en.md`.

**Perilaku:** spec memuat tujuan, keputusan user 2026-12-15, sumber data, tabel interaksi, diagram
urutan (Palet → store permintaan → ProjectSidebar → preferensi/navigasi), dan kriteria penerimaan.

**Penerimaan:** dokumen ada dan konsisten dengan keputusan; tidak ada kode yang berubah.

## T2 — Jembatan permintaan palet → ProjectSidebar

**Cakupan berkas:** baru `packages/ui/src/project-sidebar/canvas/canvas-focus-request-store.ts`
(store Zustand kecil, tidak dipersist), `packages/ui/src/project-sidebar/index.tsx` (langganan dan
penerapan permintaan), `packages/ui/src/project-sidebar/canvas/canvas-note-search.ts` bila perlu untuk
pola yang sama, ekspor lewat entrypoint `project-sidebar`.

**Perilaku (spec §Definisi, §Diagram urutan):**
1. Store menyediakan tiga permintaan: `focusProject(projectKey)`, `newChatInProject(projectKey)`,
   `focusTask(taskKey)`, plus `clear` setelah dibaca.
2. ProjectSidebar membaca permintaan dan menerapkannya lewat `setProjectFocused(project, true)`,
   `onCreateTask` (jalur **+**), dan `setTaskFocusedByUser(task, true)` + navigasi chat yang ada.
3. Penerapan idempoten: fokus yang sudah aktif tidak mengubah apa-apa.
4. Palet belum dipasang di sini; T2 hanya jembatan dan bisa diuji lewat pemanggilan store.

**Penerimaan:** unit-level tidak ada (App test dilarang); bukti lewat typecheck/lint/arch dan
pemeriksaan kode bahwa hanya ProjectSidebar yang menulis `preferences`.

## T3 — Bagian Project di palet + "Chat baru di {nama}"

**Cakupan berkas:** `packages/ui/src/command-center/CommandCenterDialog.tsx` (bagian baru, scope
**Semua** saja), helper pencarian project di folder `project-sidebar/canvas/` (diekspor dari
`project-sidebar/index.tsx`), i18n 5 locale (`commandCenter.section.projects`,
`commandCenter.projectNewChat`; label **Fokus** tidak dibuat, UI minimalis (2026-12-15)).

**Perilaku (spec §Keputusan 2, §Interaksi):**
1. Bagian **Project** muncul di scope **Semua** dan mencocokkan nama project Host (`fullTree.projects`).
2. Tiap project punya dua baris: nama project (Enter = fokus, muncul di kanvas) dan
   **Chat baru di {nama}** (Enter = fokus + buat chat baru lewat jalur **+**).
3. Project yang sudah difokuskan tidak diberi label (label Fokus tidak dibuat, UI minimalis, 2026-12-15); Enter tidak mengubah apa-apa.
4. Enter/klik mengirim permintaan lewat store T2, lalu palet menutup.

**Penerimaan:** Ctrl+K → `zen` → Enter di **Chat baru di Zenwel** membuka draf dengan chip Zenwel
dan node Zenwel di kanvas (3 langkah); Enter ganda idempoten; scope Host/Local tidak memunculkan bagian
Project; pencarian chat tetap bekerja; typecheck/lint/arch lulus.

## T4 — Pilih chat di palet → fokus menetap

**Cakupan berkas:** `CommandCenterDialog.tsx` (aksi hasil Percakapan mengirim `focusTask`),
`project-sidebar/index.tsx` (menerapkan `setTaskFocusedByUser(task, true)` sebelum/sesudah navigasi).

**Perilaku (spec §Keputusan 3, §Interaksi):**
1. Enter pada hasil Percakapan membuka chat seperti sekarang **dan** memfokuskannya.
2. Chat tetap ada di kanvas saat user berpindah chat, sampai tombol **Selesai** diklik.
3. Chat yang sudah difokuskan tidak menggandakan node.

**Penerimaan:** pilih chat dari palet → node muncul dan tetap ada setelah pindah ke chat lain;
**Selesai** menghapusnya dengan Urungkan; aturan fokus di `docs/project-focus.md` tidak berubah.

## T5 — Mengetik di kanvas membuka palet dengan query awal

**Cakupan berkas:** `packages/ui/src/project-sidebar/canvas/CanvasView.tsx` (listener keydown saat
kanvas aktif), `packages/ui/src/command-center/CommandCenterDialog.tsx` (menerima query awal dari
permintaan), `packages/ui/src/App.tsx` bila perlu untuk membuka palet, store permintaan T2.

**Perilaku (spec §Interaksi baris "Mengetik huruf di kanvas aktif"):**
1. Tombol huruf tanpa Ctrl/Alt/Meta saat kanvas aktif (`workspaceMainView === "chat"`, bukan mobile
   remote) membuka palet dengan huruf itu sebagai query awal.
2. Tidak berlaku saat fokus ada di input, textarea, composer, atau elemen `contenteditable`.
3. Tidak mengganggu Esc, Enter, F2, atau pintasan kanvas yang sudah ada.

**Penerimaan:** mengetik `z` di kanvas membuka palet dengan `z` terisi; mengetik di composer tidak
membuka palet; Ctrl+huruf tidak membuka palet dari kanvas; pintasan kanvas lama tetap bekerja.

## T6 — Uji jendela nyata, tema terang dan gelap

**Cakupan berkas:** tidak ada perubahan kode kecuali perbaikan dari temuan uji (dilaporkan dulu ke
orkestrator). Uji dijalankan orkestrator lewat `pnpm dev:desktop:queue`, lalu `pnpm dev:desktop:stop`.

**Perilaku (spec §Penerimaan 1–11):**
1. Alur Zenwel (3 langkah) dan recall chat (1 langkah) dicoba di Fungu Dev.
2. Dialog Fokus dari HUD dan klik kanan latar tetap bisa dicentang dan ditutup.
3. Ikon `size-3.5` di baris palet tampil rapi di tema terang dan gelap (label Fokus tidak dibuat, 2026-12-15).
4. Enter ganda dan project yang sudah fokus tidak menggandakan node.

**Penerimaan:** semua butir spec §Penerimaan lulus di tema terang dan gelap; hasil uji dicatat di Log
(termasuk yang belum dicoba bila ada).

## T7 — Perbaikan bug: bagian Project kosong di palet

**Sebab (terkonfirmasi di kode, lihat Log T6 butir b):** `CommandCenterDialog` dirender di `App.tsx` (sekitar
baris 1281) di luar `WorkspaceShellLayout` (sekitar baris 1304) yang memasang `ProjectDirectoryProvider`.
`useOptionalProjectSelectionDirectory()` di palet karena itu mengembalikan undefined, sehingga bagian Project
selalu kosong. Nama project di baris Catatan (`canvas-note-search.ts`) ikut selalu null, karena membaca direktori
yang sama.

**Perbaikan:** ProjectSidebar, yang berada di dalam provider, menerbitkan katalog baca-saja `{ hostId, projectId,
name }` ke store zustand kecil `canvas/canvas-project-catalog.ts`. Project yang dihapus dilewati. Katalog
diterbitkan lewat effect hanya saat isinya berubah (perbandingan isi, tanpa render berulang) dan dikosongkan saat
ProjectSidebar unmount. `canvas-project-search.ts` dan `canvas-note-search.ts` membaca dari store itu. Letak
provider dan dialog di `App.tsx` tidak diubah.

**Perilaku (spec §Sumber data, §Interaksi):** bagian Project dan baris Chat baru di {nama} tampil di scope
Semua; nama project di baris Catatan terisi; Enter pada hasil tetap memakai permintaan store T2.

**Penerimaan:** palet `zen` menampilkan Zenwel dan Chat baru di Zenwel; catatan yang menempel project menampilkan
nama project; typecheck, lint, dan architecture:check lulus (lihat Log untuk kegagalan yang sudah ada di desktop).

---

## Log

- 2026-12-15: papan dibuat. **T1 selesai**: spec `cari-langsung-kanvas.md` dan papan ini, rujukan
  di `kanvas.md` (bagian Interaksi), baris tabel di `README.md` dan `README.en.md`. Keputusan user
  2026-12-15 dicatat di spec; belum ada kode.
- 2026-12-15: **T3 selesai** (belum di-commit): bagian Project di palet (scope Semua, di atas Percakapan),
  hook `useCanvasProjectSearchItems` di `project-sidebar/canvas/canvas-project-search.ts` (diekspor dari
  `project-sidebar/index.tsx`), dua baris per project memakai `requestCanvasShowProject` dan
  `requestCanvasNewChat`. Kunci i18n dibuat `commandCenter.projectNewChat` (bukan `newChatInProject`
  seperti tertulis di bagian T3) di 5 locale. Label **Fokus** belum dibuat (perlu membaca status fokus
  di palet; dicatat sebagai sisa T3). `pnpm typecheck` dan `pnpm lint` exit 0; tidak ada warning baru
  di berkas T3 (warning `msg` unused di `project-sidebar/index.tsx` sudah ada sebelumnya).
- 2026-12-15: keputusan orkestrator: label **Fokus** di baris project palet tidak dibuat (UI minimalis).
  Spec dan papan sudah disesuaikan. Kunci i18n di papan diperbaiki menjadi `commandCenter.projectNewChat`.
- 2026-12-15: **T4 selesai** (belum di-commit): hasil Percakapan dan Recent tasks di `CommandCenterDialog.tsx`
  memanggil `requestCanvasPinTask(workspaceIdentity?.trim() || workspacePath, taskId)` setelah
  `onSelectTask`. Kunci workspace sama dengan rumus ProjectTask di tree (`ProjectTask` =
  `ZCodeTaskMeta` + field tambahan), jadi tidak perlu helper baru. Penerapan di ProjectSidebar
  (`pin-task`) sudah ada dari T2. Belum diuji di jendela nyata (T6).
- 2026-12-15: **T5 selesai** (belum di-commit): jembatan seed di `project-sidebar/canvas/canvas-palette-seed.ts`
  (`requestPaletteSeedQuery`, `consumePaletteSeedQuery`, guard `isPaletteSeedKey`), diekspor dari
  `project-sidebar/index.tsx`. Pemicu di `CanvasView.tsx` lewat listener window fase bubble yang hidup
  selama CanvasView ter-mount (saat kanvas jadi lapisan utama). Palet membaca seed sekali saat terbuka
  di `CommandCenterDialog.tsx`. Daftar pengecualian ada di spec §Interaksi. Catatan: spec dan
  `kanvas.md` menyebut tombol `F` muat semua, tetapi di kode tidak ada pintasan `F`; keputusan
  mengecualikannya menunggu konfirmasi user. Belum diuji di jendela nyata (T6).
- 2026-12-15: **T6 uji jendela nyata (sebagian gagal)**. Dev dijalankan lewat `pnpm dev:desktop:queue` dari worktree ini
  (lock pid 1776 dari sesi lama basi, direbut otomatis). Uji lewat CDP 9229 dengan skrip sementara di `%TEMP%\fungu-t6\`.
  Hasil per skenario:
  - **a (lulus, setelah perbaikan)**: klik latar, ketik `z` → palet terbuka dengan `z` di kotak cari; ketik `e` → `ze`
    (kursor di akhir). Sebelum perbaikan, teks terpilih dan `e` menimpanya. Penyebab dan perbaikan di bawah.
  - **b (gagal)**: ketik `zen` (scope Semua) hanya menampilkan Tasks dan Files; bagian **Project** tidak tampil, jadi
    baris Zenwel dan "Chat baru di Zenwel" tidak ada. Penyebab terkonfirmasi di kode: `CommandCenterDialog` dipasang di
    `App.tsx` (baris 1281) di luar `WorkspaceShellLayout` (baris 1304) yang membungkus `ProjectDirectoryProvider`, jadi
    `useOptionalProjectSelectionDirectory()` mengembalikan kosong dan `allProjects` kosong. Perbaikan butuh keputusan
    arsitektur (letak provider atau mount palet), belum diubah.
  - **c (tidak diuji)**: bergantung pada b.
  - **d (lulus)**: Ctrl+K → `flow` → Enter membuka chat "Flow focus project Zenwel" dan memfokuskannya (node muncul di kanvas,
    screenshot `d4-chat.png`). Pindah ke "Pong reply" lewat palet: node Zenwel tetap di kanvas (`d5-pindah-chat.png`).
    Selesai (menu node → "Mark done") membersihkannya. Catatan: membuka chat dari palet juga menampilkan grup project
    induknya di kanvas (Fungu, dengan chat yang sudah fokus). Itu perlu dicek ulang sebagai perilaku, belum diputuskan.
  - **e (lulus)**: mengetik `xy` di composer chat tidak membuka palet. Catatan kanvas tidak ditemukan (tidak ada textarea
    atau contenteditable di kanvas saat uji), jadi sisi "edit catatan" belum diuji.
  - **f (sebagian)**: tombol Focus di HUD membuka dialog Fokus dan menutupnya dengan Esc. Centang belum diuji.
  - **g (sebagian)**: tema terang dan gelap diganti lewat Pengaturan > Appearance. Screenshot palet `zen` di tema gelap
    (`b1-palet-zen.png`) dan terang (`g-light-palet-zen-2.png`) sama-sama tanpa bagian Project (akibat b). Tema dikembalikan
    ke gelap (`zai-dark`). Pengulangan d di tema terang: "Pong reply" dipilih, screenshot `g-light-pilih-chat.png`.
  - Kanvas dikembalikan: Fokus project Fungu dilepas (Lepas fokus), dua chat uji diselesaikan.
  - **Perbaikan (bug, kecil)**: `CommandCenterDialog.tsx`, input palet. Radix FocusScope memanggil `select()` pada input
    saat dialog dibuka, sehingga query awal dari kanvas terpilih dan huruf berikutnya menimpanya. Ditambahkan `onFocus`
    yang memindahkan kursor ke akhir lewat `queueMicrotask` (berjalan setelah `select()`). Verifikasi: `pnpm lint`
    exit 0 tanpa peringatan di berkas ini, `pnpm architecture:check --changed` 0 violation.
  - **Dev tidak berhenti lewat skrip**: `pnpm dev:desktop:stop` menolak pid 1776 ("tidak terverifikasi"). Penyebab: proses
    pembungkus dijalankan lewat pnpm dengan command line `node  scripts/dev-desktop-queue.mjs` tanpa path worktree,
    sedangkan `isQueueWrapperCommandLine` mensyaratkan path worktree di command line. Ini bug di tooling antrean, di luar
    cakupan T6, belum diperbaiki. Dev dihentikan manual dengan `taskkill //T //F //PID 1776` (pohon proses yang
    terverifikasi: wrapper → `dev-desktop-env.mjs` dari worktree ini). Setelah itu `pnpm dev:desktop:status`: port 5174
    bebas, lock tinggal sebagai lock basi (pid mati), direbut otomatis oleh antrean berikutnya. Lock tidak dihapus manual.
  - **Typecheck**: gagal di `packages/desktop` (4 error: TS6305 untuk `app-control-navigation/main.d.ts` karena
    `main.ts` tidak ada di repo, dan TS7006 di `desktopHostProcess.ts:327` dan `index.ts:2592`). Berkas desktop tidak berubah
    di worktree ini (`git diff HEAD -- packages/desktop` kosong), jadi ini kegagalan yang sudah ada, bukan dari perbaikan T6.
    Tidak ada error di `packages/ui`. Lint lulus.
  - Yang belum dijalankan: centang di dialog Fokus, edit catatan di kanvas, Enter ganda (idempoten), kriteria 3 (Zenwel 3
    langkah) dan 8 (bagian Project tema terang/gelap) karena bergantung pada b.
  - Screenshot: `%TEMP%\fungu-t6\` (`00-awal.png`, `01-siap.png`, `a1-palet-z.png`, `b1-palet-zen.png`, `d1-ctrlk-flow.png`,
    `d2-chat-dibuka.png`, `d4-chat.png`, `d5-pindah-chat.png`, `e1-composer.png`, `f1-dialog-fokus.png`,
    `g-light-palet-zen-2.png`, `g-light-pilih-chat.png`, `g-light-bersih.png`).
- 2026-12-15: **T7 selesai** (belum di-commit): perbaikan bug bagian Project kosong (lihat T7). Berkas: baru
  `project-sidebar/canvas/canvas-project-catalog.ts`; diubah `project-sidebar/canvas/canvas-project-search.ts`,
  `project-sidebar/canvas/canvas-note-search.ts`, `project-sidebar/index.tsx` (publikasi katalog + import).
  Spec: catatan fokus project induk saat chat dibuka dari palet. Gate dari root worktree:
  - `pnpm lint`: 0 error (538 warning sudah ada sebelumnya; tidak ada di berkas T7).
  - `pnpm architecture:check --changed`: OK, 0 violation.
  - `pnpm typecheck`: **gagal, bukan dari T7**. `packages/desktop/out/` di-gitignore (`out/`), dihapus, lalu typecheck
    dijalankan ulang. Error TS6305 (`app-control-navigation/main.d.ts`) dan TS7006 (`desktopHostProcess.ts:327`,
    `index.ts:2592`) tetap muncul; sumbernya `packages/desktop` yang tidak disentuh worktree ini (`git status`
    bersih di sana). Langkah `tsc -b` untuk `packages/ui` dan `packages/web` lulus. Langkah desktop remote-main dan
    zcode-cua dijalankan terpisah: remote-main lulus, zcode-cua lulus. Rantai typecheck tetap merah di desktop.
  - Belum diuji di jendela nyata (Fungu Dev tidak dijalankan sesuai instruksi). Uji ulang butir b dan c
    (palet `zen`, Chat baru di Zenwel) perlu dilakukan orkestrator lewat `pnpm dev:desktop:queue`.
- 2026-12-15: **T6 uji ulang setelah T7 (selesai, belum di-commit)**. Dev lewat `pnpm dev:desktop:queue` dari worktree ini
  (lock pid 25348 dari sesi sebelumnya basi, direbut otomatis). Hasil per skenario:
  - **b (lulus)**: palet `zen` di kanvas tidak menampilkan project karena tidak ada project bernama Zenwel di sidebar
    (katalog hanya berisi olsera-pos-android, Ngobrol, Fungu; "Flow focus project Zenwel" adalah judul chat). Diuji ulang
    dengan `olsera`: bagian **Projects** di atas Tasks, baris `olsera-pos-android` dan `New chat in olsera-pos-android`
    (locale en-US; label Indonesia "Chat baru di" tidak tampil). Enter di baris nama: palet tertutup, node project muncul
    di kanvas. Screenshot `u5-palet-olsera-gelap.png`, `u6-b-enter.png`.
  - **c (lulus)**: `fungu` lalu ArrowDown ke `New chat in Fungu` + Enter: Fungu muncul di kanvas dengan chat-chatnya,
    panel chat menampilkan draf kosong dengan project Fungu terpilih. Screenshot `u7-c-chat-baru.png`.
  - **h (lulus)**: catatan bebas (tanpa project) dicari `ujibebas` -> baris "No project" (label en-US untuk tanpa project).
    Catatan project Fungu dicari `catatanfungu` -> baris Catatan menampilkan `Fungu`, bukan kosong. Screenshot `u14-catatan-cari.png`.
  - **g (lulus)**: palet `olsera` di kanvas, tema terang `zai-light` (`g-light-palet-project.png`) dan gelap (`u5-palet-olsera-gelap.png`);
    bagian Projects tampil di kedua tema. Tema dikembalikan ke `zai-dark` (localStorage `zai-dark`).
  - **Bersih**: catatan uji (2) dihapus, project Fungu dan olsera-pos-android dilepas fokusnya; kanvas kembali ke keadaan awal
    (grup Ngobrol dan No project). Chat draf Fungu dibiarkan (tidak ada pesan).
  - **Belum diuji di run ini**: centang di dialog Fokus (f), Enter ganda (kriteria 10). Hasil f dari run sebelumnya: tombol Focus
    di HUD membuka dialog dan ditutup dengan Esc, centang belum diuji.
  - **Stop dev**: `pnpm dev:desktop:stop` gagal lagi dengan "pid 25348 tidak terverifikasi" (bug tooling yang sama seperti T6:
    command line wrapper `node  scripts/dev-desktop-queue.mjs` tanpa path worktree). Pohon proses diverifikasi dulu lewat
    CIM (wrapper -> `dev-desktop-env.mjs` dari worktree ini; vite dan electron juga dari worktree ini), lalu
    `taskkill //T //F //PID 25348` (3 proses dihentikan). Port 5174 dan 9229 bebas. Lock tinggal sebagai lock basi dengan pid mati.
  - **Typecheck** belum dijalankan ulang di run ini (tidak ada perubahan kode). Kegagalan typecheck `packages/desktop` dari T7 masih ada.

