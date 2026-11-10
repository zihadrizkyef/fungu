# Visi Fungu

## Masalahnya

Claude Code sudah bagus sebagai agent. Masalahnya muncul ketika pekerjaannya banyak:
- Tidak terlihat mana yang **sedang jalan**, mana yang **menunggu aku**, mana yang **nganggur**, dan mana yang **sudah selesai**.
- Ada sekitar 10 project, tapi dalam sehari biasanya cuma 2 yang dikerjakan. Sisanya mengganggu dan perlu disembunyikan.
- Pekerjaan rumah dan kantor tercampur. Di Obsidian Canvas pemisahan seperti ini terlihat jelas, dan cara itu yang diinginkan.

## Untuk siapa

Awalnya dibuat untuk pemilik proyek, dan **akan dipublikasikan** supaya orang lain bisa memasangnya (K-59). Tiap pemasangan tetap dipakai satu orang di laptopnya sendiri. Ini bukan produk tim atau SaaS: tanpa akun, tanpa server, dan data tetap lokal.

## Bentuknya

Aplikasi desktop dengan **satu layar utama: kanvas node tree**.

- **Grup bisa bertingkat bebas.** Contoh: Second Brain › Kerjaan Kantor › Olsera POS › Modul Kasir.
- **Ujung tree selalu chat.** Chat adalah tempat ngobrol dengan agent, dan tidak bisa berisi node lain.
- **Status terlihat dari jauh.**
  - Tiap chat punya warna status.
  - Tiap grup menampilkan angka gabungan status chat di dalamnya.
  - Klik 2× grup untuk masuk ke dalamnya.
- **Grup bisa dilipat** jadi pratinjau mini, mirip canvas di dalam canvas pada Obsidian.
- **Klik chat** untuk membuka panel percakapan di kanan. Panel ini menampilkan:
  - pesan;
  - cara berpikir agent (bisa dibuka dan ditutup);
  - tool yang dipanggil;
  - permintaan izin dengan tombol **Boleh / Jangan dulu**.
- **Folder kerja diturunkan.** Folder di-set di sebuah grup, dan semua chat di bawahnya otomatis bekerja di folder itu.
- **Filter:**
  - "Fokus hari ini" untuk menampilkan cabang yang diberi bintang saja;
  - "Sembunyikan yang beres";
  - tombol "🙋 N butuh kamu" untuk lompat ke chat yang menunggu.
- **Provider bebas dipilih per chat,** mengikuti daftar yang dibawa upstream ZCode (langganan lewat provider resmi, gateway OpenAI-compatible, dan provider custom).

## Cara membangunnya (K-68, 2026-11-10)

Bukan lagi dari nol. Fungu adalah **fork ZCode** (Apache-2.0), aplikasi desktop open source yang sudah punya harness agent lengkap. Pembagiannya tegas:

- **Dari upstream:** percakapan, tool, MCP, izin, subagent, todo, hook, skill, plugin, provider, automation, git pane, dan seluruh mesin agent.
- **Dari Fungu:** hanya **lapisan navigasi** — kanvas peta proyek yang membuat banyak proyek dan banyak agent terlihat dalam satu layar, plus status yang bisa dibaca sekilas.

**Artinya:** yang dikejar Fungu bukan lagi "selengkap ZCode", melainkan "satu layar yang membuat kerja banyak proyek tidak melelahkan". Fitur harness tidak pernah menjadi tujuan; ia dipinjam.

## Prinsip

1. **Informasi harus lengkap.** Pengguna harus bisa melihat thinking, tool call, diff, biaya, dan error. Membungkus CLI tidak boleh membuat informasi ini hilang.
2. **Ramah, bukan teknis.** Warna hangat, bahasa santai, dan detail teknis disembunyikan sampai diklik.
3. **Gerak yang halus.** Tidak ada perubahan tampilan yang tiba-tiba melompat.
4. **Data hanya di database.** Tidak perlu file yang bisa dibaca manusia, dan tidak ada sinkron ke Obsidian.
5. **Aman untuk langganan.** Hanya memakai binary resmi. Tidak menyentuh token login.

## Di luar cakupan (untuk sekarang)

- Sinkron ke Obsidian atau format file teks.
- Multi-user, cloud, atau akses dari HP.
- Menulis harness agent sendiri. Semua itu dipinjam dari upstream (K-68); Fungu tidak bersaing di area itu.
