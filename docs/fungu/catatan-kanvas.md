# Catatan di kanvas

Status: 2026-12-09 **P1 diimplementasikan**; 2026-12-18 tampilan node catatan diubah jadi sticky
note (lihat §Tampilan); 2026-12-23 catatan bisa masuk kelompok, dan **Lepas/Tempel** diganti
**Pindahkan ke…** (lihat [pohon-kanvas.md](pohon-kanvas.md)). Mockup interaktif:
[design/catatan-kanvas.html](../../design/catatan-kanvas.html) — buka di browser; data contoh
tersimpan di localStorage mockup, tombol **Reset mockup** mengembalikannya.

## Masalah

User ingin menaruh catatan pendek (ide, TODO, konteks project, link) langsung di kanvas, di dekat
project dan chat yang berkaitan. Yang ada sekarang tidak cocok:

| Yang ada | Kenapa tidak cukup |
| --- | --- |
| Draf prompt ([draft-prompt.md](draft-prompt.md)) | Calon chat; klik = jalankan lewat composer. Catatan tidak pernah dikirim ke agen. |
| Chat Nanti ([chat-nanti.md](chat-nanti.md)) | Penanda pada chat yang sudah ada, bukan teks bebas. |
| Judul chat / nama project | Satu baris, milik upstream, bukan tempat menulis. |

## Definisi

**Catatan** = teks bebas milik kanvas, tampil sebagai node. Catatan bukan chat dan bukan prompt:
tidak menyentuh Host, CLI, mesin luar, DB, atau protokol. Satu catatan bisa:

- **menempel ke project** — garis putus-putus tipis dari node project ke catatan, ikut hilang bila
  project tidak tampil di kanvas (lepas fokus atau dilipat); atau
- **bebas** — tidak punya project, selalu tampil.

### Catatan vs draf

Keduanya dipertahankan dan dibedakan tegas (keputusan user 2026-12-09, pilihan **a**):

| | Draf prompt | Catatan |
| --- | --- | --- |
| Untuk siapa | Agen — calon prompt yang akan dikirim | User sendiri |
| Klik node | Menjalankan draf lewat composer | Memilih; hanya klik dua kali yang mengedit |
| Isi | Dikirim ke Host/CLI lewat jalur chat | Tidak pernah meninggalkan laptop |
| Aksi antar-fitur | **Jalankan** di menu node | Tidak ada; **Jadikan draf** dibuang |

Karena itu tidak ada jembatan dari catatan ke draf. Menyalin teks catatan ke draf tetap bisa
dilakukan manual (pilih teks → tempel di composer).

## Prinsip "sedikit perubahan"

- Semua kode di folder Fungu `packages/ui/src/project-sidebar/canvas/` + satu store baru
  `packages/ui/src/project-sidebar/canvas/canvas-note-store.ts` (di dalam modul `project-sidebar`
  yang managed; `packages/ui/src/store/` termasuk modul `ui` yang tidak managed, jadi berkas baru
  di sana ditolak `architecture:check`). **Tidak ada berkas upstream ZCode yang diubah** selain
  kunci i18n.
- Polanya menyalin node draf: jenis node baru `kind: "note"` di `canvas-model.ts`, store Zustand
  lokal dengan sinkron antar-jendela lewat event `storage`.
- Fitur asli ZCode (sidebar daftar, chat, composer, fokus, arsip, mobile remote) tidak berubah.
  Bila store catatan kosong, kanvas sama persis dengan sekarang.

## Alur

```text
 Klik kanan latar ──► "Catatan baru"          ──► catatan bebas di titik kursor, langsung mode edit
 Klik kanan project ──► "Catatan baru"        ──► catatan menempel, ditaruh di kiri node project
                                                     │
                                     ┌───────────────┼───────────────┐
                                     ▼               ▼               ▼
                              Klik dua kali     Seret/resize      Hapus
                              = edit inline     (seperti node     (toast Urungkan)
                              Esc/klik luar     lain)
                              = simpan
```

## Interaksi

