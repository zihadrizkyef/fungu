# Peta Fungu: paritas dengan kanvas lama

> **Baca ini sebelum menyentuh `packages/ui/src/project-sidebar/workspace-map/`.**
> Dokumen ini menyimpan konteks yang tidak boleh hilang antar sesi: apa yang sudah dibangun di
> Fungu lama, bagaimana memetakannya ke data upstream, dan task mana yang mengerjakan bagian mana.
> Aturan repo tetap di [AGENTS.md](../AGENTS.md); peta titik potong fork tetap di [FORK.md](FORK.md).

**Status:** rencana disetujui user 2026-11-12. **T-173 (mesin kanvas) selesai 2026-11-12; T-183 (kartu/status) selesai 2026-11-13; T-187 (kulit kanvas legacy) selesai 2026-11-13**; task paritas lain belum dikerjakan. **Audit paritas 2026-11 (T-240): §12.**

> **Model data berubah 2026-11-23 (K-97, T-266–T-270): node peta = baris `projects` bertingkat.** Setiap kotak di peta — dulu "grup" sintetis — sekarang satu baris tabel `projects` dengan `parent_id`; chat tetap task dengan `project_id`. `group-store.ts`, `chatGroup`, `projectGroup`, dan `localStorage` `fungu:project-map:groups` sudah **dibuang** (tanpa migrasi). Semua catatan grup sintetis di §7 (T-174), §11–§13 disimpan sebagai riwayat dan **usang untuk model data**; rujuk [NODE-PROYEK.md](NODE-PROYEK.md) dan §14 dokumen ini.
**Arah user:** UI harus **milik Fungu sendiri** — warna, tema, gaya, dan komponen Fungu, bukan
palet ZCode. Peta adalah permukaan pertama yang tampil sepenuhnya Fungu. Lihat **K-73/K-74**.

---

## 1. Kenapa dokumen ini ada

Peta di fork sekarang (T-179) adalah peta **minimal**: akar → proyek → chat, geser/zoom, lipat
proyek, tiga saringan. Kanvas Fungu lama jauh lebih kaya: 38 commit di branch `legacy-fungu`
membangun drag/ukuran node, pratinjau grup terlipat, menu kartu, multi-select, cari Ctrl+K,
folder kerja, token, badge draf, arsip, dan lain-lain.

User ingin peta fork **mendapat fitur-fitur itu** tanpa memakai data model Fungu lama. Karena itu
pekerjaannya dipecah menjadi task-task kecil yang masing-masing bisa dikerjakan di sesi berbeda.
Dokumen ini adalah "ingatan bersama"-nya.

**Jangan menyalin kode legacy apa adanya.** Kode lama bergantung pada tabel `node`/`sesi`/`event`
milik Fungu lama dan IPC `window.fungu` yang tidak ada di fork. Yang diport adalah **perilaku dan
model murninya**; datanya datang dari upstream.

---

## 2. Tiga sumber yang harus dibedakan

| Sumber | Isi | Di mana |
| --- | --- | --- |
| **Kanvas lama** | Acuan perilaku: layout, gestur, kartu, menu, saringan | `app/src/renderer/kanvas/` di `main` (sisa legacy); riwayat lengkap di branch `legacy-fungu` |
| **Peta fork sekarang** | Kode yang berjalan | `packages/ui/src/project-sidebar/workspace-map/` (`model.ts`, `WorkspaceMap.tsx`, `WorkspaceNodes.tsx`, `model.test.ts`) |
| **Data upstream** | Proyek, task, aktivitas, arsip, grup task | `useProjectDirectory()` → `ProjectTree` (`VirtualProject`, `ProjectTask`); sidecar `v4/taskListRowActivity.ts`; `TaskGroup` di `packages/services/src/task-groups/` |

Peta dipasang sebagai tampilan utama lewat `WorkspaceMainView = "map"`
(`packages/ui/src/app-shell/types.ts`) dan dirender `WorkspaceShellLayout.tsx:2848`.
Di mobile remote-control, `project-sidebar/index.tsx` masih merender peta yang sama.

---

## 3. Pemetaan data: lama → fork

| Konsep Fungu lama | Padanan di fork | Status / catatan |
| --- | --- | --- |
| **Node / grup** | `VirtualProject` (proyek) | Nama, pin, folder (`roots`), induk (`parentId`/`parent_id`), urutan (`position`). Satu node = satu baris `projects` (K-97, T-266). |
| **Chat** | `ProjectTask` (task) | Judul, `workspacePath`, status, arsip. Satu chat = satu task dengan `project_id` = node tempatnya (K-97 model 9). |
| **Grup bertingkat** | `projects.parent_id` | **Selesai K-97 (T-266–T-270).** Tidak ada lagi grup sintetis di `localStorage`; induk disimpan di database ZCode dan folder diwariskan dari leluhur terdekat. |
| **Status sesi** (`jalan`/`butuh_kamu`/`nunggu`/`beres`/`kendala`) | `MapTaskStatus` (`attention`/`running`/`waiting`/`done`/`failed`/`draft`/`idle`) | Pemetaan sudah ada di `model.ts:taskStatusOf`. Jangan bikin status baru di upstream. |
| **Bintang** (`bintang`) | `task.pinned` / `project.pinned` | Pin = bintang. "Fokus hari ini" menyaring yang pinned. |
| **Arsip** (`diarsip`) | `task.archived` | Pulihkan lewat layanan arsip upstream (`ArchiveManagement`), bukan kanal baru. |
| **Folder kerja per grup/chat** | `project_roots`, `task.workspacePath` | Node boleh tanpa folder; folder diwariskan dari leluhur terdekat (*folder efektif*, K-97 model 4). Folder yang sudah dipakai node lain ditolak (`project.root-owned-by-other`). Chip folder menampilkan folder sendiri atau warisan. |
| **Posisi seret** (`geser_x/y`) | Penyimpanan layout Fungu (localStorage/JSON) | **Jangan** tambah kolom ke tabel upstream. |
| **Ukuran kartu** (`lebar/tinggi`) | Penyimpanan layout Fungu | Sama seperti posisi. |
| **Kamera** (`fungu:kamera*`) | `fungu:project-map:view` (sudah ada) | Perlu diperluas jadi per tampilan saat fitur "masuk grup" ada. |
| **Draf komposer** (`fungu:draf:<id>`) | Draf upstream | **Perlu diverifikasi** di task T-183. `phase: "draft"` upstream adalah task draft, bukan teks komposer yang belum terkirim. |
| **Token/biaya** (`pemakaian`) | Event `task_token_usage_delta` / `usage_update`, session store | **Perlu diverifikasi** di T-183; kalau hanya tersedia untuk task hidup, tampilkan hanya untuk yang hidup. |
| **"Tandai beres"** | `task.status === "completed"` atau arsip | Upstream tidak punya aksi manual "beres" terpisah. Keputusan UI: tombol menjadi **Arsipkan** (dengan undo) atau memang tidak ada. |
| **Cari isi percakapan** | Pencarian upstream | **Ada**: `useGlobalTaskList({ kind: "all", scope: "host", searchQuery })` mengembalikan `searchSnippets` lintas workspace. Dipakai palet Ctrl+K (`MapPalette`, T-185). |
| **Panel "Semua chat di grup"** | Daftar task proyek + baca arsip | `ProjectTree` hanya memuat task non-arsip; panel arsip perlu pembacaan terpisah. |
| **ID chat** | `task.taskId` | Sudah berupa id sesi; bisa disalin seperti legacy. |

**Prinsip:** semua state yang **bukan** milik upstream (posisi, ukuran, lipatan, kamera) disimpan
di penyimpanan Fungu. Semua state yang **sudah** milik upstream (judul, pin, arsip, status,
folder) dibaca/ditulis lewat API upstream. Jangan mengubah skema database upstream tanpa alasan
kuat; kalau terpaksa, catat di daftar patch `docs/FORK.md`.

---

## 4. Inventaris kanvas lama (acuan perilaku)

Diambil dari riwayat `git log --oneline legacy-fungu -- app/src/renderer/kanvas` (38 commit).
Commit yang disebut adalah commit di `legacy-fungu`, bukan commit `main`.

### 4.1 Kanvas dan kamera
- `5408786b` T-021 — gestur: trackpad 2 jari, roda mouse, Ctrl+roda zoom, Shift+roda horizontal, seret latar (K-17).
- `89028117` T-022 — animasi 0,4 dtk untuk node/garis/kamera; `prefers-reduced-motion` dihormati (K-09).
- `49ca3c08` T-061 — seret node, offset disimpan per node.
- `eac9dc4a` T-066 — `⭯ Kembalikan posisi` per node dan `⭯ Rapikan posisi` massal.
- `ac4fa264` T-092 — ubah ukuran 8 pegangan, ukuran tersimpan, klik 2× pojok = ukuran awal.
- `2e052dc9` T-100 — kamera bergeser saat panel chat dibuka/ditarik.
- `2d5c7735` (bagian T-164) — kamera per tampilan tersimpan di `localStorage`.

### 4.2 Struktur dan skala
- `2c4b5acf` T-025 — masuk grup (klik 2×) + breadcrumb.
- `e78f0961` T-024 — lipat/buka grup + pratinjau mini SVG.
- `cf4578ab` T-058 — aturan K-16: `beres` tidak digambar, chip `✓ N`, batas 8 chat, kartu `+N chat lainnya`.
- `f9daa38d` T-059 — panel "Semua chat di grup": tab Aktif/Beres/Arsip, cari, 30/halaman.
- `4e7b1f32` T-062 — baris panel membuka chat; `00aa2959` T-067 — pulihkan dari arsip.
- `b389c70e` T-073 — klik 2× latar membuat node di titik kursor.
- `a8f33b20` T-090 — alur bikin node/chat diringkas, klik 2× grup = chat, popup folder wajib, multi-select.

### 4.3 Kartu dan kelola
- `c608313c` T-023 — tambah, ganti nama inline (F2), pindahkan, arsip + Urungkan, hapus selamanya.
- `21261b1d` / `2d5c7735` T-090 — kartu dirapikan: ikon aksi hover, chip tanpa garis, potong tengah.
- `bad3e024` T-051/T-069/T-052 — token & biaya di kartu, folder kerja dari kartu, palet cari Ctrl K.
- `a614d619` T-096 — salin ID chat dan "salin untuk agent" dari menu kartu.
- `478a72bd` / `e55481f8` T-094/T-098 — judul otomatis dari Claude, chat baru langsung fokus ke kotak pesan.
- `8ed09003` T-161 — badge draf tersimpan di kartu dan caption grup terlipat.
- `8ee910ce` T-107 — folder kerja chat dikunci setelah chat berjalan (K-53).
- `c9797cc4` T-026 — saringan Fokus hari ini / tampilkan beres / hanya butuh kamu.
- `35afcd49` T-089 — bar atas satu baris: lokasi · cari · butuh kamu · kuota · Tampilan · Pengaturan.

### 4.4 Yang sengaja **tidak** diport
- Panel chat legacy (`app/src/renderer/chat/`) — chat di fork sudah lengkap dari upstream.
- Pengaturan provider/Sumber AI legacy — provider di fork milik upstream.
- Tray, login Claude, MCP — semua sudah ada di upstream.

---

## 5. Yang sudah ada di peta fork

- **Kulit kanvas legacy (T-187):** palet Fungu terang/gelap dari `tema/dasar.css` di `map-theme.css` — latar hangat + dot grid, kartu border 2 px warna status dengan tint 10 %, pill solid, badge hitung solid, chip `✓ N`, pratinjau mini, `+N` dashed, edge 1,6 px, toolbar/legenda/petunjuk/tombol bergaya panel. Tema gelap lewat `.dark .fungu-map`, tanpa tombol tema (K-45).
- Tata letak horizontal akar → proyek → chat (`layoutMap`), garis siku (`wirePath`), fit (`fitTransform`).
- **Mesin kanvas (T-173):** gestur roda mouse vs trackpad, Ctrl/pinch zoom di bawah kursor, Shift horizontal, seret latar, `adjustForResize` saat ukuran layar berubah; kamera `{x,y,k,w,h}` per tampilan di `fungu:project-map:view` (migrasi bentuk lama), tween 0,4 dtk + `prefers-reduced-motion`; seret node (ambang 3 px) dan ukuran 8 pegangan yang disimpan di `fungu:project-map:layout`; `⭯ Rapikan posisi`; klik chat membuka chat, klik proyek memilih, klik 2× proyek lipat/buka, Ctrl/⌘+klik multi-select, Esc lepas pilihan; F2/Del disiapkan untuk T-184.
- Lipat/buka proyek (default terlipat), tersimpan di `fungu:project-map:expanded`.
- Saringan "Semua", "Butuh kamu", "Sembunyikan beres"; legenda; meta jumlah proyek/chat.
- Klik task membuka chat; task aktif diberi cincin amber.
- Status task dari aktivitas upstream (`taskStatusOf`), termasuk `attention`, `failed`, `running`, `draft`, `done`.

