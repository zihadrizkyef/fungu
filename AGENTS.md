# Fungu: panduan untuk agent

> File ini berlaku untuk **semua agent**: Claude Code, Codex, opencode, commandcode, Cursor, Gemini, dan lainnya.
> `CLAUDE.md` hanya mengimpor file ini dan menambahkan catatan khusus Claude.
> Aturan bersama ditulis **di sini**, bukan di file khusus satu tool.

Fungu adalah aplikasi desktop pribadi (Electron) untuk mengendalikan banyak agent coding sekaligus.
Tampilan utamanya berupa kanvas **node tree** seperti Obsidian Canvas:
- grup bisa bertingkat sedalam apa pun;
- node paling ujung selalu **chat** (satu sesi agent).

Proyek ini dikerjakan di banyak sesi, oleh berbagai agent, kadang bersamaan.
Karena itu **dokumen di `docs/` adalah ingatan bersama**, dan tiap agent wajib membaca serta memperbaruinya.

## Peta folder

```
Fungu/
├── AGENTS.md        ← panduan semua agent (file ini)
├── CLAUDE.md        ← impor AGENTS.md + catatan khusus Claude
├── README.md        ← pengantar singkat untuk manusia
│
├── app/             ← APLIKASI. Struktur ketat, lihat app/README.md
│   ├── src/main/        proses utama Electron: db/, agent/, ipc/, rahasia/, notif/
│   ├── src/preload/     jembatan aman main ↔ renderer
│   ├── src/renderer/    UI React: kanvas/, chat/, pengaturan/, tema/
│   └── tests/
│
├── design/          ← helper: mockup HTML (acuan/ = dipakai, arsip/ = referensi lama)
├── docs/            ← helper: visi, arsitektur, keputusan, papan tugas, progres
├── scripts/         ← helper: skrip bantu pengembangan (bukan bagian aplikasi)
└── media/           ← helper: video/gambar demo
```

**Aturan pemisahan:**
- **`app/` hanya berisi kode dan konfigurasi aplikasi.**
  - Strukturnya mengikuti [app/README.md](app/README.md).
  - Folder baru di `app/` harus didaftarkan dulu di sana.
  - Jangan menaruh catatan, mockup, atau skrip bantu di `app/`.
- **Folder helper** (`design/`, `docs/`, `scripts/`, `media/`) lebih longgar, tapi tetap rapi. Tiap folder punya README atau tujuan yang jelas.
- **Root hanya berisi file panduan** (AGENTS, CLAUDE, README) dan nanti konfigurasi repo (`.gitignore`, `.editorconfig`).
  - `package.json` dan sejenisnya tinggal di `app/`.
  - Jangan menambah folder baru di root tanpa persetujuan user.

## Wajib dibaca di awal sesi (urut)

1. File ini.
2. [docs/TASKS.md](docs/TASKS.md): papan tugas, yaitu task apa yang belum, sedang, atau sudah dikerjakan, dan oleh siapa.
3. [docs/PROGRESS.md](docs/PROGRESS.md): **3 entri teratas** saja, berisi catatan serah-terima dari sesi sebelumnya.
4. Sesuai kebutuhan task:
   - [docs/VISI.md](docs/VISI.md): masalah yang diselesaikan, untuk siapa, dan batasan produk.
   - [docs/ARSITEKTUR.md](docs/ARSITEKTUR.md): stack, cara memanggil Claude CLI, model data, provider.
   - [docs/KEPUTUSAN.md](docs/KEPUTUSAN.md): keputusan yang **sudah diambil** beserta alasannya. Jangan diperdebatkan ulang tanpa alasan baru.
   - [design/README.md](design/README.md): mockup mana yang dipakai.
   - [app/README.md](app/README.md): aturan struktur kode, wajib kalau menyentuh `app/`.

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
5. **Kalau berhenti di tengah**, misalnya kehabisan konteks atau user pindah topik:
   - Tetap tulis entri PROGRESS.
   - Biarkan task `doing` dengan catatan "lanjut dari: …".
6. **Selesai:**
   - Ubah status jadi `done`, isi kolom "Hasil", dan hapus task itu dari "Sedang dikerjakan".
   - Tulis entri baru di **paling atas** PROGRESS.md (format ada di file itu).
   - Kalau ada keputusan desain baru, tambahkan ke KEPUTUSAN.md.
   - Kalau ada pekerjaan lanjutan, tambahkan sebagai task baru di TASKS.md.
   - **Commit lalu push** perubahan task ini (lihat aturan Git di bawah).

