# Anotasi terbaca di composer

Status: 2026-12-27 disetujui user (opsi A). Mockup:
[design/anotasi-composer-opsi.html](../../design/anotasi-composer-opsi.html).

## Istilah di UI

UI menyebutnya **comment** ("Add comment", "N comments"), bukan annotation; nama di kode tetap
`annotation`. Petunjuk di footer popover membungkus baris, tidak dipotong.

## Masalah

Setelah menganotasi kalimat, composer hanya menampilkan pil "N annotations". Komentarnya baru
terlihat saat pil disorot, jadi user tidak bisa memeriksa komentarnya sebelum kirim.

## Aturan

1. Composer menampilkan satu baris per anotasi: nomor, komentar (maksimal dua baris), dan kutipannya
   (satu baris). Tidak perlu hover.
2. Anotasi tanpa komentar menampilkan "Tambah komentar" di tempat komentar.
3. Klik isi baris mengedit komentar di tempat. `Enter` menyimpan, `Shift+Enter` baris baru, `Esc`
   batal, klik di luar menyimpan. Dikosongkan = tinggal kutipan; anotasinya tidak terhapus.
4. Klik nomor menggulir ke kalimatnya di jawaban dan membuka editor di sana.
5. Tombol X menghapus satu anotasi dan bisa diurungkan. Dua anotasi atau lebih: ada judul berisi
   jumlah dan "Hapus semua".
6. Tinggi daftar maksimal 208px, lalu bergulir. Anotasi baru digulirkan ke tampilan.
7. Pesan terkirim menampilkan daftar yang sama di atas bubble: hanya baca, komentar utuh, tanpa
   nomor. Nomor penanda abu-abu di jawaban dihitung lintas pesan, jadi nomor per pesan bisa keliru.
8. Mode edit pesan: komentar bisa diedit, tanpa nomor.
9. Antrean dan kutipan grup bot tetap memakai pil.
10. Bila CLI tidak mendukung komentar, atau kutipan berasal dari file, komentar tidak bisa diedit.

## Pemilik dan urutan

```text
klik baris → teks sementara (state baris) → Enter/blur
  → updateConversationSelectionCommentInScope (pemilik: scope referensi)
  → langganan scope → daftar composer dan penanda di jawaban ikut berubah
```

- Tidak ada salinan data kedua. Format pesan ke model dan data tersimpan tidak berubah.
- Komponen: `packages/ui/src/selection-comment/ConversationAnnotationList.tsx`.

## Verifikasi

- `pnpm typecheck`, `pnpm lint`, `pnpm architecture:check --changed`.
- E2E `SCM01-SCM06` dan `SCM14`; jendela Fungu Dev tema gelap dan terang: tambah, edit, batal, hapus,
  urungkan, delapan anotasi, kirim, dan mode edit pesan.

## Hasil uji (2026-12-27)

- Jendela Fungu Dev lolos: tambah, edit di tempat (`Enter`, `Esc`, klik di luar), klik nomor, hapus,
  urungkan, hapus semua, tujuh anotasi dengan gulir, tema gelap dan terang, mode edit pesan.
- Pesan terkirim diuji lewat blok `userselect` di teks pesan. E2E `SCM14` belum dijalankan.

## Batasan yang diketahui

Claude CLI dan opencode belum meneruskan anotasi: `conversationQuotes` tidak masuk prompt maupun
transkrip, jadi pesan terkirim di sana tidak menampilkan daftar. Ini sudah terjadi sebelum fitur ini.
Model lewat runtime ZCode (termasuk Claude Agent) memakai `withConversationQuotes`.