- **Navigasi (T-185):** bar satu baris — breadcrumb `Peta › Proyek`, tombol cari (**Ctrl+K** membuka palet: proyek, chat termasuk arsip, isi percakapan lewat `useGlobalTaskList`, serah-terima ke Command Center), chip **Butuh kamu**, chip **kuota** paket (snapshot entitlement; sembunyi tanpa paket), popover **Tampilan** (Fokus hari ini, Beres ditampilkan, Butuh kamu, Rapikan posisi), tombol **Pengaturan**, chip Proyek baru; penanda saringan aktif bisa dilepas. **Masuk proyek** lewat menu kartu: proyek jadi akar tampilannya dan kamera disimpan per tampilan (`fungu:project-map:view:g<key>`).

**Node bertingkat (K-97, T-266–T-270):** setiap kartu adalah baris `projects`; anak disimpan di `parent_id`, urutan di `position`, folder di `project_roots` (boleh kosong dan diwariskan dari leluhur). Kartu chat tetap task dengan `project_id`. Grup sintetis, `group-store.ts`, dan `localStorage` `fungu:project-map:groups` sudah dihapus (T-267). Butir lain dari daftar lama sudah dikerjakan di T-181/T-183/T-184/T-185/T-187.

---

## 6. Urutan task (dan kenapa urutannya begitu)

| Task | Isi | Butuh | Hasil yang bisa dipakai |
| --- | --- | --- | --- |
| ~~**T-182**~~ | **Dibatalkan (K-74)** — mockup baru ditolak user; visual dari kanvas legacy + mockup lama | – | – |
| **T-173** | Mesin kanvas: gestur, kamera, animasi, seret, ukuran, rapikan | T-179 ✅ | Peta terasa seperti kanvas, bukan halaman statis |
| **T-183** | Kartu & status: pratinjau, chip, token, draf, folder, aksen | T-173 | Kartu kaya informasi seperti legacy |
| **T-187** | Kulit kanvas legacy: palet + anatomi kartu `kanvas.css` | T-183 ✅ | Peta terlihat seperti kanvas Fungu lama, bukan ZCode |
| **T-181** | Jalan proyek: buat/ubah/hapus proyek dari peta/titlebar | T-179 ✅ | Proyek bisa dikelola tanpa panel kiri |
| **T-184** | Kelola node: menu, rename, pindah, pin, arsip, multi-select | T-183, T-181 | Peta bisa dipakai kerja penuh |
| **T-185** | Cari & saringan: bar atas, masuk grup, Ctrl+K, kuota | T-183 | Navigasi cepat |
| **T-186** | Skala besar: arsip otomatis, sembunyikan beres, culling | T-183, T-185 | Tetap enak dengan ratusan chat |
| ~~**T-174**~~ | ~~Grup bertingkat + folder per grup~~ | T-183, T-184 | **Digantikan K-97 (T-266–T-270):** bukan grup sintetis, tetapi pohon `projects.parent_id` |
| **T-180** | Skin Fungu seluruh aplikasi (lapis 1) | T-173 | Wajah Fungu di chat/settings, bukan hanya peta |

Urutan itu sengaja: **mesin kanvas dulu** (supaya interaksi benar dan lapisan visual legacy bisa
dipasang), **kartu** (supaya informasi benar), lalu **kelola/cari/skala**, dan **struktur
bertingkat** paling akhir karena butuh keputusan model data. T-182 dihapus: **tidak ada mockup
baru**; acuan visual = `design/acuan/` yang sudah disetujui + `app/src/renderer/kanvas/kanvas.css`.

---

## 7. Rincian tiap task

### T-182 · Dibatalkan (K-74) — mockup + token visual Fungu untuk peta

> **Dibatalkan 2026-11-12.** User menolak mockup baru hasil task ini ("jelek bgt, ga interactive") karena kanvas Fungu lama sudah lengkap dan sudah disetujui. **Jangan membuat mockup peta baru.** Acuan visual peta = `design/acuan/` yang ada + `app/src/renderer/kanvas/kanvas.css`; token diambil dari kanvas legacy. Sisa isi bagian ini disimpan sebagai catatan sejarah dan **tidak dikerjakan**.

**Tujuan (lama):** peta punya wajah Fungu sendiri (K-73), disetujui user sebelum kode komponen.

**Lingkup:**
1. Buat `design/acuan/Fungu Peta Fungu.html` (satu file, terang + gelap, ikut `prefers-color-scheme`).
   Isi minimal:
   - kartu akar, kartu proyek (normal, terlipat, online/offline), kartu chat (semua status);
   - chip `✓ N`, kartu `+N chat lainnya`, pratinjau mini grup terlipat;
   - chip folder/workspace, token, badge draf, aksen "butuh kamu", cincin chat aktif;
   - bilah atas satu baris (lokasi/cari/butuh kamu/kuota/Tampilan/Pengaturan) versi Fungu;
   - menu kartu, kotak multi-select + bilah aksinya, dialog hapus;
   - contoh kanvas ramai (±10 proyek, ±100 chat) supaya keputusan skala terlihat.
2. Tentukan token Fungu: palet terang/gelap, tipografi, radius, shadow, spasi, gerak 0,4 dtk,
   latar titik. Tulis sebagai CSS variable dengan awalan `--fungu-*` di berkas tema peta.
3. Tunjukkan ke user. **Jangan menulis komponen sebelum mockup disetujui.**

**Berkas:**
- `design/acuan/Fungu Peta Fungu.html` (baru)
- `design/README.md` (daftar mockup)
- Berkas token: pilih salah satu, catat alasannya —
  (a) `packages/ui/src/project-sidebar/workspace-map/fungu-theme.css` (paling kecil, ikut modul
  `project-sidebar` yang sudah managed), atau
  (b) modul managed baru `packages/ui/src/fungu-theme/` lewat `architecture:adopt` (kalau token
  akan langsung dipakai T-180 di seluruh aplikasi).

**Selesai kalau:** mockup disetujui user; token terdefinisi untuk terang + gelap; `tsc -b packages/ui`
dan `oxlint` bersih; belum ada komponen peta yang diubah.

**Catatan:** Jangan memakai `text-sm`/`text-xs` mentah; ikuti `DESIGN.md` upstream untuk ukuran
tipografi, lalu override nilainya dengan token Fungu. Tema tetap mengikuti OS (K-45), tanpa tombol
ganti tema.

---

### T-173 · Mesin kanvas peta Fungu

**Tujuan:** interaksi kanvas legacy di atas peta fork.

**Lingkup:**
1. **Gestur** — port aturan `app/src/renderer/kanvas/gestur.ts` (murni): bedakan roda mouse vs
   trackpad, Ctrl/pinch = zoom di bawah kursor, Shift = horizontal, seret latar = geser,
   `sesuaikanUkuran` saat layar berubah.
2. **Kamera** — port `kamera-simpan.ts`: simpan `{x,y,k,w,h}`, pulihkan dengan kompensasi ukuran
   layar; kunci per tampilan (siap untuk "masuk grup" T-185). Ganti mekanisme sekarang yang hanya
   satu kunci.
3. **Animasi** — port `animasi.ts`: tween kamera 0,4 dtk, easing in-out kubik, hormati
   `prefers-reduced-motion`. Gestur dan seret **tidak** lewat tween (K-09).
4. **Seret node** — port `seret-node.ts`: ambang 3 px, offset per node, simpan ke penyimpanan layout
   Fungu (localStorage `fungu:project-map:layout` atau berkas JSON; **bukan** tabel upstream).
5. **Ubah ukuran node** — port `ukuran-node.ts`: 8 pegangan, lebar minimum, tinggi minimum = isi,
   klik 2× pojok = ukuran awal. Ukuran disimpan di penyimpanan layout yang sama.
6. **Rapikan posisi** — reset offset satu node dan semua node, lalu fit ulang dengan animasi.
7. **Klik 2×** — di latar: buat proyek/chat baru? **Tunda ke T-181/T-184** karena butuh alur
   pembuatan upstream. Di task ini cukup: klik 2× kartu proyek = buka/tutup, klik 2× kartu chat =
   buka chat.
8. **Keyboard** — Esc lepas pilihan, F2 rename (siap untuk T-184), Del arsip (siap untuk T-184).

**Berkas:**
- `packages/ui/src/project-sidebar/workspace-map/` — pecah menjadi modul kecil yang masing-masing
  < 800 baris: `gesture.ts`, `camera.ts`, `animation.ts`, `drag.ts`, `resize.ts`, `layout-store.ts`
  (nama Inggris, sesuai K-69).
- `WorkspaceMap.tsx` memakai modul-modul itu.
- Tes murni untuk tiap modul; daftarkan di `scripts/engineering-test-files.json` bila berkas tes baru.

**Selesai kalau:** geser/zoom terasa sama dengan legacy; node bisa diseret dan ukurannya diubah;
posisi/ukuran bertahan setelah peta ditutup dan dibuka; perubahan tata letak dianimasikan 0,4 dtk;
`prefers-reduced-motion` dihormati; tes lulus; dicoba di jendela nyata.

**Jebakan:** peta di-unmount saat chat dibuka, jadi state kamera/posisi tidak boleh hanya di React
state. Jangan memakai wheel listener pasif (zoom halaman ikut jalan).

---

### T-183 · Kartu dan status peta Fungu

**Tujuan:** kartu akar/proyek/chat memuat informasi yang sama dengan legacy, dengan visual Fungu.

**Lingkup:**
1. **Kartu proyek** — nama, hitungan status, bilah status, lipat + pratinjau mini, chip `✓ N`
   (task selesai yang disembunyikan), kartu `+N chat lainnya` (batas 8), penanda offline,
   ikon aksi hover (chat baru, subgrup, folder, fokus).
2. **Kartu chat** — judul, titik/pill status Fungu (`Butuh kamu`, `Lagi jalan`, `Nunggu`,
   `Beres`, `Ada kendala`, `Draf`), ringkasan aktivitas terakhir, token (kalau tersedia),
   badge draf, chip folder/workspace, aksen `butuh kamu`, cincin chat aktif.
3. **Status & saringan** — pastikan pemetaan `taskStatusOf` menghasilkan label Fungu; sembunyikan
   `done` secara default dengan chip `✓ N` (mengikuti K-16 versi fork).
4. **Verifikasi data** — cek ketersediaan token/biaya dan draf di upstream. Kalau tidak tersedia
   untuk semua task, tampilkan hanya untuk task hidup dan catat batasannya di dokumen ini.

**Berkas:** `WorkspaceNodes.tsx` (pecah bila perlu), `model.ts`, locale `map.*` di
`packages/ui/src/i18n/locales/{en-US,zh-CN}.ts`.

**Selesai kalau:** kartu menampilkan semua informasi yang datanya tersedia; status tidak salah
label; kartu terlipat punya pratinjau; tes model diperbarui; dicoba di jendela nyata dengan data
asli.

**Hasil (2026-11-13, S-2026-11-13-zcode-peta-kartu):**

- **Status label Fungu** dipakai apa adanya: `attention` → "Butuh kamu", `running` → "Lagi jalan",
  `failed` → "Kendala", `waiting` → "Nunggu", `draft` → "Draf", `done` → "Beres", `idle` →
  "Nganggur". `done`/`idle` tetap hanya titik warna (tanpa pill) supaya 150+ kartu tidak jadi derau;
  status lain memakai pill. `draft` kini ikut `MAP_PILLED_STATUSES`.
- **Beres disembunyikan default.** `MapFilters` sekarang `{attentionOnly, showDone}`
  (`hideDone` dihapus). Setiap proyek menyimpan `doneCount` dari daftar sebelum filter; chip `✓ N`
  menampilkannya dan sekali klik mengaktifkan `showDone` (sementara; T-184 akan menggantinya dengan
  panel "Semua chat"). Toolbar memakai chip "Tampilkan beres".
- **Batas 8 + `+N`.** `layoutMap` menggambar maksimal `MAP_CHAT_LIMIT` (8) chat per proyek, sisanya
  menjadi satu kartu `more` (`+N chat lainnya`, `data-testid="project-map-more"`) di kolom chat.
  Kartu ini masih **informatif**; membuka daftarnya menunggu T-184.
- **Pratinjau mini.** Proyek terlipat yang punya chat hidup meninggi ke 118 px dan menampilkan SVG
  batang status (`project-map-preview`) + caption "N chat di dalam" (jumlah total termasuk beres).
  Proyek terlipat tanpa chat hidup tetap 56 px.
