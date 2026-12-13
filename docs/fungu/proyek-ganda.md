# Project ganda: cegah duplikat saat tambah project, hapus dari kanvas

> **Status (2026-12-13): selesai di kode, sudah dicoba di Fungu Dev.**
> Keluhan user: "di halaman canvas, fitur popup harusnya bisa hapus project karena sekarang terdapat
> 2 project yg sama karena aku tidak tahu bahwa project tsb sudah di Add Project sebelumnya.
> tambahkan juga di fitur add project jika select project existing tambahkan message bahwa project
> sudah ada. lalu ada tombol shortcut untuk gunakan project tsb tanpa perlu cari ulang di fitur focus".
> Basis: Fungu v4.0.0 (ZCode v4). Bagian kanvas di [kanvas.md](kanvas.md).

## Masalah

1. **Duplikat tanpa peringatan.** `saveProject` di dialog Buat project tidak memeriksa project yang
   sudah ada dengan folder yang sama. Memilih folder yang sudah pernah ditambahkan menghasilkan
   project kedua dengan nama sama, dan keduanya tampil di kanvas.
2. **Tidak ada jalan hapus dari kanvas.** Menu klik kanan node project hanya berisi Tandai nanti,
   Lepas fokus, dan Tambah catatan. Untuk menghapus project yang salah, user harus kembali ke daftar
   sidebar atau Pengaturan → Proyek.
3. **Jalan pintas tidak ada.** Setelah tahu project sudah ada, user masih harus membuka dialog Fokus
   dan mencari project itu untuk memakainya.

## Keputusan

1. **Arti duplikat (dipilih user 2026-12-13).** Dua project dianggap sama bila berada di **Host yang
   sama** dan himpunan folder root-nya **identik** (jumlah dan setiap `rootPath`). Project yang sudah
   dihapus (soft delete) tidak dihitung; project itu punya jalur sendiri, yaitu dialog **Pulihkan
   project** yang sudah ada. Nama project tidak ikut dibandingkan: project dengan folder yang sama
   tetapi nama berbeda tetap duplikat, karena yang dipakai agen adalah foldernya.
2. **Peringatan muncul saat folder dipilih, bukan setelah Simpan.** Selama satu folder tujuan sudah
   dimiliki project aktif lain, dialog Buat project menampilkan pemberitahuan **"Project sudah ada:
   &lt;nama&gt;"** lengkap dengan tombol **Gunakan project ini**. Tanpa pemberitahuan, pengguna baru
   tahu setelah dua project terlihat di kanvas.
3. **Tombol Buat project dinonaktifkan selama duplikat.** `save()` juga berhenti lebih awal sebagai
   penjaga. Tidak ada penggabungan otomatis dan tidak ada project yang dihapus diam-diam.
4. **"Gunakan project ini" = fokuskan project yang sudah ada lalu tutup dialog.** Aksi ini memakai
   `preferences.setProjectFocused(project, true)` yang sama dengan kotak centang dialog Fokus, jadi
   project langsung muncul di kanvas tanpa mencari lagi. Dialog ditutup; tidak ada chat yang dibuat.
5. **Menu node project di kanvas mendapat item Hapus project.** Urutan: Tandai nanti / Fokuskan lagi,
   Lepas fokus, Tambah catatan, **Hapus project** (merah, ikon `Trash2`, paling bawah). Aksi ini
   memakai jalur yang sama dengan baris sidebar: `service.deleteProject(id, hostId)` (soft delete)
   lalu `refresh()`. File folder **tidak** dihapus; project bisa dipulihkan dari
   Pengaturan → Proyek ("Project dihapus").
6. **Konfirmasi sebelum hapus.** Berbeda dari baris sidebar, klik kanan di kanvas mudah terpicu dan
   node bisa salah sasaran, jadi item ini membuka konfirmasi lebih dulu: judul
   `Delete project "<nama>"?`, tombol `Delete project` bergaya destructive. Satu konfirmasi ini
   memakai `useConfirmDialog` yang sudah dipakai seluruh app.