| Aksi | Perilaku |
| --- | --- |
| Klik kanan latar → **Catatan baru** | Membuat catatan bebas di titik kursor dan langsung masuk mode edit. Item baru di menu latar, di bawah **Tambah project**. |
| Klik kanan node project → **Catatan baru** | Membuat catatan menempel ke project itu, di **kiri** node project (catatan berikutnya menumpuk ke bawah) supaya garisnya tidak menembus kolom chat, lalu mode edit. Node **Tanpa proyek** tidak punya item ini (pakai menu latar). |
| Tempel teks (`Ctrl+V`) saat fokus di kanvas atau tidak di mana-mana | Catatan berisi teks itu, berpusat di titik mouse di atas kanvas (selain itu tengah area terlihat) atau titik kosong terdekat; di cabang masuk cabang. Terpilih tanpa mode edit; `Ctrl+Z` menghapusnya. Tinggi mengikuti perkiraan jumlah baris sampai batas node; sisanya dipotong elipsis (lengkap di tooltip dan mode edit). Lebih dari 50.000 karakter ditolak dengan pemberitahuan. Clipboard tanpa teks diabaikan. |
| Klik catatan | Memilih (outline fokus). **Tidak** membuka chat dan tidak mengubah panel kanan. |
| Klik dua kali / Enter / F2 | Mode edit: isi node menjadi `textarea` polos. Esc atau klik di luar menyimpan. Isi kosong saat keluar edit = catatan dihapus (tanpa toast; tidak ada yang hilang). |
| Seret / resize | Sama dengan node lain. Batas ukuran sama (120×36 – 640×360). |
| Klik kanan catatan | **Edit**, **Pindahkan ke…**, lalu **Hapus** (toast **Urungkan** 7 dtk, seperti Selesaikan chat). |
| **Pindahkan ke…** | Daftar kelompok dan project yang bisa dicari, atau akar kanvas. Sama untuk semua jenis node; ada **Urungkan**. |
| **Rapikan tata letak** | Catatan yang punya induk (project atau kelompok) ikut disusun ke dalam pohon. Catatan bebas tidak dipindahkan. |
| Muat semua (`F`) | Ikut memperhitungkan catatan yang tampil. Karena bounds jadi lebih lebar, kadang kolom project bergeser ke kanan; itu perilaku fit yang sudah ada (memusatkan seluruh graf), bukan khusus catatan. |
| **Ctrl+K** | Palet perintah yang sudah ada menampilkan bagian **Catatan** berisi catatan yang **tampil** di kanvas ini (scope Host aktif; catatan project yang belum difokuskan atau terlipat tidak ikut), dicocokkan ke teks catatan. Memilih satu menyorot node-nya dan memusatkan kamera ke sana (tanpa masuk mode edit). Bila kanvas sedang tidak tampil (tab lain), semua catatan Host bisa dicari dan fokusnya menunggu diterapkan saat kanvas kembali. |

## Tampilan

- **Sticky note (keputusan user 2026-12-18; menggantikan gaya lama "kartu kertas netral border 1 px").**
  Catatan harus punya UI yang jelas berbeda dari node project maupun node chat — beda warna border saja
  tidak cukup karena bentuknya masih satu rumpun kartu. Bentuknya sekarang:
  - Kertas kuning pastel tanpa border: gradien vertikal (terang di atas, lebih dalam di bawah), sudut
    asimetris kecil; di tema gelap kertas tetap kuning (kertas tetap kertas), jadi catatan jadi elemen
    paling terang di kanvas gelap dan tidak lagi mirip kartu isi gelap project/chat.
  - Selotip translusen di tepi atas dan lipatan sudut kanan-bawah (keduanya dekorasi `pointer-events:
    none`; garis lipatan hanya menutup sudut, teks aman karena padding bawah).
  - Miring statis -1.6°..+1.6° per catatan (turunan dari id catatan, tidak berubah setelah reload);
    diluruskan saat terpilih, diedit, atau di-resize supaya teks dan handel resize tidak mengganggu.
  - Teks, placeholder, tautan, butir, dan kotak centang memakai tinta/aksen yang disesuaikan untuk
    kertas kuning (kontras ≥ 4,5:1 di kedua tema).
  - Garis putus-putus project → catatan, perilaku redup, dan aturan terpilih (outline brand, bukan isi
    brand) tidak berubah.
