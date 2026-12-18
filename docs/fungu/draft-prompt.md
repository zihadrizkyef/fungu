# Draf prompt

Status: 2026-12-04 versi pertama; **2026-12-09 flow A (intip node) dipilih dan diimplementasikan**
(commit `a658995f`; **2026-12-11: draf bisa diedit di kartu, dan Jalankan langsung menghapus draf`;
**2026-12-13: lampiran gambar draf tampil sebagai thumbnail dan bisa dibuka preview**;
**2026-12-18: kartu baca tanpa judul terpisah dan klik draf lain langsung memindahkan kartu —
Keputusan 10**; [papan task](draft-prompt-tasks.md), [mockup kanvas](../../design/draf-flow-opsi.html) tab A).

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
 Tulis prompt ──► [Simpan draf] ──► Node draf putus-putus di kanvas
                                         │
                              klik node  │  (atau klik kanan → Baca)
                                         ▼
                                  Kartu baca di samping node
                                         │
                     ┌───────────────────┼───────────────────┐
                     ▼                   ▼                   ▼
                 Jalankan             Hapus               Tutup
                     │                   │                   │
   composer chat baru terisi       toast Urungkan      draf tetap, node utuh
   (project, teks, lampiran)             │             (teks hasil edit tersimpan)
                     │                   │
   draf LANGSUNG hilang dari kanvas; user tekan Enter ──► chat biasa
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

- **Kanvas**: node draf menempel ke node project-nya, border putus-putus, judul = baris pertama
  prompt (dipotong). Mengikuti gaya [Chat Nanti](chat-nanti.md): putus-putus = belum aktif.
- **Klik node draf = membaca, bukan menjalankan.** Kartu baca muncul di samping kanan node
  (lebar ±400 px): teks prompt **yang bisa diedit di tempat** (textarea, bisa digulir),
  umur draf, jumlah lampiran, nama
  project, chip lampiran, dan tombol **Jalankan** + **Hapus** + **X**. **Tanpa judul terpisah**
  (Keputusan 10): judul = baris pertama prompt yang sudah tampil di textarea, jadi judul hanya
  menduplikasi isi.
- Node yang dibaca menjadi solid; node dan garis lain diredupkan (pola yang sama dengan
  memilih node project). Node draf **tetap** di tempatnya; tidak ada chat, Host, atau kuota
  yang tersentuh.
- Panel chat **tetap terbuka**. Kartu baca diletakkan di area kanvas yang kosong; kamera
  melakukan fit ke node + kartu dengan lebar panel chat disisihkan, jadi kartu tidak tertutup
  panel. (Mockup menyembunyikan panel agar kartu lega; implementasi memilih tidak menyembunyikan
  panel supaya composer dan konteks chat tidak hilang — lihat Keputusan 6.)
- **Edit**: teks di kartu langsung bisa diubah dan tersimpan otomatis ke store setiap berubah
  (judul node ikut berubah). Teks tidak boleh kosong: bila dikosongkan, draf tetap menyimpan teks
  terakhir yang valid dan **Jalankan** nonaktif sampai teks terisi lagi. Lampiran belum bisa
  diubah di kartu.
- Menutup kartu: **X**, tombol **Esc**, klik latar kanvas, atau klik node itu lagi. Setelah
  ditutup, kamera kembali ke fit node saja.
- **Klik node draf lain saat kartu terbuka: kartu langsung pindah ke draf itu** (Keputusan 10) —
  tidak perlu menutup kartu lama dulu; isi, meta, dan textarea mengikuti draf yang diklik.
- Keyboard: node draf bisa difokus dengan Tab; **Enter/Space** membuka kartu; difokus kembali
  ke node setelah kartu ditutup.
- **Sidebar Fokus** (baris draf, `GroupedDraftTaskRow`) tetap ada untuk paritas upstream; di
  Fungu panel kiri tidak dirender, jadi flow baca ini hidup di kanvas. Klik baris sidebar tetap
  menjalankan draf seperti sebelumnya.
- Klik kanan node draf membuka menu: **Baca** (baru, paling atas), **Jalankan**, **Hapus**.

### 3. Menjalankan draf

- Dari kartu baca → **Jalankan**, dari menu klik kanan → **Jalankan**, atau dari baris sidebar.
- Jalankan memakai teks hasil edit terakhir.
- Hasilnya: composer chat baru untuk project itu terbuka dan **terisi** teks serta lampiran draf
  (jalur `onCreateTask({ projectId, hostId, initialPrompt, initialAttachments })`). Lampiran
  dipulihkan sebagai lampiran path; chip tampil dan siap dikirim seperti lampiran biasa. User
  masih bisa mengedit, lalu tekan Enter seperti biasa. **Gambar** dari draf dibaca ulang lewat
  `fileService.readMediaPreview` milik Host lalu tampil sebagai thumbnail; klik kartu membuka
  galeri preview gambar yang sama seperti lampiran gambar biasa. Pembacaan ini hanya untuk
  tampilan: bytes tetap tidak disalin ke localStorage dan pengiriman tetap memakai referensi
  path. Video tetap menampilkan ikon jenis berkas (butuh URL streaming Host, belum dikerjakan).
- **Draf langsung dihapus dari kanvas** begitu Jalankan ditekan: kartu baca menutup dan node
  hilang. Tidak ada penanda "dipakai" dan tidak ada toast Urungkan, karena teks dan lampiran sudah
  pindah ke composer.
- Pengecekan kuota/login berjalan seperti chat biasa (gerbang yang sudah ada), karena pengiriman
  lewat jalur yang sama. Setelah user menekan Enter, chat berjalan normal.

### 4. Mengelola draf

Klik kanan node/baris draf:

- **Baca** (khusus node kanvas)
- **Jalankan**
- **Hapus** (dengan **Urungkan** di toast, seperti Selesai chat).

Mengubah teks draf = edit langsung di kartu baca (tersimpan otomatis).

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
   di bawah project A di kanvas, tidak ada chat/proses agen baru.
2. Simpan dua draf berturut-turut: keduanya ada, tidak saling menimpa.
3. Reload app: draf tetap ada.
4. **Klik node draf**: kartu baca muncul di samping node berisi teks utuh + lampiran; tidak ada
   chat baru, kuota tidak tersentuh, node tetap putus-putus di kanvas, dan panel chat tetap
   terbuka. Kartu tidak tertutup panel pada lebar jendela Desktop normal. **Tidak ada baris judul
   terpisah** yang mengulang baris pertama teks.
5. **Esc**, klik latar, X, atau klik node lagi: kartu menutup; draf masih ada tanpa perubahan.
   Kamera kembali ke fit node.
6. **Edit** teks di kartu: judul node ikut berubah, reload app tetap menyimpan hasil edit;
   mengosongkan teks menonaktifkan Jalankan dan tidak menimpa draf.
7. **Jalankan** dari kartu: composer chat baru project A terisi teks hasil edit + lampiran; kartu
   menutup dan node draf **langsung hilang** (tanpa label "dipakai"). Reload: draf tetap tidak ada.
8. Menu klik kanan node: **Baca**, **Jalankan**, **Hapus**. **Hapus** lalu **Urungkan**: draf
   kembali.
9. Ada lampiran (gambar/kertas/berkas): Simpan draf menyimpan teks dan lampiran; reload app lalu
   Jalankan draf, lampiran muncul kembali di composer dan bisa dikirim. Lampiran tanpa path yang
   tidak bisa didiamkan ke file host ditolak dengan pesan singkat tanpa mengosongkan composer.
10. Tema terang dan gelap sama-sama terbaca; node bisa dibuka dengan keyboard (Tab + Enter/Space).
11. **Jalankan draf yang berisi gambar**: setelah composer chat baru terbuka, kartu lampiran
    menampilkan thumbnail gambar asli (bukan ikon placeholder) dan klik kartu membuka galeri
    preview gambar; setelah dikirim, isi chat tetap menerima lampiran yang sama.
12. **Klik node draf B saat kartu draf A terbuka**: kartu langsung berpindah ke isi B (textarea
    berisi teks B, meta mengikuti B), tanpa perlu menutup kartu A lebih dulu.

## Keputusan

1. Lampiran ikut disimpan sebagai rujukan path sejak 2026-12-06 (versi pertama menolak lampiran).
   File tanpa path didiamkan ke file sementara host saat menyimpan; tidak ada byte di localStorage.
2. Draf per perangkat (tidak sinkron antar laptop).
3. Tidak ada "jalankan langsung"; selalu lewat composer.
4. Draf tanpa project boleh, menempel ke node "tanpa proyek".
5. Model/mode ditunda ke versi berikutnya. Edit teks sudah ada sejak 2026-12-11; edit lampiran belum.
6. **Flow dipilih 2026-12-09: A — Intip node** (dari [mockup kanvas](../../design/draf-flow-opsi.html)).
   Klik node = baca/edit di kartu samping, bukan langsung menjalankan; Jalankan menyalin ke composer (draf lalu dihapus, lihat Keputusan 8).
   Alasan: perubahan paling kecil, node draf yang sudah ada dipakai apa adanya, dan “baca” tidak
   menghilangkan draf. Opsi B (papan draf) dan C (chip parkir) ditunda.
7. Kartu baca **tidak menyembunyikan panel chat**. Mockup menyembunyikannya agar kartu lega;
   implementasi memilih panel tetap terbuka supaya composer/konteks tidak hilang, dengan kamera
   fit ke node + kartu dan lebar panel disisihkan. Bila pada lebar jendela sempit kartu tetap
   bertabrakan, kecilkan zoom kamera, bukan menutup panel.
8. **Diubah 2026-12-11**: Jalankan (kartu, klik kanan, baris sidebar) menghapus draf langsung.
   Keputusan 6 awal menyimpan draf dengan badge "dipakai"; pengguna menilai itu tidak perlu.
   `useCount`/`lastUsedAt`/`markDraftUsed` dihapus. Data lama yang masih membawa dua field itu tetap
   terbaca (field tak dikenal diabaikan).
9. **Diubah 2026-12-13**: lampiran gambar dari draf dipulihkan sebagai thumbnail dan bisa dibuka
   di galeri preview. Root cause: `restoreDraftAttachments` hanya membuat chip path tanpa
   `objectUrl`, sedangkan composer memakai `objectUrl` sebagai sumber `<img>` dan syarat membuka
   preview; akibatnya gambar tampil sebagai ikon placeholder dan klik tidak berbuat apa-apa.
   Solusinya membaca preview dari Host lewat `fileService.readMediaPreview` tepat setelah chip
   dipulihkan (batas 8 MiB) dan menulis hasilnya ke `objectUrl` chip; bila Host tidak bisa membaca
   path (Web/HP atau berkas hilang), chip tetap memakai ikon seperti sebelumnya. Video belum
   ditangani karena butuh URL streaming Host terpisah.
10. **Ditambahkan 2026-12-18**: kartu baca **tanpa judul terpisah** dan **bisa berpindah langsung
   antar draf**. Dua keluhan pengguna: (a) klik draf B saat kartu A terbuka tetap menampilkan isi
   A — root cause: `CanvasDraftReadCard` menyimpan teks di `useState(draft.text)` dan dirender
   tanpa `key`, jadi React memakai ulang instance antar draf dan state textarea tidak pernah di-reset
   (ketikan setelah pindah bahkan menimpa draf B dengan teks A); perbaikannya memberi
   `key={draft.id}` sehingga pindah draf me-remount kartu dengan isi baru. (b) baris judul kartu
   (`firstPromptLine`) selalu duplikat dengan baris pertama textarea — dihapus, mengikuti keputusan
   sticky note catatan ([catatan-kanvas.md](catatan-kanvas.md) §Tampilan: "Tanpa ikon dan tanpa
   judul terpisah"); `aria-label` kartu tetap memakai baris pertama untuk aksesibilitas.
