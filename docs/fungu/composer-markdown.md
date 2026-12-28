# Markdown di composer dan bubble pesan

Format yang didukung: blok kode (```` ``` ```` atau `~~~`), kode inline, kutipan `>`, daftar berpoin
(`-`, `*`, `+`), dan daftar bernomor (`1.`, `1)`). Format lain tetap teks biasa.

## Aturan produk

- Teks yang dikirim ke model persis sama dengan yang diketik. Markdown hanya tampilan.
- **Composer** menampilkan format tanpa syntax: pagar ```` ``` ````, backtick kode inline, dan `>`
  tidak terlihat; `-`, `*`, `+` tampil sebagai bullet `•`; baris daftar berpoin dan bernomor diberi
  indent. Bahasa blok kode tetap terlihat sebagai label. Warnanya tegas di tema gelap: blok kode kotak
  `background` berbingkai dan monospace; kode inline latar `background` dengan teks `brand`; kutipan
  garis kiri dan latar `brand`; bullet dan nomor berwarna `brand`.
- Penanda hanya disembunyikan, tidak dihapus: ruangnya tetap ada, kursor bisa melewatinya, dan
  Backspace menghapusnya seperti karakter biasa. Format yang jadi tidak utuh menampilkan lagi
  karakternya.
- **Bubble terkirim** (termasuk halaman share) merender formatnya; penanda disembunyikan. Satu baris
  baru tetap baris baru. Bahasa blok kode tampil sebagai label.
- **Enter** tanpa tombol modifier di dalam blok kode (belum ditutup, atau di antara pagar pembuka dan
  penutup) membuat baris baru. Di baris pagar penutup atau di luar blok, Enter mengirim seperti biasa.
  Kombinasi modifier tidak berubah.
- Di dalam kode (blok atau inline), `/`, `@`, `$`, `#` tidak membuka menu, dan mention tidak menjadi chip.

## Pemilik dan batas

- Satu tata bahasa: `packages/ui/src/prompt-markdown/grammar.ts` (fungsi murni), dipakai composer dan bubble.
- `prompt-markdown/ComposerMarkdownPlugin.tsx` hanya membaca editor state; dekorasinya (CSS Highlight
  API, lapisan latar, atribut `data-md-code`) tidak menambah, memecah, atau mengubah node Lexical.
- Kode inline di composer tidak monospace, karena itu butuh memecah node teks.
- Pesan channel (`ChannelMentionContent`) belum dirender markdown.

## Skenario uji

1. Ketik pagar ```` ``` ````, Enter, dua baris kode, pagar penutup, Enter: baru terkirim di Enter terakhir.
2. Ketik `@` dan `/` di dalam blok kode: tidak ada menu.
3. Kirim kutipan, dua jenis daftar, dan kode inline: bubble merendernya; tombol salin memberi teks asli.
4. Ketik teks biasa lalu `@`: menu mention tetap muncul.
