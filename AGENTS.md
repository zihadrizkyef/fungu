# Fungu: panduan untuk agent

> **Sejak 2026-11-24 (K-98) branch `main` bukan Fungu lagi.** `main` = ZCode v4.0.0 bersih tanpa satu pun berkas Fungu; panduan ini hanya berlaku di branch `arsip/fungu-2026-11-24`. Jangan menambal Fungu di `main`. Ringkasan: [ARSIP.md](ARSIP.md).

> Berlaku untuk **semua agent** (Claude Code, Codex, opencode, Cursor, Gemini, dan lainnya). `CLAUDE.md` hanya mengimpor file ini.
> Aturan bersama ditulis **di sini**, bukan di file khusus satu tool.

Fungu adalah aplikasi desktop pribadi untuk mengendalikan banyak agent coding sekaligus. Tampilan utamanya **peta node** ala Obsidian Canvas: grup bisa bertingkat, node paling ujung selalu **chat** (satu sesi agent).

Fungu adalah **fork [zai-org/ZCode](https://github.com/zai-org/ZCode)** (Apache-2.0, K-68). Yang ditulis Fungu hanya **lapisan peta/navigasi** dan beberapa patch UI. Harness (tool, MCP, izin, subagent, provider, dll.) dipakai apa adanya dari upstream.

## Dua jalur kerja: pilih dulu, default-nya cepat

**Jalur cepat (default).** Untuk perubahan kecil dan jelas: hapus/pindah/ubah tombol, teks, gaya, perbaiki bug kecil, rapikan kode.
- **Tanpa** task T-xxx, klaim, entri PROGRESS, atau mockup. Tidak perlu membaca TASKS/PROGRESS/FORK.
- Kerjakan langsung, lalu cek seperlunya: typecheck, dan tes yang sudah ada di area itu. **Jangan tulis tes baru** kecuali ada logika baru.
- Kalau mengubah berkas upstream: tetap catat di tabel patch FORK.md (perlu untuk sinkron upstream).
- Commit hanya berkas yang diubah, pesan ringkas tanpa `(T-xxx)`, lalu push. Satu kalimat laporan ke user.
- Kalau ternyata lebih besar dari dugaan, pindah ke jalur penuh.

**Jalur penuh.** Hanya untuk fitur baru, tata letak/alur UI baru, perubahan skema data, perubahan arsitektur, atau pekerjaan beberapa agent paralel. Ikuti "Mulai sesi" dan "Alur kerja satu sesi" di bawah. Jangan pakai jalur penuh hanya karena ragu: tanya user satu kalimat, atau ambil jalur cepat.

## Mulai sesi (jalur penuh; urut, jangan baca lebih dari ini kecuali perlu)

1. File ini.
2. [docs/TASKS.md](docs/TASKS.md): task yang masih terbuka. Task selesai/batal ada di `docs/TASKS-ARSIP.md` (jangan dibaca seluruhnya, cari ID dengan grep).
3. [docs/PROGRESS.md](docs/PROGRESS.md): **3 entri teratas** saja.
4. Kalau task menyentuh kode: [docs/FORK.md](docs/FORK.md), **bagian yang disebut di "Cara baca" di atasnya** saja.
5. Dokumen lain hanya kalau task memintanya. Daftarnya di [docs/README.md](docs/README.md). Sebagian besar isi `docs/` milik upstream ZCode: **abaikan** kecuali task menyentuh fitur itu.

## Di mana kodenya

| Apa | Di mana |
|---|---|
| Kode aplikasi (fork) | `apps/`, `packages/` di branch `main` |
| Peta Proyek milik Fungu | `packages/ui/src/project-sidebar/workspace-map/` |
| Title bar Fungu | `packages/ui/src/fungu-shell/` |
| Teks UI (locale) | `packages/ui/src/i18n/locales/*.ts` |
| Mockup HTML | `design/acuan/` (acuan visual utama: `Fungu Node Tree.html`) |
| Dokumen Fungu | `docs/` (lihat `docs/README.md`) |
| Skrip bantu | `scripts/` |
| **Legacy, jangan ditambah** | `app/` (kode Fungu lama, hanya acuan port kanvas) |

Branch: `main` = tempat menulis. `zcode-fork` = riwayat, jangan ditulis. `legacy-fungu` = hanya dibaca, jangan digabung. Remote `upstream` = `zai-org/ZCode`.

## Perintah harian

| Tujuan | Perintah |
|---|---|
| Jalankan aplikasi (PowerShell) | `.\scripts\dev-desktop-isolated.ps1` — jalan pertama ±8 menit |
| Build installer Fungu (Windows) | `FUNGU_PRODUCT_IDENTITY=1 ZCODE_ENV=production pnpm bundle:desktop -- --os win --arch x64` — hasil di `packages/desktop/dist/`, ±20–40 menit (K-89) |
| Typecheck UI | `node_modules/.bin/tsc -b packages/ui --force` |
| Tes satu berkas | `node_modules/.bin/vitest run --project engineering <path/berkas.test.ts>` |
| Semua tes engineering | `pnpm test:engineering` (tes baru wajib didaftarkan di `scripts/engineering-test-files.json`) |
| Lint / format | `pnpm lint` · `pnpm fmt` |

Jebakan yang paling sering:
- **Jangan pakai `pnpm dev:desktop` polos.** Itu membaca akun ZCode asli user.
- **Build installer gagal di `prepare:agent-bundle` (`Cannot connect to D: resolve failed`)** = GNU tar Git Bash dipakai, bukan `tar.exe` Windows. Taruh `C:\Windows\System32\tar.exe` (bsdtar) di depan `PATH` sebelum build; jangan ubah kode upstream.
- **Sejak v3.18.2 (T-264), `pre-dev` mewajibkan `prepare:windows-runtime-host`** = CMake + Visual Studio 17 2022 (workload C++). Tanpa keduanya `pnpm dev:desktop` dan `.\scripts\dev-desktop-isolated.ps1` berhenti dengan `spawn cmake ENOENT` sebelum jendela terbuka. Pasang CMake + VS Build Tools, atau untuk smoke-test UI saja lewati `ensure-local-runtime-assets` sementara (jangan di-commit); tanpa runtime host sesi chat tidak bisa dijalankan.
- `tsc -p packages/ui/tsconfig.json` selalu gagal (TS6305). Pakai `tsc -b` di atas.
- **Pre-push hook** (`.husky/pre-push` → `scripts/fungu-pre-push.mjs`) memilih tingkat cek dari isi push:
  - **docs**: hanya `docs/`, `design/`, `*.md` → cuma cek worktree bersih. Instan.
  - **cepat** (default, commit tanpa `(T-xxx)`): worktree bersih + lint berkas yang berubah + `architecture:check --changed`.
  - **penuh** (ada commit `(T-xxx)`, merge commit, atau `FUNGU_PUSH_FULL=1`): `verify:pre-push` upstream lengkap.
  - Worktree harus bersih, termasuk berkas yang belum dilacak git. Galat `unmanaged-new-file` = berkas baru di luar modul terdaftar: taruh berkas Fungu baru di `packages/ui/src/fungu/` atau `workspace-map/`, atau tambah path-nya ke pengecualian `fungu-owned-new-files` di `architecture-policy.yaml`. Jangan pakai `--no-verify`.
- Jebakan lain ada di FORK.md § "Jebakan yang sudah ditemui".

## Alur kerja satu sesi (jalur penuh)

1. **Nama sesi:** `T-<nomor> · <judul task>`, misalnya `T-243 · Hapus proyek dari peta`. Judul boleh dipendekkan dari TASKS.md dan ditulis seperti bahasa manusia — tanpa kode tanggal atau nama agent. Sesi yang tidak punya task (riset, diskusi, perbaikan cepat) cukup diberi judul yang menjelaskan pekerjaannya, misalnya `Riset kanvas legacy`.
2. **Pilih task** `todo` di TASKS.md yang semua "Butuh"-nya sudah selesai. Task yang diminta user langsung boleh diambil; tambahkan dulu ke papan. **Jangan ambil task `batal`.**
3. **Klaim sebelum mulai:** baca ulang TASKS.md, ubah status jadi `doing`, isi "Dikerjakan", salin baris ke "Sedang dikerjakan". Kalau sudah diklaim sesi lain, pilih task lain.
4. **Kerjakan.**
   - Jangan menyentuh "Area" milik task `doing` sesi lain tanpa bertanya ke user.
   - Setiap berkas fork yang diubah **wajib** dicatat di tabel "Daftar berkas patch Fungu" di FORK.md, dalam commit yang sama.
5. **Berhenti di tengah:** tetap tulis entri PROGRESS, biarkan task `doing` dengan catatan "lanjut dari: …".
6. **Selesai:**
   - Isi "Hasil", ubah jadi `done`, **pindahkan barisnya ke TASKS-ARSIP.md**, hapus dari "Sedang dikerjakan".
   - Tulis entri baru di **paling atas** PROGRESS.md. Kalau PROGRESS lebih dari 8 entri, pindahkan entri terbawah ke paling atas PROGRESS-ARSIP.md.
   - Keputusan baru → KEPUTUSAN.md. Pekerjaan lanjutan → task baru.
   - **Commit lalu push** (lihat Git).

**Klaim basi:** `doing` lebih dari 2 hari tanpa entri PROGRESS baru. Tanya user dulu sebelum mengambil alih.

## Aturan proyek

**Bahasa (K-69)**
- Teks yang dilihat user → **Bahasa Indonesia** santai dan ramah (label, tombol, pesan galat, placeholder, teks kosong).
- Kode → **Bahasa Inggris** (nama, komentar, nama berkas, nama tes).
- Dokumen dan pesan commit `(T-xxx)` → Bahasa Indonesia.
- Teks upstream yang sudah ada **tidak diterjemahkan**. `app/` dibiarkan apa adanya.

**UI**
- Gaya ramah dan hangat, bukan nuansa "tech CLI". Pakai komponen `@zcode/ui` dan token warna upstream yang sudah ada.
- Perubahan posisi/bentuk dianimasikan halus (±0,4 dtk, easing). Kecuali drag dan scroll-zoom: langsung ikut mouse (K-09).
- **UI baru atau tata letak berubah (jalur penuh): buat/perbarui mockup HTML di `design/acuan/` dulu, tunjukkan ke user, baru tulis komponen.** Perubahan kecil (hapus/ubah tombol, teks, warna) tidak perlu mockup.
- Tema ikut sistem operasi (K-45), tanpa tombol ganti tema. Mockup memasang `data-theme` dari `matchMedia('(prefers-color-scheme: dark)')`.
- Setelah mengubah komponen atau hook React, jalankan `pnpm lint` dan periksa `react/exhaustive-deps` + `react/rules-of-hooks` (aturan upstream, masuk v3.18.2). Jangan matikan aturan atau menambah seluruh objek ke dependency hanya untuk membungkam peringatan; berkas yang diabaikan konfigurasi root diperiksa manual mengikuti [React Hooks 检查](docs/testing/react-hooks-lint.md). Masalah render tetap dibuktikan di jendela nyata.

**Data:** skema database milik upstream. Jangan ubah tabel upstream tanpa alasan kuat; kalau terpaksa, catat di FORK.md.

**Rahasia**
- API key di Windows Credential Manager; database hanya menyimpan `ref_kunci`.
- Jangan tulis kunci asli ke file, log, atau chat. Jangan minta user menempel credential di chat.
- **Langganan Claude** hanya lewat binary `claude` resmi milik user (K-03). Jangan ambil token login, jangan buat alur login sendiri, jangan panggil API dengan kredensial langganan.

**Jangan pakai akun ZCode asli user (T-201)**
- Jalankan/uji Fungu hanya lewat `.\scripts\dev-desktop-isolated.ps1` (data di `%LOCALAPPDATA%\fungu-dev-isolated`), termasuk saat user cuma bilang "jalankan".
- Jendela baru harus menampilkan "Peta masih kosong". Kalau proyek asli user muncul, **hentikan saat itu juga**.
- Kalau meluncurkan Electron sendiri: isolasi `ZCODE_DATA_BASE_DIR`, `ZCODE_DESKTOP_HOME_DIR`, `ZCODE_DESKTOP_USER_DATA_DIR`. Jangan ganti `HOME`/`USERPROFILE` atau `ZCODE_DESKTOP_APPLICATION_NAME` (startup macet).
- Kalau jendela berhenti di layar login ("Welcome to ZCode") — misalnya profil dev baru atau profil terisolasi — UI tetap bisa diuji tanpa kredensial: klik **"Use API key"** lalu **"Skip for now"**.

**Aplikasi lain yang selalu jalan (T-203)**
- **Yang boleh dimatikan/di-restart agent hanya Fungu fork development** (instance dari repo ini).
- Jangan sentuh: SipilOne (`workerd`/`node`, sering pegang port 9229), Fungu Legacy, ZCode terinstal, dan jendela berjudul "ZCode" (bisa jadi aplikasi tempat sesi ini berjalan).
- `Port 5174 is already in use` → instance Fungu dev lama. Cek pemiliknya (`Get-NetTCPConnection -LocalPort 5174` → `Get-CimInstance Win32_Process`), pastikan dari repo Fungu, lalu `taskkill /PID <pid> /T /F`.
- Port CDP: skrip memakai 9239 (`-CdpPort` untuk mengganti). Jangan bunuh pemakai 9229.
- Tanpa CDP, screenshot jendela lewat PowerShell (`GetWindowRect` + `CopyFromScreen`).

**Git (K-14)**
- Pekerjaan selesai **wajib di-commit lalu di-push** ke `origin`, tanpa ditanya lagi. Jalur penuh: satu task = satu commit, pesan `<ringkasan> (T-xxx)`, ikutkan dokumen pendamping. Jalur cepat: pesan ringkas tanpa `(T-xxx)`.
- Push hanya ke branch yang sedang dipakai. Jangan `--force`, jangan tulis ulang riwayat, jangan sentuh branch lain.
- Push gagal → laporkan ke user; commit tetap ada.
- Jangan commit isi `.gitignore` (database, `.env`, kunci, hasil build).
- Sinkron `upstream/main` ke `main` mengikuti [FORK.md § Aturan sinkron](docs/FORK.md#aturan-sinkron) (K-87, K-96, T-175): jalankan `node scripts/check-fork-patch-files.mjs`, merge di cabang integrasi lokal, lalu fast-forward `main`. Jangan rebase atau force-push riwayat `main` yang sudah di-push. **Konflik diselesaikan semantik:** pertahankan niat commit Fungu dan upstream sekaligus (mis. dukungan Claude + field effort di halaman model), jangan buang satu sisi mentah-mentah; `--ours` hanya untuk berkas milik penuh Fungu.
- Jangan sentuh `LICENSE`, `NOTICE.md`, `THIRD-PARTY-NOTICES.md`, jangan ganti nama paket `@zcode/*`, jangan pindah berkas upstream tanpa alasan, jangan tambah folder di root tanpa izin user.
- Fungu karya turunan ZCode: jangan mengaku disponsori Z.ai, jangan hapus pemberitahuan lisensi.

**Legacy `app/`**: aturan strukturnya di [app/README.md](app/README.md). Untuk debug chat di aplikasi lama: `node scripts/bedah-chat.js --daftar` (cara pakai di komentar atas skrip). Isi chat bisa sensitif: rangkum, jangan salin mentah.

## Istilah

| Istilah | Arti |
|---|---|
| Node | Kotak di peta: `grup` atau `chat` |
| Grup | Node berisi node lain |
| Chat | Node paling ujung, satu sesi agent |
| Akar | Node teratas (`parent_id` NULL) |
| Sesi (kerja) | Satu percakapan agent yang mengerjakan proyek ini, misalnya `T-243 · Hapus proyek dari peta` |
| Status chat | `jalan` · `butuh_kamu` · `nunggu` · `beres` · `kendala` |
| Dilipat | Grup yang isinya disembunyikan |
| Fokus hari ini | Hanya menampilkan cabang berbintang |