- **Warna (2026-12-23):** menu catatan punya satu baris bulatan: bawaan (kuning), merah, jingga, hijau,
  biru, ungu. Yang berubah hanya kertas dan lipatannya (pastel, sedikit lebih dalam di tema gelap); tinta
  dan tautan tetap, kontras ≥ 4,5:1. Memilih menutup menu dan bisa di-**Urungkan** (`Ctrl+Z`).
- Tanpa ikon dan tanpa judul terpisah.
- Ukuran awal 220×96. Teks ditampilkan apa adanya (baris baru dipertahankan), dipotong dengan
  elipsis bila tidak muat; teks lengkap di tooltip.
- **P3 — Markdown ringan (baca saja, edit tetap teks polos):**
  - `[teks](url)` dan URL polos (`https://…`) menjadi tautan yang bisa diklik; klik membuka
    browser lewat platform yang ada, tidak memilih/menggeser node.
  - Baris `- [ ]` / `- [x]` menjadi kotak centang; klik membalik tanda di teks catatan (tersimpan
    seperti edit biasa). Baris `- ` menjadi butir.
  - Tidak ada heading, tebal/miring, atau tabel: node terlalu kecil dan itu bukan tujuan P3.
- Garis ke project: putus-putus 1 px tanpa panah (beda dengan garis struktur project → chat).
- Memilih project tidak meredupkan catatan maupun node lain (2026-12-23).
- Saat sebuah project ditandai **Nanti**, catatan yang menempel padanya ikut redup (sama seperti
  chat dan draf di klaster itu).
- Bila kanvas tidak menampilkan project tetapi ada catatan bebas, pesan "belum ada fokus" tidak
  ditampilkan supaya catatan tetap terlihat dan bisa diedit.
- Tema terang dan gelap memakai token kanvas yang sudah ada ([tema-warna.md](tema-warna.md)).

## Penyimpanan

- Store Zustand `packages/ui/src/project-sidebar/canvas/canvas-note-store.ts`, satu-satunya penulis
  catatan. Persisten di localStorage, kunci `fungu-canvas-notes`; jendela lain ikut lewat event
  `storage` tanpa menulis balik (sama dengan `promptDraftStore`). Tulisan localStorage ditunda
  150 ms supaya seret node tidak menulis puluhan kali per detik, dan di-flush saat `pagehide`.

  ```ts
  interface CanvasNote {
    id: string;
    scope: string;             // scope kanvas = Host, nilai yang sama dengan storageScope tata letak
    projectId: string | null;  // null = catatan bebas
    text: string;
    x: number; y: number;      // posisi milik catatan, bukan di state tata letak kanvas
    width: number; height: number;
    color?: "red" | "orange" | "green" | "blue" | "purple"; // tidak ada/tak dikenal = bawaan
    createdAt: number;
    updatedAt: number;
  }
  ```

- `scope` memakai nilai `storageScope` kanvas (`host:<id>` / `local`) supaya catatan mengikuti
  Host yang sama dengan tata letak, tanpa menambah cara baru membaca identitas Host.
- Posisi dan ukuran disimpan **di record catatan**, bukan di `positions`/`sizes` kanvas. Alasannya:
  satu pemilik data per catatan. **Rapikan** menandai catatan berinduk dengan `auto: true` sehingga
  posisinya dihitung dari pohon; menyeretnya menghapus tanda itu. Seret/resize pada node catatan menulis ke store catatan.
- Kunci node `note:<id>`, tidak bentrok dengan `projectKey`/`taskFocusKey`/`draft:<id>`.
- Catatan mengikuti keberadaan project-nya:
  - Project **ada** tetapi tidak tampil di kanvas (lepas fokus atau dilipat) → catatan ikut
    tersembunyi; datanya tetap tersimpan dan kembali saat project tampil lagi.
  - Project **sudah dihapus** (tidak ada lagi di daftar project Host) → catatan ditampilkan sebagai
    catatan bebas ber-posisi lama, supaya bisa dipindahkan ke tempat lain, bukan
    hilang diam-diam. Kanvas perlu `knownProjectIds` (semua project Host, bukan hanya yang
    difokuskan) untuk membedakan dua keadaan ini.
  - Catatan bebas (`projectId: null`) selalu tampil di **Semua**, tetapi tidak di dalam cabang lain.
  - `projectId` adalah induk **bawaan**. Pemindahan ditulis ke `parents` di store pohon, bukan ke catatan.