7. **Tanpa perubahan data.** Tidak ada kunci baru, kolom baru, protokol, atau Host. Tidak ada
   preferensi fokus yang ditulis saat menghapus: begitu project hilang dari tree, kunci fokusnya
   tidak lagi berpengaruh (dan bila project dipulihkan, project kembali seperti semula).

## Pemetaan

| Bagian | Sumber | Catatan |
| --- | --- | --- |
| Deteksi duplikat | prop `projects` (`fullTree.projects`) + `hostId` formulir | Hanya mode buat (`project === null`); mode edit tidak diperiksa karena project itu dirinya sendiri. |
| Project tujuan tombol | `useOptionalProjectDirectory().preferences` | `setProjectFocused(existing, true)`; dialog ditutup lewat `onClose`. |
| Hapus project | `ProjectSidebarProps` + `service.deleteProject` (`IProjectService`) | Dipanggil dari `index.tsx` lewat `runProjectAction`, sama seperti baris sidebar. |
| Konfirmasi | `useConfirmDialog` / `confirmDialogStore` | `confirmVariant: "destructive"`. |

Alur tambah project (duplikat):

```
pilih folder → roots berubah → duplicate = project aktif lain dengan root identik di Host sama
  ├─ ada  → pemberitahuan "Project sudah ada: X" + [Gunakan project ini]
  │          ├─ klik tombol → setProjectFocused(X, true) → tutup dialog (project tampil di kanvas)
  │          └─ tombol Buat project nonaktif (save() juga berhenti)
  └─ tidak ada → Buat project seperti biasa
```

Alur hapus dari kanvas:

```
klik kanan node project → "Hapus project" → konfirmasi
  ├─ batal → tidak ada perubahan
  └─ setuju → service.deleteProject(id, hostId) → refresh() → node hilang dari kanvas
```

## Tempat kode

- Deteksi duplikat + pemberitahuan + tombol: `packages/ui/src/project-sidebar/ProjectEditor.tsx`.
- Item **Hapus project**: `packages/ui/src/project-sidebar/canvas/canvas-project-delete-item.tsx`
  (dipakai `canvas-node-menu.tsx`; dipisah supaya berkas menu tetap di bawah batas 800 baris).
- Penerus aksi hapus: `packages/ui/src/project-sidebar/index.tsx` (`deleteProjectFromCanvas`).

## Interaksi

| Aksi | Perilaku |
| --- | --- |
| Memilih folder yang sudah jadi project | Pemberitahuan di bawah daftar folder: **Project sudah ada: &lt;nama&gt;**, dengan tombol **Gunakan project ini**. Tombol Buat project nonaktif sampai folder itu dilepas. |
| Klik **Gunakan project ini** | Project yang sudah ada difokuskan (tampil di kanvas) lalu dialog ditutup. Tidak ada chat atau project baru. |
| Klik kanan node project → **Hapus project** | Konfirmasi dulu; setelah setuju, project dihapus lunak dan node hilang dari kanvas. Folder, chat, dan data project tidak dihapus oleh aksi ini. |
| Project duplikat yang sudah terlanjur ada | Hapus salah satunya lewat menu node project (butir di atas); project yang dipakai tetap ada dan bisa difokuskan dari dialog Fokus. |

## Penerimaan

1. Tambah project dengan folder yang sudah dimiliki project aktif lain pada Host yang sama menampilkan
   pemberitahuan dan tidak membuat project kedua; tombol Buat project tidak bisa ditekan.
2. Tombol **Gunakan project ini** memfokuskan project yang sudah ada, project itu muncul di kanvas,
   dan dialog tertutup.
3. Folder yang belum dimiliki project mana pun (atau hanya dimiliki project yang sudah dihapus)
   berperilaku seperti sebelumnya, termasuk dialog **Pulihkan project**.
4. Menu klik kanan node project menampilkan **Hapus project** berwarna merah dengan ikon; memilihnya
   meminta konfirmasi, dan setelah dikonfirmasi node hilang dari kanvas tanpa menghapus folder.
5. Project yang dihapus dari kanvas muncul di Pengaturan → Proyek → "Project dihapus" dan bisa
   dipulihkan.
6. Tidak ada perubahan DB, protokol, Host, atau preferensi fokus; `pnpm typecheck`, `pnpm lint`, dan
   architecture check lulus.