### Klaim yang basi

Task bisa dianggap ditinggalkan kalau memenuhi semua ini:
- statusnya `doing` lebih dari **2 hari**;
- tidak ada entri PROGRESS baru dari sesi pemiliknya.

Sebelum mengambil alih task seperti itu, **tanya user dulu**. Mungkin sesi itu masih berjalan.

## Aturan proyek

- **Bahasa:**
  - Dokumen, label UI, dan komentar kode memakai Bahasa Indonesia yang santai dan ramah.
  - Nama variabel, fungsi, dan tabel boleh campur, ikuti yang sudah ada. Contoh: tabel `node` dan `sesi`, kolom `parent_id`.
- **Gaya UI:** ramah dan hangat, bukan nuansa "tech CLI". Acuan visual utamanya adalah `design/acuan/Fungu Node Tree.html`.
  - Setiap perubahan posisi atau bentuk wajib dianimasikan dengan halus, sekitar 0,4 detik dengan easing.
  - Pengecualian: drag dan scroll-zoom harus langsung mengikuti mouse (K-09).
- **Perubahan UI:** buat atau perbarui mockup HTML di `design/acuan/` dulu, tunjukkan ke user, baru tulis kode komponen.
  - **Tema mengikuti sistem operasi** (K-45): aplikasi dan mockup memakai `prefers-color-scheme`, tanpa tombol ganti tema. Di mockup, pasang `data-theme` dari `matchMedia('(prefers-color-scheme: dark)')` dan dengarkan perubahannya.
- **Struktur data:** sumber kebenarannya adalah `app/src/main/db/schema.sql`. Kalau mengubah tabel, perbarui file itu dan bagian model data di ARSITEKTUR.md dalam perubahan yang sama.
- **Rahasia:**
  - API key disimpan di Windows Credential Manager. Database hanya menyimpan `ref_kunci`.
  - Jangan pernah menulis kunci asli ke file, log, atau chat.
  - Jangan pernah meminta user menempel credential di chat.
- **Debug chat di Fungu:** kalau user melaporkan chat bermasalah dan menyebut id atau namanya, jalankan `node scripts/bedah-chat.js <id|nama>` (`--daftar` untuk melihat id). Skrip hanya membaca salinan DB, jadi aman saat aplikasi jalan. Untuk galat proses utama, stderr CLI, dan galat renderer, baca log dengan `node scripts/bedah-chat.js --log [N]` (berkas harian di `%APPDATA%\fungu\logs`, rahasia sudah disamarkan, T-097). Laporan soal tampilan (toast, tombol tidak bereaksi) dilacak lewat jejak UI: laporan chat otomatis menyertakannya, atau `node scripts/bedah-chat.js --ui [N]` (T-111). Aksi UI baru yang rawan ditolak sebaiknya memanggil `jejakUi()` dari `shared/jejak-ui.ts`, berisi angka/boolean saja. Isi chat bisa sensitif: rangkum temuannya, jangan menyalin isi mentah ke dokumen atau commit.
- **Langganan Claude:** hanya boleh lewat binary `claude` resmi milik user sendiri. Jangan pernah:
  - mengambil token login;
  - membuat alur login sendiri;
  - memanggil API dengan kredensial langganan.

  Lihat [KEPUTUSAN K-03](docs/KEPUTUSAN.md#k-03).
- **Git:** setiap task yang selesai **wajib di-commit lalu di-push** ke `origin` (K-14), tanpa perlu ditanya lagi.
  - Satu task = satu commit. Pesan: `<ringkasan perubahan> (T-xxx)`.
  - Ikutkan perubahan dokumen pendamping (`docs/TASKS.md`, `docs/PROGRESS.md`, `docs/KEPUTUSAN.md`) dalam commit yang sama.
  - Push hanya ke branch yang sedang dipakai. Jangan `--force`, jangan menulis ulang riwayat, jangan menyentuh branch lain.
  - Kalau push gagal (tidak ada jaringan, konflik), laporkan ke user: commit tetap ada, push diulang sesi berikutnya.
  - Jangan pernah meng-commit isi `.gitignore` (database, `.env`, kunci, hasil build).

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
