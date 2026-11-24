# Catatan keputusan

Keputusan yang sudah diambil bersama user. Jangan diubah atau diperdebatkan ulang kecuali ada alasan baru. Kalau memang diubah, jangan hapus keputusan lama: tandai **Diganti oleh K-xx**, lalu tulis keputusan baru di bawahnya.

Format: **K-nomor · judul** · tanggal · status (Berlaku / Diganti / Usulan).

---

### K-01
**Fungu = control tower pribadi untuk agent coding, berbentuk aplikasi desktop** · 2026-11-03 · Berlaku
- **Kenapa:** Claude Code sudah bagus. Yang kurang adalah gambaran besar banyak pekerjaan sekaligus. Fungu dipakai sendiri, bukan untuk tim.
- **Akibatnya:** tidak perlu login, multi-user, atau server.
- **Diperjelas oleh K-59:** Fungu akan dipublikasikan, tapi tiap pemasangan tetap satu pengguna dan tanpa server.

### K-02
**Tidak ada sinkron ke Obsidian. Data hanya di SQLite** · 2026-11-03 · Berlaku
- **Kenapa:** user tidak butuh file yang bisa dibaca manusia. Format sendiri lebih longgar.
- **Akibatnya:** semua data (node, sesi, event) disimpan di database.

### K-03
**Langganan Claude hanya lewat binary `claude` resmi** · 2026-11-03 · Berlaku
- **Kenapa:** menjalankan CLI resmi dengan login milik sendiri itu wajar. Mengambil token, membuat alur login sendiri, atau memanggil API dengan kredensial langganan melanggar ketentuan dan berisiko.
- **Akibatnya:** Fungu tidak pernah menyentuh token Claude. Opsi `--bare` dilarang karena melewati login langganan.

### K-04
**CLI dijalankan dengan `--output-format stream-json`, bukan dengan meniru terminal** · 2026-11-03 · Berlaku
- **Kenapa:** user khawatir membungkus CLI membuat info hilang. Riset menunjukkan stream-json tetap memberi teks, thinking, tool_use/tool_result, subagent, biaya, dan error.
- **Akibatnya:** UI dibangun dari event terstruktur. Event mentah disimpan.

### K-05
**Gaya UI ramah dan hangat, bukan tech CLI** · 2026-11-03 · Berlaku
- **Kenapa:** permintaan langsung dari user.
- **Akibatnya:**
  - bahasa santai ("Butuh kamu", "Boleh / Jangan dulu");
  - detail teknis disembunyikan sampai diklik;
  - mode gelap dan terang.

### K-06
**Tampilan utama = kanvas node tree ala Obsidian Canvas** · 2026-11-03 · Berlaku
- **Kenapa:** user sudah memakai Obsidian Canvas dan merasa pemisahan rumah/kantor/project serta selesai/belum langsung terlihat. Lima mockup lain (papan, agenda, obrolan, meja, linimasa) tidak dipilih.
- **Akibatnya:**
  - kotak tersambung panah, dari kiri ke kanan;
  - bisa digeser, di-zoom, dan diseret;
  - grup bisa dilipat jadi pratinjau mini;
  - klik 2× untuk masuk ke grup.
  - Acuan: `design/acuan/Fungu Node Tree.html`.

### K-07
**Grup bertingkat bebas, dan node paling ujung selalu chat** · 2026-11-03 · Berlaku
- **Kenapa:** user ingin bebas membuat struktur sedalam apa pun, dengan chat sebagai pekerjaan nyata di ujungnya.
- **Akibatnya:**
  - satu tabel `node` berbentuk pohon menggantikan PROJECT/TASK;
  - aturannya dijaga trigger DB;
  - folder kerja diturunkan dari induk.

### K-08
**Tidak ada panel daftar di kiri, cukup kanvas** · 2026-11-03 · Berlaku
- **Kenapa:** user bilang "node tree sudah cukup".
- **Akibatnya:** navigasi lewat kanvas, breadcrumb, dan tombol "butuh kamu".

### K-09
**Setiap perubahan tampilan dianimasikan dengan halus** · 2026-11-03 · Berlaku
- **Kenapa:** tanpa animasi tampilan langsung berkedip dan mata kehilangan fokus.
- **Akibatnya:** pakai tween sekitar 0,4 detik untuk node, garis, kamera, dan panel. Drag dan scroll-zoom dikecualikan. Detail di ARSITEKTUR.md.

### K-10
**Fokus hari ini = tanda bintang di node** · 2026-11-03 · Berlaku
- **Kenapa:** lebih sederhana daripada tabel fokus per tanggal.
- **Akibatnya:** kolom `node.bintang`. Riwayat fokus per hari tidak disimpan.

### K-11
**Arti status `nunggu` vs `beres`** · 2026-11-03 · **Berlaku** (dikonfirmasi user, 2026-11-03)
- Agent selesai menjawab (event `result`) → status `nunggu`, artinya sekarang giliran user.
- `beres` **hanya** kalau user menandai sendiri. Agent tidak menutup chat sendiri.
- **Kenapa:** agent yang selesai menjawab belum tentu berarti pekerjaannya tuntas.

### K-12
**Panduan agent ada di `AGENTS.md`; `CLAUDE.md` hanya mengimpornya** · 2026-11-03 · Berlaku
- **Kenapa:** proyek ini dikerjakan banyak agent, bukan cuma Claude. Codex, opencode, Cursor, dan lainnya membaca `AGENTS.md`.
- **Akibatnya:**
  - Aturan bersama hanya ditulis di AGENTS.md.
  - `CLAUDE.md` = `@AGENTS.md` + tambahan khusus fitur Claude Code (skill, browser pane).
  - Nama sesi menyertakan agent: `S-<tanggal>-<agent>-<topik>` (**diganti oleh K-93**).

### K-13
**Folder aplikasi (`app/`) dipisah dari folder helper** · 2026-11-03 · Berlaku
- **Kenapa:** user suka folder rapi dan ingin langsung tahu mana kode aplikasi (struktur ketat) dan mana folder bantu.
- **Akibatnya:**
  - `app/` hanya berisi kode, konfigurasi, dan test. Strukturnya terdaftar di `app/README.md`.
  - Helper ada di root: `design/` (acuan/ + arsip/), `docs/`, `scripts/`, `media/`.
  - `schema.sql` pindah ke `app/src/main/db/`.
  - `package.json` tinggal di `app/`, bukan root.

### K-14
**Setiap task selesai langsung di-commit dan di-push** · 2026-11-03 · Berlaku
- **Kenapa:** permintaan user. Repo privat dan dikerjakan di banyak sesi; commit per task membuat riwayat rapi dan pekerjaan tidak menggantung di working tree.
- **Akibatnya:**
  - Aturan "jangan commit/push kecuali user minta" di AGENTS.md diganti: commit + push adalah bagian dari penutupan task.
  - Satu task = satu commit, pesannya `<ringkasan> (T-xxx)`.
  - Dokumen pendamping (TASKS/PROGRESS/KEPUTUSAN) ikut dalam commit yang sama.
  - Tanpa `--force`, tanpa menulis ulang riwayat, tanpa menyentuh branch lain.

### K-15
**SQLite pakai `node:sqlite` bawaan Electron, bukan `better-sqlite3`** · 2026-11-03 · Berlaku
- **Kenapa:** Electron 45 membawa Node 24.22.1 dengan modul `node:sqlite` (SQLite 3.53.4) yang sudah tersedia tanpa flag. `better-sqlite3` adalah modul native: perlu `electron-rebuild` + Visual Studio Build Tools di tiap mesin, dan bisa rusak saat versi Electron naik.
- **Akibatnya:**
  - Tidak ada dependensi native di `app/package.json`; `npm install` cukup.
  - API-nya sinkron seperti `better-sqlite3` (`DatabaseSync`), jadi pemakaian di repo hampir sama.
  - Kode DB harus tetap jalan di Node biasa untuk test (`node:sqlite` juga ada di Node 24).
  - Kalau nanti butuh fitur yang tidak ada di `node:sqlite`, keputusan ini dibuka lagi.

### K-16
**Kanvas hanya menggambar chat yang masih hidup** · 2026-11-04 · Berlaku (disetujui user lewat mockup T-057)
- **Kenapa:** chat akan terus bertambah sampai ribuan. Kalau semua digambar, kanvas jadi berat dan tidak terbaca. Jumlah node di kanvas harus mengikuti pekerjaan yang masih aktif, bukan seluruh riwayat.
- **Akibatnya:**
  - Chat `beres` **tidak digambar secara default**. Grup menampilkan chip `✓ N` (jumlah beres langsung di grup itu). Tombol "Tampilkan yang beres" menggantikan "Sembunyikan yang beres".
  - **Arsip otomatis:** chat yang sudah `beres` lebih dari **7 hari** diberi `node.diarsip`. Arsip tidak pernah dimuat ke kanvas.
  - **Batas per grup:** kanvas menggambar paling banyak **8 chat** per grup. Urutannya `butuh_kamu` → `kendala` → `jalan` → `nunggu`, lalu yang terakhir bergerak.
  - Sisanya jadi satu kartu **"+N chat lainnya"**. Kartu ini membuka panel daftar, **tidak memperluas kanvas**, berapa pun jumlahnya.
  - **Panel "Semua chat di grup"** punya tab Aktif / Beres / Arsip, bisa disaring, dan Aktif/Arsip dimuat 30 per halaman.
  - **Cari cepat (Ctrl K)** mencari di semua chat, termasuk arsip. Chat dari arsip bisa dipulihkan ke kanvas.
  - Angka 7 hari dan 8 chat adalah nilai awal. Nanti bisa dijadikan pengaturan.
  - Query kanvas hanya mengambil node yang belum diarsip. Daftar arsip diambil per halaman.
  - Sesuai K-11, tidak ada yang otomatis jadi `beres`. Arsip otomatis hanya berlaku untuk chat yang sudah ditandai beres oleh user.
  - Acuan visual: `design/acuan/Fungu Chat Menumpuk.html`.

### K-17
**Gestur kanvas: trackpad dan mouse punya aturan sendiri** · 2026-11-04 · Berlaku
- **Kenapa:** pengguna bisa memakai trackpad atau mouse, dan keduanya melapor event roda yang berbeda. Satu aturan untuk dua alat terasa tidak enak.
- **Akibatnya:**
  - **Trackpad:** dua jari geser = geser kanvas ke segala arah; pinch = zoom di titik kursor.
  - **Mouse:** roda = atas/bawah, `Shift`+roda = kiri/kanan, `Ctrl`+roda = zoom di titik kursor.
  - Seret latar kosong dengan klik kiri atau tengah juga menggeser kanvas.
  - Zoom dibatasi 0,15× sampai 3×.
  - Gestur langsung mengikuti input tanpa tween (K-09). Kamera dihitung di `ref` dan dipasang ke state sekali per frame.
  - Asal roda ditebak dari ciri event (`rodaMouse` di `kanvas/gestur.ts`). Kalau ada perangkat yang salah tebak, perbaiki heuristik itu.

### K-18
**Arsip otomatis memakai `aktif_terakhir`, pulihkan mengembalikan ke `nunggu`** · 2026-11-04 · Berlaku
- **Kenapa:** K-16 meminta chat beres > 7 hari diarsip. Kolom baru "beres_sejak" tidak perlu: `beres` hanya dicapai lewat aksi user (K-11), dan chat beres tidak punya aktivitas agent lagi, jadi `aktif_terakhir` = saat ditandai beres.
- **Akibatnya:**
  - `sesi-repo.ubahSesi` mengisi `aktif_terakhir` tiap kali `status` diubah (kecuali dikirim sendiri). Tanpa ini, menandai chat lama jadi beres langsung diarsip.
  - `node-repo.arsipkanBeresLama` mengarsipkan chat `beres` dengan `aktif_terakhir` lebih tua dari 7 hari (tepat 7 hari belum). Chat beres tanpa `aktif_terakhir` tidak disentuh. Dijalankan saat app mulai dan tiap jam.
  - `node-repo.pulihkanDariArsip` (kanal `node:pulihkan`): `diarsip` dikosongkan; chat berstatus `beres` jadi `nunggu` dengan jam baru, supaya tidak diarsip lagi dan muncul di kanvas (K-16 "pulihkan ke kanvas"). Status lain tidak diubah.
  - Tidak ada perubahan skema atau migrasi.

### K-19
**Aturan pemetaan event → status chat** · 2026-11-04 · Berlaku
- **Kenapa:** tabel status di ARSITEKTUR.md belum menjawab beberapa kasus tepi. Dipilih yang paling aman tanpa melanggar K-11.
- **Akibatnya** (`agent/status.ts`):
  - Pesan user → `jalan` dari status apa pun, termasuk `beres` (chat dibuka lagi).
  - `beres` tidak pernah diubah agent (K-11).
  - `result` sukses → `nunggu`; `result` dengan `is_error` atau subtype `error_*` → `kendala`.
  - `rate_limit_event` berstatus `rejected` → `kendala`; status lain tidak mengubah apa-apa.
  - Proses keluar kode ≠ 0, kena sinyal, atau gagal spawn → `kendala`. Keluar normal saat masih `jalan`/`butuh_kamu` → `nunggu`.
  - `butuh_kamu` bertahan sampai izin dijawab, `result`, atau proses berhenti. `kendala` bertahan sampai pesan user baru atau `result` sukses.
  - Event `error` yang lewat pemetaan (hanya opencode, yang melaporkan galat lewat stream-nya) → `kendala`. Baris rusak dan galat proses yang disimpan adapter tidak lewat pemetaan.
  - Hanya event `stream`, `teks`, `thinking`, `tool_use`, `tool_result` yang menghidupkan `jalan`. Event `sistem` (mis. `post_turn_summary` setelah `result`), baris rusak, dan `lain` tidak mengubah status.

### K-20
**Folder kerja chat divalidasi, dan worktree chat ada di luar repo** · 2026-11-04 · Berlaku
- **Kenapa:** agent bisa menulis file, jadi tidak boleh jalan di folder asal-asalan. Worktree di dalam repo akan mengotori `git status`.
- **Akibatnya** (`agent/folder-kerja.ts`, `agent/git.ts`):
  - `cwd` = `node_folder` (milik chat atau induk terdekat). Ditolak bila path relatif, akar disk, folder rumah/sistem itu sendiri, tidak ada, atau bukan folder. Chat tanpa folder kerja tidak dijalankan.
  - Worktree (opsional): `<induk repo>/.fungu-worktrees/<nama repo>/chat-<id>`, cabang `fungu/chat-<id>` dari `HEAD`. Path disimpan di `sesi.worktree` dan dipakai lagi (resume CLI butuh folder sama).
  - Membersihkan worktree tidak pernah menghapus bila ada perubahan belum di-commit atau commit yang hanya ada di cabang chat: hasilnya `butuh_konfirmasi` supaya UI bertanya. Hanya `paksa: true` (user setuju) yang memakai `--force` dan `branch -D`.

### K-21
**Saringan kanvas, tema, dan reset posisi ditaruh di kanvas itu sendiri** · 2026-11-04 · Berlaku (mockup `design/acuan/Fungu Kanvas Lanjutan.html` disetujui user)
- **Kenapa:** Fungu tidak punya bar atas (K-08: cukup kanvas). Semua kendali yang sering dipakai saat melihat kanvas harus terjangkau tanpa membuka menu lain.
- **Akibatnya:**
  - **Chip saringan** duduk di bawah breadcrumb, kiri atas: `⭐ Fokus hari ini`, `✓ Tampilkan yang beres`, `🙋 N butuh kamu`. Semuanya **mati secara bawaan**.
  - Ketiganya **saringan**, bukan tombol aksi, dan bisa dinyalakan bersamaan (gabungan AND): fokus = hanya cabang yang punya node berbintang; butuh kamu = hanya cabang yang punya chat `butuh_kamu`; tampilkan beres = chat `beres` ikut digambar dan chip `✓ N` hilang.
  - Grup yang tidak lolos saringan ikut hilang; kartu chat yang lolos digambar apa adanya. Kalau saringan menyembunyikan semuanya, kanvas menampilkan "Tidak ada yang cocok" + tombol "Tampilkan semua" (bukan tampilan "kanvas kosong").
  - **Tema** (`🌙 Gelap` / `☀️ Terang`) di kanan atas, disimpan di `localStorage` perangkat (`fungu-tema`), bukan di database: ini preferensi tampilan, bukan data pekerjaan. Tema dipasang sebelum React menggambar supaya tidak ada kedip putih.
  - **Reset posisi** dua jalur: `⭯ Kembalikan posisi` di menu ⋯ (mati bila node belum pernah digeser) dan `⭯ Rapikan posisi` di kanan atas untuk semua node (mati bila tidak ada offset). Sesudah rapikan semua, kamera pas-layar dihitung ulang.


### K-22
**Panel chat menumpang aside kanan yang sama, dan pengiriman pesan ditahan sampai provider ada** · 2026-11-04 · Berlaku
- **Kenapa:** mockup acuan (`Fungu Node Tree.html`) menaruh panel chat di kanan dengan lebar 440 px, sama seperti panel "Semua chat di grup" (T-059). Dua panel yang terbuka bersamaan akan memakan hampir seluruh kanvas.
- **Akibatnya** (`renderer/chat/`):
  - Satu aside di `Kanvas.tsx` menampilkan **panel chat** bila sebuah chat dipilih, selain itu panel daftar chat. Memilih chat (klik kartu) menutup panel daftar; tombol ✕ dan Esc melepas pilihan.
  - Panel chat **hanya membaca**: riwayat lewat `event:daftar`, tambahan langsung lewat siaran `event:baru` (bus `agent/arus-event.ts`). Kotak tulis tampil tapi **mati**, dengan catatan bahwa pengiriman menyala setelah pengaturan provider (T-040).
  - Kartu tool menyimpan masukan dan keluarannya di `<details>` (tertutup, kecuali tool yang gagal). Perubahan berkas (`Edit`/`MultiEdit`) menampilkan **kartu diff** di bawah kartu tool, dihitung dengan LCS sederhana di `chat/pesan.ts`.
  - Delta teks (`stream_event`, `text_delta`) menumbuhkan balon sementara ber-id `hidup`; balon itu dibuang begitu pesan utuh (`assistant`/`teks`) datang, supaya tidak dobel.
  - Panel chat juga bisa dibuka dari **baris panel daftar chat** (T-062), termasuk chat di tab Arsip: node arsip tidak ada di pohon, jadi diambil lewat `node:ambil` dan diingat di state `chatLuar` sampai panel ditutup. Membuka chat selalu menutup panel daftar, karena keduanya berbagi aside yang sama.

### K-23
**Main tahu chat mana yang sedang dibuka, dan klik notifikasi membuka chat itu** · 2026-11-04 · Berlaku
- **Kenapa:** notifikasi yang muncul untuk chat yang sedang dilihat itu mengganggu, dan notifikasi yang diklik harus membawa user ke chat-nya, bukan cuma memfokuskan jendela (T-065).
- **Akibatnya:**
  - Dua kanal IPC kecil: `chat:dibuka` (renderer → main, satu angka id atau `null`) dan `chat:buka` (main → renderer). State-nya satu variabel di `main/ipc/chat.ts`, bukan tabel DB: ini keadaan jendela, bukan data pekerjaan.
  - `Kanvas.tsx` melaporkan id chat yang terbuka tiap kali panel chat berganti, dan mendengarkan `chat:buka` untuk membuka chat lewat jalur `bukaChat` yang sama dengan baris panel daftar (jadi chat arsip juga bisa dibuka dari notifikasi).
  - Klik notifikasi: pulihkan jendela → fokus → kirim `chat:buka`. Isi notifikasi tetap tanpa isi pesan (K-05, privasi layar kunci).

### K-24
**Kunci API disimpan dengan `safeStorage` (DPAPI), bukan `keytar`** · 2026-11-04 · Berlaku
- **Kenapa:** rencana awal ARSITEKTUR.md memakai `keytar` (Windows Credential Manager), tapi `keytar` adalah modul native yang proyeknya sudah tidak dirawat: perlu `electron-rebuild` + VS Build Tools dan gampang rusak saat versi Electron naik — alasan yang sama dengan K-15. Electron sudah punya `safeStorage` yang memakai DPAPI milik akun Windows user, tanpa dependensi tambahan. User memilih jalur ini.
- **Akibatnya** (`main/rahasia/`):
  - Kunci dienkripsi `safeStorage.encryptString` lalu ditulis ke satu berkas `rahasia.bin` di folder data Fungu (mode 0600, tulis lewat berkas sementara). Database tetap hanya menyimpan `provider.ref_kunci` = `fungu/provider/<id>`.
  - Kunci asli **tidak pernah** dikirim ke renderer: `provider:daftar/ubah` mengembalikan `ada_kunci` saja. Renderer hanya bisa menulis kunci baru atau menghapusnya.
  - Kalau `safeStorage` tidak tersedia (mis. sesi tanpa profil Windows), penyimpanan kunci ditolak dengan pesan jelas; provider CLI tetap bisa dipakai tanpa kunci.
  - Berkas rusak atau kunci yang gagal didekripsi dianggap "tidak ada", bukan membuat aplikasi gagal jalan.
  - Aplikasi baru otomatis punya satu provider `Claude (langganan)` supaya chat bisa langsung dipakai tanpa mengatur apa pun.

