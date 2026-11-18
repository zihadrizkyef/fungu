# design/: mockup

```
design/
├── acuan/   mockup yang DIPAKAI sebagai acuan implementasi
└── arsip/   mockup lama, hanya referensi
```

> **Sejak K-68:** mockup di sini masih dipakai, tapi perannya berubah. Fungu sekarang fork ZCode, jadi mockup **bukan** lagi acuan membangun seluruh aplikasi — hanya acuan **lapisan kanvas/peta proyek** yang ditambahkan ke fork, plus acuan visual (warna hangat, animasi halus) saat menulis komponen baru. Mockup lama yang menggambarkan panel chat, pengaturan, MCP, dan sejenisnya sudah tidak relevan: bagian itu datang dari upstream.

> **Token dan aturan pemakaiannya** ada di [docs/DESIGN-SYSTEM.md](../docs/DESIGN-SYSTEM.md). Mockup menentukan komposisi; dokumen itu menentukan nilai warna, tipografi, radius, dan gerak.

| File | Status | Isi |
|---|---|---|
| `acuan/Fungu Design System.html` | ✅ Acuan T-231 | Pratinjau tampilan Fungu sesuai `docs/DESIGN-SYSTEM.md`: peta + title bar + toolbar melayang + panel chat + lima status, dengan panel referensi token (primary/secondary, warna, tipografi, radius, bayangan, gerak, keadaan komponen). Terang/gelap ikut `prefers-color-scheme` (tombol di bar atas hanya pratinjau) |
| `acuan/Fungu Bar Melayang.html` | ✅ Acuan T-198 (opsi A) | Title bar transparan yang melayang di atas peta; navigasi (Peta, Automations, Plugin, Pengaturan) pindah ke dropdown di balik logo Fungu. Dua keadaan: biasa dan menu terbuka |
| `acuan/Fungu Toolbar Tunggal.html` | Papan opsi T-198 | Tiga opsi memperbaiki "double bar" (title bar + toolbar peta bertumpuk). Yang dipakai: pil toolbar peta satu baris dengan title bar |
| `acuan/Fungu Toolbar Bernyawa.html` | Papan opsi T-198 | Dua varian polesan pil toolbar peta (hover naik 1px, bayangan tipis, pil "Semua" bergambar jamur) |
| `acuan/Fungu Overlay Bar.html` | ✅ Dipilih: Opsi E + garis batas (T-202) | Papan penanda strip title bar supaya user tahu area itu bukan kanvas (klik/klik 2× tidak bisa bikin node): E kaca buram, F titik memudar, G cekungan, H arsir, I lembar tipis. Dipakai: E kaca buram dengan tint yang tidak pernah 0% + garis 1px di kaki strip |
| `acuan/Fungu Peta Utama.html` | ✅ Acuan T-179 (opsi C) | Peta jadi **tampilan utama**. Panel kiri dihapus; navigasi pindah ke titlebar (Chat baru, Peta, Automations, Plugin) dan peta mengisi area utama dengan tata letak horizontal (akar → proyek → chat), memakai token warna ZCode (amber Fungu hanya untuk chat yang dibuka). Dua keadaan: `?view=map` (default) dan `?view=chat`; tema ikut sistem (`?theme=light|dark` hanya untuk pratinjau) |
| `acuan/Panel Kiri - 4 Opsi.html` | ✅ Papan keputusan (T-179) | Empat bentuk panel kiri: A rel ikon berlabel 68 px, B sidebar berlabel + antrean, **C nav di titlebar tanpa panel kiri (dipilih user)**, D sidebar 200⇄56 yang bisa dilipat |
| `acuan/Fungu Peta Proyek v2.html` | ✅ Acuan T-172/T-177, arah diganti T-179 | Peta Proyek menggantikan daftar Projects/Tasks di panel kiri. Satu file, 3 komposisi (`?o=a` / `b` / `c`, atau tombol 1–3): **A** peta selalu di kiri, **B** peta layar penuh lalu menutup saat chat dibuka, **C** peta mengecil jadi rel. Node grup = proyek (▫, jumlah chat + bar status), node daun = chat (·, pill status dari `liveStatus`). Klik chat membuka chat + panel kanan. Tema ikut sistem. **Diganti** oleh `Fungu Peta Utama.html` (T-179) |
| `acuan/Fungu Node Tree.html` | ✅ Acuan utama | Kanvas node tree ala Obsidian, panel chat, filter, animasi halus, mode gelap/terang |
| `acuan/Fungu Chat Menumpuk.html` | ✅ Acuan (K-16) | Kanvas saat chat ribuan: beres disembunyikan, arsip otomatis, batas chat per grup, cari cepat Ctrl K |
| `acuan/Fungu Kelola Node.html` | ✅ Acuan (T-023) | Tambah chat/grup, ganti nama inline, menu ⋯ / klik kanan, pindahkan ke…, arsipkan + urungkan, hapus selamanya dengan konfirmasi |
| `acuan/Fungu Kanvas Lanjutan.html` | ✅ Acuan (K-21) | Chip saringan, tombol tema, rapikan posisi, tombol Pulihkan di tab Arsip |
| `acuan/Fungu Biaya dan Folder.html` | ✅ Acuan (T-051, T-069) | Papan statis: biaya/token di kartu & panel chat, chip kuota + rincian (Monitor); folder kerja dari kartu: chip 3 keadaan, menu ⋯, dialog (Configure) |
| `acuan/Fungu Menu Kanvas.html` | ✅ Acuan (T-089, K-42) | Rapikan menu kanvas: bar atas satu baris (lokasi · cari · butuh kamu · kuota · Tampilan · Pengaturan), saringan jadi popover "Tampilan" + penanda aktif yang bisa dihapus, tema pindah ke Pengaturan. Tombol "Sekarang/Usulan" untuk membandingkan |
| `acuan/Fungu Alur Bikin Node.html` | ✅ Acuan (T-090, K-43) | Alur bikin node/chat yang diringkas: klik 2× → nama → folder wajib; ikon hover 💬 📁 📂; chat wajib punya induk; multi-select Ctrl+klik dengan kotak aksi |
| `acuan/Fungu Ikon Hover 3 Opsi.html` | 🗑️ Putaran 1, diganti v2 (T-090) | Papan 3 opsi ikon aksi kartu yang mudah dijangkau: di dalam kartu, menempel di tepi, klik dulu |
| `acuan/Fungu Ikon Hover 3 Opsi v2.html` | ✅ Dipilih: opsi B (T-090, K-43) | Putaran 2: ikon aksi tanpa kartu yang berubah: A chip tetap + ikon kanan, B ikon selalu terlihat redup, C pita di bawah kartu |
| `acuan/Fungu Teks Panjang.html` | ✅ Acuan (T-090, K-43) | Nama node / nama folder panjang: sekarang (potong di ujung) vs usulan (potong tengah + tooltip nama lengkap & path) |
| `acuan/Fungu Ukuran Node.html` | ✅ Acuan (T-092, K-44) | Ukuran node diatur dengan mouse (tepi kanan, bawah, pojok); nama turun ke baris baru saat menyempit, tinggi tidak bisa lebih kecil dari isi; klik 2× pojok = ukuran awal |
| `acuan/Fungu Pengaturan Provider.html` | 🗑️ Diganti papan 3 opsi di bawah | Layar "Sumber AI": provider bawaan (CLI), daftar provider custom, tiap provider punya banyak model dengan konteks/keluaran/effort sendiri, kunci API |
| `acuan/Fungu Sumber AI 3 Opsi.html` | 📝 Menunggu pilihan user (T-040) | **Papan 3 opsi** pengaturan provider: A daftar–detail, B folder/pohon, C kartu bertingkat. Provider bawaan hanya Sambungkan/Putuskan; model per provider dengan konteks/keluaran/daftar effort |
| `acuan/Fungu Node Tree Banyak Chat.html` | 🧪 Usulan (menunggu persetujuan) | Skenario kanvas ramai (89 chat): mode zoom penuh→ramping→garis, lencana status di grup terlipat, tombol Rapikan, pencarian Ctrl+K, statistik chat/grup |
| `acuan/Fungu Banyak Chat - 5 Opsi.html` | 🧪 Usulan (menunggu user memilih) | 5 strategi chat banyak dalam satu file bertab: 1 pudar & hilang otomatis, 2 arsip "Selesai", 3 lipat otomatis, 4 ringkas 3 teratas, 5 saringan hidup |
| `acuan/Fungu Ribuan Chat - Konsep Aman.html` | 🧪 Usulan (menunggu persetujuan) | Konsep skala ribuan (data ±3.594 chat): kanvas = panggung aktif, arsip sebagai daftar virtual (bukan pohon), zoom berjenjang sampai klaster, culling viewport dengan telemetri "digambar/total" |
| `acuan/Fungu Nama Chat Baru 3 Opsi.html` | ✅ Acuan (T-098, user memilih A, K-47) | 3 alur nama chat baru: A tanpa isian nama langsung ke kotak pesan (dipakai), B nama opsional dengan ✨, C prompt pertama di kartu |
| `acuan/Fungu ID Chat.html` | ✅ Acuan (T-096, disetujui user) | Menampilkan/menyalin ID chat untuk debugging bersama agent: menu ⋯ kartu chat (Salin ID chat, Salin untuk agent), chip `#ID` di kepala panel chat, kabar tersalin |
| `acuan/Fungu Pilihan Izin 3 Opsi.html` | ✅ Acuan: opsi A dipilih (T-102, K-49) | Papan 3 cara menyajikan pilihan izin: A tombol bertingkat (dipakai), B tombol terbelah, C kotak ingat + lencana |
| `acuan/Fungu Lampiran dan Mode Izin.html` | ✅ Acuan (T-103, T-104; disetujui user) | Lampiran pesan di panel chat (tempel gambar Ctrl+V, unggah/seret berkas, chip lampiran, lampiran di balon user) + mode izin disimpan di grup dan diwariskan ke chat baru |
| `acuan/Fungu Komposer Pemicu.html` | ✅ Acuan (T-106; disetujui user) | Menu `/` (perintah, skill, plugin) dan `@` (berkas) di kotak tulis panel chat: menyaring saat mengetik, ↑ ↓ Enter Tab Esc. Tanpa tombol pemicu. |
| `acuan/Fungu Server MCP.html` | ✅ Acuan (T-140, K-66; jalur cepat T-168, K-67) | Tab Server MCP di Pengaturan: daftar server punya Fungu + grup "Dari CLI", isian stdio/HTTP, cakupan folder, tes koneksi, tombol ⤓ Tempel JSON / ⤓ Tempel perintah, dialog hasil tempelan, dan tombol Impor per baris + Impor semua |
| `acuan/Fungu Pilihan Izin.html` | ✅ Acuan (T-102, K-49) | Kartu izin opsi A + chip mode izin per chat (Tanya dulu / Auto-terima edit / Rencana), skenario Edit paralel dan shell |
| `acuan/Fungu Kartu Tool.html` | ✅ Acuan (T-210, K-81) | Kartu tool di chat Claude CLI: Read/Edit/Write/Bash/Grep/Glob/WebFetch dengan keadaan menunggu, berjalan, berhasil, dan gagal. Dipakai sebagai acuan `ToolCallRow` hasil pemetaan `tool_use`/`tool_result`; isi diff tidak ditampilkan sebelum izin (T-101) |
| `acuan/Fungu Galat Login Claude.html` | ✅ Acuan (T-213, K-03/K-59) | Kartu galat login Claude di chat: login kedaluwarsa, CLI tidak ditemukan, dan proses mati, dengan tombol Login/Coba lagi. Tombol Login memanggil `claude auth login` lewat layanan resmi; Fungu tidak membuat alur login sendiri. Terang/gelap ikut `prefers-color-scheme` |
| `acuan/Fungu Model Claude Langganan.html` | ✅ Acuan (T-208/T-214, K-38) | Daftar model Claude dari `initialize` di pemilih model, termasuk level effort per model. Dipakai T-208 untuk grup model dan T-214 untuk pilihan effort di `ThoughtLevelCycleControl` |
| `acuan/Fungu Todo Rencana.html` | ✅ Acuan (T-216, K-81) | Daftar todo/rencana di panel status chat dengan tiga keadaan (belum, berjalan, selesai) dan dialog persetujuan rencana. Dipakai untuk pemetaan `TodoWrite` → `PlanState` dan `ExitPlanMode` → dialog persetujuan |
| `acuan/Fungu Kartu Pertanyaan.html` | ✅ Acuan (T-217, K-81) | Kartu pertanyaan AskUserQuestion dengan pilihan ganda/pilihan tunggal dan jawaban bebas. Dipakai sebagai acuan `PendingInteraction` `kind: "userInput"` hasil pemetaan tool `AskUserQuestion` |
| `acuan/Fungu Subagent.html` | ✅ Acuan (T-218, K-81) | Baris subagent di transcript dengan status berjalan/selesai/gagal dan drilldown ke sesi anak. Dipakai untuk `SubagentRow` hasil pemetaan `Task`/`Agent` dan `parent_tool_use_id` |
| `acuan/Fungu Komposer Antrean.html` | ✅ Acuan (T-220, K-81) | Perilaku antrean composer: pesan berikutnya menunggu giliran berjalan, tombol berhenti mengirim `interrupt` tanpa mematikan proses. Dipakai untuk jalur antrean dan stop pada chat Claude |
| `acuan/Fungu Lampiran Terkirim.html` | ✅ Acuan (T-221, K-81) | Lampiran gambar/berkas di komposer dan di balon pesan. Dipakai sebagai acuan pemetaan lampiran composer menjadi blok konten pesan stream-json Claude |
| `acuan/Fungu Badge Dev.html` | ✅ Acuan (T-239, K-89) | Badge merah "Dev" di title bar untuk build dari repo, dibedakan dari aplikasi Fungu terpasang. Empat varian bentuk dan tampil di Peta/Chat/Pengaturan; yang dipakai: pil penuh `#d93a30` sebelum tombol versi |
| `acuan/Fungu Peta Overlay.html` | ✅ Acuan (T-243, K-90) | Lapisan overlay Peta mengikuti legacy: panel "Semua chat" di bawah title bar (`#panel`), palet Ctrl+K 580 px di 12vh (`#palet`), saringan aktif sebagai pil di bar, bukan baris melayang (`#saring`). Tema ikut sistem |
| `acuan/Fungu Peta Grup.html` | ✅ Acuan (T-244, K-90) | Kartu grup & lipatan mengikuti legacy: chip ✓ N tombol + ikon hover chat/node/folder/fokus (`#a`), pratinjau grup bertingkat + "· N punya draf" (`#b`), proyek terlipat berisi chat beres saja (`#c`), menu grup dengan Bintangi/Arsipkan + Lipat multi-select untuk grup (`#d`). Tema ikut sistem |
| `acuan/Fungu Redesign - Layar Chat.html` | ✅ Acuan (T-250, K-90) | Layar chat: header satu baris rata kiri (← Peta · folder · judul · ⋯ · pill status 5 warna seperti kartu peta), balon user panel2 radius 12, jawaban agent tanpa balon, baris tool tipis dengan tint hover, lebar baca ≤ 768 px. Komposer milik T-251. Tema ikut sistem |
| `acuan/Fungu Redesign - Chat Baru.html` | ✅ Acuan (T-250, K-90) | Draf chat baru: jamur Fungu kecil + sapaan satu baris (pagi/siang/sore/malam), tanpa watermark ZCode; prompt saran = chip pil tenang. Folder tidak diulang (baris proyek komposer sudah ada). Tema ikut sistem |
| `acuan/Fungu Redesign - Komposer.html` | ✅ Acuan (T-251, K-90) | Komposer: satu permukaan radius 12 (draf 14) panel + garis tipis, fokus garis amber; kiri + · chip mode izin · ikon pemicu, kanan chip model+effort · kirim ungu (berhenti netral). Antrean + banner jeda = satu "dock" panel2 di belakang kotak tulis. Menu mode/model upstream tetap (deskripsi mode penting). `#biasa`/`#antrean`/`#jalan`/`#draf`. Tema ikut sistem |
| `acuan/Fungu Redesign - Kartu Izin.html` | ✅ Acuan (T-251, K-90) | Kartu izin & pertanyaan: pill amber "Butuh kamu" (sama dengan pill peta) + cincin amber tipis (bukan garis kiri), radius 12, opsi bernomor terpilih ungu muda, tombol utama ungu, teks opsi upstream tidak diterjemahkan. Modal input: radius 12 + bayangan popover. Tema ikut sistem |
| `acuan/Fungu Redesign - Panel Tinjau.html` | ✅ Acuan (T-252, K-90) | Panel tinjau: panel samping berlatar panel, tab pil (aktif tint ungu 12 %), baris berkas Git 32 px dengan +/− tabular, baris terbuka latar terpilih + diff dalam blok panel2; ringkasan perubahan di chat radius 12. Keadaan `#git`/`#buka`/`#kosong`/`#pratinjau`, `?tema=terang|gelap` |
| `acuan/Fungu Redesign - Automations.html` | ✅ Acuan (T-252, K-90) | Automations: segmen Scheduled/Idle, daftar padat satu baris per otomasi (nama · jadwal tabular · jumlah jalan · ⋯ saat hover), template jadi daftar ringkas dua kolom; halaman edit memakai **kerangka panel** (judul 18 px, form dalam satu kartu panel) yang juga dipakai Pengaturan (T-253). Keadaan `#daftar`/`#kosong`/`#edit`. Catatan: di kode status tetap ikon + warna upstream, bukan titik |
| `arsip/Fungu Peta Proyek (eksperimen 1).html` | 🗄️ Arsip | Percobaan pertama Peta: kanvas di sidebar, satu panel tengah. Ditulis ulang jadi v2 |
| `arsip/Fungu Peta Proyek - 5 Opsi.html` | 🗄️ Arsip | Papan 6 opsi alur; terlalu padat dan tidak jelas, diganti v2 |
| `arsip/Fungu Peta Proyek - 3 Opsi.html` | 🗄️ Arsip | Papan 3 opsi pertama (peta vs panel kanan) |
| `arsip/Fungu Node View.html` | 🗄️ Arsip | Versi node sebelumnya (kanvas kotak bersarang + panel kiri) |
| `arsip/Fungu Friendly Options.html` | 🗄️ Arsip | 5 opsi gaya ramah: papan, agenda, obrolan, meja, linimasa |
| `arsip/Fungu Main Screen.html` | 🗄️ Arsip | Mockup pertama, gaya teknis 3 kolom |
| `ikon/fungu-ikon.svg` | ✅ Ikon aplikasi (T-070) | Master SVG ikon Fungu + pratinjau PNG; diekspor ke `app/build/` oleh `scripts/bikin-ikon.js` |

Struktur data tidak ada di sini lagi. Tempatnya sekarang di `app/src/main/db/schema.sql`.

**Aturan:**
- Kalau mengubah UI, perbarui mockup di `acuan/` (atau buat file baru di sana), tunjukkan ke user, baru tulis kode.
- Mockup yang sudah tidak dipakai dipindah ke `arsip/`, jangan dihapus.
