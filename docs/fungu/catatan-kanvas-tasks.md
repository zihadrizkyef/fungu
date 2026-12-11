# Papan kerja: catatan di kanvas (P2–P3)

> Papan progres untuk [catatan-kanvas.md](catatan-kanvas.md). File ini **satu-satunya sumber status**.
> Setiap task dikerjakan **satu subagen** di worktree `catatan-canvas`; orkestrator yang menjalankan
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

| ID | Task | Status | Bergantung |
| --- | --- | --- | --- |
| N1 | P2: Lepas/Tempel project + catatan project terhapus tampil bebas | done (2026-12-09) | - |
| N2 | P2: redup catatan ikut mode sorot dan tanda Nanti | done (2026-12-09) | - |
| N3 | P3: Markdown ringan (tautan + daftar centang) | done (2026-12-09) | - |
| N4 | P3: cari catatan dari Ctrl+K | done (2026-12-09) | - |

Dikerjakan **berurutan** N1 → N2 → N3 → N4 (berkas bertumpuk di `CanvasView.tsx`/`canvas.css`).

---

## N1 — Lepas/Tempel project + catatan project terhapus tampil bebas

**Cakupan berkas:** `canvas-note-store.ts`, `canvas-note-actions.ts`, `canvas-node-menu.tsx`,
`canvas-model.ts`, `CanvasView.tsx`, `project-sidebar/index.tsx`, `project-sidebar/contract.ts`
(bila perlu), i18n 5 locale.

**Perilaku (spec §Interaksi, §Penyimpanan):**
1. Store: aksi `setNoteProject(id, projectId | null)` yang mengubah `projectId` + `updatedAt`
   tanpa memindah `x`/`y`/`width`/`height`.
2. Menu klik kanan catatan urutannya: **Edit**, **Lepas dari project** (hanya bila
   `projectId != null`), **Tempel ke project…** (hanya bila `projectId == null`), **Hapus**.
3. **Tempel ke project…** membuka submenu berisi project yang **tampil di kanvas** (node
   `kind: "project"`; node Tanpa proyek tidak ikut). Pilih satu = `setNoteProject(note.id, project.id)`.
   Posisi catatan tidak berubah.
4. Catatan yang `projectId`-nya tidak ada lagi di daftar project Host tampil sebagai **catatan
   bebas** (posisi lama, tanpa garis). Untuk itu `CanvasView` menerima prop baru
   `knownProjectIds?: ReadonlySet<string>` (semua project Host) dari
   `packages/ui/src/project-sidebar/index.tsx` (`fullTree.projects`, bukan tree fokus). Bila prop
   tidak diberikan, perilaku lama (tersembunyi) tetap berlaku agar tidak memutus pemakai lain.
5. Teks i18n baru: `project.canvasNoteDetach`, `project.canvasNoteAttachTo` (+ label submenu bila
   perlu), di en-US/zh-CN/ja-JP/ko-KR/ru-RU.

**Penerimaan:** catatan menempel → Lepas → jadi bebas di posisi sama; catatan bebas → Tempel →
project terpilih, garis muncul; project dihapus → catatan terlihat sebagai bebas dan bisa
dilepas/ditempel ulang; typecheck/lint/arch lulus.

## N2 — Redup catatan ikut mode sorot dan tanda Nanti

**Cakupan berkas:** `canvas-scene.tsx` (utama), `canvas.css` bila perlu.

**Perilaku (spec §Tampilan):**
1. Catatan yang menempel ke project lain redup saat satu project disorot — sudah ada, **verifikasi**
   dan pertahankan.
2. Tambahan: bila project ditandai **Nanti** (`laterProjectKeys`), catatan yang menempel padanya
   ikut redup dengan aturan yang sama seperti chat/draf di klaster itu.
3. Catatan bebas (`projectNodeKey === null`) tidak pernah diredupkan oleh mode sorot atau Nanti.
4. Garis putus-putus project → catatan ikut redup bersama nodenya.

**Penerimaan:** tandai sebuah project Nanti → catatan pemempelnya redup, catatan bebas tetap penuh;
sorot project lain → catatan project lain redup; tanpa perubahan data/tata letak.

## N3 — Markdown ringan (tautan + daftar centang)

**Cakupan berkas:** baru `packages/ui/src/project-sidebar/canvas/canvas-note-markdown.tsx`
(di modul `project-sidebar` yang managed), `canvas-nodes.tsx`, `canvas.css`, i18n bila perlu.

**Perilaku (spec §Tampilan):**
1. Tampilan baca catatan merender:
   - `[teks](url)` → tautan;
   - URL polos `http(s)://…` → tautan;
   - baris `- [ ]` dan `- [x]` → kotak centang (klik membalik tanda `[ ]` ⇄ `[x]` di teks catatan
     lewat aksi simpan yang sudah ada);
   - baris `- ` → butir.
   Teks lain tetap apa adanya (baris baru dipertahankan). **Edit tetap `textarea` polos.**
