# Animasi composer dan kanvas

Status: 2026-12-26 disetujui user (mode edit opsi A, semua animasi harus halus, tanpa kedipan).
2026-12-27: geraknya diganti menjadi **Lentur** ([gaya-racikan.md](gaya-racikan.md)).

## Masalah

Banyak bagian composer dan kanvas muncul atau hilang seketika sehingga terasa kaku. Saat
"Batalkan dan edit", teks yang sama tampil di bubble lama dan di kotak chat tanpa penanda jelas.

## Aturan gerak

1. Hanya `opacity` dan `transform` (tinggi hanya untuk area yang sebelumnya membuat layout melompat).
2. Masuk berpegas 480ms: naik 10px atau skala dari 0.9, lewat sekitar 16% lalu diam (`--fungu-spring`;
   di `motion/react`: stiffness 840, damping 29). Opacity 200ms dan tinggi 240ms memakai
   `cubic-bezier(0.23, 1, 0.32, 1)` dan tidak ikut memantul. Keluar 160ms dengan kurva yang sama.
3. Tidak dianimasikan: aksi keyboard berfrekuensi tinggi (panel `/` dan `@`, navigasi baris, tinggi
   textarea saat mengetik, teks hilang setelah kirim atau pulih dari draf), serta gerak yang
   mengikuti pointer (seret, pan, zoom, resize).
4. Membuka sesi atau kanvas tidak memutar animasi untuk isi yang sudah ada.
5. `prefers-reduced-motion`: fade saja, tanpa gerak posisi, skala, atau tinggi.
6. Komponen bersama: `packages/ui/src/motion-presence/`.

## Mode edit (opsi A)

Mockup: [design/composer-mode-edit.html](../../design/composer-mode-edit.html).

- Bubble user yang diedit **dan seluruh jawaban giliran itu** (sebagian maupun penuh) diredupkan
  dengan transisi opacity; bubble diberi garis putus-putus warna brand.
- Keterangan di bawahnya: jawaban akan diganti saat dikirim; batal = tetap ada. Bila giliran itu
  sudah mengubah file, keterangan menyebut bahwa file tidak ikut dikembalikan kecuali memakai
  "Reset chat + files".
- Composer diberi border brand dan bar edit masuk dengan `rise`.
- Tidak ada yang dihapus sebelum kirim. Batal mengembalikan semuanya.
- "Batalkan dan edit" tampil untuk giliran `interrupted` yang pesan user-nya `canEdit`, **termasuk
  yang sudah punya jawaban sebagian** (menggantikan aturan 3 di
  [esc-stop-dan-batal-edit.md](esc-stop-dan-batal-edit.md)).
- State tetap milik `useComposerEditStore`; tidak ada salinan kedua.

## Verifikasi

- `pnpm typecheck`, `pnpm lint`, `pnpm architecture:check --changed`.
- Uji jendela Fungu Dev, tema terang dan gelap: batal-edit dengan jawaban sebagian (redup, batal
  memulihkan, kirim mengganti), lampiran, antrean, banner, buat/hapus node di kanvas, kartu dan bar
  kanvas, serta membuka sesi/kanvas tanpa animasi massal.

## Daftar bagian yang dianimasikan

### Kanvas

Node, garis, dan lapisan mengambang: `packages/ui/src/project-sidebar/canvas/canvas-motion.ts`.

