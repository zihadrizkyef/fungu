# Draf prompt

Status: 2026-12-04, versi pertama diterapkan dan diuji di Fungu Dev ([papan task](draft-prompt-tasks.md)).
Keputusan terbuka diambil sesuai usulan (lihat bagian akhir).

## Masalah

User sering dapat ide pekerjaan saat sedang mengerjakan hal lain. Ide itu ingin langsung ditulis
sebagai prompt lengkap, tetapi **belum mau dijalankan**: agen belum boleh mulai, kuota belum boleh
terpakai, chat belum boleh muncul sebagai pekerjaan berjalan.

Yang ada sekarang tidak cocok:

| Yang ada | Kenapa tidak cukup |
| --- | --- |
| Draf composer (`composerDraftStore`) | Hanya satu teks per scope; menulis ide kedua menimpa ide pertama, dan hilang dari pandangan begitu pindah chat. |
| Chat Nanti ([chat-nanti.md](chat-nanti.md)) | Untuk chat yang **sudah** jalan. Draf belum pernah dikirim. |
| Tugas jam sepi (off-peak, upstream) | Menjadwalkan eksekusi otomatis, terikat paket Z.ai. Draf justru tidak boleh jalan sendiri. |

## Definisi

**Draf** = prompt yang disimpan bersama project tujuannya, belum menjadi chat. Draf baru menjadi
chat ketika user menekan **Jalankan**.

Satu project bisa punya banyak draf. Draf tidak menyentuh Host, CLI, atau mesin luar sebelum
dijalankan.

## Alur

```text
 Tulis prompt ──► [Simpan draf] ──► Draf (di kanvas/sidebar, redup putus-putus)
                                        │
                     ┌──────────────────┼───────────────────┐
                     ▼                  ▼                   ▼
                 Jalankan             Ubah                Hapus
                     │                  │
   composer chat baru terisi      composer terisi,
   (project, teks, model, mode)   simpan lagi = update draf
                     │
               user tekan Enter ──► chat biasa; draf terhapus
```

### 1. Membuat draf

- Di composer **chat baru**, tombol kecil **Simpan draf** di samping tombol kirim.
  Pintasan: `Ctrl/Cmd+Shift+Enter`.
- Yang disimpan: host, project, workspace tujuan, teks prompt, dan **lampiran**. Model dan mode
  tidak disimpan; saat dijalankan composer memakai pilihan terakhir seperti chat baru biasa.
- Lampiran disimpan sebagai **rujukan path**, bukan salinan byte: `localPath`, nama, MIME, ukuran,
  dan metadata chips (clipboard-text: jumlah baris/karakter). File yang belum punya path (paste
  gambar, export whiteboard, picker Web) didiamkan ke file sementara host lewat
  `platform.createTempPasteAttachment` sebelum disimpan; hanya Desktop yang bisa.
- Bila ada lampiran yang tetap tidak punya path (platform tanpa dukungan, atau `File` gagal
  dibaca), Simpan draf menolak dengan pesan singkat dan composer tidak dikosongkan supaya isi
  tidak hilang. Batas jumlah lampiran mengikuti composer (maks. 8).
- Setelah disimpan: composer dikosongkan (teks dan lampiran), muncul toast singkat **Draf disimpan**.
- Di composer chat yang sudah berjalan, tombol ini **tidak** tampil. Draf selalu calon chat baru.

### 2. Melihat draf

- **Kanvas**: node draf menempel ke node project-nya, dengan border putus-putus dan isi redup,
  judul = baris pertama prompt (dipotong). Mengikuti gaya [Chat Nanti](chat-nanti.md) supaya
  bahasa visualnya sama: putus-putus = belum aktif.
- **Sidebar Fokus**: baris draf di bawah project-nya, gaya sama dengan baris "chat baru"
  (`GroupedDraftTaskRow`, border putus-putus).
- Tidak ada ikon atau teks tambahan; cukup gaya putus-putus.

### 3. Menjalankan draf

