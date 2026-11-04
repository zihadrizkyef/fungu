# Papan tugas

**Cara pakai** (aturan lengkap ada di [AGENTS.md](../AGENTS.md#alur-kerja-satu-sesi)):
1. Baca ulang file ini tepat sebelum mengklaim.
2. Ambil task `todo` yang semua task di kolom "Butuh"-nya sudah `done`.
3. Ubah statusnya jadi `doing` dan isi kolom "Dikerjakan" dengan `S-<tanggal>-<agent>-<topik> · <tanggal mulai>`.
4. Jangan menyentuh "Area" milik task `doing` sesi lain.
5. Setelah selesai, ubah jadi `done` dan isi kolom "Hasil". Pekerjaan lanjutan ditulis sebagai task baru.

**Status:** `todo` · `doing` · `done` · `blocked` (tulis alasannya di kolom Hasil) · `batal`

**ID:** urut naik dan tidak pernah dipakai ulang. Task baru memakai nomor setelah ID terbesar, dan bisa diletakkan di milestone mana saja.

---

## Sedang dikerjakan

| ID | Task | Status | Area | Dikerjakan | Catatan |
|---|---|---|---|---|---|
| – | (kosong) | – | – | – | – |


---

## M0 · Riset & desain

| ID | Task | Status | Butuh | Area | Dikerjakan | Hasil |
|---|---|---|---|---|---|---|
| T-001 | Riset: apakah wrapper CLI Claude tetap memberi info lengkap (thinking, tool, dll.) | done | – | – | S-2026-11-03-desain | Ya, lewat stream-json. Lihat ARSITEKTUR.md, K-04 |
| T-002 | Riset: memakai langganan Claude lewat aplikasi pihak ketiga | done | – | – | S-2026-11-03-desain | Boleh, asal lewat binary resmi. K-03 |
| T-003 | Mockup awal + 5 opsi gaya ramah | done | – | design/ | S-2026-11-03-desain | Diarsip. User memilih gaya node |
| T-004 | Mockup kanvas node tree ala Obsidian + animasi halus | done | T-003 | design/acuan/ | S-2026-11-03-desain | Acuan utama UI (K-06, K-09) |
| T-005 | Struktur data NODE berbentuk pohon (SQLite) | done | T-004 | app/src/main/db/schema.sql | S-2026-11-03-desain | Trigger dan view sudah dites di SQLite |
| T-006 | Dokumen pendukung untuk banyak sesi (CLAUDE.md, docs/) | done | – | CLAUDE.md, docs/ | S-2026-11-03-desain | Dokumen ini |
| T-053 | Video demo 30 detik (MP4): pindah chat + kelola prioritas | done | T-004 | media/ | S-2026-11-03-video-demo | `media/fungu-demo-30s.mp4`, skrip `scripts/rekam-demo.js` |
| T-054 | AGENTS.md lintas agent + rapikan folder (app/ vs helper) | done | T-006 | AGENTS.md, CLAUDE.md, README.md, app/, design/, scripts/ | S-2026-11-03-claude-desain | K-12, K-13 |
| T-007 | Konfirmasi arti status `nunggu` vs `beres` ke user | done | – | docs/KEPUTUSAN.md | S-2026-11-03-zcode-riset · 2026-11-03 | User memilih usulan K-11: agent selesai → `nunggu`, `beres` hanya kalau user menandai. K-11 sekarang Berlaku |
| T-008 | Riset format output terstruktur opencode & commandcode | done | – | docs/ARSITEKTUR.md | S-2026-11-03-zcode-riset · 2026-11-03 | opencode v2.0.18: `run --format json` NDJSON + `serve`/SSE. commandcode v1.47.0: `-p --output-format json` NDJSON (butuh login). Detail di ARSITEKTUR.md#provider-lain |
| T-009 | Verifikasi opsi CLI Claude yang ditandai ⚠️ (`claude --help`, docs resmi) | done | – | docs/ARSITEKTUR.md | S-2026-11-03-zcode-riset · 2026-11-03 | claude 2.1.314: `--input-format stream-json` ada (dites langsung), `--forward-subagent-text` untuk teks subagent, hook `PermissionRequest` ada. Semua ⚠️ dihapus |
| T-057 | Mockup kanvas saat chat sudah banyak (skala besar) | done | T-004 | design/acuan/ | S-2026-11-04-claude-skala · 2026-11-04 (ambil alih dari zcode-skala) | `design/acuan/Fungu Chat Menumpuk.html` disetujui user. K-16. Implementasi di T-058..T-060 |

## M1 · Fondasi aplikasi

| ID | Task | Status | Butuh | Area | Dikerjakan | Hasil |
|---|---|---|---|---|---|---|
| T-010 | `git init` + `.gitignore` (minta izin user dulu) | done | – | root | S-2026-11-03-claude-desain | Branch `main`, `.gitignore`, `.gitattributes` (LF) |
| T-055 | Repo GitHub privat `zihadrizkyef/fungu` + push pertama | done | T-010 | – | S-2026-11-03-claude-desain | Remote `origin` |
| T-011 | Scaffold Electron + React + TypeScript (mis. electron-vite) **di dalam `app/`**, ikuti app/README.md | done | T-010 | app/ | S-2026-11-03-zcode-fondasi · 2026-11-03 | Electron 45 + React 19 + TS 5.9 lewat electron-vite 6. `npm run dev/build/typecheck` jalan; jendela terbuka, preload `window.fungu` terbukti terpasang lewat uji asap |
| T-056 | Keraskan CSP untuk build produksi (buang `'unsafe-inline'` / localhost) | done | T-011 | app/src/renderer/index.html, app/electron.vite.config.ts | S-2026-11-03-zcode-riset · 2026-11-03 | Plugin `fungu-csp` isi `%CSP%`: dev longgar, produksi ketat. Uji asap build: tanpa error CSP |
| T-012 | Lapisan DB: buka SQLite, jalankan `schema.sql` sebagai migrasi v1, repo `node`/`sesi`/`event` | done | T-011 | app/src/main/db/ | S-2026-11-03-zcode-db · 2026-11-03 | `node:sqlite` (K-15), WAL, `user_version`, migrasi bernomor. Repo `node`/`sesi`/`event` + tipe di `shared/tipe.ts`. 19 cek lulus |
| T-013 | IPC main↔renderer yang aman (preload, tanpa nodeIntegration) | done | T-011 | app/src/preload/, app/src/main/ipc/ | S-2026-11-03-zcode-ipc · 2026-11-03 | `shared/ipc.ts` (kanal + `ApiFungu`), handler `node`/`sesi` dengan validasi, preload memasang `window.fungu`. Diuji lewat jendela nyata: buat/ubah/hapus, trigger, dan penolakan input kosong |
| T-014 | Setup lint, format, dan test (unit test untuk repo DB) | done | T-011 | app/ (konfigurasi) | S-2026-11-03-zcode-tooling · 2026-11-03 | ESLint 10 (flat) + Prettier + Vitest 5. 10 test repo DB lulus; `lint`, `typecheck`, `build`, `format:check` bersih |

## M2 · Kanvas node tree

| ID | Task | Status | Butuh | Area | Dikerjakan | Hasil |
|---|---|---|---|---|---|---|
| T-020 | Port tata letak pohon + garis panah dari mockup ke React | done | T-012, T-013 | app/src/renderer/kanvas/ | S-2026-11-04-zcode-kanvas · 2026-11-04 | `kanvas/`: pohon.ts, tata-letak.ts, Kanvas/KartuNode/GarisSambung + css. Data nyata via IPC, kamera pas-layar, keadaan kosong, legenda. 11 test baru; uji visual jendela nyata OK. Geser/zoom (T-021) & tween (T-022) menyusul |
| T-021 | Geser & zoom kanvas dengan gestur (trackpad 2 jari, mouse scroll/Ctrl/Shift, seret latar) | done | T-020 | app/src/renderer/kanvas/ | S-2026-11-04-claude-gestur · 2026-11-04 | `kanvas/gestur.ts` + Kanvas.tsx. 8 test baru. K-17. Belum dicoba di trackpad sungguhan |
| T-061 | Seret node + simpan `geser_x/y` (dipecah dari T-021) | done | T-021 | app/src/renderer/kanvas/, app/src/main/db/ | S-2026-11-04-claude-seret · 2026-11-04 | `kanvas/seret-node.ts` (murni) + Kanvas.tsx: seret kartu grup/chat langsung ikut mouse (tanpa tween), ambang 3 px beda dari klik, offset per node (anak tidak ikut) disimpan lewat `node:ubah` (`geser_x/y`, divalidasi ±100.000 di main). Klik susulan seret ditelan. 9 test baru. Belum dilihat di jendela nyata. Reset posisi belum ada (T-066) |
| T-066 | Reset posisi hasil seret (`geser_x/y` kembali 0) untuk satu node atau seluruh kanvas; tidak ada di mockup, butuh keputusan tampilan | done | T-061 | app/src/renderer/kanvas/ | S-2026-11-04-zcode-m2 · 2026-11-04 | Sesuai mockup yang disetujui user: `⭯ Kembalikan posisi` di menu ⋯ (mati kalau node belum pernah digeser) dan `⭯ Rapikan posisi` di kanan atas kanvas (mati kalau tidak ada offset), keduanya lewat `node:ubah` `geser_x/y = 0`. Kamera pas-layar dihitung ulang setelah rapikan semua. `seret-node.ts`: `adaOffset` + `yangDigeser` (murni, 1 test). 242 test total |
| T-067 | Pulihkan chat dari arsip lewat panel daftar chat (bagian T-062 yang tidak butuh panel chat) | done | T-059, T-060 | app/src/renderer/kanvas/ | S-2026-11-04-zcode-m2 · 2026-11-04 | Tab Arsip di panel punya tombol `Pulihkan` per baris; memanggil `node:pulihkan` (T-060/K-18), baris langsung hilang, angka tab arsip turun, kabar "… kembali ke kanvas sebagai Nunggu" muncul, dan kanvas memuat ulang pohonnya lewat `muatUlang`. `daftar-chat.ts`: `tanpaBaris` + `pesanPulih` (murni, 2 test) |
| T-022 | Sistem animasi (tween node, garis, kamera) sesuai K-09 | done | T-020 | app/src/renderer/kanvas/ | S-2026-11-04-claude-animasi · 2026-11-04 | Node & garis lewat transisi CSS 0,4 dtk (ease in-out kubik), kamera lewat tween di `animasi.ts`; gestur/seret latar membatalkan tween. Hormati `prefers-reduced-motion`. 7 test baru. Belum dilihat di jendela nyata |
| T-023 | Tambah, ganti nama, pindah, arsip node (grup & chat) | done | T-020 | app/src/renderer/kanvas/, app/src/main/db/ | S-2026-11-04-claude-kelola · 2026-11-04 | Sesuai mockup `Fungu Kelola Node.html`: `＋ Chat/Grup` di kartu grup, isian nama inline (F2), menu ⋯/klik kanan, dialog Pindahkan ke…, Arsipkan (Del) + Urungkan, Hapus selamanya dengan konfirmasi, tombol "Grup pertama" di kanvas kosong. Logika murni di `kelola-node.ts` (8 test). Backend IPC sudah ada, tidak diubah. Chat baru dibuat tanpa `sesi` (provider belum ada, T-040). Belum dilihat di jendela nyata |
| T-024 | Lipat/buka grup + pratinjau mini | done | T-020 | app/src/renderer/kanvas/ | S-2026-11-04-claude-lipat · 2026-11-04 | Tombol ▾/▸ di kartu grup menyimpan `dilipat` lewat `node:ubah`. `aturan-tampil` mengosongkan `anak` dan mengisi `pratinjau`/`jumlahChat`; `PratinjauMini.tsx` menggambar SVG mini (mockup). Kartu 136 tinggi. 6 test baru. Belum dilihat di jendela nyata; "klik 2× untuk masuk" menunggu T-025 |
| T-025 | Masuk ke grup (klik 2×) + breadcrumb | done | T-022 | app/src/renderer/ | S-2026-11-04-claude-masuk · 2026-11-04 | Klik 2× kartu grup → grup itu jadi akar tampilan (tidak bisa dilipat); breadcrumb `🍄 Semua › …` di kiri atas kanvas; kamera pas ulang dengan tween. Logika di `Kanvas.tsx`, tanpa test unit baru. Belum dilihat di jendela nyata |
| T-026 | Filter: Fokus hari ini, Tampilkan yang beres (default mati, K-16), tombol "butuh kamu" | done | T-020 | app/src/renderer/ | S-2026-11-04-zcode-m2 · 2026-11-04 | Tiga chip di bawah breadcrumb (`kanvas/SaringanKanvas.tsx`), semua mati bawaan. `terapkanAturanTampil` dapat opsi `fokus`/`hanyaButuhKamu` lewat `saring()`: cabang tanpa bintang / tanpa chat butuh_kamu dibuang, kartu chat lolos apa adanya. Chip butuh kamu menampilkan jumlah chat butuh_kamu yang belum diarsip. Keadaan kosong membedakan "belum ada node" dan "disembunyikan saringan" (+ tombol Tampilkan semua). 4 test baru (238 total). Belum dilihat di jendela nyata |
| T-058 | Aturan tampil K-16: beres tidak digambar + chip `✓ N`, batas 8 chat per grup, kartu "+N chat lainnya" | done | T-020 | app/src/renderer/kanvas/ | S-2026-11-04-claude-k16 · 2026-11-04 | `kanvas/aturan-tampil.ts` (fungsi murni `terapkanAturanTampil`): beres & diarsip tidak digambar, chip `✓ N`, batas 8, kartu "+N chat lainnya". 12 test baru. Chip dan kartu "+N" belum bisa diklik (menunggu T-059). Belum dilihat di jendela nyata |
| T-059 | Panel "Semua chat di grup": tab Aktif/Beres/Arsip, saring, 30 per halaman (IPC daftar berhalaman) | done | T-058, T-013 | app/src/renderer/, app/src/main/ipc/, app/src/main/db/ | S-2026-11-04-claude-panel · 2026-11-04 | IPC `node:daftar-chat` + `daftarChatGrup` (CTE rekursif, 30/halaman, saringan LIKE aman), `kanvas/PanelDaftarChat.tsx` + `daftar-chat.ts`. Chip `✓ N` membuka tab Beres, kartu "+N" tab Aktif. 19 test baru. Dicoba di jendela Electron nyata (75 chat) |
| T-062 | Baris di panel daftar chat bisa dibuka (masuk ke panel chat) dan arsip bisa dipulihkan dari panel | done | T-059, T-032, T-060 | app/src/renderer/kanvas/ | S-2026-11-04-zcode-m2 · 2026-11-04 | Badan tiap baris jadi tombol `kan-baris-buka` (panah `›` muncul saat hover, judul `Buka chat “X”` dari `judulBuka`) yang memanggil `onBuka` → `bukaChat` di `Kanvas.tsx`. Tab Aktif/Beres memakai node dari pohon, tab Arsip memakai `node:ambil` (chat arsip tidak dimuat ke kanvas) lewat state `chatLuar`; panel daftar ditutup saat chat terbuka (K-22). `judulBuka` + 2 test (265 total). Uji asap Electron nyata: baris aktif & arsip membuka panel dengan nama chat benar, ✕ menutup, console bersih |
| T-060 | Arsip otomatis: chat beres > 7 hari diberi `diarsip`, pulihkan dari arsip. Tentukan sumber waktu beres (`aktif_terakhir` atau kolom baru) | done | T-012 | app/src/main/db/ | S-2026-11-04-claude-arsip · 2026-11-04 | Waktu beres = `aktif_terakhir` (diisi ulang tiap ganti status, K-18), tanpa migrasi. `arsipkanBeresLama` (saat mulai + tiap jam), `pulihkanDariArsip` + kanal `node:pulihkan`. 8 test baru. UI tombol pulihkan ada di T-062 |
| T-027 | Mode gelap/terang | done | T-020 | app/src/renderer/tema/ | S-2026-11-04-zcode-m2 · 2026-11-04 | `tema/tema.ts` (murni: `temaDari`, `temaBerikut`, label/judul), `tema/pasang-tema.ts` (`bacaTema`, `terapkanTema`, `simpanTema` → `localStorage`), `TombolTema.tsx` di kanan atas kanvas. Palet gelap = token mockup `Fungu Chat Menumpuk.html`, hanya token yang berganti; tema dipasang di `main.tsx` sebelum React menggambar supaya tidak kedip putih. 3 test baru (241 total). Belum dilihat di jendela nyata |

## M3 · Agent Claude

| ID | Task | Status | Butuh | Area | Dikerjakan | Hasil |
|---|---|---|---|---|---|---|
| T-030 | Adapter `cli_claude`: spawn CLI, baca stream-json, simpan ke `event` | done | T-009, T-012 | app/src/main/agent/claude/ | S-2026-11-04-claude-adapter · 2026-11-04 | `claude/parser.ts` (murni: `parseBaris`, `PemecahBaris`) + `claude/adapter.ts` (`AdapterClaude`: spawn, stdin/stdout NDJSON, simpan ke `event`, catat `session_id`/model ke `sesi`). 28 test baru dengan fixture + proses palsu. Uji asap `claude` 2.1.314 asli (haiku, 1 pesan) cocok. Belum dipasang ke IPC/UI |
| T-031 | Pemetaan event → status chat (tabel status di ARSITEKTUR.md) | done | T-030, T-007 | app/src/main/agent/ | S-2026-11-04-claude-status · 2026-11-04 | `agent/status.ts` (`petakanStatus`, murni) + `agent/perubahan-status.ts` (`terapkanStatus`, `padaStatusBerubah`). Adapter memakainya untuk pesan user, tiap event, dan proses keluar. 18 test baru. K-19. Izin (`butuh_kamu`) siap dipanggil T-033 lewat kejadian `izin_diminta`/`izin_dijawab` |
| T-032 | Panel chat: pesan, thinking, kartu tool, diff, teks bertahap | done | T-030, T-013 | app/src/renderer/chat/ | S-2026-11-04-zcode-panelchat · 2026-11-04 | `chat/pesan.ts` (murni: `uraiEvent`, `susunPesan` yang menempelkan `tool_result` ke kartu tool, `diffBaris` LCS, `uraiDelta`/`tambahDelta`), `chat/PanelChat.tsx` + `Gelembung.tsx` + `chat.css` mengikuti mockup. Klik kartu chat membuka panel di aside kanan (K-22). IPC baru `event:daftar` + siaran `event:baru` lewat bus `agent/arus-event.ts` (dipanggil dari 3 adapter). 19 test baru. Kotak tulis masih mati (T-068). Diuji di jendela Electron tersembunyi: riwayat, thinking, tool+diff, delta "Halo dunia" |
| T-068 | Kirim pesan dari panel chat: kanal `sesi:kirim` → `PengelolaSesi.kirim`, tombol Kirim hidup | todo | T-032, T-040 | app/src/main/ipc/, app/src/main/agent/, app/src/renderer/chat/ | | Panel chat T-032 baru membaca; kotak tulis sengaja mati sampai provider bisa dipilih |

| T-033 | Alur izin: Boleh / Jangan dulu → balik ke CLI | todo | T-030 | app/src/main/agent/izin/, app/src/renderer/chat/ | | |
| T-034 | Lanjutkan percakapan (`--resume`) + hentikan agent | done | T-030 | app/src/main/agent/claude/ | S-2026-11-04-claude-resume · 2026-11-04 | `--resume` lewat `susunArgumen({lanjutDari})`, `AdapterClaude.hentikan()` (taskkill /T /F di Windows, status → `nunggu`), pengelola `agent/pengelola-sesi.ts` (satu proses per chat, resume otomatis). 9 test baru. Belum didaftarkan ke IPC; uji asap `claude` asli dilewati | |
| T-035 | Folder kerja dari `node_folder` + opsi git worktree per chat | done | T-030 | app/src/main/agent/ | S-2026-11-04-claude-folder · 2026-11-04 | `agent/folder-kerja.ts` (`tentukanFolderKerja` dari `node_folder`, `validasiFolderKerja`, `siapkanFolderKerja`) + `agent/git.ts` (runner git bisa diganti; `buatWorktree`, `keadaanWorktree`, `bersihkanWorktree` → `dibuang`/`butuh_konfirmasi`/`gagal`). `PengelolaSesi.kirimDiFolderKerja` menolak chat tanpa folder. 23 test baru (runner palsu + repo git sementara). K-20. Belum dipasang ke IPC/UI |

## M4 · Provider lain

| ID | Task | Status | Butuh | Area | Dikerjakan | Hasil |
|---|---|---|---|---|---|---|
| T-040 | Layar pengaturan provider + simpan kunci API (aman, bukan di DB) | done | T-013 | app/src/renderer/pengaturan/, app/src/main/rahasia/, app/src/main/db/ | S-2026-11-04-zcode-m2 · 2026-11-04 | Gaya **A · daftar–detail** (pilihan user dari `design/acuan/Fungu Sumber AI 3 Opsi.html`). Provider bawaan (CLI) cuma Sambungkan/Putuskan (kolom `provider.aktif`); provider custom (daftar, bisa banyak) punya base URL + kunci + banyak model dengan konteks/keluaran/**daftar effort** per model (mis. low…max, on/off). Skema v3 + migrasi. Kunci dienkripsi `safeStorage`/DPAPI di `rahasia.bin`, DB cuma `ref_kunci` (K-24, K-25). Kanal `provider:daftar/buat/ubah/hapus`. Uji asap Electron nyata: provider bawaan hanya punya tombol Putuskan, tambah provider + model `glm-4.6` (effort 5 level) tersimpan, putuskan/sambungkan mengubah `aktif` |
| T-041 | Loop agent bawaan untuk `openai_compat` (tool baca/tulis/jalankan + izin) | todo | T-040, T-033 | app/src/main/agent/openai/ | | |
| T-042 | Adapter opencode | done | T-008, T-030 | app/src/main/agent/opencode/ | S-2026-11-04-claude-opencode · 2026-11-04 | `opencode/parser.ts` (murni) + `adapter.ts` (`AdapterOpencode`, satu proses per giliran, `--session` untuk lanjut) + `perintah.ts` (cari `.exe` di balik shim `.cmd`). Status lewat `petakanStatus` bersama; `error` → `kendala` (K-19). 18 test baru dengan fixture + proses palsu. Uji asap model asli dilewati; cuma galat nyata (sesi tidak ada) yang diambil. Belum dipasang ke pengelola/IPC |
| T-064 | Verifikasi adapter commandcode dengan login asli (`commandcode login` oleh user): rekam fixture `text_delta`/tool/`result` sukses, cocokkan parser | todo | T-043 | app/src/main/agent/commandcode/, app/tests/agent/commandcode/ | | |
| T-063 | Pengelola sesi lintas provider: `PengelolaSesi` memilih `AdapterClaude` atau `AdapterOpencode` atau `AdapterCommandcode` menurut `provider.jenis` | done | T-042, T-034 | app/src/main/agent/pengelola-sesi.ts | S-2026-11-04-claude-lintas-provider · 2026-11-04 | `PengelolaSesi` memilih adapter lewat pabrik yang bisa disuntik (`new PengelolaSesi({cli_claude: …})`) menurut `provider.jenis`; antarmuka bersama `AdapterAgent` (`hidup`, `tamat`, `hentikan`, `kirimPesan?`). Adapter satu-proses-per-giliran (opencode, commandcode) menolak pesan saat giliran berjalan (`GiliranBerjalanError`). `openai_compat` → event `error` + status `kendala`, tanpa crash. 7 test baru. Belum dipasang ke IPC/UI |
| T-043 | Adapter commandcode | done | T-008, T-030 | app/src/main/agent/commandcode/ | S-2026-11-04-claude-commandcode · 2026-11-04 | `commandcode/parser.ts` (murni) + `adapter.ts` (`AdapterCommandcode`, satu proses per giliran, pesan lewat stdin karena `--` tidak didukung CLI, `--session` untuk lanjut) + `perintah.ts` (shim `.cmd` → `node` + `index.mjs`). Belum login → event `belum_login` berpesan jelas + status `kendala`. 17 test baru (fixture + proses palsu). Batas verifikasi: hanya jalur belum-login yang direkam dari CLI asli; `text_delta`, tool, `result` sukses belum diverifikasi (butuh login). Belum dipasang ke pengelola/IPC |

## M5 · Kenyamanan

| ID | Task | Status | Butuh | Area | Dikerjakan | Hasil |
|---|---|---|---|---|---|---|
| T-050 | Notifikasi Windows saat ada chat "butuh kamu" atau "ada kendala" | done | T-031 | app/src/main/notif/ | S-2026-11-04-claude-notif · 2026-11-04 | `notif/keputusan.ts` (murni: `putuskanNotifikasi`, `susunNotifikasi`), `pengelola-notif.ts` (`mulaiNotifikasi`, penampil bisa diganti), `index.ts` (Electron `Notification`, dipasang di `main/index.ts`). Hanya saat status jadi `butuh_kamu`/`kendala`, tanpa duplikat, diam bila chat itu sedang terbuka + jendela fokus, teks tanpa isi pesan. Klik memfokuskan jendela. 15 test baru. Belum dicoba di Windows sungguhan |
| T-065 | Notifikasi: klik membuka chat terkait + isi `chatDibuka` (id chat yang sedang terbuka) di `pasangNotifikasi` | done | T-050, T-032 | app/src/main/notif/, app/src/renderer/chat/ | S-2026-11-04-zcode-m2 · 2026-11-04 | Kanal baru `chat:dibuka` (renderer → main, `ipc/chat.ts` menyimpan satu angka) dan `chat:buka` (main → renderer). `pasangNotifikasi` memakai `chatSedangDibuka` dan klik memfokuskan jendela lalu `mintaBukaChat`. Preload: `window.fungu.chat.dengarkanBuka/laporkanTerbuka`. `Kanvas.tsx` berlangganan `chat:buka` → `bukaChat` (chat arsip pun bisa) dan melaporkan `nodeChat?.id` tiap berubah. Uji asap Electron: laporan `null → 3 → null` saat chat dibuka/ditutup, dan `chat:buka` dari main membuka panel chat yang benar |
| T-051 | Tampilan biaya dan kuota Claude | todo | T-030 | app/src/renderer/ | | |
| T-052 | Pencarian node dan isi chat (Ctrl K, termasuk arsip, K-16) | todo | T-023 | app/src/renderer/, app/src/main/db/ | | |
