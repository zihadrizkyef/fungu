# PRD: Paritas Peta + Redesign 10 halaman (milestone MU)

> Dibuat 2026-11-18 oleh `S-2026-11-18-claude-orkestrasi` atas permintaan user. Keputusan payung: **K-90**.
> Dokumen ini adalah "ingatan bersama" untuk semua sesi yang mengerjakan milestone **MU** di [TASKS.md](TASKS.md).
> Aturan repo tetap di [AGENTS.md](../AGENTS.md). Jangan baca dokumen ini seluruhnya kalau task-mu hanya satu bagian: cukup §1, §2, §5, lalu bagian task-mu.

## 1. Tujuan

Dua pekerjaan besar yang harus selesai **tanpa bantuan user**:

1. **Peta (Track A).** Verifikasi semua fitur halaman Peta di aplikasi nyata. Apa pun yang aneh atau salah (UI, UX, perilaku) diperbaiki. Target: Peta fork **terasa sama dengan kanvas Fungu legacy** (tampilan, gestur, alur, animasi, keadaan kosong/galat).
2. **Redesign 10 halaman (Track B).** 10 halaman yang paling sering dibuka user (selain Peta) didesain ulang memakai design system Fungu ([DESIGN-SYSTEM.md](DESIGN-SYSTEM.md)), mockup dulu dengan skill `claude-design`, lalu diterapkan ke komponen.

**Selesai berarti:** semua task MU `done`, tiap perubahan UI punya mockup di `design/acuan/`, sudah dicek di tema terang **dan** gelap di jendela dev, typecheck + tes lulus, commit + push per task.

## 2. Aturan khusus milestone ini (K-90)

- **User tidak me-review mockup di tengah jalan.** Mockup tetap wajib (dibuat dengan skill `claude-design`, disimpan di `design/acuan/`), tapi sesi langsung lanjut ke kode setelah mockup selesai dan dicek sendiri. Langkah "tunjukkan ke user" diganti dengan: buka mockup di browser pane, cek terang + gelap, catat path-nya di PROGRESS.
- **Keputusan desain diambil sendiri** dengan urutan acuan: (1) perilaku/tampilan Fungu legacy, (2) DESIGN-SYSTEM.md, (3) mockup yang sudah ada di `design/acuan/`, (4) memori user: UI minimalis (sedikit teks/ikon/garis, kartu tidak berubah saat hover, opsi berdampingan). Catat pilihan yang tidak jelas di PROGRESS sebagai "keputusan sesi", bukan bertanya.
- **Yang tetap harus berhenti dan ditanyakan** (tulis `blocked` + alasan, lalu lanjut task lain): mengubah skema database upstream, menghapus fitur upstream, sesuatu yang butuh credential, atau perubahan model data (mis. arsip otomatis chat beres, node bebas berisi chat — lihat PETA.md §11 dan K-88).
- **Satu sesi aplikasi dev pada satu waktu.** Port 5174 dan CDP 9239 hanya satu. Task yang menjalankan aplikasi dikerjakan **berurutan**; task yang hanya HTML/dokumen boleh paralel.
- Jalankan aplikasi **hanya** lewat `.\scripts\dev-desktop-isolated.ps1` (T-201). Jangan matikan Fungu legacy, ZCode terinstal, Fungu terpasang (`Fungu Desktop`), atau SipilOne (T-203).
- Fungu legacy boleh **dibuka untuk dibandingkan** (`%LOCALAPPDATA%\Programs\fungu`) hanya bila belum jalan; jangan ubah datanya, jangan matikan bila sudah jalan. Acuan utama tetap kode `app/src/renderer/kanvas/` dan branch `legacy-fungu` (baca saja).
- Teks UI Bahasa Indonesia santai (K-69); kode Bahasa Inggris. Teks upstream yang sudah ada tidak diterjemahkan.
- Gerak: perubahan posisi/bentuk ±0,4 dtk dengan easing; drag/scroll-zoom langsung (K-09); hormati `prefers-reduced-motion`.
- Setiap berkas fork yang diubah dicatat di FORK.md "Daftar berkas patch Fungu", commit yang sama.

## 3. Track A · Peta

**Konteks wajib:** [PETA.md](PETA.md) §2, §8, §9, §11 (selisih yang sudah ditutup T-190–T-195, T-186, T-238).

### T-240 · Audit paritas Peta (tanpa ubah kode komponen)
1. Jalankan jendela dev terisolasi. Isi data uji secukupnya (beberapa proyek, grup bertingkat, ≥10 chat dengan status berbeda) — cukup lewat UI.
2. Uji **setiap** fitur di daftar periksa §3.1 di tema terang dan gelap; screenshot lewat CDP.
3. Bandingkan dengan legacy (kode `app/src/renderer/kanvas/` + `kanvas.css`, dan aplikasi legacy bila bisa dibuka tanpa melanggar §2).
4. Tulis temuan di **PETA.md §12 "Audit paritas 2026-11"**: tiap temuan = gejala, langkah ulang, perilaku legacy (file:baris), tingkat (rusak / beda / poles).
5. Buat **task perbaikan T-24x** di TASKS.md milestone MU, dikelompokkan per area supaya tidak lebih dari ±6 task, masing-masing dengan Area berkas yang jelas dan "Butuh: T-240". Urutkan: rusak → beda → poles.

