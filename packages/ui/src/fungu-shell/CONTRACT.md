# fungu-shell

Modul ini ada karena Fungu menghapus panel kiri seluruhnya (K-72, T-179): navigasi,
Pengaturan, akun, dan tombol jendela pindah ke satu **title bar** selebar jendela.
Tidak ada logika bisnis di sini; komponennya hanya menerjemahkan props dari shell
menjadi tombol, dan semua aksi tetap milik `WorkspaceShellLayout`/`App`.

Invarian:

- **Satu title bar per jendela desktop.** Shell memasang `<FunguTitleBar>` sekali,
  `absolute` di atas baris shell (`pt-11` di baris itu). Jangan pasang lagi di view
  lain — layar kecil/remote memakai chrome upstream, bukan komponen ini.
- **View utama tidak disimpan di sini.** `workspaceMainView` datang lewat props;
  komponen hanya menandai item nav yang aktif (`aria-current="page"`). Semua
  perpindahan view lewat callback (`onOpenMap`, `onOpenAutomations`, …).
- **Title bar adalah satu-satunya drag region jendela di desktop.** Setiap kontrol
  wajib `[app-region:no-drag]`; tanpa itu tombolnya ikut menyeret jendela.
- **Window controls hanya digambar di sini** (`isWindowsDesktop || isLinuxDesktop`).
  `WorkspaceHeader` menerima `showInlineWindowControls={false}` supaya tidak dobel.

Titik temu dengan modul lain:

- `WorkspaceShellLayout` (modul `ui`) yang menyusun props; tidak ada impor balik.
- `project-sidebar` tidak diimpor. Peta tinggal di modul itu
  (`project-sidebar/workspace-map/`) karena membaca pohon proyeknya; shell mengambil
  peta lewat entrypoint publik `project-sidebar/index.tsx`.
