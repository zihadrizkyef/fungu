# Mention skill tampil sebagai nama

## Masalah

Composer menyimpan skill mention sebagai Markdown link `[$slug](path/SKILL.md)`. Selain di bubble
chat, sintaks mentah itu ikut tampil di kanvas (draf, catatan), baris draf, antrean, navigator
turn, goal, judul sesi lama, dan clipboard.

## Aturan

- Teks tersimpan dan yang dikirim ke model **tidak berubah**; yang berubah hanya tampilan dan
  teks salinan.
- Tampilan baca: ikon tongkat + nama skill berwarna skill (`MentionInlineText`). Di tempat yang
  hanya menerima string (tooltip, aria, judul, pencarian) dipakai `readableTitleText`
  ([session-title-skill-mention.md](session-title-skill-mention.md)).
- Clipboard (salin/potong composer, tombol salin pesan): `text/plain` berisi `$slug`. Composer
  juga menulis `application/x-fungu-prompt-markdown` supaya tempel ke composer tetap menjadi chip
  lengkap dengan path. Aplikasi lain hanya melihat `$slug`.
- Teks yang masuk composer (draf dijalankan, riwayat, tempel): link skill dan plugin menjadi chip.
- Textarea polos (kartu draf, edit catatan) menampilkan `$slug`; link penuh dipulihkan saat
  disimpan.
- Judul sesi yang sudah tersimpan mentah ikut dibersihkan saat ditampilkan.

## Batasan

- Menempel `$slug` dari aplikasi lain menghasilkan teks `$slug` biasa (tanpa path); bubble chat
  tetap menampilkannya sebagai skill.
- `$slug` yang baru diketik di kartu draf tidak mendapat path; yang dipulihkan hanya link yang
  sudah ada di draf saat kartu dibuka.
