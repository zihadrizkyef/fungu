# Draf prompt

Status: 2026-12-04, konsep (belum diterapkan). Keputusan terbuka di bagian akhir.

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
- Yang disimpan: project/workspace tujuan, teks prompt, model, mode (build/plan dll).
  Lampiran tidak ikut di versi pertama (lihat keputusan terbuka).
- Setelah disimpan: composer dikosongkan, muncul toast singkat **Draf disimpan**.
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
- Hasilnya: composer chat baru untuk project itu terbuka dan **terisi** teks, model, dan mode
  dari draf. User masih bisa mengedit, lalu tekan Enter seperti biasa.
- Draf dihapus **saat chat berhasil terkirim**, bukan saat composer dibuka. Kalau user batal,
  draf tetap ada.
- Pengecekan kuota/login berjalan seperti chat biasa (gerbang yang sudah ada), karena pengiriman
  lewat jalur yang sama.

### 4. Mengelola draf

Klik kanan node/baris draf:

- **Jalankan**
- **Ubah**: sama dengan Jalankan, tetapi tombol utama composer menjadi **Simpan draf**
  (memperbarui draf yang sama, bukan membuat baru).
- **Hapus** (dengan **Urungkan** di toast, seperti Selesai chat).

## Penyimpanan

- Preferensi UI per perangkat, di kunci yang sama dengan `focusedTasks` / `laterTasks`:
  `zcode-project-sidebar-preferences`, field baru `drafts: PromptDraft[]`.

  ```ts
  interface PromptDraft {
    id: string;              // uuid
    hostId: string;
    workspaceKey: string;    // workspaceIdentity?.trim() || workspacePath
    projectId?: string;      // project tujuan bila ada
    text: string;
    modelSelection?: ModelSelection;
    mode?: string;
    createdAt: number;
    updatedAt: number;
  }
  ```

- Penulis tunggal: `useProjectSidebarPreferences` (`addDraft`, `updateDraft`, `removeDraft`).
  Composer hanya memanggil fungsi itu, tidak menulis storage sendiri.
- Penghapusan setelah terkirim dipicu dari titik yang sama dengan penyelesaian draf composer
  (`completePendingTaskDraft`), dengan membawa `draftId` lewat konfigurasi awal composer.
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
4. Klik draf: composer chat baru project A terisi teks, model, dan mode yang sama.
5. Kirim: chat baru berjalan, draf hilang. Tutup composer tanpa kirim: draf tetap ada.
6. **Ubah** lalu **Simpan draf**: draf yang sama berubah, jumlah draf tidak bertambah.
7. **Hapus** lalu **Urungkan**: draf kembali.
8. Tema terang dan gelap sama-sama terbaca.

## Keputusan terbuka

1. **Lampiran** (gambar/file paste): ikut disimpan atau tidak? Usulan: tidak di versi pertama,
   karena perlu menyalin file ke penyimpanan lokal; tombol Simpan draf menolak dengan pesan
   singkat bila ada lampiran.
2. **Sinkron dua laptop**: per perangkat (usulan, sama dengan fokus/Nanti) atau ikut tersimpan di
   data root agar bisa dibawa? Per perangkat paling sederhana.
3. **Jalankan langsung**: perlu item menu tambahan yang langsung mengirim tanpa membuka composer?
   Usulan: tidak dulu; selalu lewat composer supaya user sempat meninjau.
4. **Draf tanpa project**: boleh (menempel ke node "tanpa proyek")? Usulan: boleh, mengikuti
   tombol Chat baru di HUD.
