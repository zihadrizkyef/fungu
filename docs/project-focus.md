# Fokus: sidebar hanya berisi yang kamu kerjakan

> Fitur Fungu, selalu aktif (bukan mode, tidak ada sakelar). Spec untuk basis ZCode v4.0.0.

## Tujuan

Fungu dibuat supaya user bisa fokus: tidak ada sisa pekerjaan lama yang memperkeruh pikiran. Sidebar hanya menampilkan project dan chat yang ada di **daftar fokus**. Yang masuk dan keluar daftar fokus hanya ditentukan oleh tindakan user, bukan deteksi otomatis (status agen, waktu idle, dan sebagainya tidak dipakai). Data project dan chat tidak pernah diubah atau dihapus; ini murni tampilan.

## Aturan

### Yang tampil di sidebar

1. Chat tampil bila ada di daftar fokus. Chat juga tampil selama **sedang dibuka** (misalnya dibuka dari pencarian), supaya user tahu sedang di mana; setelah pindah chat, ia hilang lagi bila tidak difokuskan.
2. Project tampil bila ada di daftar fokus, atau bila memiliki chat yang tampil (chat fokus di project yang tidak difokuskan tetap tampil di bawah nama project-nya).
3. Di bawah project hanya chat yang tampil menurut aturan 1. Project fokus tanpa chat fokus tetap tampil dengan daftar kosong, sampai user melepas fokusnya.
4. Chat tanpa project dan chat tersemat mengikuti aturan 1.
5. Aturan berlaku sama untuk semua tampilan (Per project, Per grup, Terbaru, Belum dibaca).
6. Bila tidak ada yang tampil, sidebar menampilkan keadaan kosong dengan ajakan membuka **Fokus**.

### Masuk fokus otomatis (karena user sendiri yang membuatnya)

- Project yang user buat atau tambahkan lewat Fungu (dialog Buat project / tambah project remote / dari composer).
- Chat baru yang user mulai: chat yang muncul di daftar setelah aplikasi dibuka dan menjadi chat yang sedang dibuka.

Yang **tidak** otomatis masuk: project dan chat yang sudah ada sebelum fitur ini, dan chat yang dibuat otomatis tanpa dibuka user (automation, bot). Pertama kali fitur ini aktif pada instalasi yang sudah dipakai (sudah punya preferensi sidebar), sidebar kosong. Pada instalasi baru (belum ada preferensi sidebar sama sekali), project yang ada saat pemuatan pertama (misalnya project bawaan) ikut difokuskan supaya sidebar tidak kosong di hari pertama.

### Masuk fokus secara manual

- Tombol **Fokus** (ikon target) di header daftar sidebar membuka dialog **Fokus**: kolom cari, lalu semua project (tidak termasuk yang dihapus) dengan chat-nya (tidak termasuk yang diarsipkan), masing-masing dengan kotak centang. Centang/uncentang langsung berlaku; tidak ada tombol simpan.
- Daftar bisa dilipat per project: tombol chevron di baris project menyembunyikan/menampilkan chat di bawahnya; ikon chevrons di samping kolom cari melipat/membuka semua grup sekaligus. Keadaan awal semua terbuka; saat mencari, semua grup dengan hasil ditampilkan terbuka. Keadaan lipatan tidak disimpan (hilang saat dialog ditutup). Project tanpa chat menampilkan keterangan kosong, tanpa tombol chevron.
- Baris chat yang tampil karena sedang dibuka punya tombol **Fokuskan**.
- Menu klik kanan project: **Fokuskan project**.

### Keluar fokus (hanya oleh user)

- Chat: tombol hover **Selesai** (ikon centang lingkaran, `task-done-<taskId>`) atau klik kanan → **Selesai**, di semua tampilan termasuk Per grup (di Per grup tombolnya berada sebelum Pindah ke atas/Tutup, dan item menunya paling atas). Chat hilang dari sidebar, termasuk bila sedang dibuka (pengecualian "sedang dibuka" tidak berlaku untuk chat yang baru saja diselesaikan sampai user membukanya lagi).
- Project: klik kanan / menu lainnya → **Lepas fokus project**.
- Dialog Fokus: hapus centang.

Membuka lagi: lewat dialog Fokus (centang lagi) atau pencarian Ctrl+K lalu **Fokuskan** di baris chat.

### Yang tidak terpengaruh

- Pemilih project di composer, pencarian (Command Center), navigasi dari notifikasi/App Control, pengaturan project, dan halaman Arsip tetap melihat semua project dan chat.
- Badge belum dibaca di dock/sistem dihitung seperti biasa.

## Pemilik state dan penyimpanan

- Pemilik tunggal: `useProjectSidebarPreferences` (preferensi sidebar milik renderer), objek yang sama dengan urutan dan status buka/tutup project, `localStorage` key `zcode-project-sidebar-preferences`.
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

Deteksi chat baru (`useAutoFocusNewTasks`): kunci chat di tree pertama yang selesai dimuat dicatat sebagai "lama". Chat yang muncul sesudahnya dicatat "baru"; chat baru yang menjadi chat aktif dimasukkan ke fokus satu kali. Chat lama yang dibuka tidak dimasukkan.

## UI

- Tombol Fokus: `Button variant="ghost" size="icon-sm"` dengan ikon `Target`, di samping tombol cari, tooltip "Fokus" (`sidebar-focus-open`).
- Dialog Fokus memakai `Dialog` bersama (tanpa animasi tambahan); daftar bisa di-scroll, input cari mendapat fokus saat dibuka. Baris project tebal, chat menjorok di bawahnya; kotak centang `Checkbox` bersama (`focus-project-<projectId>`, `focus-task-<taskId>`). Tombol chevron grup (`focus-group-toggle-<projectKey>`, default terbuka) dan tombol lipat-semua (`focus-dialog-toggle-all`) hanya mengatur tampilan, tidak menyentuh preferensi fokus.
- Baris chat yang difokuskan tidak diberi penanda (semua yang tampil memang fokus). Baris yang hanya tampil karena sedang dibuka diredupkan (`opacity-60`) dan tombol hovernya **Fokuskan** (ikon `Target`).

## Penerimaan (E2E `packages/desktop/test/e2e/conversation-session/task-management/fungu-project-focus.test.ts`)

1. Chat baru yang dibuat user langsung tampil di sidebar (masuk fokus).
2. Klik **Selesai**: chat hilang dari sidebar.
3. Dialog Fokus: chat tercantum tidak tercentang; centang → chat tampil lagi; tanda bertahan setelah reload.
4. Tampilan Per grup: tombol **Selesai** dan klik kanan → **Selesai** sama-sama menghilangkan chat; dialog Fokus memasukkannya kembali. Kembali ke Per project, klik kanan → **Selesai**: chat hilang lagi.
5. Project yang dibuat lewat Fungu tampil; project yang ada di Host tapi belum difokuskan tidak tampil; centang di dialog → tampil; **Lepas fokus project** → hilang.