- **Data yang benar-benar tersedia di tree desktop** (sudah diverifikasi di kode, bukan tebakan):
  - `lastError.message`, `target` (`summaryTitle`/`objective`, `tokensUsed`), `pinned`, `unreadAt`,
    `workspacePath`, `workspaceIdentity`, `status` — semua ada di `ProjectTask`/`meta_json`.
  - **Draf** ada di `localStorage` renderer: `zcode-v4-composer-drafts:v1:<workspaceKey>` berisi
    `scopes[sessionId] = { text, updatedAt }` (`v4/composer/composerDraftStore.ts`). Kartu
    menampilkan "Draf tersimpan · waktu" hanya untuk teks non-kosong; scope `__draft__` (chat baru)
    diabaikan.
  - **Token/biaya** per chat **tidak** dipersist upstream: `ZCodeTaskTokenUsageDelta` hanya event
    streaming, `usage-stats` agregat per model, dan `meta_json` tidak menyimpan pemakaian. Satu-satunya
    angka per chat adalah `target.tokensUsed` milik sesi `/goal`; kartu menampilkan chip token hanya
    untuk itu. **Biaya (USD) tidak ditampilkan sama sekali.**
  - **Ringkasan aktivitas terakhir**: `SessionSummary.lastAssistantPreview` ada di protokol
    sessions-index, tetapi tidak ikut di-join ke `ProjectTree` desktop (activity dari
    `WindowHostControllerTaskRow` hanya `phase/lastActivityAt/hasBackgroundWork/...`). Baris kedua
    karena itu memakai `lastError` lebih dulu, lalu objective goal, lalu waktu relatif + chip folder.
  - **Chip folder** hanya muncul bila `workspacePath` chat berbeda dari root utama proyek
    (meniru chip folder legacy yang tidak menampilkan folder warisan). Proyek tanpa root / cabang
    "Tanpa proyek" tidak menampilkan chip.
  - **Online/offline** dari `ProjectAvailability` (sudah ada) + `primaryRootStatus === "missing"`
    ditampilkan sebagai "folder hilang".
- **Ditunda:** ikon aksi hover di kartu proyek (chat baru, subgrup, folder, fokus) karena
  handler-nya lahir di T-181/T-184; mengklik `+N`/`✓ N` untuk membuka panel daftar (T-184).

**Berkas hasil:** `model.ts`, `WorkspaceNodes.tsx`, `WorkspaceToolbar.tsx` (baru), `cards.ts`,
`preview.ts`, `drafts.ts`, `useTaskDrafts.ts`, tes `model/cards/preview/drafts`, locale `map.*`.

---

### T-187 · Kulit kanvas legacy untuk Peta Fungu

**Tujuan:** peta memakai palet dan anatomi kartu Fungu lama, bukan token visual ZCode. Visual
murni — data, `layoutMap`, ukuran kartu, filter, dan perilaku klik tidak berubah.

**Sumber:** `app/src/renderer/tema/dasar.css` (palet), `app/src/renderer/kanvas/kanvas.css`
(kartu, pill, badge, pratinjau, edge), `KartuNode.tsx`, dan mockup `design/acuan/Fungu Node Tree.html`.

**Yang dipasang (T-187):**

- **Berkas tema baru** `workspace-map/map-theme.css`, diimpor `WorkspaceMap.tsx`. Token
  `--fungu-bg/dot/panel/panel2/line/ink/soft/faint/node/edge/hover/sel` bernilai persis seperti
  `dasar.css`; palet gelap ditulis `.dark .fungu-map` karena upstream men-toggle `.dark` di `<html>`
  (`useTheme.ts`). Tidak ada tombol tema (K-45).
- **Kartu** (`.fungu-card`): `border: 2px solid var(--c)`, latar
  `color-mix(in srgb, var(--c) 10%, var(--fungu-node))`, radius 10 px, padding 8 px 12 px,
  transisi 0,4 dtk untuk posisi/ukuran + 0,25 dtk shadow + 0,3 dtk warna, animasi muncul
  `scale(0.92)` → 1. Hover ring `0 0 0 4px color-mix(var(--c) 22%)`; terpilih ring accent 45 %
  (memakai `!important` karena `styles.css` punya `*:focus { box-shadow: none !important }`).
- **Warna `--c`:** chat = warna status (`--fungu-run/ask/idle/done/err`), proyek & akar = accent
  `#7c6cf0` (legacy: warna grup default). Status tetap sama di terang/gelap.
- **Anatomi:** pill status solid (`background: var(--c)`, teks putih, 10,5 px/700, radius 99),
  badge hitung proyek solid (min-width 17 px), chip `✓ N` tint done, pratinjau mini (bingkai
  `line`, latar `bg`, caption soft 11,5 px), kartu `+N` dashed, root padding 10×16 dengan judul
  20 px/800, pulsasi `butuh kamu` 1,6 dtk (ring statis saat `prefers-reduced-motion`).
- **Kanvas:** dot grid `--fungu-dot` (`gesture.ts`), garis `stroke: var(--fungu-edge)`,
  `stroke-width: 1.6`; toolbar/legenda/petunjuk/tombol `+ ⛶ − ⭯` bergaya panel legacy; chip
  toolbar aktif = tint `--fungu-sel` + border accent.
- **Kelas:** `fungu-map`, `fungu-canvas`, `fungu-card` + varian (`-root/-project/-task/-more`),
  `fungu-card-title/-name/-bar/-sub/-detail/-meta/-draft`, `fungu-pill`, `fungu-count`,
  `fungu-done-chip`, `fungu-mini`, `fungu-embed/-cap`, `fungu-chip`, `fungu-legend`,
  `fungu-controls/-control`, `fungu-hint`. Tailwind tinggal untuk posisi/ukuran/responsif.

**Batas yang dipertahankan:** `layoutMap`, `MAP_*_CARD`, filter, `data-*`, `data-testid`, event
delegation, kamera, dan penyimpanan layout tidak berubah. `WorkspaceMap.tsx` 756 baris (< 800).

**Verifikasi:** 144 tes workspace-map lulus; `tsc -b packages/ui --force`, oxlint, oxfmt,
`architecture:check --changed` bersih; uji jendela nyata terang/gelap (9 proyek · 162 chat),
hover/selected ring, Ctrl+klik, lipat/buka, nol galat konsol. Detail di PROGRESS 2026-11-13.

**Berkas hasil:** `map-theme.css` (baru), `WorkspaceNodes.tsx`, `WorkspaceMap.tsx`,
`WorkspaceToolbar.tsx`, `gesture.ts`, `gesture.test.ts`, docs.

---

### T-181 · Jalan proyek dari peta/titlebar

**Selesai 2026-11-13 (K-75).** Dialog `ProjectCreation`/`ProjectEditor` upstream dipasang ulang, tapi
pembukanya dari peta — panel kiri yang dulu memilikinya sudah dihapus di T-179.

**Lingkup yang dikerjakan:**
1. Chip primer **Proyek baru** di toolbar peta (`project-map-new-project`) → `ProjectCreation`.
   *(Dihapus dari bar di T-198, K-80; `ProjectCreation` tetap dipakai dari keadaan kosong dan klik 2× kanvas.)*
   Proyek baru muncul setelah `refresh`; tanpa draf chat, `onCreateTask` hanya diteruskan kalau shell
   menyediakannya.
2. Aksi pensil di baris judul kartu proyek (`project-map-edit-project`) → `ProjectEditor` (ganti nama,
   folder, hapus dengan konfirmasi bawaan upstream). Redup sampai kartu hover/pilih/fokus, mengikuti
   posisi aksi baris kartu legacy. Cabang "Tanpa proyek" tidak punya aksi ini.
3. Lookup key kartu → proyek upstream di `project-dialogs.ts` (murni, dites): key `projectKey()`
   membawa host, proyek terhapus tidak pernah terbuka.

**Tidak dikerjakan (alasannya):**
- Tombol proyek di titlebar — saat di dalam chat, menu workspace komposer sudah punya "Buat proyek"
  dan tombol ubah proyek, jadi titlebar hanya akan menduplikasi jalur itu (K-75).
- Membuat chat di dalam proyek baru otomatis → T-184 (`handleCreateProjectDraft` di shell sudah siap
  tapi belum dipakai).
- Menerjemahkan teks di dalam `ProjectCreation`/`ProjectEditor`: itu permukaan upstream yang masih
  Inggris/China; yang Fungu tambahkan hanya label pembukanya (`map.newProject`, `map.editProject`).

---

### T-184 · Kelola node di peta

**Tujuan:** peta bisa dipakai kerja penuh, bukan hanya melihat.

**Lingkup:**
1. Menu kartu (⋯ / klik kanan): tambah chat, tambah subgrup (setelah T-174; sebelum itu nonaktif),
   ganti nama (F2), pindahkan ke proyek lain, pin/bintang, salin ID task, salin untuk agent,
   arsipkan + Urungkan, hapus dengan konfirmasi.
2. Rename inline di kartu (Enter simpan, Esc batal), memakai API rename task/proyek upstream.
3. Pindahkan task antarproyek (kalau API upstream mendukung; kalau tidak, catat dan tunda).
4. Multi-select Ctrl+klik: kotak pilihan + bilah aksi (pin, pindah, arsip, hapus, lepas).
5. Panel "Semua chat di proyek": tab Aktif/Beres/Arsip, cari, muat bertahap, pulihkan arsip.
6. Toast Urungkan untuk arsip.

**Berkas:** `workspace-map/` + komponen menu/dialog baru; locale `map.*`.

**Selesai kalau:** semua aksi punya jalur nyata ke API upstream (tidak ada tombol mati); arsip
bisa diurungkan; hapus punya konfirmasi; dicoba di jendela nyata.

**Hasil (T-184, `S-2026-11-13-zcode-peta-kelola-node`):**
- **Menu kartu** (`MapNodeMenu`): dibuka dari tombol **⋯** di kartu (menggantikan pensil T-181 di kartu proyek, jadi tidak ada dua ikon) atau **klik kanan** pada kartu; klik kanan sekaligus memilih kartu itu. Posisi di ruang layar (tidak ikut zoom), dijepit ke jendela, ↑/↓ + Esc.
- **Chat:** ganti nama (F2), bintang, pindahkan, kembalikan posisi, salin ID task, salin untuk agent, arsipkan (Del), hapus selamanya.
- **Proyek:** tambah chat (lewat `onCreateTask` shell, `handleCreateProjectDraft` akhirnya terpakai), tambah subgrup **nonaktif** dengan catatan "belum bisa" sampai T-174, ubah proyek (dialog upstream), bintang proyek (`saveProject.pinned`), kembalikan posisi, semua chat.
- **Rename inline** hanya untuk chat (`renameTask`): Enter simpan, Esc batal, blur simpan, nama kosong/>200 ditolak dengan toast. Proyek tetap lewat `ProjectEditor` karena tidak ada API rename proyek.
- **Pindah** (`IProjectService.moveTask`): dialog memilih proyek tujuan; proyek asal dan host lain nonaktif; bila foldernya belum terdaftar di tujuan, muncul konfirmasi "Tambahkan folder" (`addMissingRoot`) — sama seperti baris proyek upstream.
- **Arsip + Urungkan:** toast 6 dtk dengan tombol Urungkan (memakai `variant: info`; varian `default` upstream tidak menggambar tombol aksi). Multi-select: Del atau tombol arsip di bilah aksi mengarsipkan semuanya sekaligus dan Urungkan mengembalikan semuanya.
- **Hapus:** `useConfirmDialog` upstream, `confirmVariant: "destructive"`, judul menyebut jumlah chat dan mengingatkan bahwa arsip lebih aman.
- **Multi-select** (Ctrl/⌘+klik): kotak putus-putus + bilah aksi di ruang layar — bintang (satu tombol, pin/unpin berdasarkan "semua sudah berbintang"), pindah, arsip, hapus, lepas.
- **Panel "Semua chat di proyek"** (`MapChatsPanel`): dibuka dari menu, dari `+N` (tab yang memuat chat terlipat), dan dari chip `✓ N` (tab Beres). Tab Aktif/Beres/Arsip dengan hitungan, saring nama (250 ms), 30 baris per halaman + "Muat N lagi · sisa M", tombol **Pulihkan** pada baris arsip. Paging **lokal**: pohon upstream sudah memuat arsip, jadi tidak ada query/IPC baru.
- **Modul:** `node-actions.ts` (menu, validasi nama, teks salin), `chat-list.ts` (tab/saring/paging), `useMapNodeActions.tsx` (semua efek samping), `useMapPointer.ts` (gestur kanvas dipindah keluar supaya `WorkspaceMap.tsx` tetap < 800 baris). `MAP_CHAT_PAGE` = 30.
- **Batas:** "tambah subgrup" menunggu T-174; tidak ada penanda "dibuka" untuk chat arsip yang dibuka dari panel (memakai jalur `onOpenTask` biasa); bintang/arsip/hapus mengikuti aturan upstream (arsip tetap terlihat di upstream, hanya peta yang menyembunyikannya).

---

### T-185 · Cari dan saringan peta

> **Selesai 2026-11-13** (S-2026-11-13-zcode-peta-cari-saringan; tes workspace-map 215, uji jendela 32/32). Hasil: `map-search.ts`/`map-filters.ts`/`map-quota.ts` (murni), `MapPalette.tsx` (Ctrl+K), `MapQuotaChip.tsx`, toolbar satu baris, "masuk proyek" (`layoutMap(..., { root: false })` + kamera per tampilan), dan `App.tsx` tidak mendaftarkan Command Center saat tampilan peta. **Tidak** dibuat: klik 2× untuk masuk proyek (klik 2× milik lipat/buka, paritas T-173; T-174 yang memutuskan), dan chip kuota belum terlihat di jendela nyata karena profil uji tanpa paket coding.

