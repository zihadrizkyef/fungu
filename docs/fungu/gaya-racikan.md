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
| Pendar | Hal yang menunggu user, dan chat yang sedang terbuka | Dua warna, dua arti; lihat di bawah |

Pendar **berwarna** = menunggu user: node "Perlu jawaban" (warna project), kartu pertanyaan/izin yang
terbuka, dan tombol Kirim saat pesan siap dikirim; padam begitu dijawab. Pendar **netral** (warna teks)
= chat yang sedang terbuka, selalu bersama cincin dan tali. Memakai pendar di tempat lain merusak
artinya. Dipilih user 2026-12-28.

Urutan perhatian: perlu jawaban (berpendar) → bekerja (timbul, bergerak) → selesai dan draf (lebih
datar dan redup). Terpilih lewat menu = yang lain diredupkan, tanpa cahaya.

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
  `22px 22px 6px 22px`. Topi, kotak tulis, dan tombol Kirim: [composer-jamur.md](composer-jamur.md).
- Huruf UI Candara, lalu Trebuchet MS, lalu huruf sistem; angka sejajar (`lining-nums`).
- Jarak antar kontrol 10px.

## Kanvas

- Tiap project punya satu dari enam warna, tetap berdasarkan kuncinya. Node project adalah topi jamur
  sewarna itu; garis, penanda, dan status chat-nya ikut. Merah hanya untuk masalah.
- Bahan topi (2026-12-31, bahasa yang sama dengan ikon jamur Fungu): cahaya radial dari kiri atas, garis
  terang 1px di tepi atas, bibir bawah padat 5px yang lebih gelap, dan dua bintik putih tembus di kanan
  atas. Bintik adalah lapisan latar, bukan elemen: tidak menangkap klik dan tidak dibaca pembaca layar.
  Bibir digambar ke dalam node, jadi cincin terpilih, handel ukuran, dan garis tetap pada tepi yang sama.
- Bintik punya ruang sendiri di kanan nama; nama, jumlah chat, dan titik status tidak pernah di atasnya.
  Tombol masuk cabang boleh menimpanya karena hanya muncul saat hover, terpilih, atau fokus. Chip
  memakai topi yang sama dalam ukuran kecil (bibir 3px), bintiknya di antara nama dan `+`.
- Kelompok dan Tanpa proyek: bibir bawah yang sama tanpa bintik, karena bintik berarti project.
- Node chat radius 18px: datar saat selesai, timbul saat bekerja atau galat, berpendar saat perlu jawaban.
- Chat atau draf yang terpilih (menu klik kanan, dicentang): isinya lebih terang, garis dari induknya
  menyala, sedangkan chat, draf, catatan, dan garis lain diredupkan. Yang perlu jawaban, bekerja, dan
  galat tidak diredupkan; hover atau fokus keyboard mengembalikan node; mode memilih banyak node tidak
  meredupkan. Project, kelompok, dan catatan terpilih hanya diberi cincin solid. Dipilih user
  2026-12-27 (opsi 2 di
  [design/kanvas-node-terpilih-v2.html](../../design/kanvas-node-terpilih-v2.html)), menggantikan
  bingkai saja yang nyaris tidak beda dari node biasa.
- Terukur 2026-12-27 pada 134 node saat menggeser kanvas: 51 FPS dengan bahan ini, 48 FPS tanpa kaca,
  gradien, dan bayangan (selisihnya dalam ragam ukur).

### Chat aktif

Dipilih user 2026-12-28: opsi B di [design/chat-aktif-opsi.html](../../design/chat-aktif-opsi.html)
ditambah pendar. Chat aktif = `is-active` ([kanvas.md](kanvas.md)).

- Node-nya diberi cincin 3px dan pendar netral. Tali tebal menyambungkannya ke kartu chat, dan kartu
  chat diberi cincin serta pendar yang sama.
- Node lain **tidak** diredupkan. Sebelumnya chat aktif hanya abu-abu lebih terang dengan yang lain
  redup, tetapi yang bekerja, perlu jawaban, dan galat dikecualikan dari redup sehingga lebih mencolok.
- Chat aktif yang juga perlu jawaban tetap berisi warna project dan titik statusnya; cincinnya netral.
- Tali digambar di bawah node dan mengikuti geser/zoom. Bila node berada di luar layar, tali tetap
  mengarah ke sana. Bila node tidak tampil (di luar cabang) atau panel chat ditutup,
  tali, cincin, dan pendar kartu tidak ada.
- Colokan tali di kartu berada di tengah vertikal tepi kiri kartu (dipilih user 2026-12-29;
  sebelumnya 26px dari tepi atas, sejajar judul chat).
- Selama panel chat diubah ukurannya, tali dan bingkai cahaya menempel di kartu pada frame yang sama.
- Pemilik: `canvas-active-rope.tsx`. Posisi kartu dibaca dari DOM (`#conversation-column`), tanpa state
  baru di Shell.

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