2. Klik tautan membuka browser lewat jalur platform yang sudah dipakai aplikasi (cari helper yang
   ada; jangan panggil `window.zcode` langsung). Klik tidak memilih, tidak menggeser node, dan tidak
   memicu edit.
3. Tooltip `title` tetap teks asli. Kotak centang berhenti-propagation saat diklik.
4. Batas ukuran/elipsis tetap berlaku; jangan menambah dependensi Markdown.

**Penerimaan:** catatan berisi `[docs](https://example.com)`, `https://example.com`, dan
`- [ ] tugas` tampil sebagai tautan/butir/kotak; klik kotak mengubah teks tersimpan; klik tautan
tidak memindah node; edit inline tetap polos; typecheck/lint/arch lulus.

## N4 — Cari catatan dari Ctrl+K

**Cakupan berkas:** `canvas-note-store.ts` (permintaan fokus), `canvas-note-actions.ts` atau
`CanvasView.tsx` (konsumsi fokus), `packages/ui/src/App.tsx`,
`packages/ui/src/command-center/CommandCenterDialog.tsx`, `project-sidebar/index.tsx` (ekspor
helper scope + hook hasil pencarian), i18n 5 locale.

**Perilaku (spec §Interaksi baris Ctrl+K):**
1. Palet perintah yang sudah ada (Ctrl+K) menampilkan bagian **Catatan** di atas/bawah hasil chat:
   satu baris per catatan yang **tampil di kanvas Host aktif** (scope sama dengan catatan yang
   dirender), dicocokkan ke teks catatan; judul baris = cuplikan teks satu baris, keterangan =
   nama project (atau "Tanpa proyek" untuk catatan bebas).
2. Memilih baris: palet menutup, kanvas menyorot node catatan itu (`selectedKey`) dan memusatkan
   kamera ke catatan (tanpa masuk mode edit). Bila kanvas sedang tidak tampil (mode lain), pilihan
   tetap disimpan dan diterapkan saat kanvas tampil.
3. Implementasi seminimal mungkin tanpa menyentuh perilaku pencarian chat: item catatan dihitung
   dari store catatan + daftar project yang dipakai kanvas. Jangan menambah dependensi baru dan
   jangan meletakkan berkas baru di `command-center/`/`src/store/` (modul tidak managed) — helper
   baru taruh di folder canvas lalu diekspor dari `project-sidebar/index.tsx`.
4. Teks i18n baru untuk judul bagian, placeholder cuplikan, dan label "Tanpa proyek" bila belum ada.

**Penerimaan:** Ctrl+K → ketik potongan teks catatan → hasil muncul di bagian Catatan; Enter
menyorot node dan menggeser kamera ke catatan; pencarian chat tetap bekerja; typecheck/lint/arch
lulus.

---

## Log

- 2026-12-09: papan dibuat (P1 sudah di `main` `b01d0789`). Spec diperbarui lebih dulu: menu
  Lepas/Tempel, catatan project terhapus tampil bebas, redup ikut Nanti, Markdown ringan, Ctrl+K.
- 2026-12-09: **N1 selesai.** Berkas: `canvas-note-store.ts` (aksi `setNoteProject`),
  `canvas-note-actions.ts`, `canvas-model.ts` (`knownProjectIds` → catatan project terhapus tampil
  bebas), `canvas-node-menu.tsx` (Lepas/Tempel + submenu, tinggi menu 124), `CanvasView.tsx`,
  `canvas-view-config.ts`, `project-sidebar/index.tsx` (prop dari `fullTree.projects`), i18n 5
  locale (`project.canvasNoteDetach`, `project.canvasNoteAttachTo`). Gate: `pnpm typecheck` lulus
  (perlu `tsc -b --force packages/desktop/tsconfig.app-navigation.json` karena artefak `out/`
  worktree basi — bukan perubahan kode), `pnpm lint` 0 error, `architecture:check --changed`
  violations 0. Penyimpangan: submenu memakai gaya inline karena `canvas.css` di luar cakupan;
  item Tempel disembunyikan bila tidak ada project yang tampil. Catatan project terhapus awalnya
  masih menampilkan **Lepas dari project**; diperbaiki di follow-up di bawah.
- 2026-12-09: **N1 follow-up (temuan uji jendela).** `canvas-node-menu.tsx`: item Lepas/Tempel
  ditentukan dari keadaan yang dirender, yaitu `menuNode.projectNodeKey !== null`, bukan
  `note.projectId` mentah. Catatan orphan yang tampil bebas kini menampilkan **Tempel ke
  project…**; setelah ditempel ke project nyata barulah muncul **Lepas dari project**. Submenu,
  urutan item, dan `setNoteProject` tidak berubah. Gate: `pnpm typecheck` exit 0, `pnpm lint`
  0 error, `architecture:check --changed` violations 0. (Artefak `out/app-control-navigation`
  hilang lagi sebelum typecheck dan dibangun ulang dengan `tsc -b --force` — bukan perubahan
  kode.)
