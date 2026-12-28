# Markdown di composer dan bubble pesan

Format yang didukung: blok kode (```` ``` ```` atau `~~~`), kode inline, kutipan `>`, daftar berpoin
(`-`, `*`, `+`), dan daftar bernomor (`1.`, `1)`). Format lain tetap teks biasa.

## Aturan produk

- Teks yang dikirim ke model persis sama dengan yang diketik. Markdown hanya tampilan.
- **Composer** menampilkan format tanpa syntax: pagar ```` ``` ````, backtick kode inline, dan `>`
  tidak terlihat; `-`, `*`, `+` tampil sebagai bullet `•`; baris daftar berpoin dan bernomor diberi
  indent. Baris pagar pembuka tersembunyi seluruhnya, termasuk nama bahasanya. Warnanya tegas di tema gelap: blok kode kotak
  `background` berbingkai dan monospace; kode inline latar `background` dengan teks `brand`; kutipan
  garis kiri dan latar `brand`; bullet dan nomor berwarna `brand`.
- Penanda hanya disembunyikan, tidak dihapus: ruangnya tetap ada, kursor bisa melewatinya, dan
  Backspace menghapusnya seperti karakter biasa. Format yang jadi tidak utuh menampilkan lagi
  karakternya.
- **Pagar kode hanya sah di posisi pertama baris** (composer dan bubble). Petik 3 di tengah baris
  atau berindent tetap teks biasa.
- **Mode kode** di composer: ketik petik 3 lalu Enter (atau Shift+Enter). Kursor masuk ke baris isi,
  pagar penutup ditulis otomatis, dan satu baris disiapkan di bawah blok. Nama bahasa tidak perlu
  diisi. Sebelum Enter, petiknya masih terlihat. **Panah bawah** di baris isi terakhir keluar dari
  blok; **panah atas** tepat di bawah blok masuk lagi.
- **Bubble terkirim** (termasuk halaman share) merender formatnya; penanda disembunyikan. Satu baris
  baru tetap baris baru. Bahasa blok kode tampil sebagai label.
- **Enter** tanpa tombol modifier di dalam blok kode membuat baris baru. Di luar blok, Enter mengirim
  seperti biasa. Kombinasi modifier lain tidak berubah.
- Di dalam kode (blok atau inline), `/`, `@`, `$`, `#` tidak membuka menu, dan mention tidak menjadi chip.

## Pemilik dan batas

- Satu tata bahasa: `packages/ui/src/prompt-markdown/grammar.ts` (fungsi murni), dipakai composer dan bubble.
- `prompt-markdown/ComposerMarkdownPlugin.tsx` hanya membaca editor state; dekorasinya (CSS Highlight
  API, lapisan latar, atribut `data-md-code`) tidak menambah, memecah, atau mengubah node Lexical.
- Kode inline di composer tidak monospace, karena itu butuh memecah node teks.
- Pesan channel (`ChannelMentionContent`) belum dirender markdown.

## Skenario uji

1. Ketik petik 3, Enter, dua baris kode (Enter = baris baru), panah bawah, teks biasa: Enter mengirim.
   Teks `aaa` diikuti petik 3 lalu Enter tidak masuk mode kode.
2. Ketik `@` dan `/` di dalam blok kode: tidak ada menu.
3. Kirim kutipan, dua jenis daftar, dan kode inline: bubble merendernya; tombol salin memberi teks asli.
4. Ketik teks biasa lalu `@`: menu mention tetap muncul.
