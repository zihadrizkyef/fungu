# Catatan di kanvas

Status: 2026-12-09, **konsep** (belum diimplementasikan). Mockup interaktif:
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

## Prinsip "sedikit perubahan"

- Semua kode di folder Fungu `packages/ui/src/project-sidebar/canvas/` + satu store baru
  `packages/ui/src/store/canvasNoteStore.ts`. **Tidak ada berkas upstream ZCode yang diubah**
  selain kunci i18n.
- Polanya menyalin node draf: jenis node baru `kind: "note"` di `canvas-model.ts`, store Zustand
  lokal dengan sinkron antar-jendela lewat event `storage`.
- Fitur asli ZCode (sidebar daftar, chat, composer, fokus, arsip, mobile remote) tidak berubah.
  Bila store catatan kosong, kanvas sama persis dengan sekarang.

## Alur

```text
 Klik kanan latar ──► "Catatan baru"          ──► catatan bebas di titik kursor, langsung mode edit
 Klik kanan project ──► "Tambah catatan"      ──► catatan menempel, ditaruh di kiri node project
                                                     │
                     ┌─────────────────┬─────────────┼───────────────┐
                     ▼                 ▼             ▼               ▼
              Klik dua kali       Seret/resize   Jadikan draf      Hapus
              = edit inline       (seperti node  (isi → draf       (toast Urungkan)
              Esc/klik luar       lain)          prompt project)
              = simpan
```

## Interaksi

| Aksi | Perilaku |
| --- | --- |
| Klik kanan latar → **Catatan baru** | Membuat catatan bebas di titik kursor dan langsung masuk mode edit. Item baru di menu latar, di bawah **Tambah project**. |
| Klik kanan node project → **Tambah catatan** | Membuat catatan menempel ke project itu, di **kiri** node project (catatan berikutnya menumpuk ke bawah) supaya garisnya tidak menembus kolom chat, lalu mode edit. Node **Tanpa proyek** tidak punya item ini (pakai menu latar). |
| Klik catatan | Memilih (outline fokus). **Tidak** membuka chat dan tidak mengubah panel kanan. |
| Klik dua kali / Enter / F2 | Mode edit: isi node menjadi `textarea` polos. Esc atau klik di luar menyimpan. Isi kosong saat keluar edit = catatan dihapus (tanpa toast; tidak ada yang hilang). |
| Seret / resize | Sama dengan node lain. Batas ukuran sama (120×36 – 640×360). |
| Klik kanan catatan | **Edit**, **Jadikan draf** (hanya bila menempel ke project), **Lepas dari project** / **Tempel ke project…** (opsional P2), **Hapus** (toast **Urungkan** 7 dtk, seperti Selesaikan chat). |
| **Jadikan draf** | Memanggil `promptDraftStore.addDraft` dengan teks catatan dan project-nya; catatan tetap ada. Satu-satunya jembatan ke fitur lain, memakai jalur draf yang sudah ada. |
| **Rapikan tata letak** | Tidak memindahkan catatan. Catatan selalu diletakkan user, jadi tidak punya posisi otomatis yang bisa dikembalikan. |
| Muat semua (`F`) | Ikut memperhitungkan catatan yang tampil. |

## Tampilan

- Gaya "kertas" netral: border 1 px warna teks redup, isi sedikit lebih terang/gelap dari latar
  kanvas, sudut 7 px seperti node lain. Bukan zaitun (project) atau amber (chat), supaya jelas
  bukan pekerjaan. Tanpa ikon dan tanpa judul terpisah.
- Ukuran awal 220×96. Teks ditampilkan apa adanya (baris baru dipertahankan, tanpa render
  Markdown di versi pertama), dipotong dengan elipsis bila tidak muat; teks lengkap di tooltip.
- Garis ke project: putus-putus 1 px tanpa panah (beda dengan garis struktur project → chat).
- Saat project dipilih (mode sorot), catatan project lain ikut diredupkan seperti chat lain.
- Tema terang dan gelap memakai token kanvas yang sudah ada ([tema-warna.md](tema-warna.md)).

