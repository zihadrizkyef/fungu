# Composer jamur

Status: 2026-12-31 disetujui user. Mockup acuan:
[design/composer-lebih-fungu.html](../../design/composer-lebih-fungu.html).

## Tujuan

User menyukai kanvas karena terasa "fun, game, lucu" dan ingin composer serasa itu. Composer menjadi
jamur, memakai ikon Fungu baru (jamur melompat). Jamurnya **tanpa mata dan wajah**: kelucuannya
datang dari kemiringan, bentuk, dan gerak.

## Bentuk

| Bagian | Rupa |
| --- | --- |
| Draf: baris project | Topi jamur dengan bintik, sewarna node project itu di kanvas. Tanpa project = netral |
| Draf: kotak tulis | Batang di bawah topi, 12px lebih sempit di tiap sisi |
| Chat | Kotak tulis tanpa topi, radius 30px |
| Tepi bawah composer | Sisi tebal 5px, seperti benda yang bisa disentuh |
| Tombol Kirim kosong | Kuncup abu-abu di tanah |
| Tombol Kirim siap | Tumbuh menjadi jamur amber yang berpendar |
| Tombol Stop | Jamur yang sama, netral dan tanpa pendar |
| Saran di bawah composer | Pil timbul |
| Highspeed | Tidak berubah; punya bahannya sendiri |

## Gerak

| Kejadian | Gerak |
| --- | --- |
| Draf dibuka | Jamur di atas sapaan melompat sekali |
| Jamur diklik | Memantul dengan spora; klik ketiga berturut-turut = salto |
| Project diganti | Topi composer tertekan lalu memantul |
| Huruf pertama | Jamur melompat kecil sekali, tombol Kirim tumbuh; setelah itu diam |
| Kirim | Spora dari tombol; pada prompt pertama jamur besar terbang ke baris "Working" |
| Agent bekerja | Jamur kecil memantul tiap 1,15 detik di baris "Working" |
| Giliran selesai | Salto terakhir. Dihentikan, menunggu jawaban, atau pindah chat: tidak ada salto |

Aturan:

1. Tidak menunda mengetik atau mengirim, dan tidak menggeser tata letak: kotak tombol Kirim berukuran
   tetap, spora dan jamur terbang berada di lapisan `fixed` tanpa klik.
2. Jamur kerja diam selama composer di panel yang sama berisi teks.
3. `prefers-reduced-motion`: jamur diam di tempat, tanpa lompatan, spora, penerbangan, dan salto.
4. Jamur draf hanya mainan mouse: tidak masuk urutan Tab, tersembunyi dari pembaca layar, dan
   mengkliknya tidak mengambil fokus dari composer.
5. Pendar tetap hanya untuk tombol Kirim yang siap ([gaya-racikan.md](gaya-racikan.md)).

```text
kirim pertama: DraftMushroom dilepas  -> gambarnya tetap memantul di tempat yang sama
               WorkingMushroom muncul (<= 4 dtk) -> terbang ke sana -> mulai memantul
               tidak muncul           -> memudar
pindah chat:   DraftMushroom dilepas tanpa Kirim -> hilang begitu saja
selesai:       WorkingMushroom dilepas -> simpan gambar + posisi
               slot giliran: completed, commit yang sama, sesi + turn yang sama -> salto
```

## Pemilik di kode

- `packages/ui/src/fungu-mushroom/`: gambar, gerak, dan cat topi. Tidak menyimpan status chat.
- `packages/ui/src/fungu-material.css`: bentuk topi, kotak tulis, tombol Kirim/Stop, saran.
- Warna project: `canvasProjectHue`, dipakai lewat `ProjectComposerMenu` yang memang pemilik project draf.
- Nilai enam warna ada di dua tempat, `canvas.css` (lingkup kanvas) dan `fungu-material.css`; ubah keduanya.

## Skenario uji

1. Draf di tema gelap dan terang, dengan dan tanpa project; ganti project = warna topi ikut.
2. Ketik: tinggi dan posisi composer tidak bergeser, jamur melompat sekali lalu diam.
3. Kirim (Enter dan tombol): jamur terbang ke baris "Working", lalu salto saat selesai.
4. Ketik saat agent bekerja: jamur kerja diam.
5. Kurangi gerak: tidak ada animasi posisi atau skala.
6. Fokus keyboard terlihat pada kontrol di topi dan tombol Kirim.
7. Saat agent bekerja, pindah ke chat lain yang sudah selesai: tidak ada salto.
