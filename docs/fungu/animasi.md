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
4. Membuka sesi atau kanvas tidak memutar animasi untuk isi yang sudah ada. Pengecualian: jamur draf
   melompat sekali saat draf dibuka ([composer-jamur.md](composer-jamur.md)).
5. `prefers-reduced-motion`: fade saja, tanpa gerak posisi, skala, atau tinggi.
6. Komponen bersama: `packages/ui/src/motion-presence/`.

## Mode edit

Mockup: [design/edit-bubble-terbang.html](../../design/edit-bubble-terbang.html), disetujui user 2026-12-28.
Menggantikan opsi A (redup dan garis putus-putus) dari 2026-12-26.

- **Edit**: bubble terbang ke kotak tulis dalam 420ms dan melebur menjadi teks yang bisa diedit. Jawaban
  giliran itu memudar 140ms lalu ruangnya menutup 280ms. Tinggi kotak tulis ikut membuka 280ms.
- Di tempat pesan tersisa satu baris: "Editing below" (klik = fokus composer) dan "Show reply" untuk
  membuka jawaban lama tanpa keluar dari mode edit (`ComposerEditSession.replyShown`).
- **Batal**: bubble terbang balik, jawaban terbuka lagi, posisi baca kembali seperti sebelum mengedit.
- **Kirim**: pesan baru terbang ke chat begitu baris penggantinya tiba dari proyeksi, bukan saat ACK.
- Jawaban hanya disembunyikan. Tidak ada yang dihapus sebelum kirim.
- Bar edit menyebut bahwa jawaban akan diganti, dan bila giliran itu mengubah file, bahwa file tidak
  ikut dikembalikan kecuali memakai "Reset chat + files".
- Tanpa penerbangan, cukup fade: `prefers-reduced-motion`, bubble di luar layar, pesan tanpa teks.
- Pindah sesi saat mode edit terbuka tidak memutar animasi.
- Kurva penerbangan `cubic-bezier(0.45, 0.05, 0.15, 1)`: benda yang berpindah di layar perlu awal yang
  pelan; kurva `ease-out` biasa melompat jauh di frame pertama dan terasa sebagai kedipan.
- State tetap milik `useComposerEditStore`; penerbangan (`useEditBubbleFlight`) hanya membacanya.

```text
klik pensil -> store.begin --commit--> toComposer (ukur bubble sebelum lipatan bergerak)
Batal       -> store.end   --commit--> toChat (baris yang sama)
Kirim       -> submitting -> baris pengganti tiba --commit--> toChat (baris baru)
                          -> composer selesai -> store.end (tidak terbang lagi)
```

## Verifikasi

- `pnpm typecheck`, `pnpm lint`, `pnpm architecture:check --changed`.
- Uji jendela Fungu Dev, tema terang dan gelap: edit pesan dengan jawaban sebagian (bubble terbang, batal
  memulihkan, kirim mengganti), lampiran, antrean, banner, buat/hapus node di kanvas, kartu dan bar
  kanvas, serta membuka sesi/kanvas tanpa animasi massal.

## Daftar bagian yang dianimasikan

### Kanvas

Node, garis, dan lapisan mengambang: `packages/ui/src/project-sidebar/canvas/canvas-motion.ts`.

| Bagian | Gerak | Status |
| --- | --- | --- |
| Draf terkirim menjadi chat | Satu node: mengerut 0.94, terisi warna project, memegas kembali 720ms, 5 spora ([draft-prompt.md](draft-prompt.md) §Animasi) | Selesai |
| Node baru / dihapus (chat, draf, catatan, project, kelompok, Urungkan) | Masuk fade + naik 10px berpegas; keluar fade 160ms di tempatnya | Selesai |
| Node bergeser karena susunan berubah (Rapikan, pindah lewat menu, data baru) | Geser `translate` berpegas 480ms | Selesai; tidak berlaku selama seret/resize, termasuk saat dilepas |
| Garis baru, hilang, atau berpindah | Fade | Selesai |
| Menu klik kanan, daftar "Pindahkan ke", daftar chat luar cabang | Masuk fade + skala 0.9 berpegas; keluar fade | Selesai |
| Kartu baca draf, zona lepas, bar pilihan, petunjuk alat, bar bawah | Masuk fade + naik 10px; keluar fade | Selesai |
| Tombol "chat luar cabang", pesan kanvas kosong, pesan galat | Masuk fade + naik 10px; keluar fade | Selesai |
| Centang pilih node | Fade 150ms | Selesai |
| Isi grup di dialog Fokus | `Presence` `collapse` | Selesai |
| Pindah cabang dan bilah cabang | Transisi cabang yang sudah ada | Sudah ada |
| Warna/redup node, redup garis, tombol `+`, tombol masuk cabang, petunjuk bawah, pita "berjalan" | Transisi CSS yang sudah ada | Sudah ada |
| Panel chat mengambang, dropdown pengaturan, buka dialog, konfirmasi hapus, toast | Komponen yang sudah ada | Sudah ada |
| Buka kanvas, mount ulang, data pertama tiba | - | Dilewati: aturan 4 |
| Pan, zoom, seret, resize, kotak seleksi, label di kursor, sorotan tujuan lepas | - | Dilewati: mengikuti pointer |
| Kamera: Muat semua, tombol zoom, reveal/Ctrl+K | - | Dilewati: termasuk zoom/pan, reveal dipicu keyboard |
| Edit catatan, ganti nama, hasil cari di menu | - | Dilewati: mengetik/keyboard, frekuensi tinggi |
| Titik status, belum dibaca, judul, persen zoom | - | Dilewati: berubah otomatis dan sering |
| Tutup dialog Fokus | - | Dilewati: dialog dilepas langsung oleh pemanggil, dibuka berulang kali |

### Composer

| Bagian | Gerak | Status |
| --- | --- | --- |
| Prompt pertama dikirim dari draf: composer pindah dari tengah ke bawah | Geser `translateY` + lebar 280ms `cubic-bezier(0.23, 1, 0.32, 1)`, tanpa pantulan (pantulan akan keluar layar). Lebar ikut dianimasikan karena draf lebih sempit dan lompatannya terlihat. Membuka sesi lama dari draf tidak meluncur; `prefers-reduced-motion`: langsung pindah | Selesai |
| Mode edit: bubble pesan | Terbang ke/dari composer 420ms | Selesai |
| Mode edit: jawaban giliran yang diedit | Fade 140ms lalu tinggi menutup 280ms | Selesai |
| Mode edit: baris penanda di tempat pesan | `collapse` | Selesai |
| Mode edit: border composer, tinggi kotak tulis, dan bar edit | Transisi warna; tinggi 280ms; bar `collapse` | Selesai |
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
| Tombol Kirim, topi composer, jamur draf dan jamur kerja | Lihat [composer-jamur.md](composer-jamur.md) | Selesai |
| Peringatan batas pilihan di dalam composer | - | Dilewati: pesan validasi sesaat |
