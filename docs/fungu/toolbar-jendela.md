# Toolbar jendela Fungu

Status: Desktop lokal (Windows/Linux; macOS tetap memakai traffic light native).

Toolbar jendela adalah bar 40 px di paling atas jendela Fungu yang memuat brand, konteks
proyek/sesi, aksi header, dan tombol jendela. Dokumen ini mencatat aturan tampilannya
supaya perubahan berikutnya tidak menambah ukuran atau gaya yang berbeda-beda.

## Aturan produk

- Tinggi satu-satunya adalah `--fungu-app-toolbar-height` (40 px) di
  `packages/ui/src/styles.css`. Kanvas, panel sidebar, dan kartu chat mulai di bawah nilai
  ini. Jangan menulis 40 px langsung di komponen lain.
- Brand di kiri memakai margin kiri 14 px: avatar profil, teks "Fungu", pill build dev,
  lalu status pembaruan.
- Ruang tengah diisi breadcrumb **proyek › sesi aktif** yang non-interaktif
  (`FunguTitleBarBreadcrumb`). Isinya hanya konteks yang sudah ada; tidak menambah data
  atau perilaku baru. Breadcrumb disembunyikan pada jendela lebih sempit dari 1024 px
  supaya tidak bertabrakan dengan brand dan aksi, dan nama panjang dipotong dengan
  elipsis.
- Aksi header (workspace, bagikan, bantuan, terminal, panel samping) tetap di kanan,
  dipisahkan garis tipis dari tombol jendela.
- Tombol jendela memakai proporsi caption Windows 11: lebar 46 px
  (`--fungu-caption-button-width`), tinggi penuh toolbar, sudut lurus, tanpa celah, rata
  dengan tepi kanan jendela. Ikon bergaris ±1 px: minimize garis, maximize kotak, restore
  dua kotak bertumpuk, close silang.
- Hover minimize/maximize memakai `--color-hover`; hover close memakai merah Windows
  `#c42b1c` dengan ikon putih. Klik menjalankan `DesktopCommandIds` yang sama seperti
  sebelumnya (minimize, toggle maximize, close).
- Bagian toolbar yang kosong tetap menjadi area drag jendela; hanya elemen interaktif
  yang bertanda `[app-region:no-drag]`.

## Kepemilikan state

- `DesktopWindowControls` membaca status maximize dari
  `platform.onDesktopWindowChromeStateChanged` dan `getDesktopWindowChromeState`, lalu
  memilih ikon maximize atau restore. Tidak ada state maximize lain di renderer.
- Judul breadcrumb berasal dari `projectName` dan `activeTaskTitle` yang sudah dimiliki
  `WorkspaceShellLayout`; komponen tidak menyimpan salinan.

## Skenario terima

1. Jendela Windows/Linux menampilkan tiga tombol caption 46 × 40 px rata kanan tanpa
   celah; hover close merah, hover minimize/maximize abu-abu.
2. Klik minimize mengecilkan jendela, klik maximize/restore mengubah ukuran jendela dan
   ikonnya ikut berganti.
3. Area toolbar selain brand/aksi/breadcrumb dapat dipakai menyeret jendela.
4. Breadcrumb menampilkan "Proyek / judul sesi" di tengah pada jendela ≥ 1024 px, dan
   hilang pada jendela sempit tanpa menggeser brand atau tombol jendela. Chat tanpa proyek hanya
   menampilkan judulnya, atau "Chat baru" bila belum berjudul; nama folder `draft-<id>` tidak tampil.
5. Light dan dark theme sama-sama terbaca; tidak ada tombol yang menempel ke tepi kiri
   atau bertumpuk dengan tombol jendela.

## Di luar cakupan

- Mengubah perilaku minimize/maximize/close di main process.
- Menambah menu atau aksi baru pada breadcrumb.