**Tujuan:** navigasi cepat seperti legacy.

**Lingkup:**
1. Bar atas satu baris: lokasi/breadcrumb (untuk "masuk proyek"), tombol cari, chip **Butuh kamu**
   dengan jumlah, chip kuota/token, popover **Tampilan** (Fokus hari ini = pinned, tampilkan beres,
   rapikan posisi), popover **Pengaturan** (jalan ke Pengaturan upstream).
2. "Masuk proyek": proyek jadi akar tampilan, breadcrumb untuk kembali, kamera per tampilan.
3. Palet Ctrl+K: cari proyek/task/isi percakapan; ↑↓ Enter Esc; termasuk arsip bila API
   pencarian upstream mendukung.
4. Penanda saringan aktif yang bisa dilepas.

**Berkas:** `workspace-map/` + locale.

**Selesai kalau:** Ctrl+K membuka palet dari mana pun; filter mengubah peta tanpa flicker; kamera
kembali ke tampilan sebelumnya saat keluar dari proyek.

---

### T-186 · Skala besar

> **Selesai 2026-11-14** (S-2026-11-13-claude-peta-193-186; melanjutkan draf subagent yang mati;
> tes workspace-map 301 lulus, +31 tes murni). Hasil:
> - **Culling viewport** (`viewport.ts`, murni): hanya kartu di dalam rect dunia terlihat
>   (viewport dibagi zoom, diperluas margin `MAP_CULL_MARGIN`=240 px **skala layar**) yang
>   dipasang di DOM; kartu terpilih/sedang rename/sedang drag selalu digambar (`keep`); kawat
>   diuji lewat `wireBounds` dan kawat yang hanya menyilang layar tetap digambar. Rect `null`
>   sebelum kanvas terukur = gambar semua (tidak ada layar kosong di frame pertama).
> - **Zoom berjenjang** (`detail-level.ts`, murni): LOD `full`/`compact`/`minimal` pada ambang
>   0,6/0,35 — pratinjau mini, chip folder/token, baris detail/draf, ikon hover, dan waktu
>   dilepas saat diperkecil, kembali saat diperbesar; ukuran kartu tetap di semua tingkat, jadi
>   tidak ada re-layout atau lompatan.
> - **Anti re-render**: aksi kartu dikemas sebagai bundle stabil per jenis
>   (`MapProjectActions`/`MapTaskActions`), sehingga gerakan kamera tidak membuat closure baru
>   untuk setiap kartu. Kartu yang pertama kali digambar fade-in sekali (`.fungu-card-enter`);
>   yang kembali dari cull margin tidak mengulang animasinya, jadi pan tidak berkedip.
> - **Telemetri ringan**: `[data-map-world]` membawa `data-map-drawn/total/wires/wires-total/
>   detail`, plus `console.debug("[map] cards N/M, wires X/Y")` dev-only. Tanpa UI.
> - Sembunyikan beres + `✓ N` dan batas `MAP_CHAT_LIMIT` + kartu `+N` sudah ada (T-183/T-185),
>   diverifikasi, tidak dikerja ulang.

> **Arsip otomatis (diputuskan & dikerjakan, T-196 / K-78):** chat **beres** yang terakhir
> aktif **lebih dari 1 hari** diarsipkan sendiri oleh peta (sekali setelah pohon termuat, lalu
> tiap jam), lewat jalur arsip upstream yang sama dengan menu kartu + toast Urungkan; chat yang
> dipin dilewati. Legacy memakai ambang 7 hari; user memilih 1 hari (2026-11-14).

**Belum terukur di dokumen ini:** fps jendela nyata — hasilnya sudah dicatat di PROGRESS
2026-11-14 (59,7–60,1 fps pada 78 kartu, culling terbukti 7/78 dan 0/78).

**Tujuan:** peta tetap enak dengan ratusan/ribuan chat.

**Lingkup:** sembunyikan `done` (sudah), batas chat per proyek + `+N`, arsip otomatis (pakai
mekanisme upstream bila ada), culling node di luar viewport, zoom berjenjang/klaster, dan
telemetri jumlah node digambar vs total bila perlu.

**Selesai kalau:** dengan data asli ratusan chat, peta tetap 60 fps saat geser/zoom dan tidak
menggambar node di luar layar.

---

### T-174 · Grup bertingkat + folder per grup

> **USANG sejak 2026-11-23 (K-97, T-266–T-270).** Jangan mengerjakan atau meniru bagian ini. Grup sintetis di `localStorage` `fungu:project-map:groups` sudah dibuang; semua node sekarang baris `projects` dengan `parent_id` (T-266 service, T-267 peta, T-268 menu, T-269 chat, T-270 uji ujung-ke-ujung). Teks di bawah adalah riwayat keputusan K-79 yang digantikan K-97.