- Tidak ada kolom DB, perintah protokol, atau state Host baru.

## Rencana

1. **P1 — dasar** ✅. Store + `kind: "note"` + render + buat dari menu latar/project + edit inline +
   seret/resize + hapus dengan Urungkan.
2. **P2 — penghubung.** Lepas/tempel ke project, catatan redup mengikuti mode sorot dan tanda
   **Nanti**, catatan project yang dihapus tampil sebagai catatan bebas.
3. **P3 — pencarian & tampilan.** Markdown ringan (tautan, daftar centang) dan cari catatan dari
   Ctrl+K memakai palet perintah yang sudah ada.

Papan kerja P2/P3: [catatan-kanvas-tasks.md](catatan-kanvas-tasks.md).

## Bukan tujuan

- Mengirim catatan ke agen sebagai konteks otomatis.
- Sinkron catatan antar perangkat atau ke file di repo (lihat keputusan terbuka 1).
- Catatan di sidebar daftar upstream atau mobile remote.
- Gambar, lampiran, atau whiteboard di dalam catatan.

## Penerimaan

1. Menu latar punya **Catatan baru**; catatan muncul di titik kursor dalam mode edit.
2. Menu node project punya **Catatan baru**; catatan menempel dengan garis putus-putus.
3. Edit inline menyimpan saat Esc/klik luar; isi kosong menghapus catatan.
4. Seret/resize catatan bertahan setelah reload; **Rapikan** hanya memindahkan catatan yang
   punya induk.
5. Hapus menampilkan **Urungkan** yang mengembalikan catatan utuh (teks, posisi, ukuran).
6. Catatan project hilang saat project lepas fokus/dilipat, dan kembali saat project tampil lagi.
7. Dua jendela: catatan yang dibuat di satu jendela muncul di jendela lain.
8. Tanpa catatan, kanvas dan semua fitur asli tidak berubah. Tema terang dan gelap benar.
9. `pnpm typecheck`, `pnpm lint`, dan `architecture:check --changed` lulus; tidak ada perubahan
   DB, protokol, Host, atau CLI.
10. Menu catatan: **Edit**, **Pindahkan ke…**, **Hapus**. Tidak ada **Jadikan draf**; catatan tidak pernah menyentuh store
    draf, composer, atau agen.
11. **P2:** Memindahkan catatan hanya mengubah induknya di store pohon. Catatan project yang dihapus tampil sebagai catatan bebas. Catatan
    ikut redup saat project-nya ditandai **Nanti**.
12. **P3:** Tautan `[teks](url)` dan URL polos bisa diklik tanpa memindah/memilih node; baris
    `- [ ]`/`- [x]` jadi kotak centang yang bisa diklik dan hasilnya tersimpan; Ctrl+K menemukan
    catatan di kanvas aktif dan memilihnya lalu memusatkan kamera.
13. **Re-style 2026-12-18:** node catatan terbaca sebagai sticky note (kertas kuning, selotip atas,
    lipatan sudut, miring per catatan) dan langsung dibedakan dari node project/chat tanpa perlu
    membaca isinya; tilt nol saat terpilih/diedit/di-resize; teks, tautan, dan kotak centang kontras
    ≥ 4,5:1 di tema terang dan gelap.

## Keputusan

1. **Tempat simpan (diputuskan user 2026-12-09):** localStorage per perangkat, "cukup di laptop
   ini". Catatan tidak ikut ke laptop kedua; tidak ada sinkron lewat file/Host.
2. **Beda catatan vs draf (diputuskan user 2026-12-09):** pilihan **(a)** — pertahankan keduanya,
   pertegas bedanya, dan **buang aksi Jadikan draf**. Catatan tidak pernah dikirim ke agen.
3. **Scope catatan (usulan, tidak dibantah):** per Host, sama dengan scope tata letak kanvas.
4. **Markdown (usulan, tidak dibantah):** teks polos dulu; Markdown di P3 bila memang dipakai.