### K-25
**Bentuk layar "Sumber AI": provider bawaan hanya sambung/putus, provider custom berupa daftar dengan banyak model** · 2026-11-04 · Berlaku (mockup `design/acuan/Fungu Sumber AI 3 Opsi.html`, user memilih opsi A)
- **Kenapa:** provider bawaan (Claude, opencode, commandcode) sudah punya konfigurasi sendiri di CLI-nya; menyalin pengaturan modelnya ke Fungu bikin dua sumber kebenaran. Sementara gateway (`openai_compat`) butuh daftar provider yang bebas ditambah, dan satu provider bisa punya puluhan model dengan kemampuan berbeda. Satu halaman gulir panjang tidak terbaca pada skala itu.
- **Akibatnya:**
  - **Provider bawaan** (`jenis` ≠ `openai_compat`) hanya punya status + tombol **Sambungkan / Putuskan** (`provider.aktif`). Tidak ada isian model, konteks, atau effort — semuanya ikut CLI. Model untuk provider bawaan terbaca dari CLI saat giliran dijalankan, tidak disimpan di tabel.
  - **Provider custom** tampil sebagai **daftar di kiri** (bisa ditambah sebanyak apa pun), isi satu provider di kanan. Layar memakai tata letak daftar–detail, bukan halaman gulir tunggal.
  - **Model disimpan per provider** (`provider_model`, skema v3): `nama`, `konteks`, `keluaran`, `effort`, `lain` (JSON untuk pengaturan tambahan nanti), `urutan`. Kolom `lain` disediakan supaya temperature/harga/dukungan gambar bisa ditambah tanpa migrasi baru.
  - **`effort` adalah daftar level, bukan satu nilai.** Tiap model menyebut level yang didukungnya sendiri (mis. GLM `low, med, high, xhigh, max`; Kimi `on, off`; model tanpa effort = daftar kosong). Batas: maksimal 8 level, tiap level maksimal 24 huruf, dibandingkan huruf kecil.
  - **Satu tombol Simpan per provider** (bukan simpan otomatis tiap ketukan): isian nama, base URL, kunci, dan seluruh tabel model dikirim bersama, lalu semua model diganti dalam satu transaksi.
  - **Kunci API tetap tidak pernah kembali ke renderer** (K-24): UI hanya menerima `ada_kunci`. Menghapus kunci dilakukan dengan `kunci: null`, membiarkannya berarti "jangan sentuh".

### K-26
**Panel chat bisa dipakai: sumber AI dipilih per chat, izin dijawab dari kartu, dan loop `openai_compat` berjalan di dalam Fungu** · 2026-11-04 · Berlaku
- **Kenapa:** sebelum ini panel chat hanya membaca riwayat (K-22), jadi provider custom sudah bisa diatur tapi belum bisa dipakai kerja.
- **Akibatnya:**
  - **Sesi dibuat saat pesan pertama** (`sesi:kirim`): provider = pilihan user, provider sesi yang ada, atau provider tersambung pertama; model = `model_default`, atau model pertama provider custom. Ganti provider mengosongkan `engine_session_id` karena percakapan engine lama tidak bisa dilanjutkan di engine baru.
  - **Satu `PengelolaSesi`** untuk seluruh aplikasi (`agent/pengelola-tunggal.ts`) supaya kirim/hentikan menyentuh proses yang sama, dan `will-quit` menghentikan semuanya. Modul `pengelola-sesi.ts` tetap bebas Electron: kunci API masuk lewat `pasangPembacaKunci`.
  - **Izin** (`agent/izin/`, T-033): permintaan izin disimpan sebagai event `izin` + status `butuh_kamu`; jawaban user menjadi event `izin_jawab` dan melanjutkan agent. Agent yang dihentikan membatalkan izin yang menggantung (dianggap "jangan").
  - **Folder kerja** bisa dipilih dari panel chat (`folder:pilih` → dialog Windows → `node.folder_kerja`). Ini syarat alat `openai_compat`; tanpa folder, alat menolak dengan pesan jelas (K-20).
  - **`openai_compat`** memanggil `POST {base_url}/chat/completions` dengan `stream`, 4 alat (`baca_berkas`, `tulis_berkas`, `daftar_berkas`, `jalankan_perintah`), maksimal 24 langkah per giliran. Tulis berkas dan jalankan perintah **selalu** lewat izin; baca dan daftar tidak.
  - Konteks tidak hilang setelah aplikasi ditutup: percakapan disusun ulang dari tabel `event` (`riwayat.ts`), bukan disimpan terpisah.
  - Semua event `openai_compat` memakai bentuk yang sama dengan Claude, jadi panel chat, pemetaan status, dan notifikasi tidak perlu tahu providernya.

### K-27
**Biaya, token, dan kuota dicatat per giliran di tabel `pemakaian`** · 2026-11-05 · Berlaku
- **Kenapa:** kartu dan panel chat perlu angka yang terlihat sekilas. `sesi.biaya_usd` hanya total, adapter Claude belum pernah mengisinya, dan "hari ini / 7 hari" butuh waktu tiap giliran.
- **Akibatnya:**
  - **Tabel `pemakaian`** (skema v4 + migrasi), satu baris per giliran lewat `catatPemakaian` (`db/pemakaian-repo.ts`). Biaya ikut menambah `sesi.biaya_usd`. Chat dihapus → pemakaiannya ikut hilang. Pemakaian sebelum v4 tidak ada di tabel.
  - **Claude:** `total_cost_usd` di event `result` ternyata **kumulatif per proses CLI** (diuji nyata dua giliran), sedangkan `usage` per giliran. Biaya giliran = selisih dengan hasil sebelumnya; proses baru (resume) mulai dari nol lagi, jadi bila total lebih kecil, totalnya dipakai utuh (`agent/pemakaian.ts`, `AdapterClaude.biayaKumulatif`).
  - **Token** = jumlah semua jenis token, termasuk cache. Opencode dari `step_finish`, commandcode dari `usage` pada `result`, `openai_compat` dari baris `usage` gateway (tanpa biaya, jadi kartu menulis "tanpa biaya", bukan "$0").
  - **Kuota** dari event `kuota` terbaru di chat mana pun: `unifiedWindows.five_hour` dan `seven_day` (`utilization` 0–1, `resetsAt` detik). Chip di pojok kanan atas: hijau < 80%, kuning ≥ 80%, merah saat `rejected` atau 100%. Chip tidak tampil sebelum ada event kuota yang berisi angka.
  - **Kartu grup** menampilkan Σ seluruh cabang (termasuk chat beres/arsip yang tidak digambar) dan biaya hari ini. "Hari ini" = sejak tengah malam waktu lokal; "7 hari" = 7×24 jam terakhir.
  - Renderer memuat ulang ringkasan saat mulai, saat jendela fokus, dan 400 ms setelah event `hasil`/`kuota` datang.

### K-28
**Folder kerja diatur dari kartu, dan Ctrl K mencari nama, ringkasan, dan isi percakapan** · 2026-11-05 · Berlaku
- **Kenapa:** folder kerja baru bisa diatur dari panel chat (K-26) padahal grup juga menurunkannya (view `node_folder`), dan setelah chat berjumlah ribuan (K-16) kartu "+N" tidak cukup untuk menemukan satu chat.
- **Akibatnya:**
  - **Folder:** chip di kartu dengan tiga keadaan: milik sendiri, diwarisi dari grup (putus-putus, miring), dan "Belum ada folder". Peringatan kuning **hanya untuk chat `openai_compat`** (alatnya butuh folder, K-20); chat Claude tanpa folder tidak diberi peringatan. Folder yang sudah hilang dari disk ditandai merah ("Folder tidak ditemukan"), dicek lewat kanal `folder:ada` saat mulai dan tiap jendela fokus. Diatur lewat menu ⋯ ("Atur folder kerja…") atau klik chip → `DialogFolder` (ikut grup / folder khusus / hapus pengaturan). Kartu yang punya baris info lebih tinggi 24 px dan minimal selebar kartu chat.
  - **Ctrl K** (`node:cari`, `db/cari-repo.ts`): mencari nama grup/chat, ringkasan, dan isi percakapan (event `teks` dan `pesan_user`), termasuk chat yang diarsip (diberi tanda 🗄️). Grup yang diarsip tidak ditawarkan karena tidak punya tempat di kanvas. Isi dicari dengan `LIKE` lalu disaring di JS hanya pada nilai teks (`text`/`content`), supaya mencari "user" atau "role" tidak cocok dengan semua chat. Paling banyak 300 event diperiksa per pencarian dan 8 hasil ditampilkan (jumlah seluruh yang cocok tetap dilaporkan). Teks kosong menampilkan chat yang belum beres. Enter pada chat membuka panelnya, pada grup memasukinya di kanvas.

### K-29
**Node tidak harus punya induk: klik 2× di latar kanvas membuat node baru di titik klik, dan node kosong bisa dijadikan chat sekali jalan** · 2026-11-05 · Berlaku (mockup `design/acuan/Fungu Klik Dua Node.html`, disetujui user)
- **Kenapa:** sebelumnya node baru hanya bisa lahir sebagai isi grup lewat tombol `＋ Chat / ＋ Grup`, jadi kanvas tidak bisa dipakai memulai cabang tanpa induk. Jenis node juga sudah ditentukan sebelum user tahu isinya.
- **Akibatnya:**
  - **Klik 2× di latar kanvas** (bukan di kartu, tombol, atau panel) membuat node `grup` baru. Kalau sedang masuk grup, node itu jadi isi grup tersebut; di tampilan "Semua" ia jadi akar (`parent_id NULL`). Nama sementaranya "Node baru" dan isian nama langsung terbuka (Enter simpan, Esc batal = node dibuang).
  - **Kotak muncul di titik klik**: setelah tata letak tahu ukurannya, `geser_x/geser_y` diisi supaya pusat kotak jatuh tepat di titik itu (`kanvas/titik-node.ts`). Kamera sengaja tidak pas-layar ulang saat itu supaya titik klik tidak bergeser; akibatnya posisi bisa bergeser kalau susunan pohon berubah banyak, sama seperti node hasil seret.
  - **Grup kosong** menampilkan tombol **💬 Jadikan chat** (menggantikan `＋ 💬 Chat` di baris alat) dan butir menu yang sama dengan catatan "sekali jalan". Grup yang sudah berisi hanya punya `＋ 💬 Chat` / `＋ 📁 Grup`.
  - **Satu arah:** `chat` tidak bisa kembali jadi `grup` — tidak ada kanal IPC-nya. Konversi lewat kanal baru `node:jadikan-chat` → `node-repo.jadikanChat`, **tanpa dialog konfirmasi** (pilihan user), lalu panel chat langsung terbuka. Sesi tetap dibuat saat pesan pertama (K-26).
  - Grup yang masih berisi (termasuk isi yang diarsipkan) ditolak di main dengan pesan jelas; trigger `node_grup_berisi_tetap_grup` tetap jadi pengaman terakhir di SQLite.
  - Klik 2× pada kartu grup tetap berarti masuk grup; klik 2× pada tombol alat/menu tidak.

### K-30
**Panel chat bisa ditarik lebarnya di tepi kiri, dan sumber AI selalu tampil dengan nama tegas** · 2026-11-05 · Berlaku
- **Kenapa:** 440 px tetap terlalu sempit untuk membaca diff panjang, dan chip "Model bawaan"/"Effort bawaan" tidak memberi tahu apa yang sebenarnya dipakai agent. `<select>` bawaan Windows juga membuka daftar yang tidak ikut tema gelap.
- **Akibatnya:**
  - **Lebar panel:** cukup hover di tepi kiri panel (kursor `col-resize`, tanpa ikon/tombol tambahan), lalu tarik. Batas 320 px sampai 70% jendela (maksimal 900 px). Lebar disimpan di `localStorage` (`fungu:lebar-panel`), jadi diingat antar sesi. Saat ditarik, animasi lebar dimatikan supaya mengikuti mouse (K-09). Panel daftar chat tidak ikut ditarik — lebarnya tetap 440 px.
  - **Dropdown sumber AI:** memakai chip + daftar sendiri (`chat/PilihChip.tsx`), bukan `<select>`, supaya ikut tema terang/gelap dan daftarnya terbaca. Daftar dibuka ke atas dan otomatis rapat ke kanan bila chip sudah mepet tepi jendela.
  - **Nama tegas:** tidak ada lagi pilihan "bawaan". Model Claude tanpa pilihan = alias `sonnet` (bawaan Claude Code), effort tanpa pilihan = `high`; keduanya dikirim eksplisit ke CLI (`--model`, `--effort`) dan sudah diuji dengan binary asli. Gateway memakai level `high` bila modelnya punya level itu, selain itu level pertama. Model penuh yang sudah tercatat di sesi (mis. `claude-sonnet-5-5`) tetap dipakai dan ditampilkan sebagai "Sonnet 5.5".
  - **Hint kotak tulis** selalu "Tulis pesan ..." apa pun provider yang dipakai.

