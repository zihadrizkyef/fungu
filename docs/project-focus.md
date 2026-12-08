# Fokus: sidebar hanya berisi yang kamu kerjakan

> Fitur Fungu, selalu aktif (bukan mode, tidak ada sakelar). Spec untuk basis ZCode v4.0.0.

## Tujuan

Fungu dibuat supaya user bisa fokus: tidak ada sisa pekerjaan lama yang memperkeruh pikiran. Sidebar hanya menampilkan project dan chat yang ada di **daftar fokus**. Yang masuk dan keluar daftar fokus hanya ditentukan oleh tindakan user, bukan deteksi otomatis (status agen, waktu idle, dan sebagainya tidak dipakai). Data project dan chat tidak pernah diubah atau dihapus; ini murni tampilan.

## Aturan

### Yang tampil di sidebar

1. Chat tampil bila ada di daftar fokus. Chat juga tampil selama **sedang dibuka** (misalnya dibuka dari pencarian), supaya user tahu sedang di mana; setelah pindah chat, ia hilang lagi bila tidak difokuskan.
2. Project tampil bila ada di daftar fokus, atau bila memiliki chat yang tampil karena sedang dibuka (chat sedang dibuka di project yang tidak difokuskan tetap tampil di bawah nama project-nya). Chat fokus di project yang tidak difokuskan **tidak** menarik project-nya: centangnya hanya disimpan (lihat aturan master–chat).
3. Di bawah project hanya chat yang tampil menurut aturan 1. Project fokus tanpa chat fokus tetap tampil dengan daftar kosong, sampai user melepas fokusnya.
4. Chat tanpa project dan chat tersemat mengikuti aturan 1.
5. Aturan berlaku sama untuk semua tampilan (Per project, Per grup, Terbaru, Belum dibaca).
6. Bila tidak ada yang tampil, sidebar menampilkan keadaan kosong dengan ajakan membuka **Fokus**.

### Masuk fokus otomatis (karena user sendiri yang membuatnya)

- Project yang user buat atau tambahkan lewat Fungu (dialog Buat project / tambah project remote / dari composer).
- Chat baru yang user mulai: chat yang muncul di daftar setelah aplikasi dibuka dan menjadi chat yang sedang dibuka.
- Chat ber-worktree yang user buat (centang "baru worktree" di composer atau **Fork ke worktree**): begitu muncul di daftar, langsung masuk fokus walau tidak menjadi chat yang sedang dibuka. Worktree dibuat di Host secara asinkron; bila user sudah membuka composer lain ketika worktree selesai, sesi itu memang tidak dibuka (agar composer baru tidak disela), jadi syarat "menjadi chat yang sedang dibuka" tidak akan pernah terpenuhi. Chat worktree hanya dibuat oleh tindakan user, jadi otomatis masuk fokus aman. Penandanya `worktreeRoot` pada baris task, bukan status aktif.

Yang **tidak** otomatis masuk: project dan chat yang sudah ada sebelum fitur ini, dan chat yang dibuat otomatis tanpa dibuka user (automation, bot). Pertama kali fitur ini aktif pada instalasi yang sudah dipakai (sudah punya preferensi sidebar), sidebar kosong. Pada instalasi baru (belum ada preferensi sidebar sama sekali), project yang ada saat pemuatan pertama (misalnya project bawaan) ikut difokuskan supaya sidebar tidak kosong di hari pertama.

### Masuk fokus secara manual

