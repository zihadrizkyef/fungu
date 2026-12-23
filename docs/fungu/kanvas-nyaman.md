# Kanvas nyaman: Urungkan, tombol lebih sedikit, dan membuat langsung di kanvas

Status: 2026-12-23, semua tahap diimplementasikan dan diuji di Fungu Dev. Papan kerja: [kanvas-nyaman-tasks.md](kanvas-nyaman-tasks.md).
Aturan kanvas lain tetap di [kanvas.md](kanvas.md), [pohon-kanvas.md](pohon-kanvas.md), dan
[catatan-kanvas.md](catatan-kanvas.md).

## Masalah

User ingin kanvas senyaman Obsidian. Pemeriksaan di Fungu Dev 2026-12-23 menemukan:

- **Rapikan** menghapus semua posisi dan ukuran tanpa bisa dibatalkan. **Arsipkan chat** dan
  **Lepas fokus** juga tanpa Urungkan. Geser dan ubah ukuran tidak punya jalan kembali.
- **Muat semua** di tampilan Semua mengabaikan panel chat, jadi isinya bergeser ke kanan.
- Nama project satu kata yang panjang terpotong tanpa elipsis; tombol di node hanya 13 px pada zoom 66%.
- Tombol tengah tidak menggeser kanvas, dan klik dua kali latar tidak melakukan apa-apa.
- Sembilan kontrol berjejer di kiri atas dan hilang setiap kali kanvas digeser.

## Tahap 1: aman dan bisa dibatalkan

1. **Satu riwayat Urungkan** (`canvas-history.ts`), dimiliki CanvasView, hanya di memori, maksimal 50
   langkah. Setiap aksi mendaftarkan satu langkah; seluruh seretan = satu langkah.
2. `Ctrl+Z` (macOS `Cmd+Z`) membatalkan langkah terakhir. Tidak berlaku saat kursor di kotak teks atau
   ada dialog modal. Tidak ada redo.
3. Tombol **Urungkan** di toast dan `Ctrl+Z` memakai langkah yang sama, jadi satu aksi tidak bisa
   dibatalkan dua kali.
4. Yang tercatat: geser, ubah ukuran, pindah induk, kelompokkan, keluarkan, hapus kelompok, hapus
   catatan, Rapikan, Selesaikan chat, Arsipkan chat, dan Lepas fokus.
5. **Rapikan**, **Arsipkan chat**, dan **Lepas fokus** menampilkan toast dengan Urungkan.
6. **Muat semua** dan zoom dari tombol memakai area kanvas yang tidak tertutup panel chat.
7. Lebar bawaan project dan kelompok mengikuti nama (170-300 px, sama untuk node seinduk); ukuran yang diatur user
   tidak berubah. Angka 0 disembunyikan. Nama yang tetap tidak muat dipotong dengan elipsis. Tombol di node minimal 20 px di layar pada zoom 50% ke atas,
   tanpa menutupi nama.
8. **Tombol tengah + seret** dan **Spasi + seret** menggeser kanvas dari mana saja, termasuk di atas node.

## Tahap 2: tata letak baru

Mockup [design/kanvas-nyaman.html](../../design/kanvas-nyaman.html) disetujui user 2026-12-23:

- Kiri atas hanya **Chat baru** dan **Cari**; zoom di kanan bawah area kanvas yang terlihat.
- Tombol Fokus dan Rapikan pindah ke klik kanan latar; HUD tidak hilang saat menggeser.
- Bar bawah tengah **Catatan · Chat · Kelompok**: klik atau seret ke tempat yang diinginkan.
- Klik dua kali latar = catatan baru di titik itu, langsung mengetik.
- Klik project hanya menyorot, tidak meredupkan node lain.
- Menu project dikelompokkan dengan pemisah dan mendapat **Chat baru**; istilahnya selalu "chat".

## Tahap 3: mengedit langsung

1. **Ganti nama chat di node**: F2 atau menu **Ganti nama** mengubah judul menjadi kotak teks di node.
   Enter/klik luar menyimpan, Esc membatalkan, kosong atau sama = tidak berubah. Klik tetap membuka chat.
   Link skill/plugin di judul diedit dalam bentuk ringkas dan dipulihkan saat disimpan
   ([mention-skill-tampil-nama.md](mention-skill-tampil-nama.md)). Judul baru tampil selagi disimpan,
   kembali ke judul lama bila gagal, dan tidak masuk riwayat Urungkan.
2. **Warna** catatan dan kelompok: satu baris bulatan warna di menu klik kanan (bawaan + 5 warna).
   Disimpan di store masing-masing; data lama tanpa warna memakai bawaan. Masuk riwayat Urungkan.
3. **Tempel teks** (`Ctrl+V`) saat kursor tidak di kotak teks membuat catatan berisi teks itu di titik
   mouse terakhir di atas kanvas, atau di tengah area yang terlihat. Di dalam cabang, catatan masuk cabang.
   Yang bukan teks diabaikan.

## Tahap 4: Pohon ringkas

User memilih **Pohon ringkas** di [design/kanvas-banyak-project.html](../../design/kanvas-banyak-project.html)
2026-12-23, supaya banyak project tetap terbaca.

1. Project yang **belum berisi apa pun** (chat, draf, atau catatan) di dalam kelompok tampil sebagai **chip** kecil,
   berjejer di bawah nama kelompoknya: maksimal 3 per baris dan 340 px. Isi yang sedang dilipat tetap dihitung isi.
2. Project tanpa kelompok, Tanpa proyek, node cabang yang sedang dimasuki, dan project yang ukurannya diatur user
   tetap tampil sebagai node biasa.
3. Chip menjadi node biasa begitu mendapat isi, dan kembali menjadi chip bila isinya habis. Tidak ada state baru
   yang disimpan; bentuknya selalu dihitung dari data.
4. Klik, menu, seret, centang, pindah induk, keyboard, dan jatuhkan chat berlaku sama pada chip. Chip tidak punya
   garis ke kelompoknya dan tidak punya handel ukuran.
5. Lebar tiap project dan kelompok mengikuti namanya sendiri (170-300 px), menggantikan lebar seragam antarsaudara
   di Tahap 1 butir 7. Jarak antarnode dirapatkan.
6. Posisi dan ukuran yang pernah diatur user tidak berubah. **Rapikan** menyusun semuanya dengan tata letak baru.

## Bukan tujuan

Garis bebas antarnode, redo, sinkron antarperangkat, serta perubahan DB, protokol, Host, atau CLI.

## Penerimaan

1. Setiap aksi di Tahap 1 butir 4 kembali persis seperti semula lewat `Ctrl+Z`, dan lewat toast bila ada.
2. `Ctrl+Z` di kotak pesan atau editor catatan tetap membatalkan ketikan.
3. Dengan panel chat terbuka, Muat semua menempatkan seluruh isi di tengah area yang terlihat.
4. Nama panjang berakhir dengan "…"; tombol node mudah diklik pada zoom 66%.
5. Seret tombol tengah atau Spasi di atas node menggeser kanvas, bukan node.
6. Ganti nama, warna, dan catatan tempelan bertahan setelah reload; tema terang dan gelap benar.
7. Kelompok berisi banyak project kosong tampil sebagai chip tanpa saling menimpa; membuat chat di chip mengubahnya
   menjadi node biasa, dan seret, menu, serta Urungkan tetap bekerja.
8. `pnpm typecheck`, `pnpm lint`, dan `pnpm architecture:check --changed` lulus.
