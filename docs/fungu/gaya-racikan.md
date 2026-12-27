# Gaya Racikan: desain milik Fungu

Status: 2026-12-27 disetujui user. Mockup acuan:
[design/rasa-fungu-racikan.html](../../design/rasa-fungu-racikan.html) (palet Hutan, cahaya Tenang).

## Tujuan

Fungu punya rasa sendiri dan tidak lagi mengikuti aturan desain ZCode. Pilihan user: karakter
**Ceria**, gerak **Lentur**, kepadatan **Seimbang**, tema **gelap**, warna tidak datar. Komponen
upstream boleh dirombak penuh; akibatnya pembaruan UI dari upstream lebih sering perlu digabung manual.

## Satu tugas untuk tiap gaya

| Gaya | Tugas | Batas |
| --- | --- | --- |
| Taktil | Benda yang bisa disentuh: composer, tombol utama, bubble, kartu, node | Terang di atas, gelap di bawah; tombol utama turun 3px saat ditekan |
| Aurora | Suasana latar jendela, samar | Statis, tidak dianimasikan |
| Kaca | Hanya bilah yang melayang di atas kanvas | Tidak pernah dipasang per node |
| Pendar | Hanya hal yang menunggu user | Padam begitu dijawab |

Pendar hanya boleh muncul di: node "Perlu jawaban", kartu pertanyaan/izin yang terbuka, dan tombol
Kirim saat pesan siap dikirim. Memakainya di tempat lain merusak artinya.

Urutan perhatian: perlu jawaban (berpendar) → bekerja (timbul, bergerak) → selesai dan draf (lebih
datar dan redup). Terpilih tanpa menunggu = terangkat (bingkai, halo pipih, isi lebih terang), tanpa cahaya.

## Palet Hutan (tema gelap)

| Peran | Nilai |
| --- | --- |
| Latar | `#0f1a14` |
| Panel | `#18261e` |
| Kotak (composer, kartu, menu) | `#213329` |
| Teks / teks kedua | `#edf5ec` / `#a3b8a8` |
| Brand / teks di atas brand | `#f2b544` / `#231803` |
| Bubble user, kartu pertanyaan | `#2c4a38` |
| Berhasil / masalah | `#92d69a` / `#ff9d8a` |

Tema terang memakai palet krem yang sudah ada ([tema-warna.md](tema-warna.md)) dengan bahan, bentuk,
dan gerak yang sama. Versi terang Racikan belum pernah dinilai user.

## Bentuk, huruf, kepadatan

- Composer radius 30px; kontrol di dalamnya berbentuk pil setinggi 32px; bubble user
  `22px 22px 6px 22px`; tombol Kirim `26px 26px 12px 12px` (topi jamur).
- Huruf UI Candara, lalu Trebuchet MS, lalu huruf sistem; angka sejajar (`lining-nums`).
- Jarak antar kontrol 10px.

## Kanvas

- Tiap project punya satu dari enam warna, tetap berdasarkan kuncinya. Node project adalah topi jamur
  sewarna itu; garis, penanda, dan status chat-nya ikut. Merah hanya untuk masalah.
- Node chat radius 18px: datar saat selesai, timbul saat bekerja atau galat, berpendar saat perlu jawaban.
- Terpilih dan chat yang sedang terbuka = terangkat: border terang, halo pipih 4px (dikompensasi zoom),
  isi node chat lebih terang, naik 2px. Project dan catatan memakai cincin terang solid. Node perlu
  jawaban tetap dengan isi dan pendarnya. Menggantikan kartu solid brand (2026-12-01), yang membuat chat
  yang sekadar dibuka tampak lebih mendesak dari chat yang menunggu jawaban, dan bingkai saja
  (2026-12-27), yang nyaris tidak beda dari node biasa. Opsi 2 di
  [design/kanvas-node-terpilih-opsi.html](../../design/kanvas-node-terpilih-opsi.html).
- Terukur 2026-12-27 pada 134 node saat menggeser kanvas: 51 FPS dengan bahan ini, 48 FPS tanpa kaca,
  gradien, dan bayangan (selisihnya dalam ragam ukur).

## Gerak Lentur

Nilai dan pengecualiannya ada di [animasi.md](animasi.md#aturan-gerak).

## Perilaku composer yang ikut diperbaiki

1. Tanpa model terpilih, tombol Kirim tetap bisa diklik saat ada isi: klik membuka menu model (atau
   pengaturan penyedia bila belum ada model sama sekali), dan tooltip menyebut alasannya. Tidak ada
   pesan yang terkirim.
2. Fokus keyboard selalu terlihat pada tombol di composer.
3. Kontras placeholder minimal 4.5:1 di kedua tema.
4. Kotak tulis tumbuh sampai 40% tinggi jendela (minimal 160px), lalu bergulir.
5. Antrean punya tinggi maksimum dan bergulir sendiri.
6. Tombol hapus lampiran dan konteks minimal 20px, dan terlihat saat fokus keyboard serta di layar sentuh.
7. Galat lampiran masuk dengan animasi, dibacakan pembaca layar, dan bisa ditutup.
8. Tidak ada ukuran huruf di luar skala `text-ui-*`.

## Pemilik di kode

- Token warna: `packages/ui/src/styles.css`.
- Bahan (gradien, bayangan, cahaya): variabel `--fungu-*` dan `packages/ui/src/fungu-material.css`.
- Gerak React: `packages/ui/src/motion-presence/`.

## Verifikasi

- `pnpm typecheck`, `pnpm lint`, `pnpm architecture:check --changed`.
- Jendela Fungu Dev, tema gelap dan terang: composer kosong, terisi, tanpa model, fokus keyboard,
  pesan panjang, lampiran; kontras teks minimal 4.5:1; kurangi gerak = fade saja.
- Tombol Kirim hanya berpendar saat pesan siap dikirim.