## Penyimpanan

- Store Zustand `packages/ui/src/store/canvasNoteStore.ts`, satu-satunya penulis catatan.
  Persisten di localStorage, kunci `fungu-canvas-notes`; jendela lain ikut lewat event `storage`
  tanpa menulis balik (sama dengan `promptDraftStore`).

  ```ts
  interface CanvasNote {
    id: string;
    hostId: string;            // scope kanvas = Host, sama dengan tata letak kanvas
    projectId: string | null;  // null = catatan bebas
    text: string;
    x: number; y: number;      // posisi milik catatan, bukan di state tata letak kanvas
    width: number; height: number;
    createdAt: number;
    updatedAt: number;
  }
  ```

- Posisi dan ukuran disimpan **di record catatan**, bukan di `positions`/`sizes` kanvas. Alasannya:
  satu pemilik data per catatan, dan **Rapikan** (yang mengosongkan `positions`/`sizes`) tidak
  perlu tahu soal catatan. Seret/resize pada node catatan menulis ke store catatan.
- Kunci node `note:<id>`, tidak bentrok dengan `projectKey`/`taskFocusKey`/`draft:<id>`.
- Catatan yang project-nya sudah tidak ada (dihapus) diperlakukan sebagai catatan bebas, bukan
  dibuang diam-diam.
- Tidak ada kolom DB, perintah protokol, atau state Host baru.

## Rencana

1. **P1 — dasar.** Store + `kind: "note"` + render + buat dari menu latar/project + edit inline +
   seret/resize + hapus dengan Urungkan.
2. **P2 — penghubung.** Jadikan draf, lepas/tempel ke project, catatan ikut redup saat project
   disorot.
3. **P3 — opsional.** Render Markdown ringan (link, daftar centang), cari catatan dari Ctrl+K.

## Bukan tujuan

- Mengirim catatan ke agen sebagai konteks otomatis.
- Sinkron catatan antar perangkat atau ke file di repo (lihat keputusan terbuka 1).
- Catatan di sidebar daftar upstream atau mobile remote.
- Gambar, lampiran, atau whiteboard di dalam catatan.

## Penerimaan

1. Menu latar punya **Catatan baru**; catatan muncul di titik kursor dalam mode edit.
2. Menu node project punya **Tambah catatan**; catatan menempel dengan garis putus-putus.
3. Edit inline menyimpan saat Esc/klik luar; isi kosong menghapus catatan.
4. Seret/resize catatan bertahan setelah reload; **Rapikan** tidak memindahkan catatan.
5. Hapus menampilkan **Urungkan** yang mengembalikan catatan utuh (teks, posisi, ukuran).
6. Catatan project hilang saat project lepas fokus/dilipat, dan kembali saat project tampil lagi.
7. Dua jendela: catatan yang dibuat di satu jendela muncul di jendela lain.
8. Tanpa catatan, kanvas dan semua fitur asli tidak berubah. Tema terang dan gelap benar.
9. `pnpm typecheck`, `pnpm lint`, dan `architecture:check --changed` lulus; tidak ada perubahan
   DB, protokol, Host, atau CLI.

## Keputusan

1. **Tempat simpan (diputuskan user 2026-12-09):** localStorage per perangkat, "cukup di laptop
   ini". Catatan tidak ikut ke laptop kedua; tidak ada sinkron lewat file/Host.

## Keputusan terbuka

1. **Beda catatan vs draf.** Draf = prompt yang akan dikirim ke agen; catatan = untuk user sendiri,
   tidak pernah dikirim. Pilihan: (a) pertahankan keduanya dan pertegas bedanya (buang
   **Jadikan draf**), atau (b) gabung: draf = catatan yang punya **Jalankan**. Usulan: (a).
2. **Catatan bebas per Host atau global.** Usulan: per Host, sama dengan scope tata letak kanvas.
3. **Markdown.** Usulan: teks polos dulu; Markdown di P3 bila memang dipakai.
