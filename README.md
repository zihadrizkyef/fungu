# Fungu 🍄

<p align="center">
  Bahasa Indonesia | <a href="README.en.md">English</a>
</p>

Fungu adalah workbench coding AI pribadi dengan aplikasi desktop, antarmuka browser, dan agent terminal. Fungu merupakan **fork dari [ZCode](https://github.com/zai-org/ZCode)** (Apache-2.0) yang ditambahi beberapa fitur sendiri. Repo ini berisi klien, layanan backend, UI bersama, serta source Agent CLI dan runtime.

## Hubungan dengan ZCode

- Harness agent (tool, MCP, izin, subagent, todo, hook, skill, plugin, provider) dipakai apa adanya dari upstream. Fungu hanya menambah fitur di atasnya.
- **Basis upstream saat ini: ZCode v4.2.0** (reset bersih 2026-11-24).
- Pekerjaan Fungu sebelum reset (kanvas node tree, integrasi Claude, dan lainnya) disimpan di branch `arsip/fungu-2026-11-24`. Kode Fungu lama sebelum fork ada di branch `legacy-fungu`.
- Nama di kode belum diganti: paket tetap `@zcode/*`, perintah tetap `zcode`, variabel lingkungan tetap `ZCODE_*`, dan folder data tetap `.zcode/`. Dokumen ini memakai nama-nama asli itu karena memang itulah yang berjalan.
- Layanan resmi ZCode (akun, Coding Plan, marketplace plugin resmi, CDN, pembaruan) tetap milik upstream. Fungu tidak mengelola layanan tersebut.

### Fitur tambahan Fungu

**Fungu = ZCode + Project Management + Langganan Claude** ([docs/fungu/](docs/fungu/README.md)). Setiap fitur baru dicatat di tabel ini beserta spesifikasinya di `docs/fungu/` (sesuai aturan "spec dulu" di [AGENTS.md](AGENTS.md)).

| Fitur | Spesifikasi | Status |
| ----- | ----------- | ------ |
| Langganan Claude: chat dengan model Claude lewat Claude CLI milik user (sakelar dan pilihan model di Pengaturan → Model, grup Claude dan effort di composer, antrean dan steer saat giliran berjalan mengikuti Perilaku interaksi) | [docs/fungu/claude-subscription.md](docs/fungu/claude-subscription.md) | Desktop lokal |
| opencode (model gratis): chat dengan model gratis opencode lewat `opencode acp` milik user (grup opencode di pemilih model composer tanpa sakelar, tool dan dialog izin sama seperti chat lain, batal, resume, dan antrean) | [docs/fungu/opencode-subscription.md](docs/fungu/opencode-subscription.md) | Desktop lokal |
| Mesin luar agnostik: Claude CLI dan opencode berbagi registry UI, capability, dan helper runtime, sehingga satu fitur mesin luar cukup ditulis sekali (refaktor bertahap, perilaku tetap) | [docs/fungu/mesin-luar-agnostik.md](docs/fungu/mesin-luar-agnostik.md) | Kode fase A–D selesai; uji jendela lolos (2026-12-07) |
| Effort di semua mesin luar: composer menampilkan tingkat effort model Claude CLI, Qwen, dan opencode (per model, level dibaca dari mesinnya) lewat satu aturan bersama | [docs/fungu/mesin-luar-agnostik.md](docs/fungu/mesin-luar-agnostik.md#effort-capability-effort) |
| Qwen Code CLI: chat dengan model Qwen lewat `qwen --acp` milik user, memakai jembatan mesin luar dan adapter ACP yang sama dengan opencode (grup Qwen CLI di pemilih model composer, sakelar + pilihan model terlihat di Pengaturan → Model, pemilih effort dari `reasoning_effort`, panel kuota langganan reaktif saat kredit habis, tool dan dialog izin sama seperti chat lain, batal, antrean, resume, dan catch-up) | [docs/fungu/qwen-cli.md](docs/fungu/qwen-cli.md) | Desktop lokal (uji penerimaan Q14 2026-12-11) |
| Claude sebagai model: model Claude jadi model biasa di agent ZCode lewat `claude` milik user (login OAuth langganan, tanpa API key), memakai tool, izin, dan subagent ZCode sehingga bisa ganti model di tengah sesi; konsep dari provider `claude-agent` opencode | [docs/fungu/claude-sebagai-model.md](docs/fungu/claude-sebagai-model.md) | Rencana; papan kerja siap |
| Model subagent: tool `Agent` menerima `model` (`providerId/modelId$effort`); agent memilih model dan effort sendiri sesuai task, atau memakai yang kamu sebut, berlaku untuk semua provider di agent ZCode (bukan mesin luar) | [docs/fungu/claude-sebagai-model.md](docs/fungu/claude-sebagai-model.md) | Selesai; uji jendela nyata belum |
| MCP plugin di chat Claude: konektor claude.ai yang belum login tidak lagi menutupi MCP plugin ber-URL sama (mis. Sera-App dari plugin sera-scrum) | [docs/fungu/claude-mcp-konektor.md](docs/fungu/claude-mcp-konektor.md) | Desktop lokal |
| Indikator token Claude: popover context composer menampilkan pemakaian token dan jendela konteks model Claude dari baris `result` CLI, di samping meter kuota langganan | [docs/fungu/indikator-konteks-claude.md](docs/fungu/indikator-konteks-claude.md) | Desktop lokal |
| Fokus (selalu aktif): sidebar hanya berisi project dan chat di daftar fokus; yang dibuat user otomatis masuk, tombol Selesai mengeluarkan chat, dialog Fokus untuk memilih | [docs/project-focus.md](docs/project-focus.md) | Desktop dan Web |
| Kanvas layar utama: kanvas adalah lapisan utama jendela (bukan isi sidebar) dan tidak ada side panel kiri; pojok kiri atas memakai menu profil bawaan ZCode + teks "Fungu" (tanpa toggle sidebar/back-forward), panel chat menjadi kartu mengambang di kanan dengan margin 12 px dan puncak di bawah top overlay (lebar awal 30% jendela, bisa diseret tepi kirinya); node project dan chat berwarna dengan garis, klik chat membuka chat, tombol + di node project membuat chat baru langsung di project itu, klik dua kali project melipat, node bisa diseret dan ukurannya diubah dengan menyeret tepi/sudut, posisi/ukuran/kamera tersimpan, dan tombol X menutup panel chat (kanvas penuh, tanpa node tersorot) dengan animasi lebar yang sama | [docs/fungu/kanvas.md](docs/fungu/kanvas.md) | Desktop lokal (P1) |
| History: riwayat semua chat per project dengan pencarian; klik chat membukanya dan mengembalikannya ke kanvas, "Hide from canvas" menyembunyikan project (menggantikan dialog Fokus) | [docs/fungu/history.md](docs/fungu/history.md) | Desktop dan Web |
| Chat Nanti: chat dan project di kanvas bisa ditandai "Tandai nanti" lewat klik kanan; node tetap tampil tetapi redup (kebutuhan fokus 50%, project meredupkan seluruh klasternya), dan bisa dikembalikan dengan "Resume" | [docs/fungu/chat-nanti.md](docs/fungu/chat-nanti.md) | Desktop dan Web |
| Project ganda: saat tambah project, folder yang sudah dimiliki project aktif lain memunculkan "Project sudah ada" beserta tombol "Gunakan project ini" (langsung difokuskan tanpa mencari di dialog Fokus); menu klik kanan node project di kanvas punya "Hapus project" dengan konfirmasi (hapus lunak, bisa dipulihkan dari Pengaturan → Proyek) | [docs/fungu/proyek-ganda.md](docs/fungu/proyek-ganda.md) | Desktop dan Web |
| Draf prompt: tulis prompt sekarang lalu simpan sebagai draf di bawah project-nya tanpa dijalankan; draf tampil putus-putus di kanvas, klik node = kartu baca yang bisa diedit di samping node, Jalankan menyalin teks/lampiran ke composer chat baru dan draf langsung hilang dari kanvas | [docs/fungu/draft-prompt.md](docs/fungu/draft-prompt.md) | Desktop dan Web |
| Catatan di kanvas: teks bebas milik user tampil sebagai node sticky note (kertas kuning pastel dengan selotip, lipatan sudut, dan miring per catatan — beda UI tegas dari node project/chat), bebas atau menempel ke project dengan garis putus-putus; dibuat dari klik kanan latar/project, diedit inline, diseret/diubah ukurannya, dipindah ke project/kelompok, dihapus dengan Urungkan, membaca tautan dan kotak centang ringan, dan bisa dicari dari Ctrl+K; hanya tersimpan di laptop ini dan tidak pernah dikirim ke agen | [docs/fungu/catatan-kanvas.md](docs/fungu/catatan-kanvas.md) | Desktop lokal |
| Pohon kanvas: kelompok bernama yang bisa bertingkat bebas untuk mengelompokkan project, chat, draf, dan catatan (seret chat ke chat lain atau ke zona yang muncul, centang beberapa node, kotak "Buat kelompok", "Pindahkan ke…"), serta masuk ke satu cabang sehingga yang di luar cabang tidak digambar, menampilkan beberapa project dari cabang berbeda sekaligus (**Tampilkan ini saja**), keluar cabang dengan tahan `Esc`, dengan breadcrumb dan penanda chat luar cabang yang butuh kamu; tersimpan di perangkat | [docs/fungu/pohon-kanvas.md](docs/fungu/pohon-kanvas.md) | Desktop dan Web |
| Kanvas nyaman: `Ctrl+Z` dan tombol Urungkan untuk aksi kanvas, bar bawah Catatan · Chat · Kelompok (klik atau seret), klik dua kali latar atau tempel teks menjadi catatan, ganti nama chat langsung di node, warna catatan dan kelompok, geser dengan tombol tengah atau Spasi, serta project kosong tampil sebagai chip ringkas di bawah kelompoknya | [docs/fungu/kanvas-nyaman.md](docs/fungu/kanvas-nyaman.md) | Desktop dan Web |
| Cari langsung dari kanvas: Ctrl+K memfokuskan project, membuat chat baru di project (Enter pada "Chat baru di …"), dan memilih chat yang menetap di kanvas; mengetik huruf di kanvas membuka palet; dialog Fokus tetap ada | [docs/fungu/cari-langsung-kanvas.md](docs/fungu/cari-langsung-kanvas.md) | Rencana; papan kerja siap |
| Identitas Fungu: semua nama tampilan dan ikon jadi Fungu; Fungu terpasang dan Fungu Dev terpisah (nama, profil, folder data, protokol), dipasang dengan `pnpm fungu:install` | [docs/fungu/identitas-dan-isolasi.md](docs/fungu/identitas-dan-isolasi.md) | Desktop Windows |
| Tema warna Fungu: palet hangat amber-krem dari ikon jamur (brand amber, background krem/gelap hangat, skala warm gray) menggantikan warna biru/monokrom ZCode | [docs/fungu/tema-warna.md](docs/fungu/tema-warna.md) | Desktop dan Web |
| Gaya Racikan: desain milik Fungu sendiri (palet hutan, permukaan timbul, gerak lentur, huruf ramah); cahaya hanya untuk hal yang menunggu user, dan tombol Kirim membuka menu model bila model belum dipilih | [docs/fungu/gaya-racikan.md](docs/fungu/gaya-racikan.md) | Desktop dan Web |
| Composer jamur: baris project menjadi topi sewarna node-nya di kanvas, tombol Kirim tumbuh saat pesan siap, dan jamur Fungu melompat di draf kosong serta di baris "Working" | [docs/fungu/composer-jamur.md](docs/fungu/composer-jamur.md) | Desktop dan Web |
| Auto-claim Coding Plan: banner klaim diklaim otomatis sekali per banner, termasuk saat jendela ditutup ke tray (klaim background di desktop, penanda hasil muncul saat jendela dibuka) | [docs/fungu/auto-claim-langganan.md](docs/fungu/auto-claim-langganan.md) | Desktop dan Web |
| Banner "Voucher claimed": setelah klaim Coding Plan sukses muncul banner penanda di slot sidebar kiri-bawah (bukan dialog hasil); klik di mana saja menutupnya | [docs/fungu/voucher-claimed-banner.md](docs/fungu/voucher-claimed-banner.md) | Desktop dan Web |
| Kuota Claude: meter 5 jam dan mingguan (persen terpakai + waktu reset) di popover context composer, pada slot yang sama dengan kuota GLM | [docs/fungu/kuota-claude.md](docs/fungu/kuota-claude.md) | Desktop lokal |
| Kuota Claude level akun: meter 5 jam/mingguan diambil lewat `claude -p /usage` (tanpa giliran model, tanpa token), sama di semua sesi dan langsung muncul saat app dibuka; hover memperbarui | [docs/fungu/kuota-claude-akun.md](docs/fungu/kuota-claude-akun.md) | Desktop lokal |
| Auto retry error transient: giliran yang gagal karena concurrency/rate limit/jaringan diulang otomatis (5s, 10s, 20s) dengan input yang sama, jadi tidak ada pesan duplikat dan cache prompt tetap terpakai; ada hitung mundur dan tombol Batalkan | [docs/fungu/auto-retry-error.md](docs/fungu/auto-retry-error.md) | Desktop dan Web |
| Lanjut otomatis saat kuota Claude: banner batas 5 jam/mingguan/Opus dengan centang "lanjutkan otomatis"; saat kuota kembali, sesi mengirim satu giliran "continue" sendiri | [docs/fungu/claude-quota-continue.md](docs/fungu/claude-quota-continue.md) | Desktop dan Web |
| Aktivitas subagent Claude: selama subagent bekerja, kartu Agent menampilkan aktivitas live (teks dan tool_use yang dipanggil subagent) dan bisa dibuka untuk melihat riwayatnya, menggantikan kartu diam tanpa transkrip | [docs/fungu/subagent-aktivitas-claude.md](docs/fungu/subagent-aktivitas-claude.md) | Desktop lokal |
| Panel kanan subagent Claude dan opencode: klik kartu Agent membuka transkrip lengkap subagent (teks, thinking, tool, hasil) di panel kanan, read-only, seperti subagent ZCode | [docs/fungu/subagent-panel-claude.md](docs/fungu/subagent-panel-claude.md) | Rencana; papan kerja siap |
| Loading sidebar saat subagent bekerja: baris chat tetap berputar selama subagent-nya masih bekerja (running/waiting/blocked), termasuk setelah giliran utama selesai | [docs/fungu/loading-subagent.md](docs/fungu/loading-subagent.md) | Desktop dan Web |
| Pembaruan otomatis Fungu: chip update di title bar seperti ZCode, feed `latest.yml` dari GitHub Releases Fungu, dipublikasikan tanpa jendela terminal dengan `pnpm fungu:publish` | [docs/fungu/pembaruan-otomatis.md](docs/fungu/pembaruan-otomatis.md) | Desktop Windows |
| Judul sesi dari mesin untuk chat Claude dan opencode: judul diambil dari judul sesi milik mesin itu sendiri (Claude CLI lewat `generate_session_title` dengan `persist`, opencode lewat `session_info_update`), bukan judul buatan Fungu, dan tidak menimpa judul yang sudah diganti user | [docs/fungu/session-title-ai.md](docs/fungu/session-title-ai.md) | Desktop lokal |
| Judul AI langsung: pada sesi provider API-key, judul dari AI menggantikan placeholder potongan prompt selagi jawaban pertama masih berjalan, bukan setelah turn selesai (provider paket akun tetap menunda) | [docs/fungu/session-title-instant.md](docs/fungu/session-title-instant.md) | Desktop dan Web |
| Bunyi kartu pertanyaan: kartu izin/pertanyaan yang baru muncul berbunyi seperti "sesi selesai", termasuk saat jendela Fungu sedang fokus dan saat kartunya ada di chat lain | [docs/fungu/notifikasi-kartu-pertanyaan.md](docs/fungu/notifikasi-kartu-pertanyaan.md) | Desktop dan Web |
| Kartu pertanyaan Claude: tool `AskUserQuestion` dari chat Claude tampil sebagai kartu pertanyaan Fungu dan jawabannya dikirim balik ke CLI, termasuk saat sesi Full access | [docs/fungu/kartu-pertanyaan-claude.md](docs/fungu/kartu-pertanyaan-claude.md) | Desktop lokal |
| Suara notifikasi bisa dipilih: beberapa bunyi bawaan (Pop, Chime, Bubble, Bell) atau file audio milik user sendiri, dengan tombol putar percobaan di Pengaturan → Notifikasi | [docs/fungu/suara-notifikasi.md](docs/fungu/suara-notifikasi.md) | Desktop dan Web |
| Pengaturan notifikasi dan jam tenang: halaman Pengaturan → Notifikasi berisi sakelar notifikasi, bunyi, nada, dan jam tenang (mis. 22:00–07:00) yang membungkam notifikasi sistem dan bunyi, sementara kartu izin/pertanyaan tetap tampil | [docs/fungu/notifikasi-pengaturan.md](docs/fungu/notifikasi-pengaturan.md) | Desktop dan Web |
| Toolbar jendela Fungu: bar 40 px dengan brand berjarak 14 px, breadcrumb proyek › sesi di tengah, dan tombol minimize/maximize/close bergaya caption Windows 11 (46 × 40 px, rata kanan, close merah) | [docs/fungu/toolbar-jendela.md](docs/fungu/toolbar-jendela.md) | Desktop Windows/Linux |
| Markdown di chat: blok kode, kode inline, kutipan, dan daftar bergaya di composer serta dirender di bubble pesan; Enter di dalam blok kode membuat baris baru | [docs/fungu/composer-markdown.md](docs/fungu/composer-markdown.md) | Desktop dan Web |
| Gambar langsung di chat: model tahu chat merender gambar (mis. QR untuk dipindai), tidak lagi membuka photo viewer | [docs/fungu/gambar-di-chat.md](docs/fungu/gambar-di-chat.md) | Desktop dan Web |
| Motion marketing (Remotion): video demo 36 detik (landscape + vertikal) dan sting logo; satu shot peta yang berkembang dari fokus, bekerja (pita cahaya), nanti (redup putus-putus), selesai (node hilang), dan draf (lahir jadi chat) | [docs/fungu/motion-marketing.md](docs/fungu/motion-marketing.md) | Aset desain |
| Batas auto-compact: konteks chat di semua engine (model di ZCode termasuk Claude Agent, Claude CLI, opencode, Qwen CLI) dipadatkan saat melewati batas token (default 400k, dipilih di panel Context atau Pengaturan → Perilaku Agent) agar token lebih hemat | [docs/fungu/batas-auto-compact.md](docs/fungu/batas-auto-compact.md) | Tersedia |
| Mention skill tampil sebagai nama: di kanvas, baris draf, antrean, judul, dan salinan hanya nama skill (ikon dan warna di tampilan, `$nama` di clipboard), tanpa sintaks link dan path; pesan ke model tidak berubah | [docs/fungu/mention-skill-tampil-nama.md](docs/fungu/mention-skill-tampil-nama.md) | Desktop dan Web |
| Esc di panel chat kanvas: tekan `Esc` menghentikan AI, tahan `Esc` 0,6 detik menutup panel (AI tetap jalan) dengan cincin progres di tombol X; menu dan dialog tetap ditutup lebih dulu | [docs/fungu/esc-panel-chat.md](docs/fungu/esc-panel-chat.md) | Desktop |
| Esc menarik pesan yang menunggu disisipkan: pesan yang dikirim saat AI bekerja kembali ke composer (teks, lampiran, kutipan) dan AI tetap jalan; `Esc` berikutnya menghentikan | [docs/fungu/esc-stop-dan-batal-edit.md](docs/fungu/esc-stop-dan-batal-edit.md#esc-menarik-pesan-yang-menunggu) | Desktop dan Web |
| Sesi baru lewat prompt: chat yang dibuat agent (`CreateSession`) langsung tampil di sidebar dan kanvas tanpa dibuka, dan mewarisi level izin, model, serta effort induk (bisa diatur lewat prompt) | [docs/fungu/sesi-baru-ikut-induk.md](docs/fungu/sesi-baru-ikut-induk.md) | Desktop |
| Effort default medium: pilihan model baru dan subagent tanpa akhiran level memakai `medium` (model tanpa `medium` tetap level tertinggi); pilihan tersimpan tidak diubah | [docs/fungu/effort-default.md](docs/fungu/effort-default.md) | Desktop, Web, CLI |
| Animasi composer dan kanvas: banner, antrean, lampiran, tombol Kirim/Stop, serta node dan bar kanvas masuk/keluar dengan halus; mode edit meredupkan giliran yang diedit, menyalakan composer, dan "Batalkan dan edit" juga muncul untuk giliran terhenti yang sudah punya jawaban sebagian | [docs/fungu/animasi.md](docs/fungu/animasi.md) | Desktop dan Web; uji jendela nyata belum |
| Anotasi terbaca di composer: komentar dan kutipan tiap anotasi tampil langsung di atas kotak tulis, bisa diedit di tempat, dan tampil utuh di pesan terkirim | [docs/fungu/anotasi-composer.md](docs/fungu/anotasi-composer.md) | Desktop dan Web |

### Sinkronisasi dengan upstream

Remote `upstream` menunjuk ke `zai-org/ZCode`. Upstream menerbitkan setiap rilis sebagai commit `chore: sync ZCode source vX.Y.Z` di `upstream/main`.

```bash
git fetch upstream
git merge upstream/main
```

Setelah konflik selesai, perbarui baris "Basis upstream saat ini" di atas dan di [README.en.md](README.en.md).

## Inisialisasi

Siapkan Git, Node.js **24.14.0**, dan pnpm **10.33.2**; versi yang berlaku mengikuti [mise.toml](mise.toml). Semua perintah pengembangan dan packaging di bawah dijalankan dari root repo.

```bash
pnpm bootstrap
```

`pnpm bootstrap` memasang dependensi workspace, menyiapkan resource runtime desktop lokal, lalu menjalankan `build:bootstrap`.

Source Agent CLI dan runtime ada di [apps/zcode-cli/](apps/zcode-cli/) sebagai folder biasa, ikut ter-clone bersama repo ini. Tidak perlu menarik atau menginisialisasi Git submodule.

Entry lain sesuai kebutuhan:

| Perintah                       | Kegunaan                                                                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install`                 | Memasang dependensi                                                                                                           |
| `pnpm prepare:desktop-runtime` | Menyiapkan resource runtime desktop, termasuk resource remote secara default                                                  |
| `pnpm prepare:remote-assets`   | Menyiapkan resource runtime remote saja                                                                                       |
| `pnpm bootstrap:with-remote`   | Inisialisasi dependensi serta resource lokal dan remote, lalu build paket terkait berurutan; bundle aplikasi desktop dilewati |
| `pnpm build`                   | Menjalankan skrip build setiap paket workspace secara rekursif, termasuk langkah persiapan resource di dalam paket            |

`bootstrap` default melewati persiapan resource remote, cocok untuk pengembangan desktop lokal. Jalankan perintah persiapan yang sesuai saat memakai workspace remote atau memverifikasi resource rilis remote.

## Pengembangan dan menjalankan

### Desktop

```bash
pnpm dev:desktop

# Memakai lingkungan test
pnpm dev:desktop:test
```

`pnpm dev:desktop` sama dengan `pnpm dev:desktop:prod` dan memakai konfigurasi layanan produksi. Skrip ini menyiapkan resource runtime lokal, mem-build agent desktop, lalu menjalankan Electron dan watcher source.

Gunakan direktori data terpisah lewat `ZCODE_DATA_BASE_DIR` agar data pengembangan tidak tercampur dengan instalasi ZCode/Fungu yang dipakai sehari-hari. Contoh di macOS / Linux:

```bash
ZCODE_DATA_BASE_DIR="$HOME/.fungu-dev-home" pnpm dev:desktop:test
```

Di PowerShell:

```powershell
$env:ZCODE_DATA_BASE_DIR = "$HOME\.fungu-dev-home"; pnpm dev:desktop:test
```

### Fitur remote (SSH/WSL)

Jalankan `pnpm bootstrap:with-remote` dulu untuk menyiapkan resource remote (mock-cdn), lalu `pnpm dev:desktop`. Saat menghubungkan proyek remote, pilih resource "unduh lokal lalu unggah". Di mode pengembangan, resource diambil dari `packages/desktop/mock-cdn` dan hasil build lokal, lalu diunggah ke remote lewat SFTP tanpa mengakses CDN.

### Pengembangan web

Saat mengubah source Web atau backend, pakai mode pengembangan:

```bash
pnpm dev:web

# Menentukan workspace backend (macOS / Linux)
ZCODE_SERVER_WORKSPACE=/path/to/project pnpm dev:web
```

Perintah ini menjalankan dev server Web (default `http://localhost:5173`) dan backend (default `http://localhost:3030`); buka alamat yang pertama di browser. Permintaan `/ws` dan `/api` umum diteruskan ke backend lokal, sedangkan `/api/v1/oauth/token` diteruskan tersendiri ke layanan produk yang sedang dikonfigurasi.

Setelah mengubah source agent, jalankan `pnpm --filter @zcode/cli... build` lalu restart layanan. Untuk memverifikasi paket rilis lengkap, ekstrak dan jalankan sesuai bagian [paket baris perintah zcode](#paket-baris-perintah-zcode).

### Versi baris perintah zcode

Paket rilis baris perintah berisi TUI, Web, dan agent, dan semuanya dijalankan lewat `zcode`: tanpa argumen masuk ke TUI; bila argumen pertama `--web`, yang dijalankan adalah Web; argumen lain diteruskan ke Agent CLI. Kedua mode berjalan di mesin lokal tanpa Electron.

```bash
# Masuk ke antarmuka terminal
zcode

# Menjalankan antarmuka Web
zcode --web

# Menentukan proyek dan port, tanpa membuka browser otomatis
zcode --web --workspace /path/to/project --port 3030 --no-open

# Melihat opsi CLI atau Web
zcode --help
zcode --web --help
```

Mode Web secara default memakai direktori saat ini sebagai workspace, mendengarkan di `127.0.0.1`, tidak memakai token akses, memilih port kosong secara otomatis, dan membuka browser. Buka alamat yang dicetak di terminal; tekan `Ctrl+C` untuk berhenti. Untuk akses dari LAN gunakan `--host 0.0.0.0`; bila mendengarkan di alamat selain lokal, token akses dibuat otomatis, jadi pakai tautan bertoken yang dicetak di terminal. Token bisa ditentukan lewat `--token` atau dimatikan dengan `--no-token`.

Bila entry HTTP layanan Web generik dijalankan langsung, autentikasi API/WebSocket dikonfigurasi lewat `ZCODE_SERVER_AUTH_TOKEN`; bila layanan dibuat lewat API program, gunakan opsi `authToken`.

Cara build ada di bagian packaging di bawah. `pnpm build:zcode` hanya menghasilkan paket rilis dan tidak mengganti `zcode` yang sudah ada di `PATH`. Bila perintah masih menunjuk ke instalasi lama atau folder source lain, periksa dengan `command -v zcode` (macOS / Linux) atau `where.exe zcode` (Windows).

### Pengembangan source CLI

Konfigurasi model, pemanggilan non-interaktif, tool dan ekstensi, evaluasi massal, serta perekaman trajektori CLI dijelaskan di [panduan CLI](apps/zcode-cli/docs/usage/README.md).

Untuk mengembangkan TUI atau agent secara langsung, jalankan entry source:

```bash
pnpm --filter @zcode/cli dev --help
pnpm --filter @zcode/cli dev

# Build CLI beserta dependensi workspace-nya
pnpm --filter @zcode/cli... build
node apps/zcode-cli/packages/cli/dist/zcode.cjs --help
```

Entry ini menjalankan Agent CLI secara langsung, tanpa percabangan `--web` milik paket rilis. Untuk Web pakai `pnpm dev:web`; untuk memverifikasi perintah `zcode` terpadu, pakai `bin/zcode.mjs` hasil ekstraksi di bawah.

### Pengembangan UI Plugin

Lihat [UI Plugin: kemampuan, API, dan debugging](UI_PLUGIN.md) (bahasa Mandarin; versi Inggris di [UI_PLUGIN.en.md](UI_PLUGIN.en.md)). Mulailah dari contoh kolaborasi kanvas Excalidraw untuk memahami instalasi dan pembaruan plugin, API halaman, serta cara debugging bersama host.

Plugin yang dikirim ke repo upstream `zcode-plugins` mengikuti aturan PR upstream; lihat [deklarasi jenis plugin saat mengirim PR](UI_PLUGIN.md#提交-pr-时声明插件类型).

## Konfigurasi

[.env.example](.env.example) di root berisi contoh alamat layanan dan konfigurasi build. Salin ke `.env` bila perlu, dan taruh override lokal di `.env.local`. Lingkungan pengembangan desktop dipilih lewat `dev:desktop:test` / `dev:desktop:prod`.

| Konfigurasi                          | Kegunaan                                                                      |
| ------------------------------------ | ----------------------------------------------------------------------------- |
| `ZCODE_DATA_BASE_DIR`                | Direktori dasar data aplikasi; data ditulis ke `.zcode/` di dalamnya          |
| `ZCODE_SERVER_WORKSPACE`             | Path workspace untuk backend Web                                              |
| `ZCODE_BUILTIN_PROVIDER_CONFIG_FILE` | Path file konfigurasi provider lokal; bila kosong, konfigurasi bawaan dipakai |
| `ZCODE_DIST_BASE_URL`                | Alamat dasar unduhan untuk skrip instalasi baris perintah                     |

Variabel runtime bisa diset langsung di lingkungan perintah. Konfigurasi default yang ikut dirilis bersama klien dijelaskan di [config/README.md](config/README.md).

## Packaging

Cara membuat pernyataan pihak ketiga, alur verifikasi rilis, dan letak pernyataan di dalam paket rilis ada di [third-party/README.md](third-party/README.md).

### Desktop

```bash
pnpm bundle:desktop

# Menentukan platform dan arsitektur CPU target
pnpm bundle:desktop -- --os win --arch x64

pnpm bundle:desktop -- --help
```

Target default adalah macOS arm64, dengan folder keluaran `packages/desktop/dist/`. `--os` mendukung `mac`, `win`, `linux`; `--arch` mendukung `x64`, `arm64`. Packaging dan penandatanganan sungguhan butuh tool dan konfigurasi platform target masing-masing.

Hasil build lokal belum mengganti nama atau ikon aplikasi, jadi aplikasi terpasang masih bernama ZCode. Di macOS, buka DMG lalu seret ZCode ke "Applications". Build lokal tidak ditandatangani; bila macOS memblokirnya saat pertama dibuka, jalankan:

```bash
sudo xattr -rd com.apple.quarantine /Applications/ZCode.app
```

### Paket baris perintah zcode

Entry build-nya `pnpm build:zcode`. Skrip ini mem-build CLI/TUI, backend, dan Web secara berurutan, mengumpulkan library native, worker, dan dependensi runtime TUI, lalu merakit paket rilis. Menjalankan paket rilis tetap butuh Node.js dengan versi sesuai `mise.toml`.

Sebelum packaging, alamat dasar unduhan `ZCODE_DIST_BASE_URL` wajib diset (di `.env`, `.env.local`, atau variabel lingkungan), atau dikirim lewat `--base-url`. Alamat di bawah hanya contoh; ganti dengan alamat hosting sebenarnya saat rilis:

```bash
pnpm build:zcode --base-url https://downloads.example.com/zcode/

# Bila ZCODE_DIST_BASE_URL sudah diset
pnpm build:zcode

# Hanya merakit ulang, memakai hasil build agent, backend, dan Web yang sudah ada
pnpm build:zcode --skip-build

# Melihat opsi versi, folder keluaran, dan lainnya
pnpm build:zcode --help
```

Versi default diambil dari `package.json` root, dengan folder keluaran `dist/zcode/`:

- `releases/<version>/zcode-<version>.tar.gz`: paket runtime.
- `releases/<version>/sha256.txt`: ringkasan checksum.
- `latest.json`, `install.sh`: indeks versi dan skrip instalasi.

Seluruh folder bisa diunggah ke alamat dasar unduhan yang dikonfigurasi. Skrip instalasi mengunduh paket runtime dari alamat itu, memasangnya default ke `~/.zcode/runtime`, dan membuat perintah `zcode` di `~/.local/bin`. Folder instalasi bisa diubah lewat `ZCODE_DIST_HOME`, folder perintah lewat `ZCODE_DIST_BIN_DIR`.

Untuk men-debug paket hasil build secara lokal, ekstrak dan jalankan langsung tanpa mengunggah atau memasang:

```bash
zcode_version=$(node -p "require('./dist/zcode/latest.json').version")
mkdir -p dist/zcode/debug
tar -xzf "dist/zcode/releases/$zcode_version/zcode-$zcode_version.tar.gz" \
  -C dist/zcode/debug
# Menjalankan TUI (default)
node dist/zcode/debug/zcode/bin/zcode.mjs

# Menjalankan Web
node dist/zcode/debug/zcode/bin/zcode.mjs --web \
  --workspace "$PWD" --port 3030 --no-open
```

Buka `http://127.0.0.1:3030` di browser untuk memverifikasi alur lengkap: satu layanan backend yang menyajikan halaman Web sekaligus agent. Port itu harus kosong; bila `pnpm dev:web` sedang berjalan, pakai `--port` lain.

## Struktur repo

| Folder                                               | Tanggung jawab                                                                   |
| ---------------------------------------------------- | -------------------------------------------------------------------------------- |
| `packages/desktop`                                   | Electron Main, Host, Renderer, dan packaging desktop                             |
| `packages/web`                                       | Klien Web                                                                        |
| `packages/server`                                    | Layanan HTTP / WebSocket dan koneksi remote                                      |
| `packages/zcode-server-cli`                          | Menjalankan dan mengelola proses server mandiri                                  |
| `packages/ui`                                        | Komponen React, hooks, dan state Zustand bersama                                 |
| `packages/services`                                  | Layanan bisnis dan persistensi                                                   |
| `packages/shared`, `packages/rpc`, `packages/client` | Protokol dan tipe bersama, framework RPC, SDK klien agent                        |
| `packages/provider`, `packages/provider-node`        | Kemampuan umum provider dan implementasi Node                                    |
| `apps/zcode-cli`                                     | Agent CLI, TUI, runtime, dan tool                                                |
| `scripts`, `config`, `third-party`                   | Skrip build dan pemeliharaan, konfigurasi bawaan, materi pernyataan pihak ketiga |

Aturan untuk agent coding ada di [AGENTS.md](AGENTS.md); aturan desain UI di [DESIGN.md](DESIGN.md).

## Lisensi dan pernyataan

Fungu dirilis di bawah [Apache License 2.0](LICENSE), sama seperti ZCode. Cakupan fitur, risiko eksekusi dan data, serta hak cipta pihak ketiga dijelaskan di [NOTICE.md](NOTICE.md) dan [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). "ZCode" adalah nama produk milik pemegang hak upstream; Fungu bukan produk resmi ZCode.