- 2026-12-09: **N2 selesai.** Berkas: `canvas-scene.tsx` saja — helper `isNoteDimmed` dipakai node
  dan garis: catatan menempel redup saat project lain disorot (perilaku lama, dipertahankan) atau
  saat project pemempelnya ada di `laterProjectKeys`; catatan bebas (`projectNodeKey === null`)
  tidak pernah redup; garis putus-putus project → catatan ikut `is-dim`. Tanpa perubahan
  `canvas.css` (`.fungu-canvas-edge.is-dim` sudah menang atas `is-note`). Gate: `pnpm typecheck`
  lulus (perlu `tsc -b --force` untuk `desktop/tsconfig.app-navigation.json` dan `packages/ui`
  karena artefak `out/` worktree basi — bukan perubahan kode), `pnpm lint` 0 error,
  `architecture:check --changed` violations 0.
- 2026-12-09: **N2 follow-up.** `canvas.css`: node catatan yang redup (`is-dim`) kembali penuh
  (opacity 1) saat `is-selected` atau `is-editing` (selector `--note.is-dim.is-selected` /
  `--note.is-dim.is-editing`, 0,3,0 menang atas `.is-dim` 0,2,0); textarea tidak lagi 34% opacity.
  Opasitas node chat/project dan garis putus-putus tidak berubah (garis tetap redup bersama
  project). Gate ulang: `pnpm typecheck` lulus, `pnpm lint` 0 error, `architecture:check --changed`
  violations 0.
- 2026-12-09: **N3 selesai.** Berkas baru `canvas-note-markdown.tsx` (parser inline tanpa
  dependensi: `[teks](url)` + URL polos → tombol tautan lewat `useOptionalPlatform().openExternal`;
  `- [ ]`/`- [x]` → kotak centang `role=checkbox`; `- ` → butir; teks lain apa adanya, baris baru
  dipertahankan). `canvas-nodes.tsx` merender mode baca lewat komponen itu (edit tetap textarea);
  `canvas.css` menambah gaya tautan/centang/butir inline dengan token kanvas (terang & gelap);
  i18n 5 locale menambah `project.canvasNoteToggleCheckbox`. Kotak centang memanggil
  `updateText` store (aksi teks yang sudah ada) dengan teks terbaru dari store; tautan/centang
  menghentikan pointerdown/klik/dblclick sehingga node tidak terpilih, bergeser, atau masuk edit.
  Gate: `pnpm typecheck` lulus, `pnpm lint` 0 error, `architecture:check --changed` violations 0.
  Catatan: worktree sedang dipakai agen N4; error typecheck sementara di `project-sidebar/index.tsx`
  hilang setelah edit mereka selesai, bukan dari berkas N3.
- 2026-12-09: **N4 selesai.** Berkas: `canvas-note-store.ts` (`focusRequest` + `requestNoteFocus`
  + `clearNoteFocus`, tidak dipersist), baru `canvas-scope.ts` (helper `canvasStorageScopeKey`)
  dan `canvas-note-search.ts` (`useCanvasNoteSearchItems`, `requestCanvasNoteFocus`),
  `CanvasView.tsx` (efek konsumsi fokus: `selectedKey` + kamera ke tengah, dilewati bila node
  belum ada), `project-sidebar/index.tsx` (pakai helper scope + ekspor helper lewat entrypoint),
  `CommandCenterDialog.tsx` (bagian **Catatan** khusus scope "Semua", Enter/mouse memanggil
  `requestCanvasNoteFocus`), i18n 5 locale (`commandCenter.section.notes`,
  `commandCenter.noteSnippetEmpty`; label bebas memakai `project.canvasNoProject`). Gate:
  `pnpm typecheck` lulus, `pnpm lint` 0 error, `architecture:check --changed` violations 0.
- 2026-12-09: **N4 follow-up.** Lubang UX: palet menampilkan semua catatan Host, padahal catatan
  yang menempel ke project tidak difokuskan/dilipat tidak dirender — memilihnya tidak melakukan
  apa-apa. Perbaikan: `canvas-note-store.ts` menambah state non-persisted
  `visibleNoteIds: ReadonlySet<string> | null` + `setVisibleNoteIds` (idempoten, tidak ditulis ke
  localStorage); `CanvasView.tsx` mem-publish `model.notes` saat model berubah dan mengirim `null`
  saat unmount; `canvas-note-search.ts` menyaring hasil ke `visibleNoteIds` bila bukan null
  (tetap scope Host + query). `focusRequest` yang menunggu saat node belum ada tidak berubah
  (dipakai saat kanvas tidak mounted / mode non-kanvas). Gate ulang: `pnpm typecheck` lulus,
  `pnpm lint` 0 error, `architecture:check --changed` violations 0.