- Klik node/baris draf, atau klik kanan → **Jalankan**.
- Hasilnya: composer chat baru untuk project itu terbuka dan **terisi** teks serta lampiran draf
  (jalur `onCreateTask({ projectId, hostId, initialPrompt, initialAttachments })`). Lampiran
  dipulihkan sebagai lampiran path; chip tampil dan siap dikirim seperti lampiran biasa. User
  masih bisa mengedit, lalu tekan Enter seperti biasa. Gambar/video dari draf menampilkan ikon
  jenis berkas (bukan thumbnail), karena yang tersimpan hanya path dan preview media lokal butuh
  otorisasi Host untuk path tersebut.
- Draf dipindah ke composer: draf hilang dari daftar, toast **Urungkan** mengembalikannya.
  Teksnya tetap aman di draf composer (sudah tersimpan otomatis), jadi batal kirim tidak
  menghilangkan prompt.
- Pengecekan kuota/login berjalan seperti chat biasa (gerbang yang sudah ada), karena pengiriman
  lewat jalur yang sama.

### 4. Mengelola draf

Klik kanan node/baris draf:

- **Jalankan**
- **Hapus** (dengan **Urungkan** di toast, seperti Selesai chat).

Mengubah draf = Jalankan, edit, lalu **Simpan draf** lagi (versi pertama tidak punya mode Ubah).

## Penyimpanan

- Store Zustand `packages/ui/src/store/promptDraftStore.ts`, satu-satunya penulis draf. Composer
  (membuat) dan sidebar/kanvas (menjalankan, menghapus) sama-sama memanggil store ini, jadi tidak
  memakai `useProjectSidebarPreferences` (hook itu hanya hidup di dalam sidebar).
- Persisten di localStorage per perangkat, kunci `fungu-prompt-drafts`; jendela lain ikut lewat
  event `storage` tanpa menulis balik.

  ```ts
  interface PromptDraft {
    id: string;
    hostId: string;
    projectId: string | null;   // null = tanpa proyek
    workspacePath: string;
    workspaceIdentity?: string;
    text: string;
    /** Lampiran sebagai rujukan path; tidak ada byte/base64 yang disimpan. */
    attachments?: PromptDraftAttachment[];
    createdAt: number;
  }

  interface PromptDraftAttachment {
    filename: string;
    mimeType: string;
    sizeBytes: number;
    localPath: string;
    sourceKind?: "clipboard-text" | "topic-history";
    messageCount?: number;
    lineCount?: number;
    charCount?: number;
  }
  ```

- Kecocokan draf dengan node project: `projectKey({ hostId, id: projectId })`.
- Tidak ada perubahan DB, protokol, Host, CLI, atau mesin luar.

## Bukan tujuan

- Menjadwalkan draf berjalan otomatis (itu wilayah off-peak/automations).
- Draf untuk menyambung chat yang sudah ada.
- Sinkron draf antar laptop (lihat keputusan terbuka).

## Penerimaan

1. Tulis prompt di chat baru project A, tekan **Simpan draf**: composer kosong, node draf muncul
   di bawah project A di kanvas dan sidebar, tidak ada chat/proses agen baru.
2. Simpan dua draf berturut-turut: keduanya ada, tidak saling menimpa.
3. Reload app: draf tetap ada.
4. Klik draf: composer chat baru project A terbuka terisi teks draf; draf hilang dari daftar dan
   toast Urungkan muncul.
5. Kirim: chat baru berjalan seperti biasa.
6. **Hapus** lalu **Urungkan**: draf kembali.
7. Ada lampiran (gambar/kertas/berkas): Simpan draf menyimpan teks dan lampiran; reload app lalu
   Jalankan draf, lampiran muncul kembali di composer dan bisa dikirim. Lampiran tanpa path yang
   tidak bisa didiamkan ke file host ditolak dengan pesan singkat tanpa mengosongkan composer.
8. Tema terang dan gelap sama-sama terbaca.

## Keputusan

1. Lampiran ikut disimpan sebagai rujukan path sejak 2026-12-06 (versi pertama menolak lampiran).
   File tanpa path didiamkan ke file sementara host saat menyimpan; tidak ada byte di localStorage.
2. Draf per perangkat (tidak sinkron antar laptop).
3. Tidak ada "jalankan langsung"; selalu lewat composer.
4. Draf tanpa project boleh, menempel ke node "tanpa proyek".
5. Model/mode dan mode Ubah ditunda ke versi berikutnya.