- Tombol **Fokus** (ikon target) di header daftar sidebar membuka dialog **Fokus** dua panel (master–detail): kolom cari di atas, panel kiri berisi semua project (tidak termasuk yang dihapus) plus "Tanpa project", panel kanan berisi chat project terpilih (tidak termasuk yang diarsipkan), masing-masing dengan kotak centang. Centang/uncentang langsung berlaku; tidak ada tombol simpan.
- Aturan master–chat: chat hanya bisa dicentang bila project-nya tercentang. Bila project tidak tercentang, kotak centang chat di panel kanan nonaktif (redup) dan keterangan singkat tampil di atas daftar; centang chat yang sudah ada **tetap tersimpan** dan aktif kembali saat project dicentang lagi. Chat "Tanpa project" tidak punya master, jadi kotaknya selalu aktif. Aturan ini hanya interaksi di dialog; jalur lain (auto-fokus chat baru, tombol **Fokuskan**, menu klik kanan) tidak berubah.
- Panel kiri memilih project yang ditampilkan di panel kanan lewat klik baris (bukan kotak centangnya); seleksi hanya tampilan dialog (tidak disimpan, hilang saat dialog ditutup). Saat mencari, panel kanan menampilkan hasil dari semua project dengan nama project sebagai pemisah; kotak centang tiap hasil tetap mengikuti aturan master–chat.
- Dua tombol **Pilih semua / Lepas semua** memisahkan level: tombol di header panel kiri berlaku untuk semua project, tombol di header panel kanan untuk chat pada lingkup panel kanan (chat project terpilih; saat mencari, hanya chat hasil pencarian). Pencentangan chat lewat tombol tetap mengikuti aturan master–chat (chat dengan project tidak tercentang dilewati); **Lepas semua** melepas semua chat di lingkupnya, termasuk yang tertahan aturan master–chat. Label tiap tombol berubah mengikuti keadaan lingkupnya (masih ada yang belum dicentang → "Pilih semua"; semuanya sudah → "Lepas semua"). Aksinya menulis preferensi per item, sama seperti mencentang baris satu per satu.
- Project tanpa chat menampilkan keterangan kosong di panel kanan, tanpa kotak centang di panel kiri untuk "Tanpa project".
- Baris chat yang tampil karena sedang dibuka punya tombol **Fokuskan**.
- Menu klik kanan project: **Fokuskan project**.

### Mode "Lihat semua" di kanvas

- Tombol **mata** di HUD kanvas mengaktifkan mode tampilan sementara. Mode ini tidak mengubah daftar fokus dan tidak disimpan: kamera, posisi/ukuran node tetap memakai penyimpanan kanvas yang sudah ada, sedangkan status mode dan batas muat hanya hidup di `CanvasView` (hilang saat dimatikan atau jendela dimuat ulang).
- Sumber datanya tree lengkap, bukan tree fokus: semua project (termasuk yang tidak difokuskan) tampil sebagai node dengan garis putus-putus dan opacity lebih rendah beserta chat-nya; project dan chat yang sudah difokuskan tampil normal.
- Setiap chat redup punya tombol **Fokuskan** yang muncul saat node di-hover atau difokuskan lewat keyboard. Aksi ini menambahkan chat ke daftar fokus **dan** memfokuskan project-nya; tanpa project fokus, chat itu tidak akan tampil lagi setelah mode ditutup.
- Setiap project redup punya tombol **Fokuskan** pada node project. Chat di dalamnya tetap redup sampai difokuskan sendiri; memfokuskan project saja menampilkan project kosong di kanvas normal.
- Skala: satu project menampilkan maksimal **8 chat** pada tampilan awal, dengan urutan yang sama seperti daftar project (`compareProjectTaskRows`). Chat yang sudah difokuskan dan chat yang sedang dibuka selalu ikut tampil walau berada di luar batas tersebut.
- Di bawah kolom chat tampil baris **Muat lagi 20 · sisa N** untuk project yang punya chat tersembunyi. Klik menambah 20 chat berikutnya untuk project itu tanpa menggeser kamera atau mengubah posisi node. Baris ini tidak tampil saat project dilipat.
- Header project menampilkan jumlah `tampil / total` selama mode aktif. Jumlah total tetap jumlah chat sebenarnya (bukan jumlah yang sedang dirender).
- Keluar: tombol **Keluar** di banner, tombol mata lagi, atau `Esc`. Saat keluar, batas muat per project direset; node yang tidak difokuskan hilang dari kanvas.
- Mode ini tidak menambah, menghapus, atau mengurutkan ulang data; tidak ada perubahan protokol, Host, atau skema DB.