### 3.1 Daftar periksa Peta
Kamera (geser, zoom roda/pinch/Shift, fit, kamera per tampilan) · kartu akar/grup/proyek/chat (ukuran, isi, pill 5 status, judul placeholder + reveal, redup beres) · garis + panah · lipat/buka + pratinjau mini · klik/klik 2× (latar, kartu proyek, judul chat) · drag kartu + resize 8 sisi · multi-select (Ctrl+klik, kotak seleksi, bilah aksi) · menu ⋯ dan ikon hover · rename inline · hapus/arsip + urungkan · cari Ctrl+K + saringan (Butuh kamu, Fokus hari ini, Tampilan) · breadcrumb / masuk grup · panel "Semua chat" · keadaan kosong (3 varian) · chip folder, token/kuota, badge draf · keyboard (F2, Del, Esc, panah) · skala besar (culling/LOD, ±200 chat) · buka chat dari peta lalu kembali (state tersimpan) · animasi (0,4 dtk, reduced motion) · tema terang/gelap · title bar Fungu di halaman Peta.

### T-24x · Perbaikan (dibuat oleh T-240)
Tiap task: mockup dulu bila mengubah tampilan → kode → tes unit untuk aturan murni (`*.test.ts`, daftarkan di `scripts/engineering-test-files.json`) → cek di jendela dev terang + gelap → perbarui PETA.md §12 (coret temuan yang beres).

## 4. Track B · Redesign 10 halaman

**Konteks wajib:** [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md), `design/acuan/Fungu Design System.html`, skill `claude-design`.

### T-241 · Pilih 10 halaman + brief redesign (hanya dokumen, boleh paralel dengan T-240)
1. Inventaris halaman/layar yang bisa dibuka user di fork (rute `WorkspaceMainView`, dialog besar, panel Pengaturan, dll.). **Peta tidak ikut** (milik Track A).
2. Tentukan **10 halaman tersering dibuka** untuk pemakaian harian Fungu (mengendalikan banyak agent coding). Tidak ada analitik: nilai berdasarkan alur harian (buka peta → buka chat → kirim pesan → tinjau hasil → atur izin/model → kelola proyek → pengaturan). Tulis alasan singkat tiap pilihan.
3. Tulis **docs/REDESIGN-10.md**: per halaman = nama, cara membukanya, komponen/berkas utama (`packages/ui/src/...`), masalah tampilan sekarang terhadap design system, arah redesign (1–3 kalimat), mockup yang sudah ada yang relevan.
4. Buat **task implementasi T-25x** di TASKS.md milestone MU: dua halaman per task (maks 5 task), "Butuh: T-241" + task Track A terakhir (supaya jendela dev tidak dipakai bersamaan). Area berkas jelas dan tidak saling tumpang.

### T-25x · Redesign 2 halaman (dibuat oleh T-241)
1. Skill `claude-design`: mockup `design/acuan/Fungu Redesign - <Halaman>.html` (satu berkas per halaman, `data-theme` dari `matchMedia`).
2. Cek mockup di browser pane, terang + gelap, lalu kembalikan viewport ke desktop.
3. Terapkan ke komponen. **Hanya lapisan tampilan**: token, tata letak, teks Fungu baru, gerak. Fungsi upstream tidak dihapus atau diubah perilakunya. Pakai komponen `@zcode/ui` dan token yang ada (`map-theme.css`/token upstream); token baru dicatat di DESIGN-SYSTEM.md.
4. Typecheck `tsc -b packages/ui --force`, tes yang terdampak, cek di jendela dev terang + gelap.
5. Perbarui REDESIGN-10.md (status halaman) dan `design/README.md`.

## 5. Orkestrasi

- Sesi `S-2026-11-18-claude-orkestrasi` adalah **orkestrator**: memulai sesi per task, memeriksa hasil (commit, diff, PROGRESS), lalu memulai sesi berikutnya. Orkestrator tidak menulis kode komponen.
- Urutan: **T-240 ∥ T-241** → T-24x berurutan → T-25x berurutan. Satu sesi = satu task (boleh dua task kecil yang areanya sama).
- Setiap sesi menutup task sesuai AGENTS.md (Hasil, arsip, PROGRESS, commit, push) dan **tidak memulai sesi lain**. Laporan akhir sesi berisi: task, commit hash, mockup yang dibuat, hal yang `blocked`.
- Sesi yang berjalan paralel di checkout yang sama: `git add` dan `git commit` **hanya dengan path miliknya** (`git commit -- <path…>`); edit TASKS.md/PROGRESS.md tepat sebelum commit setelah membaca ulang. Kalau `index.lock` terkunci, tunggu lalu ulangi.
- Akhir milestone: orkestrator menjalankan typecheck + `pnpm test:engineering`, menyalakan aplikasi dev untuk user, dan menulis ringkasan di PROGRESS.