| Bagian | Gerak | Status |
| --- | --- | --- |
| Node baru / dihapus (chat, draf, catatan, project, kelompok, lipat/buka, Urungkan) | Masuk fade + naik 10px berpegas; keluar fade 160ms di tempatnya | Selesai |
| Node bergeser karena susunan berubah (Rapikan, lipat, pindah lewat menu, data baru) | Geser `translate` berpegas 480ms | Selesai; tidak berlaku selama seret/resize, termasuk saat dilepas |
| Garis baru, hilang, atau berpindah | Fade | Selesai |
| Menu klik kanan, daftar "Pindahkan ke", daftar chat luar cabang | Masuk fade + skala 0.9 berpegas; keluar fade | Selesai |
| Kartu baca draf, zona lepas, bar pilihan, petunjuk alat, bar bawah | Masuk fade + naik 10px; keluar fade | Selesai |
| Tombol "chat luar cabang", pesan kanvas kosong, pesan galat | Masuk fade + naik 10px; keluar fade | Selesai |
| Centang pilih node | Fade 150ms | Selesai |
| Isi grup di dialog Fokus | `Presence` `collapse` | Selesai |
| Pindah cabang dan bilah cabang | Transisi cabang yang sudah ada | Sudah ada |
| Warna/redup node, redup garis, tombol `+`, panah lipat, petunjuk bawah, pita "berjalan" | Transisi CSS yang sudah ada | Sudah ada |
| Panel chat mengambang, dropdown pengaturan, buka dialog, konfirmasi hapus, toast | Komponen yang sudah ada | Sudah ada |
| Buka kanvas, mount ulang, data pertama tiba | - | Dilewati: aturan 4 |
| Pan, zoom, seret, resize, kotak seleksi, label di kursor, sorotan tujuan lepas | - | Dilewati: mengikuti pointer |
| Kamera: Muat semua, tombol zoom, reveal/Ctrl+K, fokus kartu baca | - | Dilewati: termasuk zoom/pan, reveal dipicu keyboard |
| Edit catatan, ganti nama, hasil cari di menu | - | Dilewati: mengetik/keyboard, frekuensi tinggi |
| Titik status, belum dibaca, judul, persen zoom | - | Dilewati: berubah otomatis dan sering |
| Tutup dialog Fokus | - | Dilewati: dialog dilepas langsung oleh pemanggil, dibuka berulang kali |

### Composer

| Bagian | Gerak | Status |
| --- | --- | --- |
| Prompt pertama dikirim dari draf: composer pindah dari tengah ke bawah | Geser `translateY` + lebar 280ms `cubic-bezier(0.23, 1, 0.32, 1)`, tanpa pantulan (pantulan akan keluar layar). Lebar ikut dianimasikan karena draf lebih sempit dan lompatannya terlihat. Membuka sesi lama dari draf tidak meluncur; `prefers-reduced-motion`: langsung pindah | Selesai |
| Mode edit: bubble dan jawaban giliran yang diedit | Redup 200ms (`filter`), garis putus-putus brand | Selesai |
| Mode edit: tombol petunjuk dan keterangan di bawah bubble | `collapse` | Selesai |
| Mode edit: border composer dan bar edit | Transisi warna; bar masuk `rise`, keluar `collapse` | Selesai |
| Panel antrean | `rise` | Selesai |
| Baris antrean dan banner antrean terjeda | `collapse` | Selesai |
| Banner: error, auto retry, gagal inisialisasi, kuota, kuota Claude, runtime keluar, pemulihan | `collapse`, di-key per sesi | Selesai |
| Area lampiran | `collapse` | Selesai |
| Chip lampiran dan konteks | `pop` | Selesai |
| Daftar anotasi dan tiap barisnya | `collapse` | Selesai |
| Dialog izin/pertanyaan pengganti composer | Fade + naik 10px saat muncul; composer tetap terpasang | Selesai; keluarnya tidak dianimasikan karena composer harus langsung kembali |
| Tombol Kirim <-> Stop, status nonaktif tombol Kirim | Crossfade 120ms; transisi opacity | Selesai |
| Baris kapsul status | Fade saat baris muncul/hilang karena banner | Selesai; kapsul satuan dilewati karena wrapper mengganggu pengukuran lebar dan akan berputar saat sesi dibuka |
| `ConversationBottomDockTransition` | - | Tidak diubah: `mode` sengaja selalu `chat`, karena berganti mode me-remount lapisan beserta composer dan draf |
| Panel `/` dan `@`, tinggi textarea, teks hilang/pulih | - | Dilewati: aturan 3 |
| Galat lampiran di dalam composer | `collapse`, bisa ditutup | Selesai |
| Tombol Kirim ditekan | Turun 3px, skala 0.94 | Selesai |
| Peringatan batas pilihan di dalam composer | - | Dilewati: pesan validasi sesaat |