### Keluar fokus (hanya oleh user)

- Chat: tombol hover **Selesai** (ikon centang lingkaran, `task-done-<taskId>`) atau klik kanan → **Selesai**, di semua tampilan termasuk Per grup (di Per grup tombolnya berada sebelum Pindah ke atas/Tutup, dan item menunya paling atas). Chat hilang dari sidebar, termasuk bila sedang dibuka (pengecualian "sedang dibuka" tidak berlaku untuk chat yang baru saja diselesaikan sampai user membukanya lagi).
- Project: klik kanan / menu lainnya → **Lepas fokus project**.
- Dialog Fokus: hapus centang.
- Arsipkan chat (menu klik kanan, tombol arsip, atau dari kanvas): chat otomatis keluar fokus. Chat arsip tidak bisa diuncentang di dialog, jadi tidak boleh menahan project-nya di sidebar. Pemeriksaan ini juga membersihkan entri fokus lama untuk chat yang sudah diarsip.

Membuka lagi: lewat dialog Fokus (centang lagi) atau pencarian Ctrl+K lalu **Fokuskan** di baris chat.

### Yang tidak terpengaruh

- Pemilih project di composer, pencarian (Command Center), navigasi dari notifikasi/App Control, pengaturan project, dan halaman Arsip tetap melihat semua project dan chat.
- Badge belum dibaca di dock/sistem dihitung seperti biasa.

## Pemilik state dan penyimpanan

- Pemilik tunggal: `useProjectSidebarPreferences` (preferensi sidebar milik renderer), objek yang sama dengan urutan dan status buka/tutup project, `localStorage` key `zcode-project-sidebar-preferences`.
- Mode Lihat semua dan batas muat per project adalah state tampilan `CanvasView` (`peek`, `peekLimits`), bukan preferensi. Batas memakai kunci grup kanvas (`projectKey`, atau `__fungu_canvas_unassigned__` untuk "Tanpa project"), dimulai 8 dan bertambah 20 per klik; tidak ditulis ke `localStorage`.
- Field: `focusedProjects: string[]` (kunci `projectKey` = `[hostId, projectId]`), `focusedTasks: string[]` (kunci `taskFocusKey` = `[hostId, workspaceKey, taskId]`). Field lama `doneTasks`/`showHidden`/`focusMode` diabaikan.
- Sinkron antarjendela lewat event `storage`; penerima tidak menulis balik.
- Per perangkat: tidak ikut ke laptop lain atau ke HP. Tidak ada perubahan protokol, Host, CLI, atau skema DB.

```text
tindakan user (Fokus dialog / Selesai / Fokuskan / menu project) ─┐
project dibuat lewat Fungu (onSaved) ─────────────────────────────┤─▶ preferences.setTaskFocused / setProjectFocused
chat baru muncul di tree lalu dibuka (useAutoFocusNewTasks) ──────┘        │
                                                                           ▼
Host readTree ─▶ ProjectDirectory tree ─▶ applyProjectFocus(tree, focus, chat aktif) ─▶ render sidebar
                                       └─▶ dialog Fokus / navigasi / composer / pencarian (tree lengkap)
```

`applyProjectFocus` adalah fungsi murni di `packages/ui/src/project-sidebar/focus.ts`. Status fokus sampai ke baris lewat `ProjectTaskListContext` supaya pembaruan aktivitas tidak me-render ulang semua baris.

Deteksi chat baru (`useTaskFocus`): kunci chat di tree pertama yang selesai dimuat dicatat sebagai "lama". Chat yang muncul sesudahnya dicatat "baru"; chat baru yang menjadi chat aktif **atau** memiliki `worktreeRoot` dimasukkan ke fokus satu kali. Chat lama yang dibuka tidak dimasukkan.

## UI