### K-31
**Provider custom dijalankan lewat Claude CLI dengan env per-provider; `openai_compat` tetap ada sebagai cadangan** · 2026-11-05 · Berlaku
- **Kenapa:** dengan CLI, Fungu mewarisi seluruh tool, sistem izin, subagent, dan ringkas konteks milik Claude Code — tidak perlu membangun dan merawat harness sendiri. Harness sendiri ditunda sampai ada yang benar-benar tak bisa ditambal; celah tool bisa ditutup lewat MCP (`--mcp-config`), hooks, dan `--append-system-prompt`.
- **Akibatnya:**
  - Jenis provider baru `cli_claude_custom`: `AdapterClaude` + env dari provider (`ANTHROPIC_BASE_URL`, `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_MODEL`, semua `ANTHROPIC_DEFAULT_*_MODEL`, `CLAUDE_CODE_MAX_CONTEXT_TOKENS`). Kontrak lengkap di [ARSITEKTUR.md](ARSITEKTUR.md#provider-custom-lewat-claude-cli-t-075).
  - `openai_compat` **tidak dihapus dan tidak ditambah fitur** sampai ada gateway yang menuntutnya. Kalau CLI terbukti stabil dan tidak ada rencana memakai gateway OpenAI-only, jalur itu boleh dihapus.
  - Penentu sebuah gateway boleh lewat CLI adalah **dukungan `tools`**, bukan "katanya Anthropic-compatible". Contoh nyata: Databyte `/anthropic` meneruskan `tools`, Databyte `/gateway` membuangnya. Karena itu provider baru diuji dengan satu permintaan berisi alat (T-076).
  - Langganan Claude tetap hanya lewat binary resmi dengan env bersih (K-03); env provider custom tidak boleh bocor ke sana.

### K-32
**Jawaban agent dirender sebagai Markdown di panel chat, lewat `react-markdown` + GFM, tanpa HTML mentah** · 2026-11-05 · Berlaku
- **Kenapa:** agent hampir selalu menjawab dengan `**tebal**`, `` `kode` ``, daftar, dan blok kode. Sebelumnya semuanya tampil apa adanya sebagai teks, jadi jawaban panjang sulit dibaca dan terasa seperti log mentah.
- **Akibatnya:**
  - Balon jawaban (`jenis: 'teks'`) memakai `chat/Markdown.tsx` (`react-markdown` + `remark-gfm`): judul, tebal/miring, kode baris, blok kode, daftar, tabel, kutipan, garis pemisah, tautan otomatis.
  - **HTML mentah tidak dirender** (tanpa `rehype-raw`), jadi jawaban agent tidak bisa menyisipkan elemen atau skrip ke panel. Jawaban tetap aman walau isinya aneh.
  - **Tautan** dirender dengan `target="_blank"` supaya klik membuka browser lewat `setWindowOpenHandler` di main, bukan mengalihkan jendela aplikasi.
  - Balon user tetap teks apa adanya (`white-space: pre-wrap`) — yang diformat hanya jawaban agent. Kartu tool, cara mikir, diff, dan izin tidak berubah.
  - Gaya mengikuti `design/acuan/Fungu Format Jawaban.html`; `--kode` ditambahkan ke tema terang (tema gelap sudah punya).
  - Rendering ikut berjalan saat teks bertahap (streaming): tanda markdown yang belum lengkap bisa tampil sesaat, lalu rapi sendiri saat pesannya utuh.

### K-33
**Format jawaban dilengkapi bertahap mengikuti ZCode, tanpa mengganti mesin render** · 2026-11-05 · Berlaku
- **Kenapa:** ZCode (`react-markdown` versi Vercel bernama Streamdown + plugin `code`/`math`/`mermaid`/`cjk`) merender ± 20 format; Fungu baru 15. Meniru semuanya sekaligus berarti mengganti mesin render dan menyetel ulang seluruh gaya; jadi dipilih yang manfaatnya besar dan risikonya kecil lebih dulu.
- **Akibatnya:**
  - **Sorot kode** memakai `rehype-highlight` (highlight.js, ± 37 bahasa umum) — bukan Shiki. Warnanya ditulis sendiri di `chat.css` memakai token tema, jadi ikut terang/gelap tanpa tema bawaan highlight.js.
  - **Blok kode punya kepala**: label bahasa, tombol bungkus baris (untuk panel sempit), dan tombol **Salin**. Clipboard memakai `navigator.clipboard` dengan cadangan `document.execCommand('copy')` karena halaman `file://` tidak selalu mengizinkan API baru.
  - **Rumus** memakai `remark-math` + `rehype-katex` (CSS + font KaTeX ikut dibundel, jadi tetap `self` sesuai CSP). `chat/markdown-rapi.ts` (murni) memecah `$$…$$` **satu baris** menjadi bentuk tiga baris, karena `remark-math` membacanya sebagai rumus inline; baris di dalam blok kode tidak disentuh.
  - **Daftar tugas** dan **catatan kaki** GFM digayakan, bukan dibiarkan bawaan browser.
  - **Belum dikerjakan:** Mermaid (perlu uji CSP `script-src 'self'` dulu), galeri + pratinjau gambar, toolbar tabel (salin CSV/pratinjau), tautan ke berkas workspace, dan perapian markdown saat streaming.
  - Biaya: bundle renderer 1,32 → 2,17 MB (KaTeX font + highlight.js). Masih wajar untuk aplikasi desktop.


### K-34
**Markdown setengah jadi hanya dirapikan di balon yang masih bertumbuh, bukan di pesan utuh** · 2026-11-05 · Berlaku
- **Kenapa:** saat jawaban mengalir, tanda markdown datang bertahap: `` ``` `` belum ditutup, `**`/`~~` baru separuh, tabel belum punya baris pemisah. Tanpa dirapikan, tanda mentah itu tampil berkedip di layar (K-32). Tapi pesan yang sudah utuh tidak boleh diubah, karena isi riwayat yang tersimpan harus sama persis dengan yang ditulis agent.
- **Akibatnya:**
  - `chat/markdown-rapi.ts` → `rapikanSetengahJadi` (murni, idempoten): menutup pagar kode yang belum ditutup, menggenapkan `**`/`~~` yang ganjil, melengkapi baris pemisah tabel GFM dan baris terakhir tabel yang belum penuh.
  - Hanya dipanggil kalau balon ber-`id` `ID_HIDUP` (`Gelembung.tsx` → `IsiMarkdown hidup`). Pesan utuh lewat jalur lama tanpa perapian.
  - Penutup penekanan ditempel di **baris teks terakhir** di luar blok kode dan rumus, bukan di ujung teks — supaya isi ```` ``` ```` atau `$$…$$` tidak ikut berubah.
  - Penekanan tunggal `*` dan `_` sengaja dilewati: terlalu sering bentrok dengan butir daftar dan `snake_case`. Kalau ternyata masih mengganggu, tambahkan aturan sempit (mis. `_` hanya di antara huruf).
  - Satu lintasan baris, tanpa pola bersarang; biayanya kecil walau dipanggil tiap render selama streaming.

### K-35
**Tabel di jawaban AI berbagi tata letak dengan blok kode: kepala bertombol, badan bergulir dengan kepala lengket, pratinjau sebagai dialog di dalam panel** · 2026-11-05 · Berlaku
- **Kenapa:** tabel panjang di balon jawaban sulit dibaca (melebar ke samping atau memanjang ke bawah), dan isinya sering ingin dipakai di tempat lain (dokumen, spreadsheet). Menaruh tombol di **kepala tabel** — sama seperti kepala blok kode — membuat keduanya terasa satu keluarga dan tidak menambah tombol mengambang.
- **Akibatnya:**
  - Tombol kecil kepala (`Salin`, `Unduh CSV`, `⤢`) memakai satu kelas `.chat-md-tombol` yang juga dipakai kepala blok kode; pola "✓ Tersalin" 1,4 detik dan cadangan `execCommand` untuk halaman `file://` sama untuk keduanya. Salin yang gagal tidak pernah melempar ke UI.
  - **Isi tabel dibaca dari AST `hast`** yang sudah diberikan `react-markdown` (`node` pada komponen `table`), bukan hasil parse ulang teks markdown. Logikanya murni di `chat/tabel-rapi.ts` supaya bisa dites tanpa DOM.
  - **Salin = Markdown GFM utuh**, **Unduh CSV = RFC 4180 sederhana** (semua sel berkutip ganda, `"` → `""`, CRLF). Unduhan lewat Blob + anchor `download` di renderer, jadi **tidak ada kanal main baru** untuk menyimpan berkas. Nama berkas `fungu-tabel-YYYYMMDD-HHMM.csv`.
  - **Badan tabel** bergulir sendiri (`max-height: 340px`, dua arah) dan `thead th` lengket (`position: sticky; top: 0`) dengan latar **solid** serta `box-shadow` inset sebagai garis bawah, karena `border-collapse` tidak selalu menggambar batas sel lengket. Latar dari token `--hover`, jadi ikut tema terang/gelap.
  - **Pratinjau besar adalah dialog di dalam panel chat**, bukan jendela baru: `position: absolute; inset: 0` dirender di luar bingkai tabel (bingkai itu `overflow: hidden`), menumpang `.chat-panel` yang `position: relative`. Ditutup dengan Esc, tombol ✕, atau klik latar.
  - **Esc pratinjau ditangkap di fase capture** dengan `stopPropagation()`, supaya pintasan Esc kanvas tidak ikut menutup panel chat di belakangnya. Dialog lain di kanvas tetap memakai cara lamanya.
  - Batas yang disadari: tabel sangat lebar tetap bergulir di dalam balon (bukan melebarkan panel), dan pratinjau tidak punya zoom atau pencarian di dalam tabel.

### K-36
**Tautan berkas di jawaban agent hanya membuka path di dalam folder kerja chat, dan editor dijalankan dengan argv** · 2026-11-05 · Berlaku
- **Kenapa:** agent sering menyebut path berkas (`src/main/index.ts:12`) saat menjelaskan pekerjaannya; tidak bisa diklik terasa mentah, dan menyalin path ke editor itu kerja manual yang berulang. Tapi jawaban agent tidak boleh jadi jalan membuka berkas apa pun di komputer user, dan perintah editor tidak boleh dirakit jadi string shell.
- **Akibatnya:**
  - **Kanal `berkas:buka`** (payload `node_id`, `path`, `baris?`, `mode` `editor`/`explorer`, `editor?`). Main mengambil folder kerja efektif chat dari view `node_folder` (folder sendiri atau warisan grup, K-20) dan **menolak**: chat tanpa folder kerja, folder kerja yang sudah hilang, path hasil resolve di luar folder, berkas yang tidak ada, dan path yang bukan berkas. `realpath` folder & berkas dicek ulang supaya symlink tidak melarikan diri. Perbandingan folder menyeragamkan pemisah, mengecilkan huruf drive, dan tidak peka huruf besar/kecil untuk path Windows; folder tetangga berawalan sama tidak lolos.
  - **Pengenalan tautan murni** di `shared/berkas.ts`, dipakai renderer dan main. Yang dikenali: path absolut Windows/posix dan path relatif yang jelas berisi folder, boleh berakhiran `:12`, `:12:5`, atau `#L12`. Yang ditolak: URL berskema, jangkar, nama berkas tanpa folder, dan karakter `<>"|?*`.
  - **Kode sebaris ikut jadi chip** (tambahan di luar rancangan papan): agent hampir selalu menulis path di backtick, dan di GFM teks biasa tidak pernah jadi tautan; tanpa ini fitur hampir tak pernah muncul. Mode `ketat` untuk kode sebaris masih minta nama berkasnya ada titik atau nomor baris, supaya `` `dan/atau` `` tidak ikut jadi chip. Isi blok kode tidak pernah dijadikan chip.
  - **Chip** di balon jawaban: klik = buka di editor, klik kanan = tampilkan di Explorer, `▾` = menu (buka editor, Explorer, ubah perintah editor). Path di luar folder kerja ditandai merah + garis putus-putus dan tooltip, dan kliknya berhenti di renderer; main tetap memeriksa ulang.
  - **Editor:** perintah bawaan `code -g` (`path:baris`), bisa diganti dari menu chip dan disimpan di `localStorage` (`fungu:perintah-editor`) — preferensi perangkat, sama seperti tema (K-21), jadi tanpa kolom DB atau skema baru. Perintah dipecah jadi argv (maks 4 token, tanpa karakter shell); isian aneh kembali ke bawaan, bukan menggagalkan pembukaan. Program dicari di `PATH` × `PATHEXT`, dan shim `.cmd`/`.bat` diterjemahkan ke `.exe` pasangannya (`bin\code.cmd` → `Code.exe`) karena Windows tidak bisa `spawn` `.cmd` tanpa `shell: true`. Editor tidak ditemukan → `shell.openPath`; Explorer → `shell.showItemInFolder`. Tidak ada `shell: true` di mana pun.
  - Batas yang disadari: path yang mengandung `<>"|?*` tidak dikenali, dan chip hanya untuk path yang menyebut folder.

### K-37
**Gambar di jawaban agent hanya tampil bila ikut di jawaban (`data:`) atau berkas di folder kerja chat; gambar internet tidak pernah dimuat, dan unduh lewat main** · 2026-11-06 · Berlaku
- **Kenapa:** CSP `img-src 'self' data:` sudah menutup gambar jarak jauh. Melonggarkannya (`https:`) membuka jalan pelacakan (piksel yang membocorkan IP/waktu baca) dari teks jawaban yang tidak dipercaya, jadi tidak dilakukan. Unduh juga tidak boleh lewat `fetch` di renderer atau main.
- **Akibatnya:**
  - **Gambar `http(s)`** diganti kotak alasan yang menjelaskan batasnya; tidak ada permintaan jaringan sama sekali. Skema lain (`blob:`, `javascript:`, `ftp:`) dan path di luar folder kerja juga jadi kotak alasan.
  - **Kanal `berkas:unduh-gambar`** (`node_id`, `sumber`, `nama?`) → `HasilUnduhGambar` (`batal` / `tersimpan` + path / `gagal` + pesan). Main memakai `selesaikanBerkas` (aturan T-082: di dalam folder kerja, `realpath`, harus berkas) atau mendekode `data:image/…;base64`, menolak lebih dari 32 MB, lalu membuka dialog simpan; nama usulan dirapikan (`rapikanNamaGambar`).
  - **Galeri:** gambar berurutan dirapatkan jadi satu paragraf (`rapatkanGambarBerurutan`) dan tampil sebagai galeri berlabel; pratinjau (zoom 1–8×, geser, ‹ ›, Unduh) berupa dialog di dalam panel chat, bukan jendela baru.
  - **Diuji di jendela Electron nyata (build produksi, `file://`):** `'self'` meloloskan gambar berkas lokal, jadi tidak perlu jalan memutar lewat main. `react-markdown` membuang `src` berskema `data:`/`file:` secara bawaan; `urlTransform` (`bersihkanUrlJawaban`) meloloskannya **hanya** untuk `src` pada `<img>`, tautan `href` tetap lewat pembersih bawaan.
  - **Tambahan T-084:** gambar hasil tool (`tool_result` dengan blok gambar base64) tampil di kartu tool lewat galeri yang sama, karena itulah cara agent "melihat" gambar (Read) dan acuan ZCode juga begitu. Path gambar di tautan/kode sebaris **di dalam folder kerja** ikut jadi thumbnail setelah dicek berkasnya ada; path di luar folder tetap tidak tampil (aturan K-37 tidak dilonggarkan, berbeda dari ZCode yang menerima path absolut mana pun). Petunjuk ke agent agar menulis `![alt](path)` tidak ditambahkan.

<a id="k-38"></a>
## K-38 · Daftar model Claude diambil dari CLI, bukan ditulis di kode (T-085)

- **Masalah:** dropdown hanya punya alias `opus/sonnet/haiku` tanpa versi, dan aturan "Haiku tidak punya effort" sudah salah untuk Haiku 5.5. Menulis daftar versi di kode akan basi setiap ada model baru.
- **Keputusan:** main menanyakan daftar ke binary `claude` milik user lewat permintaan kontrol `initialize` (mode `-p --input-format stream-json`). Balasannya memuat `models` dengan `value`, `displayName`, dan `supportedEffortLevels`: data yang sama dengan `/model`. `/model` sendiri pemilih interaktif, jadi tidak dipanggil.
- **Aturan:** hasil di-cache selama aplikasi hidup (gagal tidak di-cache). Level effort per model mengikuti CLI (mis. Haiku 4.5 tanpa effort, Opus 4.6 tanpa `xhigh`). Kalau CLI tidak menjawab (30 dtk), UI memakai 4 alias lama dan 5 level effort. Sesuai K-03, tidak ada token/login yang disentuh.

<a id="k-40"></a>
## K-40 · Kirim saat agent bekerja: antre di Fungu, sisipkan lewat stdin (T-088)

- **Diuji dengan CLI Claude asli** (`-p --input-format stream-json`, pesan kedua ditulis 5 dtk setelah pesan pertama yang sedang menjalankan tool): tanpa `priority` pesan **disisipkan** ke giliran yang berjalan setelah tool selesai (satu `result`); `priority: "later"` membuat giliran kedua sendiri. Jadi `kirimPesan` yang sudah ada = sisipkan; tidak ada perubahan di main.
- **Keputusan:** Enter = **antre** (ditahan di renderer, bisa diubah/dibatalkan, terkirim otomatis satu per satu setelah event `hasil`); Ctrl+Enter = **sisipkan** (langsung ke stdin proses hidup). Hanya `cli_claude` dan `cli_claude_custom` yang bisa menyisipkan (`bisaSisip`); opencode/commandcode/openai satu proses per giliran, jadi hanya antre dan hint menjelaskannya.
- **Aturan:** Hentikan atau galat **menahan** antrean (tidak terkirim sendiri; tombol "Kirim sekarang"). Antrean hanya di memori panel: hilang bila panel ditutup, ganti chat, atau app restart. Alasan antrean tidak memakai `priority: "later"`: pesan tak bisa diedit/dibatalkan setelah masuk stdin.
- Tombol kirim/hentikan kini bulat di dalam kotak tulis bersama chip folder/model/effort (mockup `Fungu Komposer Antrean.html`).


## K-39 · Gambar di luar folder kerja: kartu "Izinkan" per berkas (T-087)

- **Masalah:** agent sering menyimpan gambar di scratchpad (di luar folder kerja). Aturan K-37 menolaknya, dan chip merah putus-putus terasa seperti galat.
- **Keputusan:** opsi C dari mockup `design/acuan/Fungu Gambar Aksi dan Scratchpad.html`. Path gambar lengkap di luar folder kerja yang **ada di disk** tampil sebagai kartu netral dengan tombol **Izinkan**. Tanpa klik user, gambar tidak pernah dimuat ke tampilan.
- **Penegakan di main:** kanal `berkas:izinkan` (`node_id`, `path`) hanya menerima path absolut, berkas ada, berekstensi gambar, di bawah 32 MB. Yang dicatat path nyata (symlink diselesaikan) di memori main per chat (`main/ipc/izin-luar.ts`), jadi teks jawaban agent tidak bisa memberi izin sendiri. `selesaikanBerkas` dan `siapkanGambar` menerima himpunan izin itu untuk `berkas:buka` dan `berkas:unduh-gambar`. Izin hanya untuk berkas itu (bukan foldernya) dan hilang saat Fungu ditutup.
- **Tampilan:** chip path di luar folder kerja jadi putus-putus netral (bukan merah). Setelah diizinkan, gambar tampil seperti gambar biasa dengan ikon Unduh/Explorer (T-086).

<a id="k-41"></a>
## K-41 · Diagram Mermaid di jawaban AI, CSP tidak diubah (T-083)

- **Masalah:** blok ```` ```mermaid ```` tampil sebagai kode. Catatan awal T-083 mengkhawatirkan Mermaid butuh `script-src 'unsafe-eval'`.
- **Hasil uji CSP:** di build produksi (`script-src 'self'`) Mermaid 11 jalan tanpa `unsafe-eval` dan tanpa galat CSP. Hasilnya SVG sebaris, dan `style-src 'unsafe-inline'` sudah ada. **CSP tidak diubah.**
- **Keputusan:** blok berbahasa `mermaid` digambar lewat `DiagramMermaid.tsx`. Pustaka dimuat malas (`import()`), jadi tidak menambah beban saat aplikasi dibuka. `securityLevel: 'strict'` (Mermaid menyaring SVG-nya sendiri). Tema Mermaid mengikuti `<html data-theme>` dan ikut berganti saat tema diganti.
- **Aturan:** selagi balon masih mengalir (`hidup`) yang tampil blok kode biasa, supaya diagram setengah jadi tidak berkedip galat. Kode yang gagal dibaca tampil sebagai blok kode dengan keterangan "Diagram belum bisa digambar", bukan kotak galat merah.


## K-42 · Menu kanvas: satu bar atas, saringan di popover, tema di Pengaturan (T-089)

**Berlaku.** Menu kanvas dikelompokkan menurut jenisnya, bukan ditempel sebagai deretan pil: lokasi (kiri), cari (tengah), lalu status/tindakan (kanan). Hanya "Butuh kamu" yang meminta perhatian (menyala saat ada). Saringan (Fokus hari ini, Yang sudah beres) dan Rapikan posisi masuk popover **Tampilan**; yang aktif ditampilkan sebagai penanda yang bisa dihapus supaya jelas kenapa node pudar. Tema dan Sumber AI masuk popover **Pengaturan**.
**Alasan:** sembilan pil setara di dua baris membuat tidak ada yang menonjol, dan saringan aktif tidak kelihatan. Acuan: `design/acuan/Fungu Menu Kanvas.html`.

## K-43 · Alur bikin node/chat: klik 2× = node atau chat, popup folder wajib, ikon di kartu, multi-select (T-090)

**Berlaku.** Menggantikan sebagian K-29 dan K-21.
- **Klik 2×:** di latar kosong → node (grup) baru di titik klik (tetap, K-29); di kartu **grup** → chat baru di dalamnya; di kartu chat → tidak ada. Masuk ke grup pindah dari klik 2× ke **ikon fokus**.
- **Chat wajib punya induk:** tidak ada lagi "Jadikan chat" (tombol/menu dihapus dari UI; kanal `node:jadikan-chat` dibiarkan). `node:buat` menolak `jenis: chat` tanpa `parent_id`.
- **Node (grup) wajib punya folder kerja:** setelah nama diisi, popup selalu muncul (nama masih bisa diganti, "Folder induk" bila ada, atau "Pilih folder…"). Batal = node dibuang. Chat tidak ditanya: ikut folder induk (`node_folder`), bisa diganti lewat ikon folder.
- **Kartu:** setiap kartu punya baris bawah: chip folder (dipotong **di tengah**, mis. `olsera…rvice`) + ikon aksi yang selalu terlihat tapi redup (opsi B, pilihan user; opsi di dalam kartu yang menghilangkan chip saat hover ditolak karena kartu berubah-ubah). Grup: bikin chat, bikin node, working directory, fokus. Chat: beres (hanya jika sudah punya sesi), hapus. Tooltip hanya muncul saat chip folder di-hover dan hanya berisi path folder (bukan nama node, tidak muncul saat kartu di-hover).
- **Multi-select:** Ctrl/Cmd+klik menambah/melepas; dengan 2+ node muncul kotak putus-putus dengan bilah aksi di pojok kanan atas (beres, bintang, pindah, working directory, lipat, arsip, hapus, lepas pilihan). Node yang induknya ikut terpilih tidak diproses sendiri.
**Alasan:** alur lama butuh banyak klik dan tombol bertuliskan; ikon yang muncul di luar kartu saat hover sering meleset. Acuan: `design/acuan/Fungu Alur Bikin Node.html`, `Fungu Ikon Hover 3 Opsi v2.html`, `Fungu Teks Panjang.html`.

## K-44 · Ukuran kartu node diatur dengan mouse, nama turun ke baris baru (T-092)

**Berlaku.** Menggantikan aturan lama "lebar grup mengikuti panjang nama".
- Semua kartu mulai **300 px**. Tarik tepi atau pojok mana pun (8 pegangan, tidak terlihat, hanya kursor berubah) untuk mengubah **lebar dan tinggi** per node; hasilnya tersimpan di `node.lebar` / `node.tinggi` (skema v8, NULL = bawaan). Klik 2× cepat di pojok kanan bawah mengembalikan ukuran awal.
- **Nama tidak dipotong**: turun ke baris baru saat kartu menyempit. Tinggi tidak bisa lebih kecil dari isi; lebar minimum 190 px (muat empat ikon aksi). Tarik dari kiri/atas menggeser posisi (sisi lawan diam), jadi `geser_x/y` ikut berubah lewat mekanisme penempatan node baru (T-073).
- Tata letak pohon memperkirakan tinggi isi dengan mengukur teks sungguhan (`ukur-teks.ts`, kanvas 2D); di test dipakai perkiraan per huruf. Kartu memakai `min-height`, jadi isi tidak pernah terpotong walau perkiraan meleset.
- Chip folder tetap dipotong di tengah; tooltip hanya di chip folder (K-43).
**Alasan:** nama panjang melebarkan kartu dan merusak keselarasan pohon; user ingin mengaturnya sendiri. Acuan: `design/acuan/Fungu Ukuran Node.html`.

## K-45 · Tema aplikasi dan mockup mengikuti sistem operasi (T-093)

**Berlaku.** Menggantikan pilihan tema manual (T-027, K-42 bagian "tema di Pengaturan").
- Aplikasi memasang `<html data-theme>` dari `prefers-color-scheme` dan mengikuti perubahannya selama terbuka (`tema/pasang-tema.ts` → `ikutiTemaSistem`). Tombol Terang/Gelap di popover Pengaturan dan nilai `fungu-tema` di `localStorage` dihapus/diabaikan. Latar jendela Electron mengikuti `nativeTheme` supaya tidak berkedip putih.
- Mockup baru di `design/acuan/` juga mengikuti sistem (tanpa tombol tema). Mockup lama yang masih punya tombol tema dibiarkan sampai disentuh lagi.
**Alasan:** user memakai mode gelap sistem; satu sumber kebenaran lebih sederhana dan satu kontrol UI berkurang.

## K-46 · Judul chat otomatis dari Claude CLI (T-094)

**Berlaku.**
- `claude -p` tidak membuat judul sesi (hanya mode interaktif yang menulis `ai-title`). Fungu memintanya sendiri lewat binary `claude` milik user: satu panggilan Haiku singkat, tanpa alat dan tanpa menyimpan sesi (K-03: tanpa token/login sendiri).
- Dijalankan sekali setelah giliran pertama selesai, hanya untuk chat provider `cli_claude` yang namanya masih bawaan ("Chat baru"/"Node baru"). Nama yang diketik user tidak pernah ditimpa; gagal = nama tetap dan dicoba lagi di giliran berikutnya.
- Provider lain (opencode, commandcode, custom) belum dapat judul otomatis.
**Alasan:** user ingin judul chat mengikuti judul di Claude CLI, bukan "Chat baru" terus.

## K-47 · Chat baru tidak ditanya nama; judul dari Claude (T-098)

**Berlaku.** Memperbarui K-43 (isian nama untuk chat baru) dan K-46.
- Klik 2× grup (atau ikon/menu "bikin chat") membuat chat bernama bawaan "Chat baru" tanpa isian nama: panel chat terbuka dan kursor langsung di kotak pesan. Grup baru tetap memakai isian nama + popup folder (K-43).
- Selama nama masih bawaan, nama tampil redup dan miring di kartu dan kepala panel (tanda judul menyusul). Begitu judul Claude datang (K-46), nama masuk dengan animasi ±0,6 detik dan muncul kabar "Judul dari Claude: … · Ganti nama".
- Ganti nama kapan saja: klik 2× nama di kartu atau kepala panel, F2, atau menu. Nama yang diketik user tidak pernah ditimpa (K-46).
**Alasan:** dulu user ditanya nama, lalu jawabannya (biasanya "Chat baru" yang tinggal di-Enter) diganti judul Claude, terasa seperti pertanyaan yang diabaikan. User memilih opsi A dari `design/acuan/Fungu Nama Chat Baru 3 Opsi.html`.

## K-48 · Izin alat Claude lewat `--permission-prompt-tool stdio` (T-099)

**Berlaku.** Mengganti rencana lama di ARSITEKTUR.md (tool MCP atau hook `PermissionRequest`).
- Tanpa jembatan, `claude -p` menolak otomatis setiap alat yang butuh izin (Write/Edit/Bash) dengan pesan "requested permissions … but you haven't granted it yet", dan tidak ada yang sampai ke UI. Ini penyebab chat Claude di Fungu praktis hanya bisa membaca.
- `AdapterClaude` memakai `--permission-prompt-tool stdio` (cara Agent SDK). CLI mengirim `control_request` `can_use_tool` ke stdout; Fungu menyimpannya sebagai event `izin` (id = `request_id` dari CLI), status `butuh_kamu`, kartu Boleh / Jangan dulu, lalu menulis `control_response` (`allow` + `updatedInput`, atau `deny` + pesan) ke stdin. Diverifikasi dengan `claude` 2.1.306 asli untuk izinkan dan tolak.
- `control_cancel_request` dari CLI menutup kartu tanpa menulis jawaban. `control_request` selain `can_use_tool` dijawab galat supaya CLI tidak menggantung. Proses keluar atau dihentikan membatalkan semua kartu yang menunggu.
- Bentuk jawaban `allow` per satu permintaan; "jangan tanya lagi" ditambahkan lewat `updatedPermissions` (K-49).
**Alasan:** satu jalur tanpa server MCP atau skrip hook, memakai modul izin yang sama dengan adapter `openai`, dan sudah terbukti lewat uji CLI asli (`tests/agent/claude/izin-asli.test.ts`, jalan dengan `FUNGU_UJI_CLI_ASLI=1`).

## K-49 · Pilihan izin di kartu dan mode izin per chat (T-102)

**Berlaku.** Mockup `design/acuan/Fungu Pilihan Izin 3 Opsi.html`, user memilih opsi A (tombol bertingkat).
- Kartu izin: *Boleh*, satu pilihan "Boleh, dan <saran CLI>" yang HANYA muncul bila CLI mengirim `permission_suggestions` yang kita kenal, dan *Jangan dulu*. Dikenal: `setMode acceptEdits` ("terima semua edit di chat ini") dan `addRules` ("jangan tanya lagi untuk Bash(git status:*)"). Saran dikirim balik apa adanya sebagai `updatedPermissions` di jawaban `allow`; tujuan SELALU dipaksa `session`, jadi Fungu tidak pernah menulis aturan ke berkas pengaturan user. Bentuk jawaban diverifikasi dengan `claude` 2.1.306 asli: setelah satu kartu, Write dan Edit berikutnya tidak bertanya lagi.
- Mode izin per chat di `sesi.mode_izin`: `tanya_dulu` (bawaan, `default`), `terima_edit` (`acceptEdits`), `rencana` (`plan`). Chip di bawah kotak pesan (hanya chat Claude). Proses baru memakai `--permission-mode`; proses yang sedang hidup diganti lewat `control_request` `set_permission_mode` (terbukti dengan CLI asli). Memilih "terima semua edit" di kartu ikut menyetel `terima_edit`, jadi chip dan proses sama.
- **Diperbarui (user minta ikut menu Claude):** daftar jadi Auto (`auto`), Manual (`tanya_dulu`, `default`), Accept edits, Plan, Bypass permissions (`bypass`, `bypassPermissions`), urutan dan nama sama dengan Claude. Keenam nilai CLI dicoba langsung dan diterima saat proses hidup. Argumen `--allow-dangerously-skip-permissions` selalu dipasang agar Bypass bisa dipilih di tengah sesi (hanya menyediakan pilihan, tidak mengaktifkannya). Bawaan chat baru tetap Manual.
- Pilihan hanya berlaku untuk chat itu; chat baru mulai dari "Tanya dulu".
**Alasan:** memakai mekanisme resmi CLI (tanpa aturan buatan Fungu), tidak ada izin yang bocor ke luar chat, dan user tidak ditanya terus untuk edit beruntun.

## K-50 · Chip komposer dan kepala panel tanpa emoji (T-105)

**Berlaku.** Mockup `design/acuan/Fungu Komposer Antrean.html` diperbarui, user memilih "buang semua ikon chip".
- Chip di bawah kotak pesan (folder, sumber AI, model, mode izin, effort) hanya berisi **teks + `▾`**. Tidak ada emoji maupun ikon di depan label. Nama pilihan tetap nama tegas (K-49/T-074), dan tooltip + daftar pilihannya yang menjelaskan arti.
- Emoji dekoratif di kepala panel dibuang: `💬` di depan judul chat dan `📁` di chip folder. `⚠️` di galat kirim juga dibuang; `.chat-galat` sudah memberi warna peringatan.
- Glyph yang **tetap** hanya yang punya tugas: `✕` tutup, `▾` panah daftar, `✓` tanda pilihan aktif, `↑` kirim, `■` hentikan. Ikon SVG asli tetap dipakai di chip `#ID` (salin ID) dan aksi gambar.
- Emoji di **gelembung percakapan** (`📝`, `🔧`, `🙋`, `💭`, `📄`, `🖼` di `Gelembung.tsx`, `TautanBerkas.tsx`, `Markdown.tsx`) tidak disentuh: di percakapan panjang emoji itu penanda jenis baris, bukan dekorasi. Kandidat task lanjutan bila user ingin disamakan.
- Penanda ikon node di breadcrumb (`jalur`) tetap dari `node.ikon` (K-43), bukan bagian komposer.
**Alasan:** di satu kotak 60 px ada tiga bahasa ikon bercampur — emoji berwarna (4 macam warna), glyph teks, dan SVG asli — sehingga baris komposer terbaca ramai tanpa menambah arti. Mengikuti audit `claude-design`: emoji/ikon yang tidak memperbaiki scanning dihapus, hierarki dibawa oleh teks dan jarak. Teks juga lebih ringan: lima chip tanpa emoji lebih sering muat satu baris di panel 440 px.

## K-51 · Lampiran pesan: tempel gambar & unggah berkas (T-103)

**Berlaku.** Mockup `design/acuan/Fungu Lampiran dan Mode Izin.html`, user memilih lampiran disimpan di **folder data Fungu**.
- Panel chat menerima lampiran lewat tiga jalan: tempel gambar (`Ctrl+V`), tombol klip kertas (pilih berkas), dan seret berkas ke kotak tulis. Lampiran tampil sebagai chip di atas kotak tulis (thumbnail 34 px untuk gambar, nama + ukuran untuk berkas), bisa dibuang satu per satu, dan ikut terkirim bersama pesan berikutnya — termasuk saat pesan itu mengantre.
- Batas: 10 lampiran per pesan, 12 MB per berkas. Berkas yang kelewat batas dilaporkan sebagai galat, tidak dibuang diam-diam.
- Berkas disimpan di `%APPDATA%/fungu/lampiran/<node_id>/` dengan nama yang dibersihkan (tanpa folder, tanpa karakter terlarang Windows, maks 80 huruf, selalu berekstensi). Folder kerja user tidak disentuh.
- Isi berkas **teks** sampai 32 KB ditempel ke pesan untuk agent (dengan penanda `--- lampiran: nama ---`); berkas biner/besar cukup disebut path-nya. **Gambar** dikirim sebagai blok `image` (base64) untuk provider Claude (`cli_claude`, `cli_claude_custom`) — terbukti diterima `claude` 2.1.306 asli — dan hanya disebut path-nya untuk provider lain.
- Riwayat hanya menyimpan keterangan lampiran + thumbnail kecil (data URL) di JSON event `pesan_user`, bukan base64 penuh, supaya database tidak membengkak. Balon user menampilkan thumbnail gambar dan chip nama berkas.
- Thumbnail gambar lampiran — di chip komposer maupun di balon user — bisa diklik untuk membuka pratinjau gambar yang sama dengan gambar jawaban agent (T-081: zoom, geser, Esc menutup), bukan jendela baru (T-118). Lampiran yang belum dikirim memakai isi penuh yang masih di memori; lampiran yang sudah terkirim memakai berkas aslinya di folder data Fungu. Tombol **Unduh** hanya ada di pratinjau lampiran yang belum dikirim (sumbernya `data:`); lampiran tersimpan sengaja tanpa Unduh karena berkasnya di luar folder kerja chat dan kanal unduh main menolak path itu.
**Alasan:** nama berkas dari renderer tidak boleh dipercaya, dan folder kerja user sebaiknya tidak kotor oleh unggahan chat. Menyimpan di data Fungu juga membuat lampiran tetap ada saat riwayat dibuka lagi, tanpa menambah tabel atau kolom baru.

## K-52 · Mode izin disimpan di level node (grup), diwariskan ke chat baru (T-104)

**Berlaku.** Melanjutkan K-49.
- `node.mode_izin` (skema v9) menyimpan mode izin terakhir yang dipakai chat di bawah grup itu. Pencarian warisan berjalan dari induk terdekat ke atas, sama seperti `sumber_*` (T-091). Belum ada catatan sama sekali = `tanya_dulu` (Manual).
- Mengubah mode di satu chat tetap menulis `sesi.mode_izin` chat itu **dan** mencatatnya di grup induk. Chat lama tidak ikut berubah; chat baru di bawah grup itu langsung memakai mode tersebut saat sesi pertamanya dibuat.
- Sebelum chat punya sesi, chip mode izin menampilkan warisan grup dengan penanda `· grup`; mengubahnya saat itu menulis langsung ke grup.
**Alasan:** user ingin mode izin ikut node tempat chat dibuat, bukan diatur ulang tiap chat. Memakai pola `sumber_*` yang sudah ada berarti tidak ada dialog baru dan tidak ada tabel baru.

## K-53 · Folder kerja chat dikunci begitu chat berjalan (T-107)

**Berlaku.**
- **Kunci:** chat yang sudah punya sesi **dan** folder kerja tidak bisa pindah folder. Ikon/chip folder di kartu jadi teks biasa, butir menu "Working directory…" nonaktif (catatan "Terkunci"), dan chip folder dihapus dari komposer panel chat (folder hanya terlihat di kartu kanvas). `node:ubah` menolak perubahan `folder_kerja` untuk chat seperti itu (nilai yang sama lolos). Chat yang sudah berjalan tanpa folder sama sekali masih boleh diberi folder pertama kali.
- **Snapshot:** saat pesan dikirim (`sesi:kirim`), folder efektif warisan grup disalin ke `node.folder_kerja` chat bila chat belum punya folder sendiri. Mengganti folder grup sesudahnya tidak memindahkan chat yang sudah berjalan. Chat lama ikut ter-snapshot pada pesan berikutnya. Tanpa migrasi skema.
- **Dihapus:** ganti folder dari panel chat (`pilihFolder`). Folder diatur dari kartu grup di kanvas; chat baru ikut folder grupnya.
- **Belum ada:** "lanjutkan di folder lain" (fork chat ke folder berbeda). Kalau dibutuhkan, jadikan task baru.
**Alasan:** Claude CLI menyimpan riwayat sesi per `cwd`, jadi pindah folder di tengah jalan merusak `--resume`. Chip berkas/gambar (K-36, K-37, K-39) dan izin dihitung terhadap folder kerja, dan folder grup yang diwariskan bisa memindahkan chat yang sedang berjalan tanpa disadari.

## K-54 · Galat login Claude: kartu satu baris + tombol Login lewat CLI resmi (T-108)

**Berlaku.**
- **Deteksi:** event `assistant` sintetis dari CLI yang bertanda `error: "authentication_failed"` (atau `is_api_error_message` + `api_error_status: 401`) ditampilkan sebagai kartu "Perlu login Claude", bukan balon teks. Penanda direkam dari `claude` asli saat token dicabut.
- **Tombol Login** menjalankan `claude auth login` (binary resmi milik user). CLI sendiri yang membuka browser dan menyimpan login. Fungu tidak membaca, menyimpan, atau menempelkan token; satu-satunya yang dibaca dari keluaran CLI adalah tautan sign-in untuk tombol "Salin tautan" (disalin di main, tidak dikirim ke renderer). Sesuai K-03, ini bukan alur login buatan sendiri.
- **Deteksi selesai:** CLI sering tetap menunggu "Paste code here" walau login di browser sudah beres (kode keluar tidak datang), jadi selama menunggu Fungu memeriksa `claude auth status` tiap 2 detik; begitu berubah dari belum login ke sudah login, proses yang menggantung dihentikan dan kartu jadi "Sudah login". Kalau status sudah login sejak awal, hanya kode keluar CLI yang dipakai.
- **Batas:** 5 menit menunggu; sesudahnya kartu "Login belum selesai" dengan Coba lagi. Satu proses login sekaligus.
- **Sesudah berhasil:** proses `claude` chat itu dihentikan supaya tidak memegang token lama; pesan berikutnya memakai `--resume`. Tombol "Kirim ulang" mengirim ulang pesan user terakhir (lampiran tidak ikut).
- **Tampilan:** hanya kartu paling akhir yang bertombol; kartu lama jadi teks redup. Teks sengaja minimal (judul pendek + satu tombol utama, pesan asli CLI di "Detail"), atas permintaan user setelah versi berparagraf dinilai jelek.
**Alasan:** galat mentah "OAuth token revoked" tidak memberi jalan keluar, dan user harus tahu harus membuka terminal dan mengetik `claude auth login`.

## K-55 · Config provider & model juga tersedia sebagai `providers.json` untuk agent luar (T-109)

**Berlaku.**
- **Berkas:** `<userData>/providers.json` (di Windows `%APPDATA%\fungu\`). Isinya provider (`nama`, `jenis`, `base_url`, `model_default`, `aktif`) beserta modelnya (`nama`, `konteks`, `keluaran`, `effort`). Agent mana pun (opencode, Cursor, Claude Code, dll.) boleh membaca dan mengeditnya.
- **Sumber kebenaran tetap DB** (`provider`, `provider_model`); berkas adalah jendela dua arah. Saat mulai dan tiap kali berkas berubah (tunggu 300 ms), isinya divalidasi lalu diterapkan ke DB; setelah itu, dan tiap kali UI mengubah provider, berkas ditulis ulang dari DB.
- **Aturan sinkron:** provider dikenali dari `nama`. Yang tidak disebut di berkas **tidak disentuh**; menghapus harus eksplisit (`"hapus": true`, ditolak kalau masih dipakai chat). `jenis` tidak bisa diubah. Pemeriksa masukannya sama dengan IPC UI (`ipc/provider-masukan.ts`).
- **Kunci API tidak pernah masuk berkas** (menegaskan K-24). Berkas hanya memuat `ada_kunci` (tanda, diabaikan saat dibaca). Kalau agent menulis `kunci`/`api_key`/`token`/`ref_kunci`/`password`, entri itu ditolak dan nilainya tidak disimpan; penulisan ulang berkas membuangnya dari teks. Kunci tetap hanya bisa diisi lewat UI Fungu (`rahasia.bin`, DPAPI).
- **Galat** dicatat di log dan di `providers.galat.txt` di sebelah berkas (dihapus saat semua beres). Berkas yang bukan JSON valid dibiarkan apa adanya (bisa jadi agent sedang menulis), entri lain yang valid tetap diterapkan.
**Alasan:** di era agent, user ingin agent bisa mengatur provider/model atas permintaan, sementara menulis langsung ke `fungu.db` berisiko merusak data dan melewati validasi. Rahasia tetap terlindungi karena tidak pernah lewat berkas ini.

## K-56 · Mode izin per chat berlaku juga untuk loop Fungu (`openai_compat`), T-115

**Berlaku.**
- **Satu daftar mode untuk semua provider:** `auto`, `tanya_dulu`, `terima_edit`, `rencana`, `bypass` (definisi di `agent/mode-izin.ts`, `sesi.mode_izin`). CLI Claude/commandcode menerjemahkannya ke `--permission-mode`; loop Fungu (`openai_compat`, mis. DataByte) menegakkannya sendiri per panggilan alat lewat `keputusanIzin(mode, alat)`.
- **Arti di loop Fungu:**
  - `tanya_dulu` (Manual): tulis berkas & jalankan perintah ditanya lewat kartu izin (perilaku lama);
  - `terima_edit` (Accept edits): tulis berkas langsung jalan, perintah shell tetap ditanya;
  - `rencana` (Plan): baca/daftar tetap boleh, tulis & perintah **ditolak**; model diberi tahu lewat hasil alat (`PESAN_TOLAK_RENCANA`) supaya menulis rencana, bukan mengulang;
  - `auto` / `bypass`: tanpa tanya. Keduanya sama karena loop Fungu tidak punya peninjau otomatis seperti mode Auto Claude.
- **Chip komposer** tampil untuk `openai_compat` dengan empat pilihan (Auto, Manual, Accept edits, Plan). **Bypass tidak ditawarkan** karena artinya sama dengan Auto; kalau warisan grup memakai `bypass`, nilai itu tetap ditampilkan supaya chip tidak menunjuk pilihan yang hilang.
- **Berlaku langsung:** chip bisa diganti saat agent bekerja; adapter memakai mode terbaru untuk alat berikutnya (`aturModeIzin`). Mode tetap disimpan di `sesi.mode_izin` dan diwariskan ke chat baru lewat grup (K-52).
**Alasan:** tanpa ini, chat provider gateway selalu ditanya untuk setiap tulis/jalankan — melelahkan untuk pekerjaan yang dipercaya — padahal provider CLI sudah punya pilihan yang sama. Memakai istilah yang sama dengan Claude membuat arti tiap mode seragam di semua sumber AI.


## K-57 · Menu `/` dan `@` di komposer: daftar dari Claude CLI, berkas dari folder kerja (T-106)

**Berlaku.**
- **`/` hanya di awal pesan**, `@` di awal atau setelah spasi (jalur seperti `src/a` dan `1/2` tidak memicu). Tidak ada tombol `/` `@` di kotak (pilihan user): menunya ditemukan lewat mengetik.
- **Daftar `/` tidak dipindai sendiri.** Fungu meminta `initialize` ke `claude` (mode stream-json) di folder kerja chat dan memakai `commands`: perintah bawaan, skill pengguna/proyek, dan perintah plugin (`plugin:nama`) sudah tergabung. Hasilnya di-cache per folder selama aplikasi hidup.
- **Perintah bawaan dibatasi** ke `compact`, `context`, `cost`, `init`, `review`, `security-review`: sisanya (`/clear`, `/model`, `/login`, ...) butuh layar interaktif atau bentrok dengan kendali Fungu (model, sesi, login punya UI sendiri).
- **Provider non-Claude:** `/` tidak membuka menu (skill dan plugin hanya dikenal Claude CLI; `cli_claude_custom` ikut karena tetap Claude CLI). `@` jalan di semua provider karena hanya menyisipkan jalur ke teks.
- **`@` memindai di main**, hanya membaca nama: lewati `.git`, `node_modules`, `dist`, `build`, `out`, `release`, dan symlink; maks 8000 berkas, kedalaman 8, hasil 30, cache 10 detik. Berkas bernama spasi disisipkan berkutip.
**Alasan:** bentuk menu mengikuti Claude Code supaya tidak perlu belajar ulang; memakai `initialize` menjaga Fungu tetap di jalur binary resmi (K-03) dan tidak menebak lokasi plugin.

## K-58 · Keadaan jendela utama diingat di `jendela.json` (T-116)

**Berlaku.**
- **Berkas:** `<userData>/jendela.json` (di Windows `%APPDATA%\fungu\`), isinya `{ x, y, lebar, tinggi, maksimal }`. Bukan tabel DB: ini preferensi tampilan per mesin dan tidak perlu migrasi, sama seperti `folder-terakhir.json`.
- **Kapan ditulis:** saat jendela dipindah, diubah ukurannya, di-maximize / di-unmaximize (ditunda 500 ms supaya tidak menulis berkas terus saat mouse menyeret) dan sekali lagi saat jendela ditutup. Selalu dari `getNormalBounds()`, jadi ukuran sebelum maximize tidak tertimpa ukuran layar penuh.
- **Kapan dipulihkan:** saat aplikasi dijalankan, sebelum `new BrowserWindow`. `maksimal` dipulihkan lewat `maximize()` sebelum jendela ditampilkan, supaya jendela normal tidak sempat berkedip.
- **Dirapikan dulu terhadap `screen.getAllDisplays()`** (`rapikanKeadaan`, murni, diuji): keadaan rusak atau tidak lengkap diabaikan; posisi minimize Windows (`-32000`) dibuang; kalau tidak ada satu pun bagian jendela yang masih menempel di layar (monitor dicabut), kembali ke ukuran bawaan di tengah layar; ukuran dipotong ke area kerja bila resolusi mengecil dan jendela ditarik kembali supaya seluruhnya terlihat; posisi negatif di monitor kiri/atas tetap sah.
- **Minimize tidak dipulihkan.** Aplikasi yang terbuka langsung dalam keadaan tersembunyi terlihat seperti gagal jalan.
**Alasan:** user memakai Fungu sebagai jendela kerja harian; membukanya selalu di ukuran bawaan di tengah layar memaksa menata ulang posisi setiap kali. Menyimpannya di berkas kecil di `userData` cukup, tanpa menambah tabel atau migrasi untuk satu preferensi tampilan.

## K-59 · Fungu dipublikasikan; Claude tetap lewat CLI resmi, Agent SDK hanya jadi acuan tipe (T-119, T-120)

**Berlaku.** · 2026-11-09
- **Fungu akan dipublikasikan.** Tiap pemasangan tetap satu pengguna, lokal, tanpa akun atau server (memperjelas K-01).
- **Claude tetap dijalankan lewat binary `claude` resmi milik user** (K-03, K-04). User memasang dan login sendiri. Fungu tidak membundel binary `claude`.
- **Agent SDK (`@anthropic-ai/claude-agent-sdk`) tidak dipakai saat aplikasi berjalan.** Spike T-119 membuktikan SDK jalan dengan binary dan langganan user. Tapi aturan Anthropic ([legal-and-compliance](https://code.claude.com/docs/en/legal-and-compliance)) mengarahkan produk berbasis Agent SDK ke API key dan melarang menyalurkan langganan Pro/Max penggunanya. Pengecualiannya: user login dengan langganannya sendiri ke binary Claude Code yang tidak dimodifikasi, dan itulah cara Fungu.
- **Tipe SDK (`sdk.d.ts`) dipakai sebagai acuan resmi** jenis pesan dan permintaan kontrol CLI, hanya waktu pengembangan. Pasang tanpa binary bawaan (`--omit=optional`).
- **Gap Fungu ↔ CLI ditutup bertahap, bukan sekaligus:**
  - pesan yang belum dikenali tampil sebagai kartu cadangan yang rapi, bukan salah tampil;
  - fitur CLI didaftar dengan label tampil penuh / cadangan / tidak didukung, lalu dikerjakan mulai dari yang paling sering dipakai.
- **Ditolak:** fork ZCode (runtime agent sendiri, jadi gapnya pindah tempat saja) dan fork Hermes Agent (meminjam token langganan Claude Code, melanggar K-03). Terminal `claude` di node chat juga ditolak user, karena UI sendiri tetap jadi ciri Fungu.
**Alasan:** user kewalahan mengejar perilaku CLI. Mengambil daftar pesan resmi dan memberi tampilan cadangan menghentikan perilaku "aneh" tanpa melanggar aturan langganan saat Fungu dibagikan ke orang lain.

## K-60 · Tray = jalan pintas; tombol X tetap menutup Fungu, dengan pertanyaan sekali (T-126)

**Berlaku.** · 2026-11-09
- **Ikon tray selalu ada selama Fungu jalan** (menu Windows bawaan Electron): klik kiri membuka/memfokuskan jendela, klik kanan membuka menu **Buka Fungu · status ringkas · Keluar Fungu**.
- **Tombol X tetap menutup Fungu** dan menghentikan agent seperti sebelumnya. User menolak opsi "X menyembunyikan ke tray", jadi tray bukan tempat pekerjaan berlanjut tanpa jendela.
- **Sebelum keluar, Fungu bertanya sekali** kalau masih ada chat berstatus `jalan`: "N chat masih bekerja. Kalau keluar sekarang, pekerjaannya terhenti." dengan tombol **Keluar / Batal** (Batal jadi bawaan). Berlaku untuk X maupun menu tray, lewat `main/keluar.ts`.
- **Tooltip tray mendahulukan yang mendesak:** `butuh kamu` → `ada kendala` → `chat jalan`; angkanya dari `sesi-repo.hitungStatusChat()` (chat yang diarsip tidak dihitung).
**Alasan:** permintaan user adalah "tray kalau Fungu bisa jalan di background", tapi ia memilih X tetap menutup aplikasi. Yang tetap dibutuhkan: jalan pintas membuka jendela, status sekilas, dan perlindungan agar kerja agent tidak terhenti karena kebiasaan menutup jendela.

## K-61 · Draf & riwayat prompt di `localStorage`; Esc berlapis (T-127)

**Berlaku.** · 2026-11-09
- **Draf per chat tidak masuk DB**, tapi `localStorage`: kunci `fungu:draf:<id chat>`, isi JSON `{ teks, waktu }`. Alasannya sama dengan lebar panel (T-074): sifatnya sementara, tidak perlu ikut backup atau pencarian. Ditulis ber-debounce 400 ms saat mengetik, dibuang saat pesan terkirim atau kotak dikosongkan, dan **kedaluwarsa 30 hari** (dibuang saat dibaca). Kalau kuota penuh, draf milik chat lain dibuang dari yang paling lama satu per satu lalu penyimpanan dicoba lagi; tetap gagal = draf hanya hidup di kotak tulis (tidak ada galat ke user).
- **Riwayat prompt juga per chat**: `fungu:riwayat:<id chat>`, **30 terakhir**, teks yang sama dipindah ke depan bukan digandakan. Hanya dicatat setelah main menerima pesan (`sesi:kirim` sukses), jadi kiriman yang gagal tidak mengotori riwayat. Bertahan setelah restart karena di `localStorage`.
- **Aturan panah ↑:** hanya mengambil alih bila caret di awal baris pertama (tanpa pilihan teks) **dan** menu `/` atau `@` sedang tertutup. ↓ kembali ke draf (pilihan dilepas) dan ↓ sekali lagi menutup daftar; Esc menutup; Enter memasukkan prompt dengan caret di ujung. Mengetik apa pun menutup daftar.
- **Urutan Esc di panel chat** (A04): menu pemicu → daftar riwayat → dialog/pratinjau/menu lain → **hentikan agent** (jalur yang sama dengan tombol ■) → tidak ada apa-apa. Yang dihitung "lapisan terbuka" hanya elemen yang benar-benar terlihat; popover kanvas yang tertutup tetap ada di DOM (`inert` + `aria-hidden`), jadi dilewati. Isian lain (ganti nama, ubah antrean) mengurus Esc sendiri.
- **Fokus otomatis saat chat dibuka:** kotak tulis langsung fokus dengan caret di akhir draf. Tidak mencuri fokus bila jendela tidak aktif, ada lapisan terbuka, user sedang memilih teks, atau fokus ada di isian lain. IME aman karena tidak ada tombol yang disuntikkan.
- **Penanda draf:** baris kecil di bawah kotak `Draf tersimpan · <waktu relatif> · Buang draf`, hanya muncul kalau ada draf tersimpan. Penanda `Draf` di kartu kanvas (bagian dari mockup) belum dibuat: area kanvas di luar task ini.
**Alasan:** permintaan user sendiri (GAP-FITUR A01–A04): draf yang hilang saat pindah chat, riwayat prompt yang tidak ada, kursor yang harus diklik dulu, dan Esc yang belum menghentikan agent.

## K-62 · Antrean: urut seret, konfirmasi hapus, mode Enter per chat, banner gagal (T-128)

**Berlaku.** · 2026-11-09
- **Urut antrean (A14)** dengan **pegangan 6 titik** di kiri tiap item. Selagi diseret, item tidak ikut berpindah: yang bergerak hanya **garis penanda jatuh** (posisi absolut, jadi item lain tidak bergeser dan tidak ada jeda animasi, K-09); urutan baru dipakai saat pointer dilepas. Jalur papan ketik: **Alt+↑/↓** pada pegangan (fokus ikut pindah bersama item). Urutan hanya di memori, sama dengan antrean itu sendiri (K-40).
- **Konfirmasi hapus antrean (A15)** berupa dialog ringkas "Hapus N pesan antrean?" (Batal bawaan + Esc / Hapus antrean) di dalam panel, mengikuti bentuk `DialogHapus` kanvas. Muncul saat (a) tombol **Kosongkan** ditekan, dan (b) user **mengirim pesan biasa padahal masih ada antrean yang belum terkirim** — supaya antrean tidak terbuang tanpa sadar; pada (b) "Hapus antrean" mengosongkan antrean lalu mengirim isi kotak tulis, sedangkan Batal membatalkan kiriman dan menyisakan semuanya.
- **Mode Enter per chat (A16)**: `localStorage` `fungu:tindaklanjut:<id chat>` berisi `antre` (bawaan) atau `sisip`, pola sama dengan draf/riwayat (K-61). Enter memakai mode itu dan **Ctrl+Enter melakukan kebalikannya**; Shift+Enter tetap baris baru. Sisip hanya untuk `cli_claude` dan `cli_claude_custom` (K-40): untuk provider lain tombol **Sisip dimatikan** dengan alasan di tooltip, dan mode tersimpan `sisip` otomatis jatuh ke antre (UI tidak menipu).
- **Banner "Pesan gagal terkirim" (A18)** menggantikan galat satu baris untuk kiriman yang **ditolak main** (`sesi:kirim` menolak, mis. isian kelewat batas): judul + alasan + cuplikan satu baris + **Kirim ulang** (isi yang sama, lampirannya ikut selama masih di memori) + **Salin** + **✕**. Isi pesan yang gagal tinggal di banner, **tidak dikembalikan ke kotak tulis**, jadi draf user (K-61) tidak pernah tertimpa; banner hidup di memori seperti antrean, jadi hilang bila panel ditutup (pakai Salin kalau mau menyimpannya). Pesan antre yang gagal terkirim **pindah ke banner** (bukan dikembalikan ke antrean) dan antrean tetap ditahan sesuai K-40.
- **Kartu saran chat kosong (A08)**: 4 kartu titik mulai. Dengan folder kerja, saran menyebut proyek (jelaskan isi, tinjau diff, tulis tes, lacak galat); tanpa folder, saran umum yang tidak butuh berkas (susun rencana, bandingkan pilihan, rapikan tulisan, cari kemungkinan masalah). Klik kartu **mengisi kotak tulis dan memfokuskan**, tidak mengirim; kartu disembunyikan begitu kotak tulis berisi supaya draf tidak tertimpa.
**Alasan:** permintaan user lewat GAP-FITUR A08/A14–A16/A18 dan mockup `design/acuan/Fungu Komposer Gap.html` yang sudah disetujui. Catatan: galat yang datang dari agent sendiri (event `error`, mis. kunci API kosong) bukan urusan banner ini — itu tetap tampil sebagai kartu galat di percakapan dan ditangani T-136.

## K-63 · Lampiran: pratinjau PDF/video/teks, teks tempelan, kutipan percakapan (T-129)

**Berlaku.** · 2026-11-09
- **Pratinjau lampiran non-gambar (A23) hanya untuk lampiran yang belum dikirim**, karena isinya masih di memori renderer. Dialognya di dalam panel (pola `PratinjauGambar`, T-081), Esc dan klik latar menutup, dan Esc tidak diteruskan ke panel/agent.
- **PDF memakai penampil PDF bawaan Chromium lewat `<iframe>` ke URL `blob:`.** Ini butuh `webPreferences.plugins: true` — tanpa itu iframe PDF tampil kosong di Electron 45 (diuji nyata). Plugin yang tersisa di Chromium hanya penampil PDF, jadi tidak ada permukaan lain yang terbuka; `object-src 'none'` tetap berlaku. Karena penampil bawaan bekerja, **`pdfjs-dist` tidak ditambahkan** (tidak ada dependensi baru).
- **Video `<video controls>` dari `blob:`**, teks `<pre>` monospace bergulir. Teks dibaca dari base64 → UTF-8; **batas 1 MB**, lebih dari itu hanya diberi pesan. Berkas biner dikenali dari byte nol atau UTF-8 tidak sah lalu diberi pesan "bukan teks", bukan halaman huruf acak. Jenis lain (zip, exe, …) hanya diberi pesan bahwa agent bisa membukanya sendiri.
- **CSP dilonggarkan seminimal mungkin**: `media-src 'self' blob:; frame-src 'self' blob:` di dev dan produksi. Tidak ada `data:`, tidak ada `object-src` selain `none`, tidak ada perubahan `script-src`.
- **Teks tempelan (A24):** tempelan **lebih dari 1.200 karakter atau lebih dari 30 baris** (yang kena lebih dulu) tidak mengisi kotak tulis, tapi jadi lampiran `Teks tempelan.txt` (`text/plain`) lewat jalur lampiran yang sudah ada (K-51/T-103) — tidak ada sistem penyimpanan kedua. Chip-nya bisa diganti namanya (klik nama → isian sebaris, Enter simpan, Esc batal, nama dibersihkan `namaLampiranAman`), dan isinya bisa dipratinjau lewat A23. Teks pendek tetap masuk kotak tulis seperti biasa.
- **Kutipan percakapan (A29):** memilih teks di balon memunculkan popover **Tambah ke komposer · Salin**. Batas **8 kutipan** per pesan; kutipan kembar dan kutipan ke-9 ditolak dengan pesan di popover, bukan diam-diam. Tiap potongan **dipotong pada 2.000 karakter** supaya pesan tidak membengkak. Chip menyebut sumber `Kamu`/`Agent · HH.MM` (jam lokal dari waktu event tersimpan; balon yang masih bertumbuh memakai waktu sekarang) dan bisa dibuang satu per satu.
- **Kutipan dikirim sebagai blok kutipan Markdown** (`> **Kamu · 14.02**` diikuti isinya) **di atas** teks pesan, lalu chip dibersihkan; pesan boleh berisi kutipan saja. Kutipan **tidak disimpan di `localStorage`**: draf tetap utuh (K-61) dan kutipan yang belum terkirim hilang bersama drafnya saat draf dibuang atau chat diganti.
- **Balon percakapan membuka `user-select: text`.** `body` aplikasi sengaja `user-select: none` supaya kanvas tidak ikut terpilih; tanpa pengecualian ini pilihan teks tidak pernah terbentuk dan A29 mustahil dipakai.
- **Esc berlapis dipasang di fase capture** dan menghentikan propagasi saat menutup lapisan (menu pemicu, riwayat, popover kutipan). Sebelumnya pendengar Esc kanvas ikut melepas pilihan node sehingga panel chat tertutup ketika Esc dipakai untuk menutup lapisan.
**Alasan:** permintaan user lewat GAP-FITUR A23/A24/A29 dan mockup `design/acuan/Fungu Komposer Gap.html` yang sudah disetujui. Dua temuan uji nyata menentukan keputusan ini: Electron 45 tidak punya penampil PDF aktif tanpa `plugins: true`, dan seluruh aplikasi mematikan pilihan teks sehingga kutipan tidak mungkin dibuat tanpa pengecualian CSS di balon.

## K-64 · Menu `#` chat lain, `$` skill, `@` bergrup berkas/subagent/plugin (T-130)

**Berlaku.** · 2026-11-09 · mengikuti mockup `design/acuan/Fungu Komposer Gap.html` A27/A28 yang sudah disetujui user.

- **Aturan pemicu (menegaskan K-57):** `#` dan `$` memicu di awal kata persis seperti `@` (awal teks atau setelah spasi/baris baru), jadi `kata#tagar` tidak memicu; `#`/`$` yang **langsung diikuti angka** juga tidak memicu supaya `#1` dan `$5` bisa diketik. `/` tetap hanya di awal pesan. Tidak ada tombol `#`/`$` di kotak tulis — menu ditemukan lewat mengetik (K-57); chip `#`/`$` di mockup A27/A28 dihapus.
- **Provider:** `#` jalan untuk **semua provider** (yang disisipkan cuma teks). `$` hanya untuk `cli_claude` dan `cli_claude_custom`, karena skill dan plugin hanya dikenal Claude CLI. `@` tetap semua provider, tapi grup **Subagent** dan **Plugin** hanya muncul untuk Claude; grup **Berkas** selalu ada.
- **`#` = rujukan, bukan isi percakapan.** Daftarnya dari kanal baca baru `pemicu:chat` → `node-repo.daftarChatRujukan(kecualiId)`: chat yang belum diarsip, tanpa chat yang sedang dibuka, maks 300 baris, isinya nama + jalur grup (`Kerjaan › Olsera`) + status; isi percakapan chat itu **tidak pernah dibaca**. Penyaringan dan batas 20 baris di renderer. Yang disisipkan `rujukan chat “Nama” (#12)` — judul + id saja, sesuai keputusan user di A27, jadi agent tidak diam-diam membaca isi chat lain.
- **`$` = skill saja.** Data dari balasan `initialize` CLI yang sama dengan menu `/` (`commands`); **tidak ada penanda "skill" tersendiri di CLI**, jadi penyaringan memakai aturan K-57: tanpa `builtin` dan tanpa titik dua = skill (yang bertitik dua = perintah plugin). Diuji dengan `claude` 2.1.318 asli: 92 entri → 30 skill, 58 plugin, 4 perintah bawaan. Kalau CLI kelak membedakan, aturannya tinggal diperbaiki di `daftar-perintah.ts`; menu tidak pernah diisi daftar karangan.
- **Bentuk yang disisipkan** (semua bentuk yang benar-benar dipakai CLI, bukan sintaks buatan):
  - `$` skill dan `@` plugin → `/nama` / `/plugin:nama`. **Batas yang diuji dengan CLI asli:** perintah garis miring hanya dijalankan kalau ia **seluruh isi pesan** (`claude -p "/context"` menjalankan, `tolong /context` hanya jadi teks). Kalau disisipkan di tengah kalimat, teksnya tetap menyebut nama yang sama seperti CLI, dan model bisa memuat skill itu sendiri.
  - `@` subagent → `@nama`. CLI **tidak punya sintaks mention subagent**; ini teks biasa yang menyebut nama subagent (model memakainya lewat Agent tool), mengikuti bentuk di mockup.
  - `@` berkas → `@jalur` (berkutip bila ada spasi), sama seperti sebelumnya.
- **Data subagent dari CLI, bukan pindai folder:** balasan `initialize` memuat `agents` (terbukti dengan `claude` 2.1.318: `claude`, `Explore`, `general-purpose`, `Plan`, `statusline-setup`, `web-fetch`, plus subagent pengguna/proyek/plugin). Satu panggilan `initialize` per folder kerja sekarang melayani perintah **dan** subagent (cache bersama di `daftar-perintah.ts`), jadi membuka `@` tidak menambah proses CLI.
- **Batas tampilan:** berkas 4 baris saat kotak masih kosong (supaya grup Subagent dan Plugin tetap terlihat seperti mockup) dan 12 saat user mengetik; subagent dan plugin masing-masing 8; chat lain 20. Deskripsi subagent dipotong 120 karakter karena deskripsi CLI bisa satu paragraf.
- **Menu yang sama aturannya dengan `/` dan `@`:** ↑ ↓ pilih, Enter/Tab masukkan, Esc menutup tanpa menghentikan agent (urutan Esc K-61/K-63 tetap), mengetik menyaring, dan grup tanpa data tidak ditampilkan (tidak ada kepala grup kosong).
**Alasan:** permintaan user lewat GAP-FITUR A27/A28. Dua hal menentukan bentuknya: Claude CLI tidak punya sintaks `#chat` maupun `@subagent`, jadi yang disisipkan harus teks yang jelas maksudnya (rujukan judul+id, nama subagent) dan hanya skill/plugin yang benar-benar punya bentuk perintah garis miring; dan isi percakapan chat lain sengaja tidak ikut supaya merujuk chat tidak berarti membocorkan seluruh riwayatnya ke agent.

## K-65 · Angka jendela konteks dari CLI, ambang 80/95, catatan ganti model sebagai event `sistem` (T-131)

**Berlaku.** · 2026-11-09 · mengikuti mockup `design/acuan/Fungu Komposer Gap.html` A42–A45 yang sudah disetujui user.

- **Sumber angka konteks (A45) nyata, bukan tebakan.** Dibaca dari riwayat percakapan tanpa kanal baru:
  - **Terpakai** = `usage.input_tokens + cache_creation_input_tokens + cache_read_input_tokens` pada event `hasil` (baris `result` CLI) terakhir. Itu prompt yang benar-benar dikirim ke model pada giliran itu, jadi sama dengan isi jendela konteks.
  - **Total jendela** = `modelUsage[<model>].contextWindow` dari baris `result` yang sama (dilaporkan CLI; diuji: Haiku 5.5 melaporkan 1.000.000). Bila ada beberapa entri (subagent), dipakai entri dengan token prompt terbanyak = model utama.
  - **Sesudah `/compact`** baris `result` selesai tanpa `usage`, jadi isi jendela diambil dari `compact_boundary.compact_metadata.post_tokens` (angka yang sama dengan yang dipakai CLI), sedangkan ukuran jendela tetap dari `result` terakhir yang membawa `contextWindow`. Logikanya murni di `chat/konteks.ts` (`konteksDariRiwayat`).
  - Hasil dari subagent (`parent_tool_id` terisi) tidak dipakai. Provider yang tidak melaporkan angka (mis. `openai_compat`) tidak menampilkan chip sama sekali dan **pengaman tidak dipaksa** — tidak ada angka karangan.
- **Ambang A44:** dialog pengaman muncul mulai **80%**, dan **"Tetap ganti" diblokir di atas 95%** (user hanya diberi Batal atau Jalankan `/compact`). Persen dijepit 0–100.
- **"Jalankan /compact" mengirim `/compact` sebagai pesan tersendiri** (CLI hanya menjalankan perintah kalau ia seluruh isi pesan, K-64). Saat agent masih bekerja, perintahnya ditaruh di kotak tulis dulu, bukan disisipkan ke giliran berjalan. Setelah ringkas, user memilih modelnya lagi.
- **Catatan ganti model (A43) memakai jalur penyimpanan yang sudah ada:** satu baris `event` berjenis `sistem`, `isi = {subtype:'ganti_model', dari, ke, nilai_dari, nilai_ke}` lewat kanal baru `sesi:catat`. Tidak ada tabel baru. Catatan hanya ditulis kalau chat sudah punya sesi (sudah ada percakapan), **tidak pernah ikut ke pesan yang dikirim ke agent** (adapter hanya mengirim pesan user; riwayat `openai_compat` hanya memutar ulang `pesan_user`), dan ikut terbaca lagi saat chat dibuka.
- **Satu indikator saja:** chip token kumulatif di kepala panel chat (T-051) dihapus. Angka kumulatif itu pindah ke rincian chip konteks ("Total token chat"), dan jumlah token per chat tetap terlihat di kartu kanvas. Dengan begitu tidak ada dua indikator token yang mirip.
- **Kolom cari (A42) selalu ada di dropdown model dan effort**, juga saat daftarnya pendek, dan dikosongkan tiap dropdown ditutup. Dropdown mode izin (4 pilihan tetap) sengaja tanpa kolom cari. Pencarian mencocokkan nama, keterangan (deskripsi model dari CLI / batas konteks model provider custom), dan nilai model.
- **Suntikan CLI sesudah `/compact` tidak lagi jadi balon user** (lanjutan T-117): pesan `user` berawalan `This session is being continued`, `<local-command-stdout>`, `<local-command-caveat>`, atau `<local-command-stderr>` dilewati.
**Alasan:** permintaan user lewat GAP-FITUR A42–A45. Dua hal ditemukan saat uji nyata dan menentukan bentuk di atas: (1) `result` sesudah `/compact` tidak membawa `usage` sehingga indikator sempat hilang — angkanya justru ada di `compact_boundary`; (2) `/compact` menyuntik ringkasan percakapan sebagai pesan `user` biasa sehingga tampil sebagai balon ketikan user yang panjang.

## K-66 · Server MCP dikelola Fungu lalu disuntik lewat `--mcp-config` (T-140)

**Berlaku.** · 2026-11-10 · mengikuti mockup `design/acuan/Fungu Server MCP.html`.

- **Bukan "cuma UI", bukan juga server MCP baru.** Server MCP tetap dijalankan `claude`, tapi Fungu punya daftarnya sendiri di database dan menyuntikkannya ke tiap proses lewat `--mcp-config` (JSON sebaris, bukan berkas). Tanpa itu user harus mengedit `~/.claude.json` atau `.mcp.json` proyek, dan tidak ada cara mematikan server per chat.
- **Tanpa `--strict-mcp-config`:** server yang sudah dipasang user lewat CLI tetap jalan. Fungu hanya menambah. Nama yang sudah dipakai server CLI ditolak saat menyimpan supaya tidak ada dua definisi untuk nama yang sama.
- **Cakupan:** satu server bisa global (`folder_kerja` NULL) atau khusus satu folder kerja; server khusus folder hanya disuntik ke chat yang folder kerjanya sama persis (perbandingan tanpa peduli slash/huruf besar-kecil di Windows). Tidak ada cakupan per chat: chat mewarisi folder dari grupnya (K-53).
- **Rahasia tetap di Credential Manager (K-24):** nilai env/header yang ditandai 🔒 disimpan lewat modul `rahasia` dengan ref `fungu/mcp/<id>/<KUNCI>`; database hanya menyimpan `ref`. UI tidak pernah menerima nilainya kembali — hanya tanda "sudah tersimpan".
- **Status server tidak ditebak.** "Tes koneksi" melakukan `initialize` + `tools/list` sungguhan (stdio: spawn; http: POST, jawaban JSON atau SSE) dan menyimpan hasilnya di `mcp_server.uji`, jadi daftar punya titik status siap/gagal dan jumlah tool.
- **Perubahan berlaku saat proses agent dimulai.** Config disusun sebelum spawn, jadi chat yang sedang berjalan tetap memakai config lamanya sampai prosesnya dimulai ulang.
- **Server dari CLI hanya ditampilkan** (grup "Dari CLI", read-only) dari `~/.claude.json` (global + bagian proyek) dan `<folder>/.mcp.json`; tidak disalin ke database.
- **OAuth server MCP HTTP belum dikerjakan** (T-167). Untuk sekarang autentikasi lewat header manual (mis. `Authorization`).
**Alasan:** permintaan user ("supaya Fungu bisa install MCP sebagaimana Claude/ZCode"), GAP-FITUR D02–D03. Dua temuan uji nyata menentukan bentuk di atas: (1) tool MCP tidak muncul di baris `init` — CLI baru memuatnya saat model mencari tool, jadi "tersambung" harus dibuktikan dengan tes sendiri; (2) server `--mcp-config` disambungkan asinkron, sehingga di mode sekali-jalan giliran bisa selesai sebelum server siap — di Fungu hal ini tidak terjadi karena satu proses hidup per chat.

## K-67 · Jalur cepat pasang server MCP: tempel JSON/perintah, impor dari CLI (T-168)

**Berlaku.** · 2026-11-10 · mengikuti mockup `design/acuan/Fungu Server MCP.html` (sudah ditunjukkan; user tidak memilih opsi lain, jadi rekomendasi yang dipakai).

- **Satu dialog untuk dua bentuk tempelan.** Tombol `⤓ Tempel JSON` dan `⤓ Tempel perintah` membuka dialog yang sama; isinya dideteksi otomatis (`tebakJenisTempel`), jadi menempel JSON di jalur "perintah" tetap terbaca benar. Yang diterima: `{ "mcpServers": { … } }`, objek server tunggal `{ "nama": { … } }`, potongan README `"nama": { … }` tanpa kurung kurawal terluar, dan blok JSON yang dikelilingi kalimat dokumentasi.
- **`type: "sse"` dianggap HTTP** dengan catatan kecil di baris hasil, karena `mcp_server` (K-66) hanya punya dua jenis sambungan. Tidak ada jenis ketiga yang ditambahkan.
- **Heuristik rahasia di kunci, bukan di nilai.** Kunci env/header yang namanya mengandung `TOKEN`, `KEY`, `SECRET`, `PASS`, `CREDENTIAL`, atau `AUTH` (dibandingkan tanpa `-`, `_`, spasi) langsung jadi 🔒 dan nilainya masuk Credential Manager; database hanya menyimpan `ref` (K-24). Aturannya tinggal di `shared/mcp.ts` (`kunciRahasiaMcp`) supaya main dan renderer memakai yang sama. Nilai yang salah tandai tetap bisa diubah manual lewat tombol 🔒 di isian.
- **Nama dari perintah:** diambil dari nama paket/berkas (`@scope/server-github` → `github`, `mcp-server-git` → `git`, `D:/tools/figma-mcp.js` → `figma`), lalu disanitasi ke `POLA_NAMA_MCP` dan diberi akhiran `-2`, `-3`, … kalau bentrok dengan server Fungu, server CLI, atau sesama hasil tempelan. Baris `claude mcp add <nama> …` memakai nama yang ditulis user (dirapikan bila tidak sah).
- **Impor = salinan, bukan pindah.** Server CLI di `~/.claude.json` / `.mcp.json` tidak diubah sama sekali; Fungu hanya membuat server barunya sendiri. Karena nama yang sama persis dengan server CLI ditolak saat menyimpan (K-66), hasil impor **selalu** mendapat akhiran (`balong` → `balong-2`) — itu disengaja supaya tidak ada dua definisi dengan nama yang sama. Cakupan hasil impor = global; user bisa mempersempit ke satu folder sesudahnya.
- **Nilai env CLI dibaca di main saja.** `McpDariCli.isian` yang dikirim ke renderer sudah membuang nilai kunci rahasia (`nilai: null`, `rahasia: true`); hanya `isianMentahServerCli` (main) yang membaca nilai asli, dan pemanggilnya (`ipc/mcp.ts` → `simpanMcp`) langsung memindahkannya ke Credential Manager. Renderer tidak pernah bisa meminta nilai rahasia CLI.
- **Tanpa perubahan skema.** Tidak ada tabel atau kolom baru; jalur cepat hanya mengisi jalur simpan yang sudah ada (K-66), dan nilai rahasia tetap lewat `refMcp`.
- **Isian manual tetap ada** persis seperti sebelumnya; jalur cepat hanya menambah, bukan mengganti.
**Alasan:** permintaan user — hampir semua petunjuk pasang MCP di internet berupa blok JSON atau satu baris perintah, dan mengetik ulang env satu per satu rawan salah serta membuat token tercecer. GAP-FITUR D02. Batas yang disengaja: preset/katalog populer belum ada (T-169), OAuth tetap T-167, layar hook tetap T-166.

## K-68 · Fungu jadi fork ZCode (Apache-2.0): kanvas sebagai lapisan navigasi, harness dari upstream (T-170)

**Berlaku.** · 2026-11-10 · keputusan user, diambil setelah papan tugas menunjukkan sisa 26 task isinya semuanya meniru fitur ZCode.

- **Temuan yang mengubah arah:** ZCode **open source** — [`zai-org/ZCode`](https://github.com/zai-org/ZCode), **Apache-2.0**, monorepo TypeScript: `apps/zcode-cli` + `packages/{desktop,ui,client,server,services,rpc,provider,provider-node,web,shared,zcode-server-cli}`. Rilis yang di-fork: `v3.17.2` (`a9fe401e`). Aplikasi desktop yang user pakai sehari-hari adalah build dari repo itu (struktur `resources/glm/packages` di instalasi cocok dengan `packages/*`, plugin dan bundled-skills sama). Jadi harness — tool, MCP, izin, subagent, todo, hook, skill, plugin, compaction, provider, automation, git pane, browser internal — **tidak perlu ditulis ulang**.
- **Arah baru:** Fungu = fork `packages/desktop` + `@zcode/ui`. Yang dikerjakan Fungu hanya **lapisan navigasi**: peta proyek berbentuk kanvas node tree. Fitur harness dipakai apa adanya dari upstream.
- **Yang tetap milik Fungu** (di-port, bukan ditulis ulang) dari branch `legacy-fungu`: logika murni kanvas — `kanvas/pohon.ts`, `tata-letak.ts`, `gestur.ts`, `kamera-simpan.ts`, `animasi.ts`, `aturan-tampil.ts`, `seret-node.ts` beserta tesnya; gaya visual mockup `design/acuan/Fungu Node Tree.html`; dan tesis produknya: banyak proyek + banyak agent di satu layar.
- **Kenapa bukan "Fungu tetap, mesinnya diganti zcode":** ZCode tidak punya API eksternal untuk GUI pihak ketiga (`docs/architecture/external-api-client.md` itu soal request *keluar*). Mengendalikan ZCode dari luar berarti bicara protokol internal `@zcode/rpc` V4 (snapshot/delta) yang berubah tiap rilis tanpa jaminan kompatibilitas. Fork memakai `@zcode/client` yang sama dengan upstream, jadi protokol tetap cocok dengan sendirinya.
- **Bentuk repo:** riwayat Fungu lama disimpan permanen di branch `legacy-fungu` (sudah di-push). Remote `upstream` = `zai-org/ZCode`. Kerja fork di branch `zcode-fork`, worktree terpisah di `D:/Dev/Claude/Projects/zcode-fork`. `main` baru dipindah ke isi fork setelah T-170 dan T-171 selesai — sebelum itu `main` tetap Fungu lama.
- **Aturan sinkron (mengikat sesi berikutnya):** setiap perubahan Fungu harus tinggal di daftar file patch yang dicatat di `docs/FORK.md`. Jangan menyentuh file upstream di luar daftar itu; kalau terpaksa, alasannya ditulis di FORK.md. Upstream merilis sebagai commit "sync ZCode source" dengan riwayat di-squash (8 commit), jadi rebase murah selama patch Fungu kecil.
- **Atribusi:** Apache-2.0 mewajibkan `LICENSE` dan `NOTICE.md` upstream dipertahankan. Fungu adalah karya turunan dan tidak boleh mengaku disponsori Z.ai; setiap distribusi Fungu menyertakan pemberitahuan itu.
- **Dibatalkan:** 26 task paritas ZCode (T-112, T-141–T-160, T-164–T-169) ditandai `batal` di TASKS.md karena isinya sudah ada di upstream. Kalau ternyata ada yang belum ada, hidupkan lagi sebagai task baru yang menyebut K-68.
- **Dokumen ikut dirapikan, bukan cuma ditambah.** `ARSITEKTUR.md` dipecah: bagian atas = arsitektur fork yang berlaku (model proses, RPC, titik sisip, build), bagian bawah = arsip Fungu lama. `GAP-FITUR.md` diarsipkan karena gap-nya sekarang nol untuk seluruh harness. `app/README.md` dan `scripts/README.md` diberi tanda legacy karena semua isinya menyasar aplikasi lama. `README.md`, `AGENTS.md`, `docs/VISI.md`, `design/README.md`, dan `CLAUDE.md` menunjuk worktree fork sebagai tempat kode.
**Alasan:** user kewalahan — gap terasa tak habis karena Fungu berlomba meniru ZCode dari nol, padahal kebutuhan sebenarnya cuma "satu layar untuk pindah-pindah proyek". Membangun di atas upstream memindahkan beban harness ke proyek yang punya tim dan 8.500 bintang, dan menyisakan satu hal yang benar-benar khas Fungu untuk dikerjakan.

## K-69 · Bahasa: label UI Indonesia, kode Inggris

**Berlaku.** · 2026-11-11 · keputusan user, mengikuti arah fork (K-68).

- **UI tetap Bahasa Indonesia.** Semua teks yang dilihat user — label, tombol, menu, pesan galat, teks kosong — ditulis Bahasa Indonesia yang santai dan ramah, sesuai gaya Fungu (K-05). Ini berlaku juga untuk bagian Fungu di dalam fork: teks bawaan upstream yang Fungu sentuh/pakai untuk layar Fungu diterjemahkan, lewat berkas locale Fungu.
- **Kode Bahasa Inggris.** Nama variabel, fungsi, tipe, konstanta, nama berkas, nama tes, dan komentar ditulis Inggris, supaya menempel mulus ke basis kode upstream (konflik rebase lebih kecil, sesi agent lain (dan upstream) langsung paham).
- **Dokumen tetap Bahasa Indonesia**, termasuk `docs/`, `AGENTS.md`, PROGRESS, dan pesan commit.
- **Batas:** teks dan kode milik upstream yang tidak diubah dibiarkan; legacy `app/` tidak disapu ulang.

**Alasan:** permintaan user — supaya aplikasi tetap terasa Fungu untuk pemakaian sehari-hari, sementara kodenya tidak berbeda bahasa dengan monorepo ZCode yang menjadi tempat kerjanya.

## K-70 · Peta Proyek menggantikan daftar project/task di panel kiri

**Berlaku.** · 2026-11-11 · dipilih user dari `design/acuan/Fungu Peta Proyek v2.html` (T-172).

- **Bentuk:** panel kiri ZCode (Projects + Tasks) **dihapus**, diganti kanvas node yang selalu tampil. Grup = project (workspace), daun = task (sesi). Klik task → chat + panel kanan terbuka di sebelahnya; peta tetap di tempat.
- **Komposisi terpilih = A "peta di kiri".** Peta lebar ±336 px, tidak pernah hilang, tidak menutup chat. Tombol ⤢ untuk layar penuh sesaat; tombol ▤ menyembunyikannya jadi rel.
- **Ditolak:** B (peta layar penuh lalu menutup saat chat dibuka — status hilang saat kerja) dan C (peta mengecil jadi rel — rel terlalu kecil dibaca).
- **Sumber data:** `useProjectTree` + `activity`/`liveStatus` upstream. Tidak ada tabel atau kolom baru (K-69: kode Inggris, teks UI Indonesia).
- **Cara pasang (termurah):** ganti isi komponen `ProjectSidebar` (`packages/ui/src/project-sidebar/index.tsx`) dengan komponen peta, tetap memakai data pohon dan `openWorkspace` yang sudah ada. Jangan menambah view baru, jangan menyentuh 93 berkas pengimpor.

**Alasan:** permintaan user — daftar teks kiri-bawah-kanan membuat pindah konteks jadi pain point; peta yang selalu terlihat membuat "siapa butuh saya" dan "di mana saya" terjawab tanpa navigasi.

## K-71 · Bentuk final repo: `main` = kode fork + dokumen (T-176)

**Berlaku.** · 2026-11-11 · dipilih user setelah agent lain mengeksekusi T-176 (merge `zcode-fork` → `main`).

- **`main` adalah repo gabungan.** Sejak T-176 (`97f0346b` merge, `f9fa5450`, sapu dokumen `40cdece4`) branch `main` berisi dokumen Fungu **dan** seluruh kode fork (`apps/`, `packages/`, `app/` legacy). Tidak ada lagi branch kode terpisah untuk kerja harian.
- **`zcode-fork` = riwayat.** Isinya pangkal upstream + patch Fungu sampai `b81de9d1`. Tidak ditulis lagi.
- **`legacy-fungu` = read-only**, tidak digabung.
- **Aturan "main hanya dokumen" adalah aturan masa transisi** (T-170–T-172), bukan tujuan akhir. Jangan dikutip lagi sebagai aturan yang berlaku.
- **Sinkron `upstream/main` untuk `main` gabungan sudah ditetapkan di K-87** (T-175): merge lewat cabang integrasi lokal, bukan rebase. Rebase/force-push tetap dilarang.

**Alasan:** satu branch lebih sederhana untuk kerja berpindah mesin (cukup `git pull --ff-only origin main`, tanpa worktree), dan merge ini sudah menjadi langkah yang direncanakan T-176. Alternatif mengembalikan pemisahan ditolak karena butuh commit revert dan mengulang kerumitan dua repo untuk manfaat yang kecil.

**Batasan:** berkas patch Fungu tetap wajib dicatat di `docs/FORK.md`; larangan menyentuh `LICENSE`/`NOTICE.md`/`THIRD-PARTY-NOTICES.md` dan mengganti nama paket `@zcode/*` tetap berlaku.

## K-72 · Peta Proyek adalah tampilan utama, bukan isi sidebar (T-179)

**Berlaku.** · 2026-11-12 · dipilih user setelah T-172/T-177 dicoba di jendela nyata.

- **Bentuk:** peta mengisi **area utama** lewat `WorkspaceMainView = "map"`; **panel kiri dihapus** — navigasi pindah ke titlebar (Chat baru, Peta, Automations, Plugin). Klik chat di peta membuka chat, tombol **← Peta** atau nav **Peta** mengembalikan. Kamera dan lipatan proyek tersimpan.
- **Menggantikan komposisi A di K-70** (peta selalu di panel kiri). Konsepnya tetap: grup = project (workspace), daun = task (sesi), data dari `useProjectTree` tanpa tabel atau kolom baru.
- **Alasan:** kanvas 2D tidak muat di slot daftar 264 px. Dengan 9 proyek · 152 chat, `layoutMap` hanya menghasilkan satu lajur vertikal; fit mengecilkan teks sampai tak terbaca. ⤢ (overlay yang menutupi chat) dan rel 60 px adalah kompromi, bukan solusi. Palet mockup lama juga tidak mengikuti token upstream.
- **Revisi 2026-11-12:** daftar proyek di sidebar dibuang (peta sudah memuat semuanya), lalu user memilih **opsi C** dari empat mockup di `design/acuan/Panel Kiri - 4 Opsi.html`: rel ikon berlabel 68 px (A), sidebar berlabel + antrean (B), nav di titlebar tanpa panel kiri (C, dipilih), dan sidebar bisa dilipat (D). Panel kiri apa pun menyisakan ruang kosong selebar ±200 px atau memaksa ikon tanpa label; dengan peta sebagai tampilan utama, titlebar sudah cukup memuat semua navigasi.
- **Tata letak:** horizontal (akar → proyek → chat), proyek terlipat default. Detail visual ada di `design/acuan/Fungu Peta Utama.html` (disetujui user 2026-11-12; kode T-179 ditulis mengikuti file itu).
- **Warna:** memakai token upstream (`surface`, `border`, `foreground-subtle`, status semantik). Amber Fungu hanya untuk chat aktif dan logo. **Direvisi K-73 (2026-11-12):** peta memakai palet dan gaya milik Fungu sendiri; token upstream hanya menjadi pipa tema, bukan wajah akhir.
- **Pelaksanaan (T-179, 2026-11-12):** peta pindah ke `packages/ui/src/project-sidebar/workspace-map/`; `WorkspaceMainView` dapat nilai `"map"` dan menjadi tampilan awal; panel kiri tidak dirender di desktop; nav pindah ke `FunguTitleBar` (baru, selebar jendela) yang juga memuat logo, kembali/maju, Pengaturan, avatar, dan window controls. Tombol **← Peta** ditambahkan di header chat. Mode ⤢/▤ dan `peta-rail.css` dihapus. Sidebar upstream hanya tersisa untuk home remote-control mobile.
- **Ditolak:** sekadar melebarkan panel (menambal gejala, ruang chat tetap berkurang), rel 60 px, lapisan layar penuh yang menutupi chat, rel ikon 56 px tanpa label (harus hover), dan sidebar berlabel yang sebagian besar kosong.

## K-73 · UI Fungu milik sendiri, bukan memakai palet ZCode

**Berlaku.** · 2026-11-12 · permintaan user saat merencanakan paritas peta dengan kanvas lama.

- **Arah:** warna, tema, gaya, tipografi, radius, shadow, dan komponen adalah **milik Fungu**. ZCode adalah mesinnya; wajah aplikasi harus benar-benar terasa Fungu, bukan ZCode yang diberi sedikit aksen.
- **Peta adalah permukaan pertama** yang tampil sepenuhnya Fungu (T-182). Token dan komponen yang lahir di sana dipromosikan ke seluruh aplikasi di T-180 (lapis 1), lalu permukaan shell/chat menyusul sebagai lapis 2.
- **Merevisi bagian warna K-72.** Kalimat lama "peta memakai token upstream" tidak berlaku lagi. Struktur, tata letak, dan alur peta dari K-72 tetap berlaku.
- **Bukan tulis ulang renderer.** T-180 tetap menolak menulis ulang `packages/ui` (1.993 berkas): fitur akan hilang dan sinkron upstream mati. Yang dilakukan adalah **melapisi** tema dan mengganti permukaan secara bertahap; mekanisme tema upstream (`useTheme.ts`, `.theme-zai-*`, token semantik) tetap menjadi pipa, tetapi nilainya milik Fungu.
- **Batasan:** tema tetap mengikuti sistem operasi (`prefers-color-scheme`, K-45, tanpa tombol ganti tema); teks UI Indonesia (K-69); animasi 0,4 dtk dan gestur langsung (K-09); jangan menyentuh `LICENSE`/`NOTICE.md`/`THIRD-PARTY-NOTICES.md` atau mengganti nama paket `@zcode/*`.
- **Rencana kerja:** pembagian task dan pemetaan data ada di [PETA.md](PETA.md).

**Alasan:** user ingin ZCode "benar-benar punya Fungu" — bukan hanya lapisan navigasi yang ditempel, melainkan aplikasi dengan identitas visual sendiri. Arah ini juga menyelesaikan keluhan lama bahwa peta dan panel chat terasa seperti dua aplikasi berbeda, tanpa harus membangun ulang seluruh renderer.

## K-74 · Peta Fungu = pasang kanvas legacy, bukan desain ulang (T-182 dibatalkan)

**Berlaku.** · 2026-11-12 · koreksi user setelah mockup T-182 ditolak ("jelek bgt, ga interactive").

- **Sumber UI peta adalah kanvas Fungu lama**, bukan mockup baru: `app/src/renderer/kanvas/` (33 berkas, ±5.000 baris) + mockup yang sudah disetujui di `design/acuan/` (`Fungu Node Tree`, `Fungu Chat Menumpuk`, `Fungu Kanvas Lanjutan`, `Fungu Menu Kanvas`, `Fungu Kelola Node`, `Fungu Klik Dua Node`, `Fungu Badge Draf`, `Fungu Biaya dan Folder`, `Fungu ID Chat`, `Fungu Ribuan Chat - Konsep Aman`, dll.).
- **T-182 dibatalkan.** Mockup `Fungu Peta Fungu.html` dan modul token `fungu-theme` hasilnya di-revert (`aa18970c`, `4c33a05a`). K-73 tetap berlaku (UI milik Fungu), tetapi wajah Fungu itu **sudah ada** di kanvas legacy; tidak perlu dirancang ulang.
- **Kerja peta = port + sambung data:** pindahkan komponen dan fungsi murni legacy ke `packages/ui/src/project-sidebar/workspace-map/`, ganti lapisan data lama (`window.fungu`, tabel `node`/`sesi`/`event`) dengan store/`useProjectTree` upstream, simpan posisi/ukuran/kamera di penyimpanan Fungu. Perilaku yang sudah selesai di legacy (ramai, hapus/arsip/beres, fokus, lipat, klik 2×, multi-select, cari) **tidak dirancang ulang**.
- **Alasan:** user sudah menyetujui dan memakai UI itu; membuat mockup baru membuang kerja yang sudah teruji dan memaksa user menilai ulang hal yang sama. Aturan "mockup dulu" (AGENTS) terpenuhi oleh mockup legacy yang sudah ada; mockup baru hanya perlu kalau benar-benar ada permukaan baru.
- **Batasan:** tetap jangan mengimpor kode legacy apa adanya tanpa mengganti lapisan datanya (IPC `window.fungu` dan tabel `node` tidak ada di fork); yang dipindah adalah komponen + perilaku + fungsi murni, data tetap dari upstream.

## K-75 · Jalan proyek ditaruh di peta, bukan di titlebar (T-181)

**Berlaku.** · 2026-11-13 · T-181 selesai.

- **Buat proyek:** chip primer **Proyek baru** di toolbar peta (`project-map-new-project`), di luar kelompok chip saringan supaya tetap tampil di jendela sempit. *(Diganti K-80, T-198: chip ini dihapus dari bar; buat proyek lewat keadaan kosong dan klik 2× kanvas.)*
- **Ubah/hapus proyek:** aksi pensil di baris judul kartu proyek (`project-map-edit-project`), redup sampai kartu di-hover/dipilih/fokus — mengikuti posisi aksi baris kartu legacy (`.kan-aksi-kartu`, T-090 di kanvas lama). Hapus tetap di dalam dialog editor upstream, tidak dibuat dialog konfirmasi sendiri.
- **Titlebar tidak ditambah tombol proyek.** Saat user ada di dalam chat, jalan buat proyek sudah ada di menu workspace komposer (`ProjectComposerMenu` → "Buat proyek", `composer-create-project` + tombol ubah proyek), jadi menambah tombol di titlebar hanya menduplikasi jalur yang sama.
- **Tidak ada mockup baru:** permukaan barunya hanya satu chip dan satu ikon di kartu yang anatominya sudah disetujui (K-74). Kartu yang disembunyikan untuk cabang "Tanpa proyek" karena tidak punya baris upstream untuk diedit.
- **Alasan:** dialog `ProjectCreation`/`ProjectEditor` sudah ada dan lengkap (termasuk hapus + konfirmasi); yang hilang sejak panel kiri dihapus (T-179) hanya pembukanya. Menyambung ulang dialog upstream lebih kecil risikonya daripada membuat alur sendiri.

## K-76 · Kelola node lewat menu kartu + toast Urungkan (T-184)

**Berlaku.** · 2026-11-13 · T-184 selesai.

- **Satu pintu per kartu:** tombol **⋯** (dan klik kanan pada kartu) membuka menu aksi. Di kartu proyek, tombol pensil T-181 diganti tombol ini supaya tidak ada dua ikon berdampingan; "Ubah proyek" pindah menjadi butir menu dan tetap membuka dialog upstream.
- **Tidak ada tombol mati:** setiap butir menu punya jalur upstream (`mutateProjectTask`, `IProjectService.moveTask`, `saveProject`, clipboard, `useConfirmDialog`). Yang belum bisa — **Tambah subgrup** (menunggu T-174) dan **Tambah chat** saat shell tidak memberi `onCreateTask` — tampil **nonaktif dengan alasan**, bukan disembunyikan, supaya rencana fiturnya terbaca.
- **Rename inline hanya untuk chat** (`renameTask`). Proyek tidak punya API rename; ganti nama proyek lewat `ProjectEditor` di menu.
- **Arsip memakai toast `variant: "info"`.** Komponen toast upstream hanya menggambar `actionLabel` pada varian `info`/`warning`/`success`/`update`/`source-server-update`; varian `default` mencetak teks saja. Tanpa `info`, tombol "Urungkan" hilang tanpa galat.
- **Panel "Semua chat" memakai data pohon yang sudah ada.** Paging 30 baris dihitung di klien karena `useProjectTree` sudah memuat chat arsip (`includeDeletedTasks`), jadi tidak ada query/IPC baru dan tidak ada tabel Fungu.
- **`+N`/`✓ N` membuka panel, bukan cuma mengubah saringan.** `+N` membuka tab yang memuat chat terlipat (Beres bila semuanya beres), `✓ N` membuka tab Beres. Chip "Tampilkan beres" di toolbar tetap ada sebagai saringan peta.
- **Alasan:** ini melanjutkan K-74 (port perilaku legacy, bukan desain baru) dan K-16 (beres disembunyikan default). Semua aksi menulis lewat jalur upstream yang sama dengan daftar tugas, jadi tidak ada fakta ganda antara peta dan chat.

## K-77 · Rupa peta = kanvas legacy; chat tetap layar penuh (T-189)

- **Grup berwarna netral.** Kartu akar dan proyek memakai tepi abu `#999999` (`WARNA_BAKU` legacy). Warna hanya untuk status chat dan cincin pilih, supaya peta penuh proyek tidak berubah ungu semua.
- **Garis melengkung berpanah**, sama dengan `jalurKurva` legacy; jarak kolom 80 px.
- **Kartu proyek mengikuti anatomi `kan-judul` + `kan-info`**: chip folder di baris bawah, tanpa bar status dan tanpa teks jumlah chat. Ikon aksi baris bawah tidak diport; aksi tetap lewat menu ⋯ (K-76).
- **Legenda di kiri bawah kanvas**; teks petunjuk dan meta di bar dibuang (sedikit teks).
- **Chat tetap membuka layar penuh, bukan panel kanan seperti legacy.** Ini sengaja: chat di fork butuh ruang untuk panel samping ZCode (browser, file tree, dll.).
- **Alasan:** user menilai legacy "cantik" dan peta fork "jelek" saat keduanya dibandingkan berdampingan (2026-11-13). Ini melanjutkan K-74 (peta = port kanvas legacy).

---

## K-78 · Arsip otomatis chat beres: ambang 1 hari (T-196)

- **Aturan.** Chat berstatus **beres** yang terakhir aktif lebih dari **1 hari** diarsipkan sendiri. Legacy memakai `HARI_ARSIP_OTOMATIS` = 7 hari (`app/src/shared/konstanta.ts`); user menetapkan **1 hari** (2026-11-14).
- **Kapan jalan.** Sekali setelah pohon proyek termuat saat Peta dibuka, lalu tiap **1 jam** selama aplikasi terbuka (legacy: `JEDA_ARSIP_OTOMATIS_MS`). Tidak jalan di latar belakang saat Peta tidak dibuka — tidak ada proses utama yang menyentuh DB upstream.
- **Bisa dibatalkan.** Arsip memakai jalur yang sama dengan menu kartu (T-184): toast "N chat beres diarsipkan otomatis" + tombol **Urungkan**, dan chat tetap ada di panel "Semua chat" tab **Arsip**.
- **Deviasi sadar dari legacy:** chat yang **dipin** (bintang, "Fokus hari ini") tidak pernah diarsipkan otomatis — pin adalah tanda user masih ingin melihatnya. Chat tanpa timestamp aktivitas juga dilewati (umurnya tidak diketahui).
- **Daftar "jangan arsipkan".** Chat yang dipulihkan manual dari panel Arsip, atau dikembalikan lewat **Urungkan**, dicatat di localStorage (`fungu:project-map:no-auto-archive`, maks 200 kunci) dan tidak pernah disapu lagi. Ini pengganti `pulihkanDariArsip` legacy (yang menyetel status `beres` → `nunggu`) karena mutasi status tidak tersedia di API upstream.
- **Alasan:** user meminta pembersihan otomatis supaya peta tidak penuh chat lama (2026-11-14).


## K-79 · Grup bertingkat peta = grup sintetis milik Fungu (T-174)

**Diganti oleh K-97** · 2026-11-23 · grup sintetis dibuang; semua node peta = baris `projects` ZCode.

- **Model.** Grup bertingkat di peta adalah **kontainer tampilan milik Fungu**, disimpan di localStorage `fungu:project-map:groups` (`group-store.ts`) — satu keluarga dengan kamera/posisi/lipatan. Data upstream (proyek, chat, status, folder) tidak berubah; grup tidak ikut sinkron antar mesin dan tidak terlihat oleh fitur upstream lain (termasuk `TaskGroup` upstream yang tetap terpisah).
- **Bentuk grup.** Grup bisa berada di **level peta** (isi: grup lain + proyek) atau **ber-scope proyek** (isi: chat proyek itu + subgrup — menepati janji menu "Tambah subgrup" T-184). Scope diwariskan lewat rantai induk; memindahkan subtree mengubah scope keseluruhan. Proyek tidak pernah bersarang di dalam proyek.
- **Chat selalu milik proyek upstream.** Chat yang ditampilkan di dalam grup hanyalah **klaim tampilan** (`chatGroup`), dan hanya dihormati selama scope grup masih cocok dengan proyek chat. Klaim basi diabaikan diam-diam, tidak pernah menutupi kebenaran upstream.
- **Folder per grup.** Grup boleh punya folder kerja (disimpan Fungu). Chat **baru** yang dibuat di dalam grup mewarisi folder leluhur terdekat, dikirim lewat `targetWorkspace` upstream (paritas K-20 legacy). Chat yang sudah ada tidak dipindah-pindahkan foldernya.
- **Interaksi.** Klik 2× kartu grup = lipat/buka (beda dari proyek yang bikin chat — keputusan T-194 — karena chat di grup butuh folder leluhur dan itu urusan menu). "Tambah chat" hanya ditawarkan di grup ber-scope.
- **Diputuskan sendiri oleh agent (2026-11-14).** Pertanyaan model data ke user (PETA.md §11) tidak terjawab; agent lanjut dengan opsi yang direkomendasikan. Semua keputusan di atas bisa dikoreksi user tanpa mengubah data upstream — cukup pindahkan aturan di `group-store.ts`.


## K-80 · Title bar melayang memegang strip atas di semua halaman (T-198, T-199)

- **Bentuk (T-198, keputusan user 2026-11-15).** Title bar Fungu transparan dan melayang di atas tampilan apa pun, mengikuti rasa "clean tanpa title bar" Fungu legacy. Navigasi (Peta, Automations, Plugin, Pengaturan) pindah ke dropdown di balik logo Fungu; "Chat baru" dan avatar keluar dari bar. Peta mengisi jendela sampai ke tepi atas (full-bleed), dan toolbar peta jadi **pil melayang satu baris** dengan title bar. Gear Pengaturan dan chip **Proyek baru** dihapus dari toolbar peta; membuat proyek tetap lewat keadaan kosong dan klik 2× kanvas. Mengganti bagian "Buat proyek" di K-75 dan isi bar di K-42 untuk peta fork.
- **Satu pemilik strip atas (T-199).** Strip 44 px teratas milik title bar Fungu di **semua** halaman, termasuk Pengaturan dan halaman ZCode (Automations, Plugin). Area kosongnya untuk menyeret jendela (klik 2× = maximize). Pengaturan tidak lagi menggambar logo dan tombol jendelanya sendiri. Memilih tujuan dari menu, atau panah ←, menutup Pengaturan dulu.
- **Aturan teknis yang wajib diingat.** Electron menggabung `app-region` menurut **urutan dokumen** (yang terakhir menang); z-index tidak dihitung. Karena itu title bar dipecah dua: strip `drag` dirender paling awal di shell, sedangkan lapisan tombol (`no-drag` saja) di-portal paling akhir ke `<body>`. Elemen baru yang melayang di strip atas wajib menyatakan `no-drag` sendiri. Uji klik di area ini harus memakai mouse OS sungguhan, karena klik lewat CDP/Playwright melewati region drag.
- **Tetap jendela biasa (T-200).** Tampilan clean tidak boleh mengorbankan perilaku jendela standar: resize dari tepi, klik 2× strip atas untuk maximize/restore, seret, dan snap (Win+←/→) wajib jalan seperti aplikasi lain. Karena itu jendela Windows **solid** (bukan `transparent`, bukan acrylic); "clean" didapat dari renderer, bukan dari transparansi jendela.
- **Alasan.** Menambal halaman ZCode satu per satu terus memunculkan menu yang tidak bisa diklik (Peta di Automations/Plugin) dan jalan buntu di Pengaturan. Dengan satu pemilik strip atas, masalah itu selesai untuk semua halaman sekaligus, dengan patch kecil di berkas upstream.

## K-81 · Langganan Claude di fork = runtime Claude CLI yang dipetakan ke protokol v4

**Berlaku (arah); titik sambung final diputuskan di T-204.** · 2026-11-16
- **Permintaan user:** Pengaturan → Model punya sakelar "Langganan Claude". Saat nyala, composer menampilkan model Claude dan chatnya dijalankan binary `claude` milik user sebagai backend, seperti di Fungu legacy. Fitur Claude CLI disambungkan ke UI fork sebanyak mungkin.
- **Cara:** spawn `claude -p` stream-json + `--permission-prompt-tool stdio` (K-03, K-48, K-59). Pesan CLI dipetakan ke baris/snapshot protokol v4 yang sudah dirender UI upstream (kartu tool, dialog izin, todo, subagent, pemakaian). Untuk chat ini, tool/MCP/skill dijalankan oleh CLI, bukan harness ZCode (disetujui user).
- **Daftar model diambil dari CLI** (`initialize`), bukan ditulis di kode, karena model bisa bertambah (keputusan user, sama dengan K-38).
- **Ditolak lagi:** Agent SDK/ACP saat runtime dan terminal `claude` (K-59).
- **Usulan titik sambung:** backend sesi di `apps/zcode-cli`, supaya proyeksi v4, session store, broker izin, dan antrean dipakai ulang. Alternatifnya runtime di Host. Rincian dan rencana task (T-204–T-225, milestone MC) ada di [CLAUDE-CLI.md](CLAUDE-CLI.md).
**Alasan:** fitur ini sudah terbukti di legacy. Memetakan ke UI upstream memberi tampilan lengkap tanpa membangun ulang komponen chat, dan tetap patuh pada aturan langganan.


## K-82 · Dokumen kerja dipangkas: papan & progres hanya yang aktif, sisanya arsip (T-227)

**Berlaku** · 2026-11-16
- **Permintaan user:** model kecil/cepat (mis. DeepSeek Flash) lambat di proyek ini karena bacaan awal terlalu besar (±270 KB).
- **Cara:** `docs/TASKS.md` hanya task terbuka; task `done`/`batal` dipindah ke `docs/TASKS-ARSIP.md` saat selesai. `docs/PROGRESS.md` maks 8 entri; kelebihannya ke paling atas `docs/PROGRESS-ARSIP.md`. Arsip dibuka dengan grep, bukan dibaca seluruhnya.
- `AGENTS.md` memuat urutan baca singkat, lokasi kode, dan perintah harian. `docs/README.md` memisahkan dokumen Fungu dari dokumen upstream.
- **Ditolak:** memindah dokumen upstream ZCode ke subfolder. Itu menyentuh ratusan berkas upstream dan menyulitkan sinkron (T-175).
**Alasan:** setiap sesi cukup membaca ±45 KB, bukan ±270 KB, tanpa kehilangan riwayat.

## K-83 · Titik sambung Claude CLI = backend sesi di `zcode-cli` (opsi B), dikonfirmasi lewat kode (T-204)

**Berlaku** · 2026-11-16
- **Cara:** sesi ber-runtime `claude-cli` dialihkan di `ZCodeApp.sendInput` (`apps/zcode-cli/packages/bootstrap/src/app/input-facade.ts:195`), tepat sebelum `deps.runtime.admitPrompt` (baris 207). Runner Claude men-spawn `claude` dan menulis event ke jalur event yang sama dengan runtime ZCode. Dengan begitu proyeksi v4, session store, antrean, dan broker izin ikut dipakai.
- **Alasan kode:** `AgentRuntime` dibuat satu per sesi (`create-app.ts:857`), jadi cabang per sesi tidak membelah `agent-runtime.ts`. Pencarian `claude-cli` di `apps/zcode-cli/packages` kosong, jadi cabang itu harus ditambah.
- **Satu proses `claude` per chat**, sesuai satu runtime per sesi. Satu `zcode-cli` per workspace memegang banyak proses anak.
- **`session_id` Claude** disimpan di `tasks.meta_json` Host (kolom sudah ada, skema tidak berubah). Host mengirimkannya ke CLI saat giliran dimulai. Ini belum diverifikasi di kode dan dipastikan di T-209.
- **Riwayat setelah app dibuka ulang:** dari session store SQLite CLI (`resumeFromStore`, `create-app.ts:583`). Impor JSONL `~/.claude` hanya cadangan baca-saja.
- **Ditolak:** opsi A (runtime di Host). Dengan A, proyeksi, penyimpanan pesan, antrean, dan broker izin harus ditulis ulang.
- **Terbukti di level CLI (2026-11-16):** `claude` 2.1.322 membalas "halo" lewat stream-json tanpa error (`is_error: false`). Tampilan di UI v4 belum diuji, karena itu butuh runner dari T-209. Bila runner tidak memenuhi kontrak ini, keputusan ditinjau ulang.
**Alasan:** cabang per sesi memakai jalur yang sudah ada, sehingga penulisan ulang ditekan seminimal mungkin (K-81).

## K-84 · Cek dan login Claude CLI di modul `claude-cli-service`; tautan login tidak dicatat (T-206)

**Berlaku** · 2026-11-16
- **Cara:** deteksi binary (`where`/`which`, `claude --version`), status login (`claude auth status`), dan login (`claude auth login`) ada di `packages/services/src/claude-cli/` (managed `claude-cli-service`). Pembacaan keluaran yang murni ada di `packages/shared/src/claude-cli/auth.ts`. Dari `auth status` hanya `loggedIn` dan `loginExpiresAt` yang dibaca.
- **Tautan login:** diambil dari keluaran `claude auth login` untuk tombol "Salin tautan" (T-207). Layanan tidak mencatat tautan ke log.
- **Alasan:** status dan login dipisah dari UI supaya bisa dites tanpa binary. Modul shared tetap tanpa proses, sesuai aturan parser (T-205).
- **Ditolak:** membaca berkas kredensial `~/.claude` untuk menentukan status login (melanggar K-03).

## K-85 · Env proses chat Claude dibersihkan; kunci API dibuang agar tetap langganan (T-209)

**Berlaku** · 2026-11-16
- **Cara:** `bersihkanEnvChat` (`packages/shared/src/claude-cli/chat.ts`) membuang `CLAUDE_CODE_*`, `CLAUDECODE`, `ANTHROPIC_API_KEY`, dan `ANTHROPIC_AUTH_TOKEN` dari env proses `claude` yang dijalankan Fungu. Nama dibandingkan tanpa peduli huruf besar-kecil.
- **Alasan:** `CLAUDE_CODE_*` dan `CLAUDECODE` diwarisi dari host desktop dan bisa membuat CLI mengira sedang berada di sesi lain. Kunci API akan mengalihkan penagihan dari langganan ke API, yang bertentangan dengan K-03 dan K-59.
- **Dampak:** `ANTHROPIC_BASE_URL` tetap diteruskan. Provider custom (K-31) di luar lingkup MC.

## K-86 · Fork chat Claude: salin id sesi + `--fork-session`; rewind berkas tetap mati (T-233)

**Berlaku** · 2026-11-17 · verifikasi `claude` 2.1.325 dan kode fork ZCode.
- **`--fork-session` ada dan diterima mode `-p`.** Help 2.1.325: *"When resuming, create a new session ID instead of reusing the original (use with --resume or --continue)"*. Probe dengan id sesi palsu menghasilkan `No conversation found with session ID`, bukan `unknown option`. Ini mengoreksi T-225 yang menyimpulkan opsi itu tidak ada. `-c/--continue` tidak dipakai karena hanya melanjutkan percakapan terakhir di direktori, bukan pesan tertentu.
- **Keputusan:** salin entri `fungu:claude-session-id` ke bundle fork, **wajib sepasang** dengan penanda `fork-session` pada giliran pertama chat anak. Tanpa penanda itu, anak akan `--resume` sesi CLI induk — dua chat menulis ke satu sesi, lebih buruk daripada chat baru. Dengan penanda, adapter mengirim `--resume <id induk> --fork-session` sehingga CLI membuat id baru dan menyalin transkrip induk, cocok dengan `forkAssistant` v4.
- **Batasan yang harus jujur:** CLI menyalin seluruh transkrip induk, tidak bisa memotong di pesan target seperti Fungu. Transkrip tampilan Fungu tetap dipotong di titik fork; konteks CLI bisa memuat pesan setelah titik itu.
- **Ditolak:** memetakan `checkpointRestored` dan `applyFileRewind` untuk chat Claude. Adapter tidak pernah menghasilkan `CheckpointCreated`/`snapshotRef`/`fileChanges`, dan guard v4 mensyaratkan keduanya. Subtype `rewind_files` memang ada di biner CLI, tetapi tidak ada jalur dari adapter ke aksi itu. `editUserQuery`/`retryTurn` tetap memakai giliran baru lewat `--resume` (riwayat CLI append-only).
- **Implementasi:** T-234. T-233 hanya verifikasi dan keputusan, tanpa perubahan kode.

## K-87 · Sinkron upstream ke `main` gabungan: merge di cabang integrasi, bukan rebase (T-175)

**Berlaku** · 2026-11-18 · menggantikan aturan "rebase di worktree `zcode-fork`" yang sudah tidak cocok dengan K-71.

- **Dipilih:** `fetch` → cek daftar patch → cabang integrasi lokal dari `main` → `git merge --no-ff upstream/main` → selesaikan konflik → verifikasi → `git merge --ff-only` cabang itu ke `main` → push biasa. Langkah lengkap ada di [FORK.md § Aturan sinkron](FORK.md#aturan-sinkron).
- **Ditolak:** rebase `upstream/main` ke `main` dan force-push. Semua commit Fungu di `main` sudah di-push; rebase akan menulis ulang SHA-nya dan memaksa force-push, yang dilarang K-14. Worktree `zcode-fork` juga sudah tidak dipakai sejak T-176.
- **Diterima:** merge membawa riwayat lengkap upstream ke dalam `main` (squash lama hanya berlaku untuk pangkal fork). Yang dijaga adalah riwayat Fungu tidak ditulis ulang dan upstream tidak diubah.
- **Penjaga patch:** `node scripts/check-fork-patch-files.mjs` wajib lolos sebelum merge. Konflik pada berkas yang tercantum di `--list` diselesaikan **semantik** (K-96): kedua niat commit dipertahankan, `--ours` hanya untuk berkas milik penuh Fungu; konflik di luar daftar itu berarti ada patch yang belum dicatat — berhenti dan catat dulu. `LICENSE`, `NOTICE.md`, `THIRD-PARTY-NOTICES.md`, dan nama paket `@zcode/*` tidak boleh kena.
- **Status:** prosedur ditetapkan lebih dulu; `upstream/main` masih `a9fe401e` (v3.17.2), belum ada rilis baru yang disinkronkan. Belum pernah dijalankan sampai ada commit upstream baru.
- **Direvisi oleh K-96 (2026-11-20):** aturan "konflik dimenangkan versi Fungu" dicabut. Konflik wajib di-merge sesuai tujuan commit masing-masing sisi, bukan dibuang mentah-mentah.

## K-88 · Klik 2× latar peta = node bebas tanpa induk, bukan dialog proyek (T-238)

**Diganti oleh K-91** (penempatan di slot otomatis; node bebas + rename tetap) · 2026-11-18 · menggantikan pemetaan T-194 yang membuat klik 2× latar membuka pembuatan proyek.

- **Dipilih:** klik 2× di latar kosong langsung membuat **node baru tanpa parent** — kartu grup akar di kolom kiri peta — dengan nama langsung bisa diisi (Enter simpan, Esc kembali). Di dalam cabang yang sedang dibuka, node baru menjadi isi cabang itu. Node memakai slot tata letak otomatis.
- **Ditolak:** membuat proyek baru dari klik 2×, dan menaruh node tepat di titik klik lewat offset tersimpan. Offset terikat ke posisi otomatis, jadi begitu kolom bertambah tinggi semua kartu bergeser dan node baru menimpa tetangganya (terbukti di jendela dev: dua kartu bertumpuk).
- **Dipertahankan:** proyek baru tetap bisa dibuat dari menu kartu akar (⋯ → "Proyek baru…") dan dari kartu peta kosong. `MapNodePopover` (popover proyek di titik klik, T-226) dihapus karena tidak lagi punya jalan masuk.
- **Batas:** node bebas hanya bisa memuat grup dan proyek. Chat tetap task upstream yang butuh proyek, jadi "node berisi chat langsung" menunggu keputusan model data.

## K-89 · Fungu terpasang dan Fungu Dev = dua aplikasi terpisah (T-239)

**Berlaku** · 2026-11-18 · dasar: user minta Fungu dipasang di laptop sebagai aplikasi kerja sehari-hari, sementara build dari repo tetap dipakai untuk mengembangkan Fungu.

- **Dipilih:** Fungu punya **identitas produk sendiri**. Build Fungu: `FUNGU_PRODUCT_IDENTITY=1` → `appId: dev.fungu.app`, `productName: "Fungu"`. Aplikasi terpasang bernama **Fungu**; build dari repo (unpackaged) bernama **Fungu Dev** dan membawa badge **Dev** merah di title bar. Nama ZCode tidak dipakai lagi oleh Fungu; flavor `production`/`preview` upstream dibiarkan utuh.
- **Satu instance tidak boleh merusak yang lain** (kalimat user: "fungu dan zcode harusnya 2 instance berbeda. fungu tidak merusak zcode, dan zcode juga tidak merusak fungu"). Karena itu tiap aplikasi punya rumah sendiri:

  | | Fungu terpasang | Fungu Dev (repo) | ZCode asli | Fungu legacy |
  | --- | --- | --- | --- | --- |
  | Nama aplikasi | `Fungu` | `Fungu Dev` | `ZCode` | (legacy) |
  | Profil Electron | `%APPDATA%\Fungu\desktop` | `%APPDATA%\Fungu Dev` (skrip dev memaksa `%LOCALAPPDATA%\fungu-dev-isolated\userdata`) | `%APPDATA%\ZCode` | `%APPDATA%\fungu` |
  | Data aplikasi | `~/.fungu/.zcode` | `%LOCALAPPDATA%\fungu-dev-isolated\data\.zcode` | `~/.zcode` | `%APPDATA%\fungu` (`fungu.db`) |
  | Folder program | `%LOCALAPPDATA%\Programs\Fungu Desktop` | dari `node_modules/electron` | `%LOCALAPPDATA%\Programs\ZCode` | `%LOCALAPPDATA%\Programs\fungu` |

- **Alasan profil Fungu satu tingkat lebih dalam** (`…\Fungu\desktop`, bukan `…\Fungu`): Windows tidak membedakan besar-kecil huruf, jadi `%APPDATA%\Fungu` = `%APPDATA%\fungu` milik Fungu legacy. Begitu juga folder program: installer Fungu menggeser bawaan `…\Programs\Fungu` ke `…\Programs\Fungu Desktop` lewat `build/fungu-installer.nsh`; `/D` dan lokasi pasang sebelumnya tetap menang.
- **Ditolak:** (a) berbagi `~/.zcode` dengan ZCode — dua aplikasi akan menulis `tasks-index.sqlite` dan `setting.json` yang sama; (b) menyentuh/menghapus Fungu legacy — user masih memakainya untuk melihat UI lama; (c) memakai nama "ZCode Preview" — namanya bukan Fungu.
- **Badge Dev:** merah `#d93a30`, huruf putih, pil penuh, di kluster kanan title bar sebelum tombol versi, hanya saat `platform.isLocalDevelopmentRuntime`. Title bar selalu ada di semua layar (Peta, Chat, Pengaturan, Automations, Plugin), jadi badge ikut terlihat di mana pun. Mockup: `design/acuan/Fungu Badge Dev.html`.
- **Data awal Fungu terpasang** disalin **sekali** dari `~/.zcode` saat pemasangan (proyek, sesi, provider config, `credentials.json`, plugin CLI), lalu kedua aplikasi berjalan sendiri-sendiri. Setelah itu tidak ada salin otomatis.
- **Batas yang jujur:** dua entri "Fungu" bisa muncul di Apps & Features (legacy dan fork) karena keduanya memakai productName yang sama; yang membedakan folder dan uninstaller-nya. Nomor versi Fungu mengikuti versi upstream (saat ini 3.x), bukan 0.x.
- **Perintah build** (dari root repo, PowerShell/Git Bash dengan `tar.exe` Windows di depan PATH):

  ```bash
  FUNGU_PRODUCT_IDENTITY=1 ZCODE_ENV=production pnpm bundle:desktop -- --os win --arch x64
  ```

  Hasil di `packages/desktop/dist/Fungu-<versi>-win-x64.exe`; tanpa tanda tangan kode, jadi SmartScreen bisa memperingatkan.

## K-90 · Milestone MU dikerjakan otomatis lewat orkestrator, mockup tanpa review user

**Berlaku** · 2026-11-18 · dasar: user minta paritas Peta + redesign 10 halaman selesai tanpa bantuannya (sesi S-2026-11-18-claude-orkestrasi).

- Milestone MU (paritas Peta + redesign 10 halaman) dikerjakan otomatis oleh rantai sesi dengan satu orkestrator, berdasarkan [PRD-PETA-REDESIGN.md](PRD-PETA-REDESIGN.md).
- Mockup tetap wajib dibuat (skill `claude-design`, `design/acuan/`), tetapi **tidak menunggu review user**: sesi mengecek sendiri (terang + gelap) lalu lanjut ke kode. Pengecualian atas aturan "tunjukkan ke user" di AGENTS.md, hanya untuk task MU.
- Keputusan desain diambil sesi sendiri dengan acuan: legacy → DESIGN-SYSTEM.md → mockup yang ada → preferensi UI minimalis user. Perubahan model data/skema, penghapusan fitur upstream, dan credential tetap berhenti (`blocked`).
- Peta tidak termasuk "10 halaman" Track B; Peta milik Track A.
- Task yang menjalankan aplikasi dev berurutan (satu port 5174/CDP 9239); task dokumen/HTML boleh paralel.
- **Alasan:** user minta kedua pekerjaan selesai tanpa bantuannya dan konteks tiap sesi tetap kecil.

## K-91 · Peta = paritas 1:1 dengan Fungu legacy, tanpa "sengaja beda" (T-256)

**Berlaku** · 2026-11-19 · menggantikan K-88 (bagian penempatan) dan semua "sengaja beda dari legacy" di PETA.md §12.4.

- **Dipilih:** kanvas legacy (`app/src/renderer/kanvas/` + aplikasi Fungu Legacy) adalah **acuan mutlak** untuk Peta: ukuran, stroke, cincin, jumlah dan bentuk tombol, chip, teks, gestur. Nilai CSS disalin dari `kanvas.css`/`bar-atas.css` dan dipetakan ke token `--fungu-*` yang setara. Perbandingan wajib **visual** (screenshot zoom 100 % berdampingan, terang + gelap), bukan hanya membaca kode.
- **Klik 2× latar:** node "Node baru" berpusat di titik kursor lewat offset geser tersimpan (trik legacy `Kanvas.tsx:985-1004`), nama langsung diisi, kamera diam. Risiko K-88 (kartu bergeser bila tinggi kolom berubah) diterima karena legacy juga begitu; posisi bisa dikembalikan dengan "Rapikan posisi".
- **Dibatalkan:** kartu ringkas 44 px, chip folder disembunyikan bila sama dengan nama, pil saringan di bar, "Pas di layar", ikon lucide di kartu.
- **Satu-satunya pengecualian:** hal yang mustahil karena data upstream (chat wajib proyek, tidak ada status beres manual, proyek diarsip lewat editor upstream), ditulis di PETA.md §13.3 dengan alasan teknis. Keputusan user yang lebih dulu (T-198: gear di title bar) tetap berlaku.
- **Alasan:** user menilai hasil T-240–T-246 masih jauh dari legacy karena audit berbasis kode dan keputusan sesi "sengaja beda".

## K-92 · Hapus kartu proyek ada di Peta (T-260)

**Berlaku** · 2026-11-19 · melengkapi K-91 (paritas legacy) dan merevisi catatan PETA.md §13.3 yang menaruh hapus proyek hanya di `ProjectEditor`.

- **Dipilih:** menu ⋯ kartu proyek punya "Hapus proyek…" seperti grup legacy. Konfirmasinya (dialog hapus yang sudah ada) menyebut nama proyek + jumlah chat di dalamnya, dan tetap menawarkan **Arsipkan saja**.
- **Efeknya:** chat di dalam proyek dihapus permanen lewat jalur hapus chat upstream (`mutateProjectTask`), record proyeknya di-soft-delete lewat `deleteProject` sehingga masih bisa dipulihkan di Pengaturan › Proyek. Proyek tanpa chat tidak menampilkan tombol "Arsipkan saja".
- **Arsipkan proyek tetap tidak ada di menu:** dari peta, "arsip" hanya berarti mengarsipkan chat cabangnya (kartu proyek tidak punya status arsip upstream), jadi menaruhnya di menu proyek akan menyesatkan.
- **Alasan:** user melaporkan "di Fungu Dev tidak ada tombol delete" sambil menunjuk menu kartu proyek; legacy selalu punya hapus di menu node mana pun.

## K-93 · Nama sesi pakai nomor + judul task, tanpa kode tanggal/agent

**Berlaku** · 2026-11-20 · menggantikan aturan nama sesi di K-12.

- **Format:** `T-<nomor> · <judul task>`, misalnya `T-243 · Hapus proyek dari peta`. Judul boleh dipendekkan dari TASKS.md dan ditulis seperti bahasa manusia.
- **Sesi tanpa task** (riset, diskusi, perbaikan cepat, orkestrasi): cukup judul yang menjelaskan pekerjaannya, misalnya `Riset kanvas legacy` — tanpa awalan `S-`, tanggal, atau nama agent.
- **Tetap berlaku:** satu sesi = satu task (AGENTS.md); tanggal mulai klaim tetap dicatat di kolom "Dikerjakan" TASKS.md, dan tanggal entri tetap ada di judul PROGRESS.md.
- **Alasan:** user meminta nama sesi lebih manusiawi karena `S-2026-11-16-claude-peta` sulit dibaca di daftar sesi; nomor task sudah unik dan mudah dicari.

## K-94 · Posisi node milik user; sambung/putus lewat garis tidak menggeser apa pun (T-261)

**Berlaku** · 2026-11-20 · melengkapi K-91 (peta) dan mengganti asumsi "menyambung = menata ulang pohon".

- **Sambung lewat garis:** kartu yang di-hover menampilkan titik sambung di sisi yang paling dekat dengan kursor (kanan/kiri/atas/bawah), di **tengah** sisi itu. **Revisi 2026-11-20 (permintaan user):** titik muncul saat pointer berada di mana pun pada sisi itu — pita ≤8 px ke dalam border dan ≤10 px ke luar — bukan hanya di lingkaran 16 px tengah; dan hanya **elemen titik** yang memulai garis. Sisa sisi tetap handle resize, jadi "tarik titik = garis, tarik sisi = resize" bisa diraba tanpa menebak. Menarik titik ke kartu lain menjadikan kartu tujuan **anak** dari kartu sumber; garis boleh keluar-masuk dari sisi mana pun. Sisi asal dan sisi tujuan disimpan per anak di `fungu:project-map:links` (`fungu:project-map:links` berisi `{from:{side,t}, to:{side,t}}`), jadi sambungan lama tanpa data itu tetap tampil kanan→kiri.
- **Satu induk:** menyambung ulang memindahkan induk (anak beserta cabangnya), bukan menambah induk kedua. Menarik garis yang sudah ada ke ruang kosong memutus sambungan; melepasnya di kartu lain memindahkan induk ke kartu itu.
- **Posisi milik user:** menyambung atau memutus **tidak** menggeser kartu mana pun dan **tidak** menggeser kamera. Semua kartu yang sedang tampil dibekukan di posisinya (offset disimpan lewat `freeze.ts`/`useMapFreeze.ts`), dan refit kamera otomatis dilewati (`skipNextFit`). Tata letak otomatis hanya dipakai untuk kartu yang baru lahir (node bebas di titik klik, node di dalam di dekat induk) dan saat user menekan **Rapikan posisi**.
- **Aturan yang diizinkan:** grup→grup, grup→proyek (hanya grup peta), proyek→grup peta, grup→chat yang seproyek. **Ditolak:** lingkaran (induk ada di dalam anak), proyek→proyek, proyek→chat, dan chat sebagai induk. Alasan penolakan muncul sebagai toast, bukan diam.
- **Alasan:** user meminta pembuatan node tidak harus lewat tombol "Bikin node di dalam" dan menegaskan "posisi node harus hak prerogatif user bukan app". Refit kamera dan tata ulang otomatis saat menyambung melanggar itu.
## K-95 · "Rapikan posisi" menata bentuk tanpa mengubah urutan kartu (T-262)

**Berlaku** · 2026-11-20 · menggantikan konsep lama "Rapikan posisi = reset offset ke urutan data".

- **Konsep:** Rapikan hanya mengubah x/y. Urutan saudara (proyek di akar, grup/chat di dalam induk) diambil dari posisi kartu saat itu, lalu disimpan bersama bentuknya; tata letak berikutnya memakai urutan itu, jadi kartu tidak pernah bertukar tempat.
- **Bentuk yang dipakai:** **Rapi** (pohon menyamping yang sekarang), **Bagan** (anak berjajar di bawah induk, garis dari bawah ke atas), **Akar pohon** (induk di kiri atas, anak melangkah ke kanan sambil turun).
- **Tidak dipakai:** bentuk **Chart** (satu kolom per proyek) yang ikut diusulkan di mockup — user menilai bentuk itu sulit karena bukan lagi node dengan garis penghubung.
- **Penyimpanan:** `fungu:project-map:arrange` berisi `{shape, order}` per parent key, bukan offset per kartu. Drag setelahnya tetap disimpan di `fungu:project-map:layout` dan dibuang saat Rapikan diklik.
- **Alasan:** user: "rapihkan itu bukan mengurutkan posisi node … saat user klik rapikan posisi maka ga boleh ada urutan yg berubah. yg berubah cuma x dan y relatif dengan posisi existing sesuai bentuk rapi yg dipilih".

## K-96 · Konflik sinkron upstream diselesaikan semantik, bukan menang satu sisi (revisi K-87)

**Berlaku** · 2026-11-20 · merevisi langkah konflik K-87.

- **Aturan:** setiap konflik saat menyinkronkan `upstream/main` digabung sesuai **tujuan commit** masing-masing sisi. Hasil akhir wajib memuat perubahan Fungu **dan** perubahan upstream. Contoh acuan user: Fungu menambah dukungan model Claude di halaman model, upstream menambah field effort di halaman yang sama → hasilnya halaman model dengan **Claude + effort**, bukan Claude saja atau effort saja.
- **Cara:** lihat konflik dengan basis (`git checkout --conflict=zdiff3`), telusuri riwayat per hunk (`git log -L` + cari `(T-xxx)` untuk sisi Fungu; `git log upstream/main -- <berkas>` untuk sisi upstream), lalu susun ulang sampai kedua niat jalan. Prioritas saat benar-benar bertabrakan: perilaku Fungu yang sudah dipakai user dipertahankan, fitur upstream diambil selama tidak menghapusnya; kalau tidak bisa dipisahkan, **berhenti dan tanya user**.
- **Ditolak:** `git restore --ours` membabi buta untuk semua berkas di daftar patch (aturan lama K-87). Itu membuang bug fix/fitur upstream diam-diam, dan tes Fungu tetap hijau karena tidak menguji fitur upstream.
- **Pengecualian sempit:** `--ours` hanya untuk berkas yang **seluruhnya milik Fungu** — bertanda **baru** di daftar patch (`workspace-map/*`, `fungu-shell/*`, locale/mockup Fungu) — karena upstream tidak punya versi pembanding untuk digabung. Pengecualian ini tetap disebut di catatan merge.
- **Penjaga tetap:** `node scripts/check-fork-patch-files.mjs` wajib lolos sebelum merge; konflik di berkas di luar daftar = patch Fungu belum tercatat, catat dulu. `LICENSE`, `NOTICE.md`, `THIRD-PARTY-NOTICES.md`, dan nama paket `@zcode/*` tetap tidak boleh berubah.
- **Bukti wajib:** setelah resolve, `tsc -b packages/ui`, tes area yang berubah, dan untuk UI uji jendela dev (`scripts/dev-desktop-isolated.ps1`). Catatan merge menyebut hunk Fungu vs upstream; tanpa bukti ini merge belum boleh masuk `main`.
- **Alasan:** user: "supaya di solve sesuai tujuan commitnya bukan buang mentah2. misal fungu update halaman model supaya support claude, lalu zcode update juga halaman model supaya ada field effort. maka keduanya harus di merge jadi claude+effort".

## K-97 · Node peta = proyek ZCode, satu pohon di database ZCode

**Berlaku** · 2026-11-23 · menggantikan K-79. Rincian dan task: [NODE-PROYEK.md](NODE-PROYEK.md) (milestone MN, T-266–T-270).

- **Permintaan user:** peta adalah pengganti side panel ZCode, jadi fiturnya (node, subnode, favorit, folder, dan seterusnya) harus tersambung ke data ZCode, bukan fitur paralel. "Kalau ada konflik dengan database ZCode, update saja databasenya, karena ini Fungu, bukan lagi ZCode."
- **Pemicu:** grup sintetis "Bara" yang diberi folder memunculkan kotak proyek "Bara" kedua saat chat dibuat (dua kotak, dua menu).
- **Dipilih:** setiap node = satu baris `projects`. Pohon disimpan di kolom baru `projects.parent_id`. Node tanpa folder = proyek tanpa root; folder diwariskan dari leluhur terdekat tanpa disimpan. Satu folder hanya boleh menjadi root satu node. Nama unik per induk. Favorit = `projects.pinned` (satu kolom). Chat = task dengan `project_id` node tempatnya. Hapus node = soft-delete subtree.
- **Dibuang tanpa migrasi:** `fungu:project-map:groups` (grup, `chatGroup`, `projectGroup`). Masih tahap development, user tidak butuh data lama.
- **Tetap di `localStorage`:** posisi kartu, kamera, lipat/buka, bentuk rapikan, sisi garis (murni tampilan).
- **Ditolak:** (a) mengubah grup menjadi proyek hanya saat folder disetel, karena masih menyisakan dua jenis kotak; (b) tabel `fungu_nodes` terpisah yang menunjuk ke proyek, karena menghasilkan dua kolom favorit dan dua sumber nama.
- **Batas:** proyek remote tetap di akar; pohon hanya untuk host lokal.

## K-98 · Fungu dibekukan; `main` = ZCode v4.0.0 bersih

**Berlaku** · 2026-11-24 · menggantikan bentuk repo K-71/K-89/K-97 untuk branch `main`.

- **Permintaan user:** setelah Fungu selesai sampai milestone MN, user tidak puas dan menyebut sumber utamanya **bug & keandalan**. "Bikin ulang dari 0" = fork ZCode dimulai ulang **tanpa Fungu sama sekali**, bukan menulis ulang UI di atas tambalan lama.
- **Dipilih:** seluruh Fungu dibekukan di branch `arsip/fungu-2026-11-24` (+ tag `arsip-fungu-2026-11-24`), lalu `main` diganti isi `upstream/main` = ZCode **v4.0.0** (`a4b44451`) dalam satu commit biasa (`e7fc7ebd`). `main` identik dengan upstream; tidak ada satu pun berkas Fungu. Fase sekarang = memakai ZCode bersih untuk menilai keandalannya.
- **Ditolak:** (a) menulis ulang UI Fungu di atas tambalan lama — permukaan bug (671 berkas baru + 120 berkas upstream yang ditambal) tetap ada; (b) force-push/reset paksa `main` — riwayat Fungu harus tetap bisa dibuka; (c) membuang Fungu tanpa arsip.
- **Konsekuensi yang diterima:** aplikasi kehilangan peta node=proyek, dukungan langganan Claude lewat binary `claude`, ikon/judul Fungu, locale Indonesia, dan semua redesign halaman. Semua itu hanya ada di branch arsip.
- **Batas:** bangun ulang Fungu **belum diputuskan**. Jangan menambah kode atau dokumen Fungu ke `main` tanpa keputusan baru dari user. ZCode terpasang dan data user tidak disentuh; installer upstream tidak dibangun karena identitasnya bisa menimpa ZCode terpasang.
- **Bukti:** `git diff upstream/main main` kosong; `pnpm bootstrap` + `pnpm dev:desktop` (profil temp) membuka onboarding "Welcome to ZCode" lalu UI ZCode tanpa peta/logo/locale Fungu; push `main` lolos `verify:pre-push` upstream.
- **Alasan:** user: "lagi2 aku mau bikin ulang dari 0 … fork zcode ulang tanpa ada fungu sama sekali".
