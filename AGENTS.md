# Fungu: panduan untuk agent

> File ini berlaku untuk **semua agent**: Claude Code, Codex, opencode, commandcode, Cursor, Gemini, dan lainnya.
> `CLAUDE.md` hanya mengimpor file ini dan menambahkan catatan khusus Claude.
> Aturan bersama ditulis **di sini**, bukan di file khusus satu tool.

Fungu adalah aplikasi desktop pribadi untuk mengendalikan banyak agent coding sekaligus.
Tampilan utamanya berupa kanvas **node tree** seperti Obsidian Canvas:
- grup bisa bertingkat sedalam apa pun;
- node paling ujung selalu **chat** (satu sesi agent).

Proyek ini dikerjakan di banyak sesi, oleh berbagai agent, kadang bersamaan.
Karena itu **dokumen di `docs/` adalah ingatan bersama**, dan tiap agent wajib membaca serta memperbaruinya.

## Arah sekarang (K-68 · T-176, 2026-11-11)

Fungu **bukan lagi aplikasi yang ditulis dari nol.** Sejak K-68 Fungu adalah **fork** dari [zai-org/ZCode](https://github.com/zai-org/ZCode) (Apache-2.0). Yang ditulis sendiri hanya **lapisan navigasi kanvas** (peta proyek); harness — tool, MCP, izin, subagent, todo, hook, skill, plugin, provider, automation — dipakai apa adanya dari upstream.

- **`main` sekarang berisi dokumen Fungu DAN seluruh kode fork** (T-176, merge `zcode-fork` ke `main` pada 2026-11-11; bentuk finalnya dikunci di [K-71](docs/KEPUTUSAN.md#k-71--bentuk-final-repo-main--kode-fork--dokumen-t-176)). Kode aplikasi ada di `packages/` dan `apps/` di branch `main` — bukan lagi di worktree terpisah. Remote `upstream` = `zai-org/ZCode`. Ringkasan konsepnya: [docs/FORK.md](docs/FORK.md#konsep-fungu--zcode-yang-diganti-sebagian).
- **`zcode-fork` adalah riwayat, bukan tempat menulis.** Branch itu menyimpan pangkal upstream + patch Fungu sampai merge T-176 (`b81de9d1`). Jangan menambah commit baru di sana kecuali untuk menyelaraskan upstream (dan itu pun prosedurnya menunggu T-175).
- **`app/` adalah kode lama (legacy).** Perannya cuma **acuan port** logika kanvas (`pohon`, `tata-letak`, `gestur`, `kamera-simpan`, `animasi`). Jangan menambah fitur baru di sana. Rencananya dihapus di task terpisah.
- Riwayat lama utuh di branch `legacy-fungu`. Jangan digabung ke `main`.
- **Baca [docs/FORK.md](docs/FORK.md) sebelum menyentuh kode fork.** Di sana ada peta titik potong navigasi, **daftar berkas patch Fungu**, dan aturan sinkron ke upstream.

## Peta folder

```
Fungu/ (branch main)         ← dokumen Fungu + kode fork ZCode, sejak T-176
├── AGENTS.md        ← panduan semua agent (file ini)
├── CLAUDE.md        ← impor AGENTS.md + catatan khusus Claude
├── README.md        ← pengantar singkat untuk manusia
│
├── apps/            ← KODE APLIKASI (dari upstream): apps/zcode-cli
├── packages/        ← KODE APLIKASI (dari upstream): desktop, ui, services, shared, …
│   └── ui/src/project-sidebar/peta/   ← Peta Proyek milik Fungu (T-172)
│
├── app/             ← LEGACY: kode Fungu lama (Electron + React). Acuan port kanvas; akan dihapus
├── design/          ← helper: mockup HTML (acuan/ = dipakai, arsip/ = referensi lama)
├── docs/            ← helper: visi, arsitektur, keputusan, papan tugas, progres, FORK.md
├── scripts/         ← helper: skrip bantu pengembangan (bukan bagian aplikasi)
└── media/           ← helper: video/gambar demo
```

**Aturan pemisahan:**
- **`app/` hanya berisi kode dan konfigurasi aplikasi.**
  - Strukturnya mengikuti [app/README.md](app/README.md).
  - Folder baru di `app/` harus didaftarkan dulu di sana.
  - Jangan menaruh catatan, mockup, atau skrip bantu di `app/`.
  - Sejak K-68 folder ini **legacy**: aturannya tetap berlaku, tapi isinya tidak dikembangkan lagi.
- **Kode aplikasi ada di `apps/` dan `packages/` di branch `main`.** Aturan strukturnya milik upstream (`architecture-policy.yaml`, `packages/ui/AGENTS.md`); yang Fungu tambahkan harus tercatat di daftar berkas patch `docs/FORK.md`.
- **Folder helper** (`design/`, `docs/`, `scripts/`, `media/`) lebih longgar, tapi tetap rapi. Tiap folder punya README atau tujuan yang jelas.
- **Root sekarang juga berisi berkas milik upstream** (`package.json`, `pnpm-lock.yaml`, `tsconfig*.json`, `vitest.config.ts`, …) karena repo ini adalah fork penuh. Jangan mengubah nama paket `@zcode/*` atau pindah-pindah berkas upstream tanpa alasan. Jangan menambah folder baru di root tanpa persetujuan user.

## Wajib dibaca di awal sesi (urut)

1. File ini.
2. [docs/TASKS.md](docs/TASKS.md): papan tugas, yaitu task apa yang belum, sedang, atau sudah dikerjakan, dan oleh siapa. **Task berstatus `batal` jangan diambil.**
3. [docs/PROGRESS.md](docs/PROGRESS.md): **3 entri teratas** saja, berisi catatan serah-terima dari sesi sebelumnya.
4. [docs/FORK.md](docs/FORK.md): peta fork ZCode — titik potong navigasi, daftar berkas patch Fungu, perintah harian, dan jebakan. Wajib kalau task menyentuh kode aplikasi.
5. Sesuai kebutuhan task:
   - [docs/VISI.md](docs/VISI.md): masalah yang diselesaikan, untuk siapa, dan batasan produk.
   - [docs/ARSITEKTUR.md](docs/ARSITEKTUR.md): arsitektur fork (bagian atas) dan arsitektur Fungu lama sebagai acuan (bagian bawah).
   - [docs/KEPUTUSAN.md](docs/KEPUTUSAN.md): keputusan yang **sudah diambil** beserta alasannya. Jangan diperdebatkan ulang tanpa alasan baru.
   - [design/README.md](design/README.md): mockup mana yang dipakai.
   - [app/README.md](app/README.md): aturan struktur kode **lama**; hanya perlu kalau membaca/menyalin dari `app/`.

## Alur kerja satu sesi

1. **Beri nama sesimu** dengan format `S-<tanggal>-<agent>-<topik>`, misalnya `S-2026-11-03-claude-scaffold` atau `S-2026-11-04-codex-kanvas`. Nama ini dipakai di TASKS.md dan PROGRESS.md.
2. **Pilih task** dari TASKS.md:
   - Statusnya `todo`.
   - Semua task di kolom "Butuh" sudah `done`.
   - Task yang diminta user langsung boleh diambil walau belum ada di papan. Tambahkan dulu ke papan.
3. **Klaim sebelum mulai mengerjakan.**
   - Baca ulang TASKS.md tepat sebelum menulis, karena agent lain mungkin baru saja mengklaim.
   - Ubah status jadi `doing`, isi kolom "Dikerjakan" dengan nama sesimu serta tanggal, lalu salin ke bagian "Sedang dikerjakan".
   - Kalau ternyata sudah diklaim sesi lain, **jangan ikut mengerjakan**. Pilih task lain.
4. **Kerjakan.**
   - Jangan menyentuh file yang sedang jadi bagian task `doing` milik sesi lain. Kolom "Area" di papan menunjukkan file atau folder yang dipakai tiap task.
   - Kalau terpaksa menyentuhnya, tanya user dulu.
   - **Kode aplikasi ditulis di `packages/` / `apps/` di branch `main`**, bukan di `app/` (legacy) dan bukan di `zcode-fork` (riwayat).
   - Setiap berkas fork yang diubah **wajib** dicatat di tabel "Daftar berkas patch Fungu" di [docs/FORK.md](docs/FORK.md), dalam perubahan yang sama. Tanpa itu, sinkron ke upstream berikutnya jadi mimpi buruk.
5. **Kalau berhenti di tengah**, misalnya kehabisan konteks atau user pindah topik:
   - Tetap tulis entri PROGRESS.
   - Biarkan task `doing` dengan catatan "lanjut dari: …".
6. **Selesai:**
   - Ubah status jadi `done`, isi kolom "Hasil", dan hapus task itu dari "Sedang dikerjakan".
   - Tulis entri baru di **paling atas** PROGRESS.md (format ada di file itu).
   - Kalau ada keputusan desain baru, tambahkan ke KEPUTUSAN.md.
   - Kalau ada pekerjaan lanjutan, tambahkan sebagai task baru di TASKS.md.
   - **Commit lalu push** perubahan task ini (kode dan dokumen dalam satu commit di `main`, lihat aturan Git di bawah).

### Klaim yang basi

Task bisa dianggap ditinggalkan kalau memenuhi semua ini:
- statusnya `doing` lebih dari **2 hari**;
- tidak ada entri PROGRESS baru dari sesi pemiliknya.

Sebelum mengambil alih task seperti itu, **tanya user dulu**. Mungkin sesi itu masih berjalan.

## Aturan proyek

- **Bahasa: label UI Indonesia, kode Inggris** (K-69).
  - **Teks yang dilihat user → Bahasa Indonesia yang santai dan ramah.** Berlaku untuk label, tombol, menu, judul, placeholder, pesan galat, teks kosong, dan nama berkas locale Fungu. Jangan mengandalkan teks Inggris bawaan upstream untuk bagian Fungu.
  - **Kode → Bahasa Inggris.** Nama variabel, fungsi, tipe, konstanta, nama berkas, nama tes, dan pesan commit internal ditulis Inggris. Komentar kode juga Inggris, mengikuti surrounding file.
  - **Dokumen → Bahasa Indonesia**, termasuk `docs/`, `AGENTS.md`, entri PROGRESS, dan pesan commit `(T-xxx)`.
  - **Kode di fork ZCode tidak diterjemahkan.** Teks upstream yang sudah ada dibiarkan apa adanya; hanya teks yang Fungu tambah atau ubah yang diterjemahkan ke Indonesia. Nama upstream jangan diganti (lihat aturan Git: jangan mengganti nama paket `@zcode/*`).
  - **Legacy `app/`** dibiarkan seperti apa adanya (campur Indonesia); jangan disapu ulang hanya demi aturan ini.
- **Gaya UI:** ramah dan hangat, bukan nuansa "tech CLI". Acuan visualnya `design/acuan/Fungu Node Tree.html`.
  - Setiap perubahan posisi atau bentuk wajib dianimasikan dengan halus, sekitar 0,4 detik dengan easing.
  - Pengecualian: drag dan scroll-zoom harus langsung mengikuti mouse (K-09).
  - Di dalam fork, komponen yang sudah ada (`@zcode/ui`, Tailwind) dipakai apa adanya; kanvas Fungu menempel sebagai view baru mengikuti token warna upstream supaya tidak terlihat seperti dua aplikasi berbeda.
- **Perubahan UI:** buat atau perbarui mockup HTML di `design/acuan/` dulu, tunjukkan ke user, baru tulis kode komponen.
  - **Tema mengikuti sistem operasi** (K-45): aplikasi dan mockup memakai `prefers-color-scheme`, tanpa tombol ganti tema. Di mockup, pasang `data-theme` dari `matchMedia('(prefers-color-scheme: dark)')` dan dengarkan perubahannya.
- **Struktur data:** skema database adalah **milik upstream** (di fork). Fungu tidak mengubah tabel upstream tanpa alasan kuat, dan kalau terpaksa, perubahannya masuk daftar berkas patch di FORK.md. Skema Fungu lama (`app/src/main/db/schema.sql`) hanya acuan sejarah di branch `legacy-fungu`.
- **Rahasia:**
  - API key disimpan di Windows Credential Manager. Database hanya menyimpan `ref_kunci`.
  - Jangan pernah menulis kunci asli ke file, log, atau chat.
  - Jangan pernah meminta user menempel credential di chat.
- **Jangan pernah menjalankan Fungu (fork) dengan akun/profil ZCode asli user, kecuali user sendiri yang meminta** (T-201).
  - User memakai profil itu untuk ngoding setiap hari; instance lain yang memakainya bisa membuat akunnya hilang.
  - `pnpm dev:desktop` biasa **membaca profil asli** (`~/.zcode`: proyek, sesi, login). Untuk menjalankan atau menguji Fungu, pakai `.\scripts\dev-desktop-isolated.ps1` (data di `%LOCALAPPDATA%\fungu-dev-isolated`). Berlaku juga kalau user cuma bilang "jalankan" atau "buka lagi".
  - Setelah jendela terbuka, profil baru harus menampilkan "Peta masih kosong". Kalau proyek asli user muncul, hentikan saat itu juga.
  - Kalau meluncurkan Electron sendiri (misalnya untuk CDP), isolasi minimal `ZCODE_DATA_BASE_DIR`, `ZCODE_DESKTOP_HOME_DIR`, dan `ZCODE_DESKTOP_USER_DATA_DIR`. Jangan mengganti `HOME`/`USERPROFILE` atau `ZCODE_DESKTOP_APPLICATION_NAME`: startup macet sebelum jendela dibuat.
- **Lingkungan user menjalankan banyak aplikasi sekaligus** (T-203) — sesi agent hampir selalu berjalan sambil aplikasi ini hidup:
  - **SipilOne** (dev server Cloudflare/wrangler; proses `workerd`/`node` sering memegang port 9229);
  - **Fungu Legacy** (proses `Fungu Legacy`);
  - **Fungu fork versi terinstal** (proses `ZCode`, akun ZCode asli user);
  - **Fungu fork development** (instance `pnpm dev:desktop`, proses `electron`/`node` dari repo ini);
  - ZCode Desktop tempat sesi agent sendiri berjalan (proses `electron` berjudul "ZCode").
  - **Satu-satunya yang boleh dimatikan, ditutup, di-restart, atau diotak-atik agent adalah Fungu fork development.** Semua di atas: jangan di-kill, jangan di-restart, jangan disentuh port-nya — meskipun terlihat macet atau menghalangi. Termasuk jendela berjudul "ZCode": itu bisa jadi aplikasi tempat sesi berjalan, bukan Fungu.
  - **Bentrok port saat menjalankan Fungu dev:**
    - `Port 5174 is already in use` (vite renderer) → itu instance Fungu fork dev yang masih hidup; boleh dimatikan. Cek dulu pemilik port (`Get-NetTCPConnection -LocalPort 5174` → `Get-CimInstance Win32_Process`), pastikan command line-nya dari repo Fungu, baru `taskkill /PID <pid> /T /F`.
    - Port CDP dev 9229 sering dipakai SipilOne — **tidak boleh dibunuh**. Jalankan dev lewat `.\scripts\dev-desktop-isolated.ps1` yang menyetel `ZCODE_DEV_CDP_PORT=9239` (ganti `-CdpPort` kalau 9239 dipakai instance Fungu lain).
  - Kalau CDP tidak tersedia, verifikasi visual tetap bisa: screenshot jendela Fungu dev lewat PowerShell (`GetWindowRect` + `CopyFromScreen`) — jangan mematikan aplikasi lain demi screenshot.
- **Debug chat di Fungu lama (legacy — hanya berguna untuk `app/`):** kalau user melaporkan chat bermasalah di **aplikasi versi lama** dan menyebut id atau namanya, jalankan `node scripts/bedah-chat.js <id|nama>` (`--daftar` untuk melihat id). Skrip hanya membaca salinan DB, jadi aman saat aplikasi jalan. Untuk galat proses utama, stderr CLI, dan galat renderer, baca log dengan `node scripts/bedah-chat.js --log [N]` (berkas harian di `%APPDATA%\fungu\logs`, rahasia sudah disamarkan, T-097). Laporan soal tampilan (toast, tombol tidak bereaksi) dilacak lewat jejak UI: laporan chat otomatis menyertakannya, atau `node scripts/bedah-chat.js --ui [N]` (T-111). Aksi UI baru yang rawan ditolak sebaiknya memanggil `jejakUi()` dari `shared/jejak-ui.ts`, berisi angka/boolean saja. Isi chat bisa sensitif: rangkum temuannya, jangan menyalin isi mentah ke dokumen atau commit. Untuk fork, log ada di folder data (`ZCODE_DATA_BASE_DIR` saat dev) dan `packages/desktop/src/renderer` bisa dibuka DevTools-nya.
- **Langganan Claude:** hanya boleh lewat binary `claude` resmi milik user sendiri. Jangan pernah:
  - mengambil token login;
  - membuat alur login sendiri;
  - memanggil API dengan kredensial langganan.

  Lihat [KEPUTUSAN K-03](docs/KEPUTUSAN.md#k-03).
- **Git:** setiap task yang selesai **wajib di-commit lalu di-push** ke `origin` (K-14), tanpa perlu ditanya lagi.
  - Satu task = satu commit. Pesan: `<ringkasan perubahan> (T-xxx)`.
  - Ikutkan perubahan dokumen pendamping (`docs/TASKS.md`, `docs/PROGRESS.md`, `docs/KEPUTUSAN.md`, `docs/FORK.md`) dalam commit yang sama.
  - Push hanya ke branch yang sedang dipakai. Jangan `--force`, jangan menulis ulang riwayat, jangan menyentuh branch lain.
  - Kalau push gagal (tidak ada jaringan, konflik), laporkan ke user: commit tetap ada, push diulang sesi berikutnya.
  - Jangan pernah meng-commit isi `.gitignore` (database, `.env`, kunci, hasil build).
  - **Arah commit:** semuanya di branch `main` (dokumen + kode, sejak T-176). `zcode-fork` tidak ditulis lagi; `legacy-fungu` hanya dibaca.
  - **Sinkron upstream:** prosedur untuk `main` yang sudah berisi kode **belum ditetapkan** (T-175). Sebelum itu, jangan menjalankan rebase/merge `upstream/main` ke `main` tanpa memutuskan dulu, dan jangan menulis ulang riwayat. Jangan menyentuh `LICENSE`, `NOTICE.md`, `THIRD-PARTY-NOTICES.md`, atau mengganti nama paket `@zcode/*`.
  - **Atribusi:** Fungu adalah karya turunan ZCode (Apache-2.0). Jangan mengaku disponsori Z.ai, dan jangan hapus pemberitahuan lisensinya.

## Istilah

| Istilah | Arti |
|---|---|
| **Node** | Kotak di kanvas. Jenisnya `grup` atau `chat`. |
| **Grup** | Node yang berisi node lain, misalnya "Kerjaan Kantor" atau "Olsera POS". |
| **Chat** | Node paling ujung, berisi satu sesi agent. Tidak bisa punya isi. |
| **Akar** | Node teratas (`parent_id` NULL), misalnya "Second Brain". |
| **Sesi (data)** | Baris di tabel `sesi`. Data agent milik satu chat. |
| **Sesi (kerja)** | Satu percakapan agent yang mengerjakan proyek ini, misalnya `S-2026-11-03-claude-scaffold`. |
| **Status chat** | `jalan` (Lagi jalan), `butuh_kamu` (Butuh kamu), `nunggu` (Nunggu), `beres` (Beres), `kendala` (Ada kendala). |
| **Dilipat** | Grup yang isinya disembunyikan dan tampil sebagai pratinjau mini. |
| **Fokus hari ini** | Hanya menampilkan cabang yang ditandai bintang. |