- Tombol Fokus: `Button variant="ghost" size="icon-sm"` dengan ikon `Target`, di samping tombol cari, tooltip "Fokus" (`sidebar-focus-open`).
- Dialog Fokus memakai `Dialog` bersama (tanpa animasi tambahan) dengan lebar `sm:max-w-2xl` dan tinggi `max-h-[80vh]`; input cari mendapat fokus saat dibuka. Panel kiri berisi baris pilih project (`focus-project-select-<projectKey>`, ikon folder, nama, jumlah chat) dengan kotak centang project (`focus-project-<projectId>`) di ujung kanan baris; panel kanan langsung berisi daftar chat project terpilih tanpa header nama (project terpilih sudah tersorot di panel kiri) dengan kotak centang `Checkbox` bersama (`focus-task-<taskId>`, kotak di ujung kanan baris). Saat project tidak tercentang, kotak centang chat-nya diberi `disabled` dan barisnya `aria-disabled="true"` tanpa mengubah preferensi chat; hasil pencarian memakai pemisah `focus-search-group-<projectKey>` dengan `data-owner-key`/`data-owner-project-id` di tiap baris chat. Tombol Pilih semua/Lepas semua level project memakai testid `focus-dialog-select-all-projects`, level chat `focus-dialog-select-all-chats`, dengan label pane ("Projects"/"Chats") di header masing-masing panel. Seleksi panel dan halaman "Tampilkan semua" hanya tampilan dialog, tidak menyentuh preferensi fokus.
- Baris chat yang difokuskan tidak diberi penanda (semua yang tampil memang fokus). Baris yang hanya tampil karena sedang dibuka diredupkan (`opacity-60`) dan tombol hovernya **Fokuskan** (ikon `Target`).
- Baris chat tidak menampilkan tombol hover **Arsipkan**; Fungu memakai **Selesai** sebagai cara utama mengeluarkan chat dari sidebar. Di Per project tombol hover yang tersisa adalah **Selesai** dan, untuk chat tersemat, **Lihat file**. Menu klik kanan tetap menyediakan **Arsipkan**, dan tampilan Per grup tetap punya **Tutup**; halaman Arsip tidak berubah.

## Penerimaan (E2E `packages/desktop/test/e2e/conversation-session/task-management/fungu-project-focus.test.ts`)

1. Chat baru yang dibuat user langsung tampil di sidebar (masuk fokus).
2. Klik **Selesai**: chat hilang dari sidebar.
3. Dialog Fokus: chat tercantum tidak tercentang; centang → chat tampil lagi; tanda bertahan setelah reload.
4. Tampilan Per grup: tombol **Selesai** dan klik kanan → **Selesai** sama-sama menghilangkan chat; dialog Fokus memasukkannya kembali. Kembali ke Per project, klik kanan → **Selesai**: chat hilang lagi.
5. Project yang dibuat lewat Fungu tampil; project yang ada di Host tapi belum difokuskan tidak tampil; centang di dialog → tampil; **Lepas fokus project** → hilang.
6. Dialog Fokus: bila project tidak tercentang, kotak centang chat-nya nonaktif; centang chat yang sudah ada tetap tersimpan (baris tetap tercentang, hanya nonaktif) dan aktif kembali saat project dicentang lagi. Chat "Tanpa project" tidak terpengaruh aturan ini.
7. Tombol Pilih semua/Lepas semua level project mengcentang/melepas semua project; level chat mengcentang/melepas chat pada lingkup panel kanan (chat project terpilih, atau hasil pencarian) dengan mengikuti aturan master–chat saat mencentang. Label tombol berubah mengikuti keadaan lingkup masing-masing.
8. Mode Lihat semua (`fungu-canvas-show-all`): project dan chat yang tidak difokuskan tampil redup (`fungu-canvas-node.is-ghost`); tombol `fungu-canvas-task-focus-<taskId>` menambahkan chat itu dan project-nya ke fokus sehingga tampil normal; baris `fungu-canvas-more-<groupKey>` menambah 20 chat berikutnya dan menampilkan `tampil / total`; `Esc` menutup mode dan node yang tidak difokuskan hilang.
