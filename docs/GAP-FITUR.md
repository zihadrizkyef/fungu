# Daftar gap fitur: ZCode vs Fungu

> **ARSIP — jangan dipakai lagi sejak K-68 (2026-11-10).** Daftar ini membandingkan Fungu lama dengan ZCode untuk **meniru** fiturnya satu per satu. Arah itu dibatalkan: Fungu sekarang **fork** ZCode, jadi gap-nya nol untuk semua fitur harness (lihat [FORK.md](FORK.md)). Semua task yang lahir dari daftar ini sudah ditandai `batal` di [TASKS.md](TASKS.md). Dokumen disimpan hanya sebagai catatan sejarah dan untuk mencari tahu fitur mana yang dulu pernah diputuskan (K-xx).

Dibuat 2026-11-09 oleh `S-2026-11-09-claude-gapzcode` (T-124). Sumbernya inventaris kode dan dokumen repo [ZCode](https://github.com/zai-org/ZCode) v3.17.2, lalu dicocokkan dengan Fungu (kode `app/src`, `docs/KEPUTUSAN.md`, `docs/TASKS.md`). Fitur **ditiru, bukan disalin kodenya** (lisensi).

**Cara pakai (dibalik):** semua fitur berlabel **belum** dan **sebagian** dianggap **dikerjakan**. Kamu cukup mencentang kolom `Jangan` (`[x]`) untuk fitur yang **tidak** kamu mau. Baris berlabel ada/sengaja-tidak diberi `–` karena tidak perlu dipilih. Belum ada task yang dibuat; task dibuat setelah kamu selesai mencoret.

**Label:**

- **ada**: Fungu sudah punya padanannya.
- **sebagian**: ada, tapi lebih sempit dari ZCode (lihat catatan).
- **belum**: belum ada dan tidak ada keputusan yang melarang.
- **sengaja-tidak**: bertentangan dengan keputusan yang sudah diambil (K-xx), atau hanya masuk akal untuk layanan ZCode sendiri. Tidak ditawarkan kecuali kamu mau membuka keputusannya lagi.

**Catatan jujur soal akurasi:**

- Label dicek lewat grep dan baca kode, belum dijalankan di aplikasi. Beberapa label "belum" yang saya cek ulang sendiri: tray, jaga-bangun, mulai otomatis, auto-update, cari-dalam-halaman, Esc untuk stop, ingat chat terakhir (semuanya memang tidak ada di `app/src`).
- Fitur CLI Claude seperti hook, MCP, dan plugin sebenarnya **tetap jalan** karena `claude` yang menjalankannya. Yang belum ada hanya layar untuk melihat dan mengelolanya, jadi saya beri label "belum" untuk UI-nya.
- Terminal: K-59 hanya menolak terminal `claude` di node chat. Terminal biasa belum pernah diputuskan, jadi ditandai "belum".
- K-08 (tanpa panel kiri) dan K-21 (satu aside kanan) tidak melarang fitur pane samping secara eksplisit, tapi cara tampilnya perlu dibicarakan dulu (mockup).

---

## A. Komposer (kotak tulis)

| #   | Fitur                                                          | Label         | Catatan                                                                                                                            | Jangan |
| --- | -------------------------------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------ |
| A01 | Draf pesan belum terkirim tersimpan per chat                   | ada           | T-127: draf per chat di `localStorage`, dibuang saat terkirim, kedaluwarsa 30 hari (K-61). Badge draf di kartu kanvas belum dibuat | \[ ]   |
| A02 | Riwayat prompt dengan panah atas                               | ada           | T-127: 30 prompt terakhir per chat, bertahan setelah restart (K-61)                                                                | \[ ]   |
| A03 | Fokus otomatis ke kotak tulis saat chat dibuka                 | ada           | T-127: kotak tulis fokus dengan caret di ujung; tidak mencuri fokus bila ada lapisan terbuka                                       | \[ ]   |
| A04 | Esc menghentikan agent                                         | ada           | T-127: Esc berlapis — lapisan dulu, lalu hentikan agent (K-61)                                                                     | \[ ]   |
| A05 | Pintasan kirim/baris baru bisa diatur                          | belum         | Sekarang tetap: Enter, Shift+Enter, Ctrl+Enter                                                                                     | \[x]   |
| A06 | Placeholder berubah sesuai keadaan (baru/lanjut/antre)         | sebagian      | Hanya petunjuk di bawah kotak yang berubah                                                                                         | \[x]   |
| A07 | Enhance prompt (rapikan draf lewat model)                      | belum         | Tombol sebelum kirim                                                                                                               | \[x]   |
| A08 | Kartu saran prompt di chat kosong                              | ada           | T-128: 4 kartu saran, versi ada/tanpa folder kerja                                                                                 | \[ ]   |
| A09 | Input suara                                                    | belum         | Di ZCode pun belum terpasang; nilai rendah                                                                                         | \[x]   |
| A10 | Antre pesan saat agent jalan                                   | ada           | K-40                                                                                                                               | –      |
| A11 | Sisip/steer pesan ke giliran berjalan                          | ada           | Ctrl+Enter, hanya jalur CLI Claude (K-40)                                                                                          | –      |
| A12 | Ubah/hapus item antrean                                        | ada           |                                                                                                                                    | –      |
| A13 | Antrean ditahan saat Stop/galat + tombol lanjut                | ada           |                                                                                                                                    | –      |
| A14 | Urutkan antrean dengan seret                                   | ada           | T-128: pegangan seret + Alt+↑/↓ untuk papan ketik                                                                                  | \[ ]   |
| A15 | Konfirmasi "hapus antrean?" saat kirim biasa di tengah antrean | ada           | T-128: dialog "Hapus N pesan antrean?", juga saat kirim biasa di tengah antrean (K-62)                                             | \[ ]   |
| A16 | Pengaturan mode tindak lanjut bawaan (antre vs sisip)          | ada           | T-128: chip Enter Antre/Sisip per chat; provider non-Claude: Sisip mati (K-62)                                                     | \[ ]   |
| A17 | Antrean bertahan setelah restart                               | sengaja-tidak | K-40: antrean hanya di memori                                                                                                      | –      |
| A18 | Banner "pesan gagal terkirim, kirim ulang"                     | ada           | T-128: banner kirim ulang + salin; galat dari agent sendiri masuk T-136                                                            | \[ ]   |

### Lampiran dan konteks

| #   | Fitur                                                         | Label | Catatan                                                                                                           | Jangan |
| --- | ------------------------------------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------- | ------ |
| A20 | Tempel gambar dari papan klip                                 | ada   | K-51                                                                                                              | –      |
| A21 | Tombol klip + seret-lepas berkas, batas jelas                 | ada   | 10 berkas, 12 MB                                                                                                  | –      |
| A22 | Pratinjau gambar lampiran (zoom)                              | ada   | T-118                                                                                                             | –      |
| A23 | Pratinjau lampiran PDF/video/teks                             | ada   | T-129: PDF (penampil Chromium, `plugins: true`), video, teks. Lampiran yang sudah terkirim belum bisa dipratinjau | \[ ]   |
| A24 | Teks panjang yang ditempel jadi lampiran "Teks tempelan"      | ada   | T-129: >1.200 karakter atau >30 baris, jadi chip bernama yang bisa diganti (K-63)                                 | \[ ]   |
| A25 | Mention berkas dengan `@`                                     | ada   | K-57                                                                                                              | –      |
| A26 | Menu `/` perintah dan skill                                   | ada   | K-57; hanya jalur Claude                                                                                          | –      |
| A27 | Menu `#` sisipkan chat/sesi lain, `$` skill                   | ada   | T-130: `#` rujukan chat (judul + ID, isi tidak dikirim), `$` skill (K-64)                                         | \[ ]   |
| A28 | Mention subagent/plugin terpisah di menu                      | ada   | T-130: `@` bergrup Berkas/Subagent/Plugin, dari `initialize` CLI (K-64)                                           | \[ ]   |
| A29 | Kutip potongan teks percakapan ke komposer ("tambah ke chat") | ada   | T-129: maks 8 kutipan, jadi blok Markdown saat dikirim; belum ada pilih teks lewat papan ketik (K-63)             | \[ ]   |
| A30 | Chip konteks dari komentar kode / elemen web                  | belum | Menunggu fitur sumbernya (D, F)                                                                                   | \[ ]   |
| A31 | Seret berkas dari pohon berkas jadi mention                   | belum | Menunggu pohon berkas (E)                                                                                         | \[ ]   |

### Model, effort, mode, konteks

| #   | Fitur                                                  | Label | Catatan                                                                                        | Jangan |
| --- | ------------------------------------------------------ | ----- | ---------------------------------------------------------------------------------------------- | ------ |
| A40 | Pilih model, sumber AI, effort di komposer             | ada   | K-38, K-50                                                                                     | –      |
| A41 | Pilih mode izin termasuk Plan di komposer              | ada   | K-49, K-56                                                                                     | –      |
| A42 | Cari model di dalam daftar                             | ada   | T-131: kolom cari di dropdown model (K-65)                                                     | \[ ]   |
| A43 | Catatan "model diganti dari X ke Y" di percakapan      | ada   | T-131: catatan "Model diganti dari X ke Y" sebagai event `sistem`, ikut tersimpan (K-65)       | \[ ]   |
| A44 | Pengaman ganti model saat konteks hampir penuh         | ada   | T-131: peringatan di 80%, "Tetap ganti" diblokir di atas 95% (K-65)                            | \[ ]   |
| A45 | Indikator pemakaian jendela konteks (persen + rincian) | ada   | T-131: persen + rincian token dari `usage` CLI; chip token kepala panel dilebur ke sini (K-65) | \[ ]   |
| A46 | Kuota paket langganan                                  | ada   | Chip kuota di bar atas (K-27)                                                                  | –      |

## B. Pesan di percakapan

| #   | Fitur                                                          | Label         | Catatan                                                        | Jangan |
| --- | -------------------------------------------------------------- | ------------- | -------------------------------------------------------------- | ------ |
| B01 | Edit pesan terkirim                                            | belum         | Salah satu contoh dari user. Tidak ada keputusan yang melarang | \[ ]   |
| B02 | Ulangi/regenerasi giliran (retry)                              | belum         |                                                                | \[ ]   |
| B03 | Fork percakapan dari satu pesan                                | belum         | Bisa jadi node anak di kanvas                                  | \[ ]   |
| B04 | Rewind percakapan ke titik pesan                               | sengaja-tidak | ZCode sendiri sudah menurunkan tombolnya                       | –      |
| B05 | Salin pesan (user/asisten)                                     | belum         | Yang ada: salin blok kode, tabel, ID chat                      | \[ ]   |
| B06 | Waktu pesan dan durasi "bekerja selama 2m"                     | belum         |                                                                | \[ ]   |
| B07 | Peta navigasi giliran (lompat ke pertanyaan ke-N)              | belum         |                                                                | \[ ]   |
| B08 | Cari di dalam satu percakapan                                  | belum         | Ctrl K hanya lintas chat                                       | \[ ]   |
| B09 | Muat pesan lama bertahap (chat sangat panjang)                 | belum         | Sekarang semua event dimuat sekali                             | \[ ]   |
| B10 | Ingat posisi gulir per chat                                    | belum         | Gulir tidak direbut saat membaca sudah ada (T-114)             | \[ ]   |
| B11 | Suka/tidak suka pada pesan                                     | belum         | Nilai rendah untuk satu pengguna                               | \[x]   |
| B12 | Markdown, tabel (salin/CSV), kode (salin), rumus, Mermaid      | ada           | K-32..K-41                                                     | –      |
| B13 | Gambar di jawaban: galeri, zoom, unduh                         | ada           | K-37                                                           | –      |
| B14 | Tautan berkas bisa diklik, buka di editor                      | ada           | K-36                                                           | –      |
| B15 | Thinking terlipat                                              | sebagian      | Belum ada lama berpikir dan lipat otomatis saat selesai        | \[ ]   |
| B16 | Teks bertahap saat streaming, markdown setengah jadi dirapikan | ada           | K-34                                                           | –      |
| B17 | Kartu tool lipat dengan renderer khusus per tool               | sebagian      | Fungu: kartu generik + label per tool umum                     | \[ ]   |
| B18 | Kartu hasil WebSearch                                          | sebagian      | Jatuh ke kartu generik                                         | \[ ]   |
| B19 | Pratinjau input tool yang datang bertahap                      | belum         | Kartu muncul setelah blok lengkap                              | \[ ]   |
| B20 | Kartu diff per edit                                            | ada           | T-101                                                          | –      |
| B21 | Ringkasan berkas berubah per giliran (+/− per berkas)          | belum         |                                                                | \[ ]   |
| B22 | Urungkan perubahan berkas satu giliran (rewind berkas)         | belum         | Perlu checkpoint berkas                                        | \[ ]   |
| B23 | Banner galat kaya (detail, salin, aksi ganti model/coba lagi)  | sebagian      | Hanya kartu login Claude (K-54)                                | \[ ]   |
| B24 | Banner "proses agent terputus" + coba lagi                     | belum         |                                                                | \[ ]   |
| B25 | Penanda "konteks diringkas" di percakapan                      | belum         | Event compaction belum ditampilkan                             | \[ ]   |

## C. Izin, tool, agent

| #   | Fitur                                                                | Label    | Catatan                                           | Jangan |
| --- | -------------------------------------------------------------------- | -------- | ------------------------------------------------- | ------ |
| C01 | Mode izin (Auto, Manual, Terima edit, Plan, Bypass)                  | ada      | K-49, K-52, K-56                                  | –      |
| C02 | Dialog izin Boleh / Jangan dulu                                      | ada      | K-48                                              | –      |
| C03 | "Selalu izinkan" dari saran CLI | penuh | K-49; kini juga tombol "Selalu izinkan (chat ini)" di kartu izin (T-137) | [x] |
| C04 | Aturan izin tersimpan per proyek | penuh | Tabel `aturan_izin` per folder kerja; kelola lewat dialog dari kartu izin (T-137) | [x] |
| C05 | Lihat/kelola daftar aturan izin | penuh | Dialog "Kelola aturan izin proyek" dari kartu izin (T-137) | [x] |
| C06 | Izin baca gambar di luar folder kerja | ada | K-39 | – |
| C07 | Peringatan perintah berbahaya (rm -rf dll) | penuh | Daftar pola di `shared/izin-aturan.ts`; kartu merah + tombol "Tetap bolehkan" (T-137) | [x] |
| C08 | Lencana asal permintaan izin (subagent vs utama) | sebagian | "Diizinkan otomatis · aturan proyek/sesi" (T-137); asal subagent vs utama belum | [x] |
| C09 | Folder tambahan yang diizinkan (`--add-dir`) | belum | Folder kerja dikunci per chat (K-53); ditunda dari lingkup T-137 | [ ] |
| C10 | Sandbox eksekusi tool | belum | Ditunda dari lingkup T-137, jadi task baru | [ ] |
| C11 | Panel progres Todo dari agent | belum | TodoWrite tampil sebagai kartu generik | [ ] |
| C12 | Persetujuan rencana (ExitPlanMode) dengan pratinjau + catatan revisi | belum    | Sekarang kartu izin generik                       | \[ ]   |
| C13 | Lihat rencana lengkap di panel samping                               | belum    |                                                   | \[ ]   |
| C14 | Pertanyaan berpilihan dari agent (AskUserQuestion)                   | ada      | T-110                                             | –      |
| C15 | Pertanyaan otomatis lanjut setelah 5 menit                           | belum    | Kartu menunggu tanpa batas                        | \[ ]   |
| C16 | Elicitation MCP (form dari server MCP)                               | belum    | Sekarang dijawab galat agar CLI tak menggantung   | \[ ]   |
| C17 | Teks subagent berlabel "dari subagent"                               | ada      |                                                   | –      |
| C18 | Panel daftar subagent (jalan/menunggu/gagal)                         | belum    |                                                   | \[ ]   |
| C19 | Buka percakapan subagent di tab samping                              | belum    |                                                   | \[ ]   |
| C20 | Panel tugas latar (bash latar, lama jalan, keluaran)                 | belum    | Event `task_*` belum diolah khusus                | \[ ]   |
| C21 | Workflow dinamis + debugger                                          | belum    | Fitur khas ZCode, tidak ada padanan di CLI Claude | \[ ]   |

## D. Ekstensi: hook, MCP, plugin, skill, memori

| #   | Fitur                                                           | Label         | Catatan                                        | Jangan |
| --- | --------------------------------------------------------------- | ------------- | ---------------------------------------------- | ------ |
| D01 | Layar kelola hook                                               | belum         | Hook tetap jalan di CLI                        | \[ ]   |
| D02 | Daftar MCP server: status, nyala/mati, tambah                   | ada           | Layar Server MCP di Pengaturan; disuntik lewat `--mcp-config` (T-140); jalur cepat tempel JSON/perintah & impor dari CLI (T-168) | \[ ]   |
| D03 | MCP OAuth, diagnostik koneksi                                   | sebagian      | Tes `initialize` + `tools/list` sudah ada; OAuth belum (T-167) | \[ ]   |
| D04 | Jelajah/pasang/perbarui plugin dan marketplace                  | belum         | Plugin hanya terlihat lewat menu `/`           | \[ ]   |
| D05 | Kelola skill (daftar, pasang, impor)                            | sebagian      | Dipakai lewat `/`, belum ada layar kelola      | \[ ]   |
| D06 | Editor perintah slash kustom                                    | sebagian      | Tampil di menu `/`, tidak bisa disunting di UI | \[ ]   |
| D07 | Daftar & kelola subagent (`.claude/agents`)                     | belum         |                                                | \[ ]   |
| D08 | Editor memori (CLAUDE.md / AGENTS.md global dan proyek)         | belum         | Hanya `/init`                                  | \[ ]   |
| D09 | Impor skill/MCP/plugin dari agent lain                          | belum         |                                                | \[ ]   |
| D10 | Buat plugin lewat pemandu                                       | belum         |                                                | \[ ]   |
| D11 | Kompatibilitas plugin Claude Code                               | sebagian      | Jalan karena CLI asli, tanpa UI/diagnosis      | \[ ]   |
| D12 | Hook sebagai jalur izin                                         | sengaja-tidak | Diganti jembatan stdio (K-48)                  | –      |
| D13 | UI Plugin (halaman interaktif MCP di panel: Excalidraw, Gen UI) | belum         | Fitur besar di ZCode                           | \[ ]   |
| D14 | Baca konteks sesi lain atas permintaan agent                    | belum         |                                                | \[ ]   |

## E. Panel samping: browser, berkas, git, terminal

Fungu hanya punya satu aside kanan (panel chat). Semua baris di sini butuh keputusan tampilan dulu (K-08, K-21).

| #   | Fitur                                                           | Label         | Catatan                                                                 | Jangan |
| --- | --------------------------------------------------------------- | ------------- | ----------------------------------------------------------------------- | ------ |
| E01 | Browser internal (tab, URL, maju/mundur, muat ulang)            | belum         | Tautan sekarang buka browser sistem (K-31). Salah satu contoh dari user | \[ ]   |
| E02 | Pratinjau dev server / halaman lokal di panel                   | belum         |                                                                         | \[ ]   |
| E03 | Pilih elemen halaman lalu kirim ke chat                         | belum         | Butuh E01                                                               | \[ ]   |
| E04 | Viewport responsif di browser                                   | belum         |                                                                         | \[ ]   |
| E05 | Izin situs (kamera, lokasi) dengan default tolak                | belum         | Wajib kalau E01 dibuat                                                  | \[ ]   |
| E06 | Impor login Chrome, hapus data browser                          | belum         |                                                                         | \[ ]   |
| E07 | Screenshot otomatis di akhir giliran saat agent pakai browser   | sebagian      | Gambar hasil tool tampil (T-084), tidak otomatis                        | \[ ]   |
| E08 | Rekam video sesi browser                                        | belum         |                                                                         | \[ ]   |
| E09 | Agent mengendalikan browser internal (browser-use)              | belum         | Runtime di ZCode sendiri; di Fungu lewat MCP CLI, belum dicek           | \[ ]   |
| E10 | Computer-use (kontrol aplikasi OS)                              | sengaja-tidak | Runtime agent milik CLI (K-59)                                          | –      |
| E11 | Terminal `claude` di node chat                                  | sengaja-tidak | Ditolak user (K-59)                                                     | –      |
| E12 | Terminal biasa terintegrasi (tab, jalankan perintah)            | belum         | ARSITEKTUR menyebut node-pty "opsional", belum diputuskan               | \[ ]   |
| E13 | Kartu Bash: masukan dan keluaran                                | ada           | Tanpa terminal interaktif                                               | –      |
| E14 | Pane review Git (belum staged, staged, giliran terakhir)        | belum         |                                                                         | \[ ]   |
| E15 | Chip Git di header (ringkasan +/−)                              | belum         |                                                                         | \[ ]   |
| E16 | Dialog commit (pesan dari AI) dan push                          | belum         |                                                                         | \[ ]   |
| E17 | Ganti dan buat cabang dari UI                                   | belum         |                                                                         | \[ ]   |
| E18 | Grafik riwayat commit                                           | belum         |                                                                         | \[ ]   |
| E19 | Git worktree per chat                                           | sebagian      | Logika ada di main (K-20, T-035), tombol UI belum                       | \[ ]   |
| E20 | Buat/lihat PR                                                   | belum         | Di ZCode pun bukan tujuan                                               | \[ ]   |
| E21 | Penampil diff mandiri (sejajar/unified)                         | belum         | Diff hanya di dalam kartu                                               | \[ ]   |
| E22 | Penampil kode baca-saja dengan nomor baris                      | belum         |                                                                         | \[ ]   |
| E23 | Komentar baris di diff/kode dikirim ke agent                    | belum         |                                                                         | \[ ]   |
| E24 | Kartu komentar review dari agent (P0/P1, klik lompat)           | belum         |                                                                         | \[ ]   |
| E25 | Pohon berkas (status git, cari)                                 | belum         | `@` hanya memindai nama                                                 | \[ ]   |
| E26 | Pratinjau berkas di panel (kode, Markdown, PDF, docx/xlsx/pptx) | belum         |                                                                         | \[ ]   |
| E27 | Kartu pratinjau HTML/Markdown hasil agent                       | sebagian      | Hanya chip tautan berkas (K-36)                                         | \[ ]   |
| E28 | Editor gambar (anotasi)                                         | belum         |                                                                         | \[ ]   |
| E29 | "Buka dengan" aplikasi sistem sesuai jenis berkas               | sebagian      | Ada editor pilihan + Explorer                                           | \[ ]   |
| E30 | Multi-tab di panel samping                                      | belum         |                                                                         | \[ ]   |
| E31 | Panel samping layar penuh                                       | belum         |                                                                         | \[ ]   |
| E32 | Panel status chat (goal, todo, plan, tugas latar)               | belum         | Menunggu C11, C20                                                       | \[ ]   |
| E33 | Pilih teks lalu "tanya di chat samping"                         | belum         |                                                                         | \[ ]   |
| E34 | Tarik lebar panel, diingat                                      | ada           | T-074                                                                   | –      |
| E35 | Penampil jejak panggilan model (request/respons mentah)         | belum         | Event mentah sudah disimpan (K-04); `bedah-chat.js` untuk agent         | \[ ]   |
| E36 | Panel Developer Tools (token, header, waktu)                    | belum         |                                                                         | \[ ]   |
| E37 | Whiteboard                                                      | belum         | Prioritas rendah                                                        | \[ ]   |
| E38 | Peta aktivitas berkas (treemap)                                 | belum         |                                                                         | \[ ]   |

## F. Sesi, riwayat, proyek

| #   | Fitur                                             | Label         | Catatan                                       | Jangan |
| --- | ------------------------------------------------- | ------------- | --------------------------------------------- | ------ |
| F01 | Banyak sesi jalan paralel + hentikan              | ada           |                                               | –      |
| F02 | Status jalan / butuh kamu / kendala               | ada           | K-11, K-19                                    | –      |
| F03 | Ganti nama, judul otomatis                        | ada           | T-023, T-094                                  | –      |
| F04 | Pencarian lintas chat (Ctrl K)                    | ada           | K-28                                          | –      |
| F05 | Riwayat pencarian dan aksi cepat di Ctrl K        | belum         |                                               | \[ ]   |
| F06 | Garis waktu Hari ini / Kemarin / Pekan lalu       | belum         |                                               | \[ ]   |
| F07 | Grup bertingkat, pindah, seret                    | ada           | K-06, T-023                                   | –      |
| F08 | Warna per grup                                    | belum         |                                               | \[ ]   |
| F09 | Pin (di Fungu: bintang fokus)                     | sebagian      | K-10                                          | \[ ]   |
| F10 | Tandai belum dibaca                               | belum         | Tidak ada status baca per chat                | \[ ]   |
| F11 | Navigasi mundur/maju antar chat                   | belum         |                                               | \[ ]   |
| F12 | Mulai ulang task                                  | belum         |                                               | \[ ]   |
| F13 | Salin path folder, path log, ID sesi dari menu    | belum         | Salin ID chat ada di panel                    | \[ ]   |
| F14 | Ingat chat/panel terakhir terbuka saat app dibuka | belum         | Hanya jendela yang diingat                    | \[ ]   |
| F15 | Lepas sesi idle dari memori otomatis              | belum         |                                               | \[ ]   |
| F16 | Arsipkan, pulihkan, arsip otomatis                | ada           | K-16, K-18                                    | –      |
| F17 | Halaman manajemen arsip (cari, urut)              | sebagian      | Tab Arsip di panel                            | \[ ]   |
| F18 | Hapus semua arsip sekaligus                       | belum         |                                               | \[ ]   |
| F19 | Aksi massal banyak chat                           | sebagian      | Multi-select ada (T-090)                      | \[ ]   |
| F20 | Duplikat sesi                                     | belum         |                                               | \[ ]   |
| F21 | Ekspor percakapan ke Markdown/JSON                | belum         |                                               | \[ ]   |
| F22 | Ekspor log diagnostik dari UI                     | sebagian      | Log ada di folder data, tombol belum          | \[ ]   |
| F23 | Impor sesi dari versi/tool lain                   | belum         |                                               | \[ ]   |
| F24 | Banyak folder root per proyek                     | sebagian      | Satu folder kerja per grup, diwariskan (K-20) | \[ ]   |
| F25 | Kelola proyek (saran hapus yang tak terpakai)     | belum         |                                               | \[ ]   |
| F26 | Hapus grup yang bisa dipulihkan                   | sebagian      | Arsip hanya untuk chat                        | \[ ]   |
| F27 | Dialog "percayai folder ini?"                     | sebagian      | Folder divalidasi di main                     | \[ ]   |
| F28 | Panel kiri berisi daftar task                     | sengaja-tidak | K-08                                          | –      |
| F29 | Split view beberapa sesi                          | sengaja-tidak | K-22 (satu panel kanan)                       | –      |
| F30 | Bagikan percakapan lewat tautan                   | sengaja-tidak | Butuh server (K-01)                           | –      |
| F31 | Impor percakapan dari tautan orang lain           | sengaja-tidak | Sama                                          | –      |

## G. Otomasi, remote, bot

| #   | Fitur                                                     | Label         | Catatan                         | Jangan |
| --- | --------------------------------------------------------- | ------------- | ------------------------------- | ------ |
| G01 | Tugas terjadwal (harian/mingguan/jam kustom, pilih model) | belum         | Perlu app terbuka atau tugas OS | \[ ]   |
| G02 | Riwayat eksekusi + "jalankan sekarang"                    | belum         | Ikut G01                        | \[ ]   |
| G03 | Grup khusus tugas terjadwal                               | belum         | Ikut G01                        | \[ ]   |
| G04 | Bot pesan (Feishu/Telegram) mengendalikan task            | belum         |                                 | \[ ]   |
| G05 | Koneksi SSH / WSL / Docker                                | belum         | Fungu lokal saja                | \[ ]   |
| G06 | Remote control dari ponsel / web                          | sengaja-tidak | Butuh relay (K-01)              | –      |
| G07 | Tugas jam sepi (tiket idle)                               | sengaja-tidak | Khas layanan ZCode              | –      |
| G08 | Login akun, paket, diskon coding plan                     | sengaja-tidak | K-03                            | –      |
| G09 | Konten promosi dari cloud                                 | sengaja-tidak |                                 | –      |

## H. Pengaturan dan aplikasi desktop

| #   | Fitur                                              | Label         | Catatan                                                               | Jangan |
| --- | -------------------------------------------------- | ------------- | --------------------------------------------------------------------- | ------ |
| H01 | Halaman Pengaturan multi-seksi dengan navigasi     | sebagian      | Baru dialog "Sumber AI"                                               | \[ ]   |
| H02 | Cari di Pengaturan                                 | belum         |                                                                       | \[ ]   |
| H03 | Setelan per cakupan (user/proyek)                  | belum         | Yang mirip: warisan dari grup (K-52)                                  | \[ ]   |
| H04 | Tambah provider kustom + model kustom              | ada           | K-25, K-31                                                            | –      |
| H05 | Kunci API terenkripsi                              | ada           | K-24                                                                  | –      |
| H06 | Katalog provider siap pakai                        | belum         |                                                                       | \[ ]   |
| H07 | Impor konfigurasi dari tool lain                   | belum         |                                                                       | \[ ]   |
| H08 | Proxy HTTP / sertifikat CA                         | belum         |                                                                       | \[ ]   |
| H09 | Tema mengikuti sistem                              | ada           | K-45                                                                  | –      |
| H10 | Tombol tema manual                                 | sengaja-tidak | K-45                                                                  | –      |
| H11 | Pilihan tema kode dan ukuran font kode             | sebagian      | Sorot kode ada                                                        | \[ ]   |
| H12 | Ukuran font UI / kepadatan                         | belum         |                                                                       | \[ ]   |
| H13 | Zoom seluruh antarmuka (Ctrl +/−/0)                | belum         | Zoom hanya di kanvas                                                  | \[ ]   |
| H14 | Bahasa antarmuka (i18n)                            | belum         | Teks Indonesia tertanam                                               | \[ ]   |
| H15 | Saklar tampilkan/sembunyikan thinking dan todo     | belum         |                                                                       | \[ ]   |
| H16 | Ingat posisi dan ukuran jendela                    | ada           | K-58                                                                  | –      |
| H17 | Satu instance, fokus ulang                         | ada           |                                                                       | –      |
| H18 | Tray / tutup ke tray                               | belum         |                                                                       | \[ ]   |
| H19 | Mulai otomatis saat login                          | belum         |                                                                       | \[ ]   |
| H20 | Jaga komputer tetap bangun selagi agent jalan      | belum         | Berguna untuk agent lama                                              | \[ ]   |
| H21 | Deep link / protokol URL                           | belum         |                                                                       | \[ ]   |
| H22 | Always-on-top / mode mini                          | belum         |                                                                       | \[ ]   |
| H23 | Kontrol jendela kustom (tanpa bingkai OS)          | sebagian      | Bingkai OS + menu tersembunyi                                         | \[ ]   |
| H24 | Menu aplikasi dengan accelerator                   | belum         |                                                                       | \[ ]   |
| H25 | Notifikasi desktop, klik buka chat                 | ada           | K-23                                                                  | –      |
| H26 | Saklar dan suara notifikasi                        | belum         | Selalu aktif, tanpa suara                                             | \[ ]   |
| H27 | Badge belum dibaca di ikon taskbar                 | belum         |                                                                       | \[ ]   |
| H28 | Pintasan keyboard bisa diatur + papan pintasan     | belum         | Semua kunci tertanam                                                  | \[ ]   |
| H29 | Command palette yang menjalankan perintah aplikasi | sebagian      | Ctrl K hanya cari chat                                                | \[ ]   |
| H30 | Cari dalam halaman dengan sorotan                  | belum         |                                                                       | \[ ]   |
| H31 | Auto-update + catatan rilis                        | belum         | Sekarang pasang manual (T-070). Penting setelah dipublikasikan (K-59) | \[ ]   |
| H32 | Saluran beta                                       | belum         |                                                                       | \[ ]   |
| H33 | Layar Tentang (versi, lisensi)                     | belum         |                                                                       | \[ ]   |
| H34 | Onboarding / tur pertama                           | belum         | Penting setelah dipublikasikan                                        | \[ ]   |
| H35 | Kartu galat login + tombol Login                   | ada           | K-54                                                                  | –      |
| H36 | Pemakaian token dan biaya per chat                 | ada           | T-051                                                                 | –      |
| H37 | Halaman statistik pemakaian (grafik)               | sebagian      | Hanya angka ringkas                                                   | \[ ]   |
| H38 | Log diagnostik lokal dengan rahasia disamarkan     | ada           | T-097                                                                 | –      |
| H39 | Tombol ekspor log + form lapor masukan             | belum         |                                                                       | \[ ]   |
| H40 | Kelola penyimpanan (ukuran data, bersihkan)        | belum         |                                                                       | \[ ]   |
| H41 | Pindah lokasi folder data                          | belum         |                                                                       | \[ ]   |
| H42 | Atur percepatan hardware                           | belum         |                                                                       | \[ ]   |
| H43 | Pilih folder kerja lewat dialog                    | ada           |                                                                       | –      |
| H44 | Telemetry / analitik                               | sengaja-tidak | Privasi lokal (K-01, K-02)                                            | –      |
| H45 | Sinkron data antar perangkat                       | sengaja-tidak | K-02                                                                  | –      |
| H46 | Pindah endpoint layanan (staging/prod)             | sengaja-tidak | Tidak ada backend (K-01)                                              | –      |

---

## Ringkasan jumlah

| Area                                             | ada    | sebagian | belum   | sengaja-tidak | total   |
| ------------------------------------------------ | ------ | -------- | ------- | ------------- | ------- |
| A. Komposer (kotak tulis)                        | 12     | 4        | 20      | 1             | 37      |
| B. Pesan di percakapan                           | 5      | 4        | 15      | 1             | 25      |
| C. Izin, tool, agent                             | 5      | 1        | 15      | 0             | 21      |
| D. Ekstensi: hook, MCP, plugin, skill, memori    | 1      | 4        | 9       | 1             | 14      |
| E. Panel samping: browser, berkas, git, terminal | 2      | 4        | 30      | 2             | 38      |
| F. Sesi, riwayat, proyek                         | 6      | 7        | 14      | 4             | 31      |
| G. Otomasi, remote, bot                          | 0      | 0        | 5       | 4             | 9       |
| H. Pengaturan dan aplikasi desktop               | 10     | 5        | 27      | 4             | 46      |
| **Semua**                                        | **41** | **29**   | **135** | **17**        | **221** |

## Yang bagus dicek bareng user

- **Pane samping (area E)** adalah keluarga fitur terbesar yang belum ada. Browser internal, Git, pratinjau berkas, dan terminal semuanya butuh keputusan tata letak (K-08, K-21), jadi mulai dari mockup.
- **Fitur penting setelah dipublikasikan (K-59):** H31 auto-update, H33 Tentang, H34 onboarding.
- **Murah dan terasa:** A01 draf, A02 riwayat prompt, A04 Esc, B05 salin pesan, B06 waktu pesan, H20 jaga-bangun, H18 tray.
- **Butuh checkpoint berkas dulu:** B22 urungkan perubahan dan B21 ringkasan perubahan berbagi dasar yang sama.
- Hal yang saya ragukan: fokus otomatis kotak tulis (A03), pencarian di daftar model (A42), dan apakah CLI Claude yang berjalan di Fungu bisa memakai MCP browser (E09). D09/E09 belum dicoba; yang sudah terbukti hanya server MCP lokal (T-140).