> **Selesai 2026-11-14** (S-2026-11-14-claude-peta-grup; keputusan **K-79**). Grup = kontainer
> sintetis milik Fungu di localStorage `fungu:project-map:groups` (`group-store.ts`); proyek
> tidak pernah bersarang di proyek. Grup level peta berisi grup + proyek; grup ber-scope
> proyek berisi chat proyek itu + subgrup. Chat di grup hanyalah klaim tampilan (`chatGroup`)
> yang dihormati selama scope cocok. Folder grup diwarisi chat **baru** lewat `targetWorkspace`
> upstream. Layout digeneralisasi jadi rekursif (`map-forest.ts`), kartu grup = `GroupNode`,
> menu proyek kini punya "Tambah subgrup" aktif dan "Pindahkan ke grup…", menu akar punya
> "Tambah grup". Pertanyaan model di bawah dicatat sebagai keputusan yang bisa dikoreksi user
> — jawaban yang dipakai ada di [KEPUTUSAN.md](KEPUTUSAN.md#k-79--grup-bertingkat-peta--grup-sintetis-milik-fungu-t-174).

**Keputusan yang harus diambil lebih dulu (tulis sebagai K-xx):**
- Apakah grup bertingkat memakai `TaskGroup` upstream (datar) + `VirtualProject` sebagai folder,
  atau layout Fungu sendiri (proyek bisa berada di dalam grup sintetis yang disimpan di
  penyimpanan Fungu)?
- Apakah grup sintetis boleh berisi chat langsung, atau hanya proyek?
- Bagaimana folder diwariskan: `project.roots` untuk proyek, `workspacePath` untuk task?

**Jangan** menambah tabel upstream tanpa alasan kuat. Kalau memakai penyimpanan Fungu, catat
keterbatasannya (tidak ikut tersinkron antar mesin, tidak terlihat oleh fitur upstream lain).

---

### T-180 · Skin Fungu seluruh aplikasi

Task sudah ada. Perbarui arahnya mengikuti K-73: bukan sekadar menimpa `.theme-zai-*` dengan warna
lain, tetapi **design system Fungu** (token dari T-182) yang dipromosikan ke seluruh permukaan:
titlebar, chat, settings, dialog, kartu tool. Tulis ulang renderer tetap ditolak; yang diganti
bertahap adalah token dan permukaan, bukan fitur.

---

## 8. Aturan teknis yang berlaku di semua task

1. **Mockup dulu** untuk setiap perubahan UI (AGENTS.md). Untuk peta, acuannya **mockup yang sudah
   disetujui** + `kanvas.css` legacy; **jangan membuat mockup peta baru** (K-74). Perbarui
   `design/acuan/` hanya kalau ada permukaan yang benar-benar baru.
2. **Modul managed.** `architecture:check --changed` menolak berkas baru di luar modul managed.
   Peta ada di modul `project-sidebar`; modul baru wajib lewat `architecture:adopt`. Maks 800
   baris per berkas.
3. **Bahasa.** Teks UI Indonesia lewat locale `map.*`; kode, nama berkas, dan tes Inggris (K-69).
4. **Token.** Pakai token Fungu dari `workspace-map/map-theme.css` (`--fungu-*`, T-187), bukan warna
   hex lepas. Warnanya sama dengan `app/src/renderer/tema/dasar.css`; kalau perlu token baru,
   tambahkan di berkas itu dan catat alasannya.
5. **Tes.** Tambahkan tes murni untuk gestur, kamera, animasi, layout, drag, resize, dan aturan
   tampil. Daftarkan berkas tes baru di `scripts/engineering-test-files.json`.
6. **Catat patch.** Setiap berkas upstream yang berubah masuk daftar `docs/FORK.md`.
7. **Verifikasi sebelum selesai:**
   ```bash
   node_modules/.bin/tsc -b packages/ui --force
   node_modules/.bin/oxlint
   node_modules/.bin/oxfmt --check
   node_modules/.bin/vitest run --project engineering packages/ui/src/project-sidebar/workspace-map/model.test.ts
   ```
8. **Uji jendela nyata** dengan data asli (`ZCODE_DATA_BASE_DIR` sementara atau profil asli sesuai
   instruksi user). Catat hasilnya di PROGRESS.
9. **Commit + push** satu task satu commit, pesan `<ringkasan> (T-xxx)`.

---

## 9. Jebakan yang sudah ditemui

- **Peta unmount saat chat dibuka.** Kamera, posisi, ukuran, dan lipatan harus hidup di luar React
  (localStorage/JSON) atau akan hilang.
- **`ProjectTree` hanya memuat task non-arsip.** Panel arsip butuh pembacaan terpisah
  (`ArchiveManagement`/layanan arsip).
- **Status `running` yang tersimpan tidak boleh dipercaya.** Upstream menyimpannya setelah crash;
  `model.ts` sengaja mengabaikannya. Jangan "memperbaiki" itu.
- **Proyek remote/offline.** `project.online === false` harus tetap tampil (redup), jangan
  dihilangkan.
- **Dua sistem pengelompokan upstream.** `VirtualProject` (folder) dan `TaskGroup` (datar, warna)
  sama-sama ada. ~~Jangan mencampurnya tanpa keputusan di T-174.~~ **Sudah diputuskan K-97:** peta
  hanya memakai `VirtualProject` bertingkat; `TaskGroup` bukan node peta.
- **`workspacePath` bukan folder kerja yang bisa diganti.** Di fork, task selalu punya workspace;
  dialog folder legacy tidak relevan.
- **Kamera lama hanya satu kunci.** Saat menambah "masuk proyek", buat kunci per tampilan dan
  migrasikan kunci lama sebagai tampilan akar.
- **`fungu:project-map:expanded` menyimpan yang terbuka, bukan yang terlipat.** Pertahankan
  semantik itu agar proyek baru mulai terlipat.
- **Jangan menyentuh nama paket `@zcode/*`, `LICENSE`, `NOTICE.md`, `THIRD-PARTY-NOTICES.md`.**
- **Derau CRLF** di `apps/zcode-cli/packages/node-repl-host/dist-types/*.d.ts` bukan perubahan;
  jangan ikut di-commit.

---

## 10. Cara memulai sesi berikutnya

1. Baca `AGENTS.md`, `docs/TASKS.md`, 3 entri teratas `docs/PROGRESS.md`, `docs/FORK.md`, dan
   dokumen ini.
2. Pilih task `todo` dengan "Butuh" sudah `done`; klaim di TASKS.md.
3. Baca bagian task itu di dokumen ini (bagian 7).
4. Untuk perubahan UI: perbarui mockup dulu, tunjukkan ke user.
5. Kerjakan, verifikasi, catat di PROGRESS, commit + push.

## 11. Paritas legacy: selisih yang tersisa (2026-11-13, T-190–T-195; +T-186 2026-11-14)

Hasil perbandingan kode `app/src/renderer/kanvas/` (K) dengan `packages/ui/src/project-sidebar/workspace-map/` (W) setelah T-189. Yang sudah sama (gestur roda/pinch/Shift, geser kanvas, drag kartu, resize 8 sisi, F2/Del/Esc, kamera per tampilan, dot grid, garis + panah, legenda, cari Ctrl+K) tidak dicantumkan.

**Keputusan user (2026-11-13):**
- Klik 2× kartu proyek = **bikin chat baru** di proyek itu (seperti legacy T-090). Lipat/buka lewat chevron.
- Pill status tampil untuk **semua** status chat (seperti legacy), menggantikan aturan titik T-183.
- 5 berkas draf (`display-rules*`, `map-cards.css`, `useMapDrafts.ts`, `useTaskTokens.ts`) **diselesaikan dan dipakai**, bukan dihapus.
- ~~Grup bertingkat (T-174) **ikut dikerjakan**; konsep model datanya ditanyakan ke user dulu sebelum kode.~~ **Usang (K-97):** sudah dikerjakan sebagai pohon `projects.parent_id`, bukan grup sintetis.

**Lintas bagian**
- ~~State peta hilang tiap buka chat~~ — **sudah (T-191)**: `view-state.ts` + `useViewSlot` menyimpan filter, proyek yang dimasuki, pilihan, dan panel selama sesi aplikasi.
- ~~Teks basi: komentar `W/WorkspaceMap.tsx:79-80` (klik 2× "masuk"), `map.moreHint` masih bilang "nanti", `map.hint` tak terpakai.~~ — **sudah (T-190)**.
- ~~`W/WorkspaceMap.tsx` 777 baris (batas 800): efek keyboard (`:375-435`) perlu dipindah sebelum menambah perilaku.~~ — **sudah (T-191)**: efek keyboard dipindah ke `useMapKeyboard.ts`.

**UI**
- ~~Geometri: legacy lebar default 300, min 190×70 (`app/src/shared/konstanta.ts:29-31`), tinggi ikut nama yang terbungkus + ringkasan 2 baris (`K/tata-letak.ts:36-86`); fork ukuran tetap, nama 1 baris ellipsis (`W/model.ts:154-160`).~~ — **sudah (T-192)**: `card-size.ts`; T-193 menambah baris draf/detail ke tinggi isi.
- ~~Tata letak: legacy induk di tengah rentang anak, jarak Y 18 / cabang 24 (`K/tata-letak.ts:22-25,92-117`); fork proyek di atas kolom chat-nya, jarak 8/14.~~ — **sudah (T-192)**: induk di tengah anak, jarak chat 18 / cabang 24.
- ~~Fit: legacy zoom maks 1,1, tengah dua sumbu, margin 100/120 (`K/Kanvas.tsx:96-104`); fork maks 1, y menempel atas.~~ — **sudah (T-192)**: maks 1,1, tengah dua sumbu, margin 100/120.
- Kartu chat: pill untuk semua status (`K/KartuNode.tsx:328-332`); ringkasan + baris draf + baris info sekaligus (`:333-340`); chat tanpa judul redup miring + judul muncul pelan (`kanvas.css:119-140`, `judul-masuk.ts`); chat beres redup 0,6 (`kanvas.css:162`). — **sudah (T-193)**: `TaskNode.tsx` + `card-size.ts` + `cards.ts` (`isPlaceholderTitle`/`titleRevealOn`), urutan baris mengikuti legacy (ringkasan → info → draf). Ringkasan tetap satu baris karena upstream tidak menyimpan `lastAssistantPreview`; detail = `lastError`/goal.
- Ikon aksi saat hover: grup Bikin chat / Bikin node / Folder / Fokus; chat Tandai beres / Hapus (`K/KartuNode.tsx:182-220`, `kanvas.css:677-737`). Fork hanya ⋯. — **sudah (T-193)** untuk proyek (Bikin chat, Fokus) dan chat (Arsipkan, Hapus…) lewat `card-parts.tsx` + `runCardAction`. ~~ikon Bikin node/Folder menunggu T-174~~ **Usang (K-97):** "Tambah subnode di sini" dan "Atur folder…" sudah ada di menu ⋯ semua node (T-268); ikon hover tetap 4 (chat, subnode, folder, fokus).
- Chip folder dengan tooltip jalur penuh dan varian sendiri/warisan/hilang/terkunci (`K/KartuNode.tsx:140-179`); fork chip statis `title`. — **sudah (T-193)** untuk tooltip jalur penuh + varian hilang (merah). Varian warisan tidak muncul di peta karena chip hanya digambar bila folder chat berbeda dari root proyek; varian terkunci tidak berlaku karena chip bukan tombol.
- Pratinjau terlipat: legacy pohon mini SVG 212×70, kartu terlipat 160 tinggi (`K/PratinjauMini.tsx`); fork batang status. Keterangan "N chat di dalam · M punya draf" (`K/draf-kanvas.ts:76-79`); fork tanpa bagian draf. — **sudah (T-193)**: `preview.ts` menggambar batang proyek + batang chat + kurva dalam kotak 212×70, kartu terlipat minimum 160, keterangan draf ikut.
- ~~Chevron lipat hanya saat punya anak (`K/KartuNode.tsx:347`); fork selalu. Label "Ada kendala" vs "Kendala".~~ — **sudah (T-193)**: chevron hanya bila proyek punya chat, label "Ada kendala".
- Bar atas: breadcrumb kedalaman bebas (`K/BarAtas.tsx:150-162`) — **sudah (K-97)**: "Masuk node" bisa masuk ke node mana pun, breadcrumb mengikuti leluhur. ~~tetap menunggu T-174~~ ~~Placeholder cari panjang "Cari grup, chat, isi percakapan…"; tombol Butuh kamu nonaktif saat 0 (`:177-192`); popover Tampilan dengan badge jumlah filter aktif, baris switch + subjudul, bagian "Tampilkan"/"Posisi" (`:196-243`).~~ — **sudah (T-194)**: placeholder panjang, chip Butuh kamu `disabled` saat 0 (kecuali sedang menyaring supaya bisa dilepas), `MapViewPanel.tsx` dengan badge, switch + subjudul, bagian Tampilkan/Posisi.
- Keadaan kosong: kartu 🍄/🔍 + judul + teks + CTA, fade-in (`K/Kanvas.tsx:1452-1481`, `kanvas.css:249-289`); fork satu baris teks. — **sudah (T-195)**: `MapEmptyState.tsx` + aturan murni `mapEmptyView` (`focus`/`filtered`/`first-project`). Fokus hari ini punya kartu sendiri dengan CTA "Matikan Fokus hari ini"; saringan lain memakai "Tampilkan semua"; peta tanpa proyek memakai CTA "＋ Proyek pertama" (membuka `ProjectCreation`). Fade-in 0,4 dtk, dimatikan `prefers-reduced-motion`.
- Panel "Semua chat": kolom 440 px yang mendorong kanvas, lebar dianimasikan 0,4 dtk buka & tutup (`kanvas.css:380-400`, `K/Kanvas.tsx:246-252,806-811`); fork overlay 320 px. — **sudah (T-195)**: `MapChatsColumn` + `panel-width.ts`/`useMapPanelWidth.ts`; isi panel tetap 440 px, kolom yang beranimasi 0↔440, isi dilepas 40 ms setelah transisi tutup, kamera kanvas menyesuaikan lewat `ResizeObserver` yang sudah ada (T-100).
- ~~Rename inline dengan petunjuk "Enter simpan · Esc batal" dan merah saat tidak valid (`K/KartuNode.tsx:111-124`).~~ — **sudah (T-194)**: `RenameField` menampilkan petunjuk, input merah saat nama kosong/>200 dan Enter tidak menutup; blur = batal.
- Dialog hapus menawarkan "Arsip saja" (`K/Kanvas.tsx:1628-1633`) dan chip kuota legacy punya popover rincian (`kanvas.css:1239-1325`) — **sudah (T-195)**: `MapDeleteDialog` dengan Batal / **Arsipkan saja** / Hapus selamanya (arsip memakai `archiveTasks` + Urungkan T-184); `MapQuotaPopover` menampilkan meter per jendela (5 jam, 7 hari, token/alat/lainnya) dengan warna ambang yang sama seperti chip, plus pintu ke Pengaturan.

**Perilaku**
- ~~Klik 2× proyek → bikin chat (`K/Kanvas.tsx:1236-1243`); klik 2× judul chat → rename inline (`:1244-1253`); klik 2× latar → bikin grup di posisi kursor (`:1254-1262`, trik offset `:985-1004`). Fork: lipat / buka chat / tidak ada.~~ — **sudah (T-194)**: kartu proyek → bikin chat (`useMapDoubleClick` + `doubleClickIntent`), judul chat → rename (klik tunggal di judul hanya memilih), latar → dialog `ProjectCreation` dengan kartu baru dipindah ke titik klik (`worldPointAt`/`offsetToPoint`). Lipat/buka hanya lewat chevron. **T-265:** kartu grup — termasuk grup tanpa scope proyek — juga klik 2× → chat baru; ikon hover dan menu ⋯ mengikuti.
- ~~Ctrl+klik latar mempertahankan multi-select (`K/Kanvas.tsx:1265-1271`); fork mengosongkan.~~ — **sudah (T-194)**.
- ~~Ctrl+K toggle buka/tutup (`K/Kanvas.tsx:784-793`); fork hanya buka.~~ — **sudah (T-194)**: `useMapKeyboard` + `toggledPaletteOpen`; Command Center upstream tetap mati di tampilan peta.
- Resize: tinggi minimum = tinggi isi (`K/Kanvas.tsx:1135-1142`), pegangan disembunyikan saat rename.
- ~~Multi-select legacy punya aksi **Lipat** untuk grup (`K/Kanvas.tsx:652-709`).~~ — **sudah (T-194)**: bilah multi-select menghitung proyek, tombol Lipat memakai `foldKeys`; aksi chat nonaktif bila seleksi tanpa chat, Lipat nonaktif bila tanpa proyek.

**Fitur**
- ~~Grup bertingkat, banyak akar, breadcrumb dalam, dialog pindah ke pohon, ikon/warna grup → T-174.~~ **Usang (K-97):** node bertingkat sudah ada lewat `projects.parent_id`; "Pindahkan ke…" menampilkan semua node; warna kartu mengikuti status/aksen, bukan warna grup.
- ~~Ikon "Fokus" (masuk grup) dan "Bikin chat" langsung di kartu.~~ — **sudah (T-193)**: ikon hover kartu proyek (`Bikin chat`, `Fokus`).
- Tandai beres: upstream tidak punya aksi "beres"; pengganti ikon hover chat = **Arsipkan**.
- Arsip otomatis: legacy mengarsipkan chat beres > 7 hari otomatis (T-060 `arsipkanBeresLama`,
  pulihkan lewat panel) — fork **belum** dan **butuh keputusan user**: apakah perlu, dan
  memakai mekanisme apa (upstream tidak punya padanan langsung untuk task). Detail dan dampak
  ke peta ada di §7 T-186. Selain itu skala peta sudah ditangani T-186 (culling + LOD).
- Dialog folder kerja per grup/chat: sengaja tidak di-port (§3).

## 12. Audit paritas 2026-11 (T-240)

Sesi `S-2026-11-18-claude-audit-peta`, 2026-11-18. Jendela dev terisolasi (`dev-desktop-isolated.ps1`, CDP 9239, 1920×1152) dengan data uji yang sudah ada di profil (proyek Fungu, Zenwel, Tanpa proyek; grup Printer + Grup baru; 1 chat kendala + 6 chat beres; 17 arsip).

> **Usang untuk grup sintetis (K-97, 2026-11-23):** temuan B7, B8, B9, B10, R6, R7, P9 yang menyebut "grup" berlaku untuk tipe kartu yang sudah dihapus. Sejak T-267 semua kartu adalah node (`projects`); perilaku yang masih relevan (klik 2×, bintang, ikon hover, pratinjau) melekat pada node. Jangan mengembalikan `GroupNode`/`group-store`. Tema terang diuji dengan mengganti class `dark`/`theme-zai-*` di `<html>` lewat CDP (preferensi tersimpan tidak diubah). Acuan: K = `app/src/renderer/kanvas/`, W = `packages/ui/src/project-sidebar/workspace-map/`. Kode tidak diubah.

**Sudah sama dengan legacy (diuji di jendela):** roda = geser, Ctrl+roda zoom di bawah kursor, Shift+roda horizontal, seret latar, tombol fit dianimasikan 0,4 dtk (`cubic-bezier(.65,0,.35,1)`), kartu bergeser 0,4 dtk saat lipat/buka, pratinjau mini + "N chat di dalam", garis + panah, pill status (Ada kendala, Beres), chat beres redup, saringan Beres/Fokus hari ini + badge jumlah di Tampilan, keadaan kosong Fokus (🔍 + CTA) di dua tema, Ctrl+K buka/tutup, rename inline klik 2× judul (petunjuk Enter/Esc, Esc batal), drag kartu, resize sudut, masuk proyek + kamera per tampilan, buka chat lalu kembali lewat "← Peta" (kamera, lipatan, pilihan tersimpan). Token warna terang/gelap identik nilai per nilai dengan `tema/dasar.css`.

**Tidak bisa diuji di jendela:** ±200 chat (culling/LOD T-186 hanya lewat tes unit), pill Lagi jalan/Nunggu/Butuh kamu/draf (tidak ada data; kode sama dengan legacy), chip kuota (profil tanpa paket), kotak seleksi (tidak ada di legacy maupun fork), navigasi panah (tidak ada di keduanya).

Tingkat: **rusak** = salah/merugikan · **beda** = perilaku lain dari legacy · **poles** = tampilan kecil.

### 12.1 Rusak

| # | Gejala | Langkah ulang | Legacy | Fork | Task |
|---|---|---|---|---|---|
| R1 | ~~Kepala panel "Semua chat" (judul + tutup) tertutup title bar; tab Aktif/Beres/Arsip menempel di bawah title bar~~ | ⋯ proyek → Semua chat di proyek ini… → panel `top:0`, kepala di y=10 di bawah title bar 44 px | panel di bawah bar atas (`kanvas.css:380-400`) | `MapChatsColumn.tsx`, `map-theme.css` `.fungu-panel-col` | T-243 ✓ beres |
| R2 | ~~Palet Ctrl+K hampir selebar jendela (16→1904 px) dan di tengah vertikal~~ | Ctrl+K | `width:min(580px,100vw-32px)`, `padding-top:12vh` (`kanvas.css:1327-1346`) | `MapPalette.tsx:117-124`, `.fungu-palette` `map-theme.css:1870` | T-243 ✓ beres |
| R3 | ~~Del/Esc tetap jalan saat dialog terbuka: Del dengan fokus di tombol dialog mengarsipkan pilihan, Esc menutup dialog sekaligus melepas pilihan~~ | pilih chat → buka dialog hapus/pindah → Del | `if (edit‖menu‖dialog‖cariBuka) return` (`Kanvas.tsx:758`) | `useMapKeyboard.ts:61-71` | T-242 ✓ beres |
| R4 | ~~Del pada proyek atau multi-select tanpa chat diam saja; Del pada grup membuka konfirmasi bubarkan, bukan arsip + Urungkan; F2 proyek membuka dialog, bukan rename inline~~ | pilih proyek → Del / F2 | `Kanvas.tsx:359-386, 765-777` | `useMapKeyboard.ts:72-93`, `useMapNodeActions.tsx:236` | T-242 ✓ beres |
| R5 | ~~Esc pada rename node baru (klik 2× latar) meninggalkan kartu "Grup baru" yatim~~ | klik 2× latar → Esc | node tanpa nama dihapus (`Kanvas.tsx:336-351`) | `useMapNodeActions.tsx:438`, `useMapGroups.tsx:115-126` | T-242 ✓ beres |
| R6 | ~~Chip `✓ N` di kartu grup bukan tombol (tidak membuka tab Beres) dan tetap tampil saat "Beres ditampilkan" aktif~~ | grup berisi chat beres → klik ✓ N | `KartuNode.tsx:367-378` | `GroupNode.tsx:70,136-140` (proyek sudah benar `ProjectNode.tsx:82,144-161`) | T-244 ✓ beres |
| R7 | ~~Lipat di bilah multi-select nonaktif bila yang dipilih hanya grup~~ | Ctrl+klik dua grup | tombol Lipat untuk grup (`KotakPilih.tsx:96`) | `WorkspaceMap.tsx:634` vs `useMapNodeActions.tsx:606-614` | T-244 ✓ beres |
| R8 | ~~Proyek terlipat yang isinya hanya chat beres (Fungu, ✓ 3) tidak punya pratinjau/keterangan; "Tanpa proyek" dengan 1+3 chat menulis "4 chat di dalam" tetapi pratinjau hanya menggambar 1 batang saat beres disembunyikan~~ | lipat Fungu lalu Tanpa proyek | pratinjau selalu untuk grup terlipat berisi (`PratinjauMini.tsx`, `KartuNode.tsx:403`) | `ProjectNode.tsx`, `preview.ts` | T-244 ✓ beres (pratinjau memakai forest dengan chat beres; batang = keterangan) |

### 12.2 Beda

| # | Gejala | Langkah ulang | Legacy | Fork | Task |
|---|---|---|---|---|---|
| B1 | ~~Breadcrumb tanpa crumb akar "🍄 Semua"; di akar area crumb kosong, di dalam proyek hanya nama proyek. Jalan kembali lewat tombol kanvas "← Peta proyek" (ganda)~~ | ⋯ → Masuk proyek | `BarAtas.tsx:150-162` | `WorkspaceToolbar.tsx:27,74,92,123-153` (`onGoRoot`/`FunguMark` tak dipakai, `.fungu-crumb-root` mati `map-theme.css:1573-1604`), `WorkspaceMap.tsx:675` | T-245 ✓ beres (pil crumb "🍄 Semua › …", tombol "← Peta proyek" dihapus) |
| B2 | ~~Tombol zoom +/⛶/−/⭯ di pojok kanvas (tidak ada di legacy; Rapikan posisi hanya di Tampilan) — bertentangan dengan aturan UI minimalis~~ | lihat pojok kanan bawah | `BarAtas.tsx:222-242` | `WorkspaceMap.tsx:677-690` | T-245 ✓ beres (tombol dihapus; "Pas di layar" di Tampilan › Posisi, zoom lewat Ctrl+roda) |
| B3 | ~~Klik 2× latar: node baru di slot otomatis lalu kamera fit 0,4 dtk menjauh; legacy menaruh node di bawah kursor dan melewati fit~~ | klik 2× latar kosong | `Kanvas.tsx:312-317, 920-924` (`lewatiPas`) | `WorkspaceMap.tsx:415-417`, `useCanvasCamera.ts:156-167` | T-245 ✓ beres (kartu tetap di slot otomatis K-88; kamera digeser supaya slot jatuh di bawah kursor, tanpa fit) |
| B4 | ~~Klik kanan kartu akar tidak membuka menu; klik kanan mereset multi-select ke satu kartu~~ | klik kanan "Semua proyek" | `KartuNode.tsx:298-301`, `Kanvas.tsx:1301-1304` | `useMapPointer.ts:336-345` | T-245 ✓ beres |
| B5 | ~~Tutup panel "Semua chat" tidak menggeser kamera kembali; kartu akar terpotong di kiri~~ | buka lalu Esc panel | kamera ikut lebar panel buka & tutup (T-100, `Kanvas.tsx:246-252`) | `useMapPanelWidth.ts`, `useCanvasCamera.ts` | T-243 ✓ beres (penyebab: fit tidak ikut kartu yang digeser; kamera saat panel ditutup sudah kembali) |
| B6 | ~~Chip saringan aktif ("Fokus hari ini ×", "Beres ditampilkan ×") melayang di kiri atas kanvas (x≈205) terpisah dari bar~~ | aktifkan saringan di Tampilan | penanda di bar atas (`BarAtas.tsx:177-243`) | `WorkspaceToolbar.tsx` | T-243 ✓ beres |
| B7 | ~~Klik 2× kartu grup melipat/membuka; legacy membuat chat di grup~~ | klik 2× Printer | `Kanvas.tsx:1236-1243` | `map-interactions.ts:101-102` | T-244 ✓ beres, **T-265:** klik 2× semua grup (termasuk tanpa proyek) bikin chat; lipat/buka tetap lewat chevron |
| B8 | ~~Menu ⋯ grup tanpa Bintangi dan Arsipkan ("hapus" = bubarkan), sehingga Fokus hari ini tidak bisa memuat cabang grup~~ | ⋯ Printer | `MenuNode.tsx:117-147` | `node-actions.ts:95-107` | T-244 ✓ beres (bintang grup = data tampilan Fungu di localStorage, ikut Fokus hari ini; Arsipkan = arsip chat cabangnya) |
| B9 | ~~Ikon hover grup tanpa "Bikin node di dalam" dan "Folder kerja"; ikon Bikin chat grup memakai `FolderPlus`~~ | arahkan ke Printer | `KartuNode.tsx:205-211` | `GroupNode.tsx:72-86` | T-244 ✓ beres |
| B10 | ~~Pratinjau grup terlipat meratakan semua chat cabang (tanpa subgrup) dan keterangan tanpa "· N punya draf"~~ | lipat grup bersubgrup | `PratinjauMini.tsx:10-23`, `KartuNode.tsx:403` | `GroupNode.tsx:69,201-203` | T-244 ✓ beres |
| B11 | ~~Toast arsip selalu "{N} chat diarsipkan" (legacy menyebut nama / "(N chat ikut)"), kartu baru hilang setelah server + `refreshTree`, gaya panel upstream (legacy pil tinta gelap, bawah 22 px, naik 0,3 dtk)~~ | arsipkan chat dari ikon hover | `Kanvas.tsx:368-388`, `ToastUrungkan.tsx:11`, `kanvas.css:1060-1082` | `useMapNodeActions.tsx:234-270`, locale `map.*archived*` | T-246 ✓ beres (`MapToast.tsx` pil tinta; “Judul” diarsipkan / N chat di “Nama” diarsipkan — kartu proyek/grup tetap ada, jadi bukan “N chat ikut”; kartu hilang seketika) |
| B12 | ~~Bilah multi-select hilang saat menyeret~~ | Ctrl+klik 2 kartu → seret | `Kanvas.tsx:1475` | `WorkspaceMap.tsx:626` | T-245 ✓ beres (bilah ikut kartu yang diseret) |

### 12.3 Poles

| # | Gejala | Legacy | Fork | Task |
|---|---|---|---|---|
| P1 | ~~Tombol ⋯ dan ikon hover selalu tampil (opacity 0,35); legacy 0 sampai hover/terpilih/fokus~~ | `kanvas.css:660-669` | `map-theme.css:402-413` | T-246 ✓ beres (⋯ opacity 0 seperti `.kan-more`; ikon hover tetap redup 0,35 seperti legacy `.kan-aksi-kartu` `kanvas.css:677-689`, T-090 opsi B) |
| P2 | ~~Kartu yang sedang di-rename tetap bercincin hover/pilih~~ | `.mengedit` `kanvas.css:639-643` | `.fungu-editing` `map-theme.css:1075-1077` | T-246 ✓ beres |
| P3 | ~~Judul chat tanpa `cursor:text` (petunjuk klik 2× rename)~~ | `kanvas.css:127-129` | `map-theme.css` | T-246 ✓ beres |
| P4 | ~~Petunjuk rename selalu "Esc batal"; legacy "Esc kembali" untuk node lama~~ | `KartuNode.tsx:122` | `TaskNode.tsx:274-275` | T-246 ✓ beres |
| P5 | ~~Animasi menu/popover 0,12–0,18 dtk geser 2 px, tidak dimatikan `prefers-reduced-motion`; legacy `kan-muncul` 0,18 dtk scale .92 + reduced motion~~ | `kanvas.css:892,1095-1101` | `map-theme.css:895-903,1739` | T-246 ✓ beres |
| P6 | ~~Legenda tetap digambar di atas keadaan kosong~~ | `Kanvas.tsx:1488-1495` | `WorkspaceMap.tsx:691` | T-245 ✓ beres |
| P7 | ~~Nama kartu 13 px; legacy 14 px / line-height 19 (ubah juga pengukuran `card-size.ts`)~~ | `tema/dasar.css:83`, `tata-letak.ts:37` | `map-theme.css:172-174`, `card-size.ts:45-46,85` | T-246 ✓ beres |
| P8 | ~~Placeholder panel grup tetap "Saring di proyek ini…"~~ | `PanelDaftarChat.tsx:152` | `MapChatsPanel.tsx:142` | T-246 ✓ beres |
| P9 | ~~Kartu proyek/grup tanpa chip menyisakan baris info kosong 31 px (Tanpa proyek, Printer, Grup baru)~~ | tinggi ikut isi (`tata-letak.ts:36-86`) | `card-size.ts`, `ProjectNode.tsx`, `GroupNode.tsx` | T-246 ✓ beres (kartu ringkas 44 px, ikon hover di baris judul) |
| P10 | ~~Chip folder kartu proyek mengulang nama proyek ("Fungu" / "Fungu")~~ | chip hanya bila folder berbeda (`KartuNode.tsx:140-179`) | `ProjectNode.tsx` | T-246 ✓ beres (berlaku juga untuk grup) |

**Catatan di luar Peta (bukan task MU):** preferensi tema bawaan upstream `zai-dark` (`useTheme.ts:86`), bukan `system`, sehingga profil baru tidak ikut OS seperti K-45. Overlay dev (FPS/notifikasi) menutup tombol ⭯ di pojok kanan bawah, hanya di build dev.

**Keputusan sesi:** cincin warna saat hover kartu dipertahankan karena legacy punya (`kanvas.css:97-101`, urutan acuan K-90: legacy di atas memori "kartu tidak berubah saat hover"). B2: tombol zoom diikutkan ke T-245 untuk dihapus/dipindah ke Tampilan mengikuti legacy.

### 12.4 Sisa setelah Track A (T-246, 2026-11-18)

Semua temuan rusak/beda/poles di §12.1–§12.3 sudah ditutup oleh T-242–T-246. Yang belum tertutup dan alasannya:

- **Belum teruji di jendela nyata:** ±200 chat (culling/LOD T-186, hanya tes unit), pill Lagi jalan/Nunggu/Butuh kamu/draf dan chip kuota (profil uji tidak punya datanya). Kodenya sama dengan legacy; perlu dicek saat ada data asli.
- ~~**Sengaja beda dari legacy (keputusan sesi, tidak dibuka lagi):** saringan aktif tetap pil × di bar (T-243); "Pas di layar" di Tampilan (T-245); kartu baru dari klik 2× latar tetap di slot otomatis, peta yang digeser (K-88, T-245); toast arsip proyek/grup berbunyi "N chat di “Nama” diarsipkan" karena kartunya tetap ada (T-246); kartu proyek/grup tanpa chip dibuat ringkas 44 px, padahal legacy selalu menyisakan baris bawah 33 px (T-246, mengikuti temuan P9 + aturan UI minimalis).~~ **Dibatalkan K-91 (T-256):** semuanya kembali ke legacy, kecuali teks toast arsip proyek (alasan teknis di §13.3).
- **Di luar Peta:** tema bawaan upstream `zai-dark` (lihat catatan di atas) dan overlay dev.

## 13. Paritas visual 1:1 (T-256, K-91)

Sesi `S-2026-11-19-claude-peta-visual`, 2026-11-19. **Acuan mutlak = legacy** (K-91): `app/src/renderer/kanvas/` + jendela Fungu Legacy yang sedang jalan. Dibandingkan **secara visual** di zoom 100 %: jendela legacy asli (`jendela-gelap.png`, kiri) dan halaman mandiri berisi markup `KartuNode.tsx` + `kanvas.css` + `tema/dasar.css` asli dengan data yang sama seperti profil uji fork (8 keadaan × 2 tema), lalu jendela dev fork (CDP 9239, `prefers-color-scheme` diemulasi, tangkapan `PrintWindow`). Pasangan screenshot: [`design/acuan/paritas-peta/`](../design/acuan/paritas-peta/) — `kartu-gelap.png`, `kartu-terang.png` (kiri legacy, kanan fork setelah perbaikan), `jendela-gelap.png`, `jendela-terang.png` (T-257: jendela penuh 1264 × 792, zoom 100 %; kiri `legacy-jendela.html` = markup `Kanvas.tsx`/`BarAtas.tsx`/`KartuNode.tsx` + CSS legacy asli dengan data profil uji, kanan jendela dev fork).

K = `app/src/renderer/kanvas/`, W = `packages/ui/src/project-sidebar/workspace-map/`. Status: **sama** (sudah sama sebelum T-256) · **beda → sama** (diperbaiki T-256) · **pengecualian** (§13.3).

> **Usang untuk grup sintetis (K-97, 2026-11-23):** baris "chip folder grup", "jumlah ikon grup/proyek", "kartu akar", dan pengecualian "klik 2× grup tanpa proyek" adalah riwayat saat tipe kartu `group` masih ada. Sejak T-267 semua kartu node memakai `ProjectNode`; chip folder warisan, ikon hover, dan klik 2× berlaku untuk node mana pun.

### 13.1 Kartu dan isinya

| Elemen | Legacy (nilai + file:baris) | Fork sebelum T-256 | Status |
|---|---|---|---|
| Lebar kartu | 300 px bawaan, min 190 (`shared/konstanta.ts:29-30`) | 300 / 190 | sama |
| Tinggi kartu grup/proyek 1 baris | 20 + 19 + 33 = 72 px; selalu ada baris bawah (`tata-letak.ts:31-37,58-67`) | 44 px "ringkas" tanpa baris bawah bila tanpa chip (T-246 P9), 28 px baris bawah | beda → sama (72 px, baris bawah selalu ada) |
| Tinggi kartu chat | + ringkasan 34 px (`tata-letak.ts:38`) | baris detail 16 px | beda → sama (34 px) |
| Kartu terlipat | 160 px (`TINGGI_DILIPAT`) | 160 | sama (pratinjau 88 px menyesuaikan baris bawah) |
| Radius / padding | 10 px / 8 × 12 (`kanvas.css:50-58`) | 10 / 8 × 12 | sama |
| Stroke (garis tepi) | 2 px `var(--c)`; grup `#999999` (`kanvas.css:56`, `pohon.ts:48`) | 2 px, `--fungu-group` #999999 | sama |
| Latar | `color-mix(--c 10 %, --node)` (`kanvas.css:59`) | sama | sama |
| Bayangan diam | tidak ada | tidak ada | sama |
| Font kartu | `--font` Segoe UI Variable Text, 14 px / 1,5 dari `body` (`tema/dasar.css:30,80-84`) | font upstream `system-ui`, **16 px** / 24 | beda → sama (`.fungu-card` 14 px / 1,5, `--fungu-font`) |
| Judul | 700, 14 px, line-height 1,35 = 19 px, boleh turun baris (`kanvas.css:103-117`) | 700 14/19 | sama |
| Baris judul | `align-items: flex-start`, gap 8 (`kanvas.css:103-108`) | `center` | beda → sama |
| Kartu akar | tidak ada akar sintetis: tiap node `parent_id` NULL adalah kartu biasa di kolom kiri tanpa garis masuk (`tata-letak.ts:94-127`) | satu kartu "Semua proyek" induk semua proyek (T-256 masih ada) | beda → sama (**T-257**: kartu akar dihapus, hutan seperti legacy) |
| Lipat kartu paling atas | tidak bisa: tanpa ▾/▸, isi selalu tampil (`KartuNode.tsx:367`, `ruangJudul`) | proyek paling atas bisa dilipat | beda → sama (**T-257**: `MapNode.foldable`) |
| Chip folder grup | folder sendiri **atau warisan** induk (`pohon.ts:71-80`, `KartuNode.tsx:140-179`) | hanya folder sendiri; subgrup di proyek tanpa chip | beda → sama (**T-257**: `inheritedFolder` = folder grup induk / root proyek) |
| Chip folder chat | folder chat sendiri/warisan, selalu tampil | sama ("Bara" = folder kerja chat itu sendiri) | sama (dicek T-257) |
| Jumlah ikon grup/proyek | 4: Bikin chat · Bikin node di dalam · Working directory · Fokus (`KartuNode.tsx:205-211`) | proyek 2 (chat, fokus), grup 4 | beda → sama (proyek 4; **T-258**: "Tanpa proyek" juga 4, folder → toast + "Proyek baru…", §13.3; **T-265**: grup tanpa scope proyek juga 4) |
| Jumlah ikon chat | 2: Tandai beres · Hapus (`KartuNode.tsx:213-216`) | 2 (Arsipkan, Hapus) | sama jumlahnya; ikon ✓ dari legacy, aksi = arsip (§13.3) |
| Bentuk ikon | SVG garis 16 px, stroke 1,8 (`ikon-kartu.tsx`) | lucide 14 px (`MessageSquarePlus`, `Network`, `Maximize2`, `Archive`…) | beda → sama (`CardIcon` = salinan `ikon-kartu.tsx`) |
| Tombol ikon | 22 × 24, radius 7, `--soft`; hover tint aksen 16 % (`kanvas.css:695-716`) | 22 × 22 | beda → sama |
| Opasitas ikon | 0,35 diam → 1 saat hover/terpilih/fokus (`kanvas.css:677-689`) | sama | sama |
| Tooltip ikon | di tengah atas ikon (`left:50%; translateX(-50%)`, `kanvas.css:721-737`) | rata kanan | beda → sama |
| Tombol ⋯ | teks "⋯" 16 px dalam 24 × 24, radius 7, opacity 0 → 1, hover `--hover` (`kanvas.css:648-675`) | ikon lucide 14 px dalam 20 × 18, hover tint aksen | beda → sama |
| Chevron lipat | teks ▾ / ▸ 22 × 22, radius 6, font judul (`kanvas.css:313-329`, `KartuNode.tsx:390`) | lucide 12 px dalam 18 × 18 | beda → sama |
| Chip folder | selalu tampil bila ada folder, dipotong tengah 12 (grup) / 18 (chat) huruf (`KartuNode.tsx:136-179`, `kelola-node.ts:19-24`) | disembunyikan bila sama dengan nama (T-246 P10) / sama dengan folder proyek; tanpa potong tengah | beda → sama |
| Chip mini | 11 px, 600, line-height 1,5, latar `--ink` 7 % (`kanvas.css:1114-1133`) | 10,5 px / 1,4 | beda → sama |
| Chip token | "N token" kiri baris bawah (`KartuNode.tsx:129-133`) | sama | sama |
| Waktu di kartu chat | tidak ada | "3 mnt" di baris bawah | beda → sama (dihapus) |
| Ringkasan chat | 12 px `--soft`, 2 baris, margin 4 (`kanvas.css:152-160`) | 10,5 px 1 baris | beda → sama |
| Penanda draf | 10,5 px `--faint`, margin 4, ikon pensil 10 px (`kanvas.css:168-182`) | tanpa margin, pensil lucide | beda → sama |
| Pill status | 1 × 8, radius 99, 10,5 px 700, putih (`kanvas.css:202-210`) | sama | sama |
| Hitung status | lencana 17 px min, 0 × 5, 10,5 px (`kanvas.css:212-225`) | sama | sama |
| Chip ✓ beres | 1 × 8, garis `--done` 45 %, latar 12 %, 11 px 700, line-height 1,5 (`kanvas.css:301-311`) | line-height 1,3 | beda → sama |
| Cincin pilih | `0 0 0 4px` aksen 45 % (`kanvas.css:634-636`) | sama | sama (screenshot baris "Terpilih") |
| Hover | `0 0 0 4px` `--c` 22 % + z-index 4 (`kanvas.css:97-101`) | sama | sama |
| Rename | input 1,5 px aksen, radius 6, 2 × 6, 700 mewarisi 14 px; petunjuk 11,5 px tebal di `left:0` (`kanvas.css:828-857`) | input 1 px, radius 5, 12 px; petunjuk 10,5 px normal di `left:8` | beda → sama |
| Kartu "+N chat lainnya" | dashed `--line`, 12,5 px 700 (`kanvas.css:291-299`) | sama | sama |
| Pratinjau terlipat | margin 8, cap margin 6, 11,5 px / 1,5 (`kanvas.css:331-351`) | margin 6 / 4, line-height 1,2 | beda → sama |
| Chat beres | isi opacity 0,6 (`kanvas.css:162-164`) | sama | sama |
| Butuh kamu | denyut `kan-nadi` 1,6 dtk (`kanvas.css:190-200`) | sama | sama |

### 13.2 Kanvas, bar, dan gestur

| Elemen | Legacy | Fork sebelum T-256 | Status |
|---|---|---|---|
| Garis + panah | 1,6 px `--edge`, kurva kanan→kiri (`kanvas.css:43-48`, `tata-letak.ts:131-138`) | sama | sama |
| Mata panah | berongga: aturan `.kan-garis path` (fill none, stroke 1,6) ikut mengenai path marker | segitiga terisi | beda → sama (**T-257**) |
| Tata letak hutan | node atas di x 0, daun + 18, tiap cabang atas + 24, induk di tengah anak (`tata-letak.ts:94-127`) | kolom akar + jarak cabang 24, saudara bersarang 24 | beda → sama (**T-257**; posisi y semua kartu profil uji identik di screenshot) |
| Menu klik kanan latar | tidak ada | tidak ada (aksi ada di kartu akar) | **tambahan Fungu** (§13.3): "Proyek baru…" / "Node baru" |
| Bar: pil | 36 px, radius 12, `--panel` solid, garis 1 px, 13 px / 600 (`bar-atas.css:36-200`) | 27–30 px, bulat penuh, transparan + blur + bayangan | beda → sama (**T-257**) |
| Bar: Butuh kamu / Tampilan / cari | ikon lonceng, ikon penggeser, ikon cari 16 px, lencana `.kan-lencana`, cari tumbuh s.d. 380 px, teks 14 px; crumb "🍄 Semua" | titik amber, ▾, lucide 14 px, cari 280 px 12,5 px, logo SVG | beda → sama (**T-257**) |
| Latar dot | radial 1,1 px `--dot` (`kanvas.css:12-21`) | sama (`dotGridStyle`) | sama |
| Legenda | kiri 16 / bawah 14, 12 px `--soft`, **tanpa latar**, di atas kartu (`kanvas.css:227-247`, `Kanvas.tsx:1507`) | sama | sama (dicek T-257: legacy juga menumpuk di atas kartu yang lewat di bawahnya; tumpukan di `jendela-gelap.png` lama berasal dari kamera, bukan legenda) |
| Penanda saringan aktif | strip tag di bawah bar, kiri 14 / atas 60, tag aksen 14 %, ✕ 18 px (`BarAtas.tsx:271-285`, `bar-atas.css:333-367`), teks "⭐ Fokus hari ini" / "✓ Beres ikut tampil" / "🙋 Hanya yang butuh kamu" | pil × di kluster kanan bar (T-243), teks "Fokus hari ini" / "Beres ditampilkan" | beda → sama |
| Menu Tampilan | Fokus hari ini, Yang sudah beres, Posisi: Rapikan posisi (`BarAtas.tsx:205-241`) | + "Pas di layar" (T-245), label tanpa emoji | beda → sama |
| Tombol ⚙ Pengaturan di bar | kotak 36 × 36 (`.kan-ibtn.kotak`), ikon `roda`, paling kanan setelah Tampilan (`BarAtas.tsx:244-250`, `bar-atas.css:141-145`) | pindah ke menu logo title bar (T-198) | beda → sama (**T-258**: `project-map-settings` membuka tab Pengaturan upstream langsung, tanpa dropdown "Sumber AI"; menu logo "Fungu ▾" tetap ada) |
| Menu ⋯ / klik kanan, panel Semua chat, toast, keadaan kosong, palet Ctrl+K | `kanvas.css:380-630, 883-1101, 1327-1346` | sudah disamakan T-242–T-246 (§12) | sama (cek kode §12; tidak diubah) |
| Klik kartu / Ctrl+klik / drag / resize 8 pegangan | `Kanvas.tsx`, `gestur.ts`, `ukuran-node.ts` | sama (§12) | sama |
| Del / F2 / Esc | `Kanvas.tsx:758-777` | sama (T-242) | sama |
| Klik 2× judul chat | rename (`KartuNode.tsx:277`) | sama | sama |
| Klik 2× grup | chat baru di grup (`Kanvas.tsx:1236-1243`) | sama untuk proyek/grup berproyek | sama; grup tanpa proyek → pengecualian §13.3 |
| **Klik 2× latar** | grup "Node baru" **berpusat di bawah kursor** lewat offset geser tersimpan, nama langsung diisi, kamera tidak bergerak (`Kanvas.tsx:312-317, 912-920, 985-1004`) | slot otomatis "Grup baru", kamera digeser ke slot (K-88, T-245) | beda → sama (`offsetToPoint` + `setOffset`, nama "Node baru"; Esc membuang node dan offsetnya) |

**Hitungan:** 48 baris dibandingkan: 22 beda → sama, 25 sudah sama, 1 tetap beda karena keputusan user (gear). Batas data upstream yang masih terlihat di kartu dicatat di §13.3.
T-257 menambah 9 baris: 7 beda → sama (akar, lipat akar, chip warisan, mata panah, tata letak hutan, pil bar, ikon bar), 1 sudah sama (chip chat), 1 tambahan Fungu (menu klik kanan latar, §13.3).
T-258 menutup 2 beda terakhir: ikon folder "Tanpa proyek" dan tombol ⚙ di bar. Screenshot `jendela-*.png` diperbarui (kanan = jendela dev setelah T-258).

### 13.3 Pengecualian (mustahil karena data upstream)

- **Aksi "Tandai beres" di kartu chat = Arsipkan.** Upstream tidak punya status beres manual (`task.status` diisi agent; PETA §3). Ikon dan posisinya sama dengan legacy (✓); efeknya arsip + Urungkan, yang juga menyembunyikan kartu seperti beres di legacy.
- **Ikon folder "Tanpa proyek" (T-258):** ikonnya ada (4 ikon seperti grup legacy), tapi kartu ini bukan proyek upstream dan chat di dalamnya memakai folder kerjanya masing-masing, jadi tidak ada folder grup untuk disimpan. Klik ikon memunculkan toast ramah "Chat tanpa proyek pakai folder masing-masing…" dengan aksi **Proyek baru…** (dialog proyek upstream = cara memberi folder tetap), paling dekat dengan dialog folder kerja legacy.
- **Menu klik kanan latar ("Proyek baru…", "Node baru")** tidak ada di legacy. Legacy tidak punya proyek; di fork proyek upstream hanya bisa dibuat lewat dialog upstream, dan dulu jalannya lewat kartu akar yang kini dihapus (T-257). "Node baru" di menu ini sama dengan klik 2× latar.
- **Tombol ⚙ langsung ke Pengaturan (T-258):** legacy membuka dropdown berisi satu butir "Sumber AI"; di fork Pengaturan upstream satu tab penuh, jadi tombolnya langsung membukanya.
- **Title bar upstream:** logo/menu "Fungu", panah kembali/maju, tombol jendela, dan garis bawah title bar ada di baris yang sama dengan bar peta (T-198). Panel kecil FPS/notifikasi di kanan bawah hanya muncul di build dev.
- **Toast arsip proyek/grup tetap "N chat di “Nama” diarsipkan".** Proyek **tidak** punya tombol arsip di kartunya; dari peta yang diarsipkan adalah chat-nya, dan kartunya tetap ada. Teks legacy "“Nama” diarsipkan (N chat ikut)" akan salah.
- **Hapus proyek (T-260):** menu ⋯ kartu proyek punya "Hapus proyek…" seperti grup legacy. Konfirmasinya menyebut nama proyek dan jumlah chat di dalamnya (Batal / Arsipkan saja / Hapus selamanya); chat-nya dihapus permanen lewat jalur hapus chat, sedangkan record proyeknya di-soft-delete upstream sehingga masih bisa dipulihkan di Pengaturan › Proyek. Proyek tanpa chat: tombol "Arsipkan saja" disembunyikan karena tidak ada yang bisa diarsipkan.
- **Klik 2× grup tanpa proyek = lipat/buka**, bukan chat baru: chat butuh proyek upstream (K-88 "Batas", tetap berlaku).
- **Ikut keputusan user, bukan sesi:** gear Pengaturan di menu logo title bar (T-198).

**T-257 (2026-11-19):** kartu akar sintetis dihapus; sisa beda jendela penuh hanya yang tercatat di atas. Kamera tersimpan dan offset seret lama bisa terlihat bergeser sekali karena kolom akar hilang; "Rapikan posisi" mengembalikannya.

### 13.4 Sambung node lewat garis (T-261, K-94)

Peta bisa menyusun ulang hubungan induk–anak tanpa dialog "Pindahkan…": node dibuat bebas (klik 2× latar), lalu disambung dengan garis.

- **Titik sambung:** hover kartu grup/proyek menampilkan titik ungu di sisi yang paling dekat dengan kursor — kanan, kiri, atas, atau bawah — tepat di **tengah** sisi itu. **Sejak revisi 2026-11-20** seluruh sisi dianggap hover (pita ≤8 px ke dalam border dan ≤10 px ke luar), jadi titik selalu muncul walau kursor tidak tepat di atasnya. Hanya **elemen titik** yang memulai garis; sisa sisi tetap handle resize, dan lingkaran hit 16 px yang dulu menelan pegangan sudah dihapus. Jadi judul/isi kartu tetap untuk pilih dan rename, dan tepi di luar titik tetap untuk resize.
- **Menarik garis:** garis pratinjau putus-putus mengikuti kursor. Kartu tujuan menyala (ring + titik di sisi terdekat kursor); lepas → kartu itu menjadi **anak** dari kartu sumber. Sisi asal dan sisi tujuan diingat, jadi garis bisa keluar dari sisi bawah dan masuk ke sisi atas, dan tetap begitu setelah aplikasi dibuka ulang (`fungu:project-map:links`).
- **Memutus / pindah induk:** hover garis yang bisa dicabut menebalkan garis; menariknya melepas ujung induk. Lepas di ruang kosong = putus (grup kembali ke peta utama, proyek keluar dari grup, chat kembali ke proyeknya); lepas di kartu lain = pindah induk ke kartu itu. Garis proyek→chat adalah fakta upstream, tidak bisa dicabut.
- **Posisi tidak bergerak:** menyambung dan memutus membekukan posisi semua kartu yang tampil dan melewati refit kamera (K-94). Tata letak otomatis hanya untuk kartu baru; "Rapikan posisi" mengembalikan tata letak otomatis kalau user mau.
- **Aturan:** grup→grup, grup→proyek (grup peta), proyek→grup peta, grup→chat seproyek. Ditolak: lingkaran, proyek→proyek, proyek→chat, chat sebagai induk. Satu node satu induk; sambung ulang = pindah induk, termasuk cabangnya.
- **Berkas:** `map-links.ts` (aturan + port + geometri, 16 tes), `freeze.ts` + `useMapFreeze.ts` (pembekuan posisi), `useMapLinkActions.ts` (aksi + penyimpanan port), `MapLinkLayer.tsx` (titik/ring target), `useMapPointer.ts` (gestur), `MapWires` (garis per sisi + hit path), `map-theme.css` (gaya). Mockup: `design/acuan/Fungu Peta Sambung Node.html` (`?langkah=1..6` menunjukkan keadaan tetap).

> **Revisi K-97 (T-268/T-270):** aturan "grup→proyek/proyek→grup" di atas usang. Sejak node = `projects`, garis node→node boleh dua arah selama tidak siklik dan host sama; menarik garis ke kartu lain menjadikan kartu tujuan **anak** kartu sumber, dan menarik garis yang ada ke ruang kosong mengembalikan anak ke akar. Garis induk→chat tetap tidak bisa dicabut. Saat uji T-270, semua `MapEdge` sempat ditandai `removable: false` (sisa T-267) sehingga garis node tidak bisa ditarik; T-270 mengembalikannya `removable: true` untuk node→node (bukan chat).

## 14. Model node K-97 dan uji ujung-ke-ujung (T-266–T-270, 2026-11-23)

Ringkasan yang wajib diingat setelah milestone MN selesai:

- **Satu node = satu baris `projects`.** `parent_id` menyimpan induk (`NULL` = akar), `position` urutan saudara, `pinned` bintang. Nama unik per induk, bukan per host. Induk wajib host sama, bukan diri/keturunan, dan tidak terhapus; proyek remote tetap di akar.
- **Folder = `project_roots`.** Node boleh tanpa folder. Folder efektif dihitung saat dipakai: root utama sendiri, atau root utama leluhur terdekat. Folder warisan **tidak** disalin ke `project_roots`. Satu folder hanya boleh dipakai satu node hidup; pelanggaran → `project.root-owned-by-other` dan toast "Folder ini sudah dipakai node «X»".
- **Chat = task dengan `project_id`.** `prepareSession` memakai folder efektif leluhur sebagai `workspacePath` tanpa membuat root baru. Hapus node = soft-delete seluruh subtree; pulihkan hanya node itu, dan kalau induknya masih terhapus node naik ke akar.
- **UI.** Semua kartu `ProjectNode`; satu menu ⋯ (`root`/`node`/`task`) menulis lewat `projectService`; klik 2× latar = node baru, klik 2× node = chat baru; chat baru dari node memakai `projectId` saja (tambalan `folderTarget` dicabut). Yang tetap di `localStorage` hanya tampilan: posisi, kamera, lipat, bentuk rapikan, sisi garis.
- **Berkas kunci:** `packages/services/src/project-storage/{schema,project-tree,project-repository}.ts`, `packages/services/src/project/index.ts`, `workspace-map/{model,map-forest,node-actions,useMapNodeActions,useMapNodeMove,useMapProjectDialogs,map-links,useMapLinkActions}.ts[x]`. Rincian langkah ada di [NODE-PROYEK.md](NODE-PROYEK.md); riwayat patch upstream di [FORK.md](FORK.md).

**Hasil skenario "Bara" di jendela dev terisolasi** (`dev-desktop-isolated.ps1`, CDP 9239, 1920×1152, profil dibersihkan lebih dulu; terang + gelap diemulasi lewat `prefers-color-scheme`):

| # | Skenario | Hasil |
|---|---|---|
| 1 | Klik 2× latar → "Node baru" → ganti nama "Bara" → Atur folder `…\Bara` → klik 2× → kirim chat | ✅ Satu kotak "Bara" saja; composer menampilkan proyek **Bara**, task tersimpan `project_id=Bara`, `workspace_path=…\Bara` |
| 2 | Subnode "api" tanpa folder → klik 2× → kirim chat | ✅ Composer menampilkan **api**; chat berjalan di folder Bara (`workspace_path=root_path=…\Bara`), kartu chat muncul di kolom kanan "api" |
| 3 | Node kedua diberi folder Bara yang sama | ✅ Ditolak `project.root-owned-by-other`, toast "Folder ini sudah dipakai node “Bara”", node tetap tanpa folder |
| 4 | Bintangi "api" → Fokus hari ini → restart | ✅ Fokus hanya menampilkan cabang api; setelah restart menu berbunyi "Lepas bintang" dan `projects.pinned=1` tetap ada |
| 5 | Tarik garis "api" ke node lain → induk pindah | ✅ Menarik garis induk→api lalu melepasnya di "Lain" membuat `api.parent_id=Lain`; semua posisi kartu identik sebelum/sesudah (K-94). Menarik garis ke ruang kosong mengembalikan "Lain" ke akar; menariknya kembali ke "Bara" mengembalikan induk |
| 6 | Hapus "Bara" → pulihkan dari Pengaturan › Proyek | ✅ Dialog menyebut "1 subnode dan 2 chat"; `Bara`, `api`, dan chat-nya soft-delete/hapus; "Lain" tetap. Restore Bara mengembalikan Bara di akar, `api` tetap terhapus (K-97 model 10) |

**Dua bug yang ketahuan saat uji dan diperbaiki di T-270:**

1. `reserveCreatedTask` menolak chat dari node tanpa folder sendiri (`project.cwd-not-in-roots`), padahal `prepareSession` sudah mengembalikan folder warisan. Kini aturannya sama dengan `moveTask`: cwd boleh = folder efektif leluhur selama node tidak punya root sendiri. Tes regresi di `projectRepositoryTree.test.ts`.
2. Semua `MapEdge` ditandai `removable: false` sehingga garis node→node tidak bisa ditarik dan `planDetach` tidak terjangkau. Kini node→node `removable: true`; node→chat tetap `false`. Tes `map-forest.test.ts` disesuaikan.

**Batas lingkungan uji:** agen tidak bisa menjawab karena langganan Claude di profil dev perlu login ulang ("The current model is no longer available"). Sesi/task tetap dibuat dengan proyek dan folder yang benar, jadi yang diuji adalah penempatan node/chat, bukan jawaban model. Screenshot terang/gelap: [`design/acuan/paritas-peta/t270-node-terang.png`](../design/acuan/paritas-peta/t270-node-terang.png), [`t270-node-gelap.png`](../design/acuan/paritas-peta/t270-node-gelap.png).
