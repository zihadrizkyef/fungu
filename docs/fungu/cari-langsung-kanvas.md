# Cari langsung dari kanvas (palet Ctrl+K)

Status: 2026-12-15, **spec disetujui user** (keputusan di bawah sudah dikunci). Belum ada kode.
Papan kerja: [cari-langsung-kanvas-tasks.md](cari-langsung-kanvas-tasks.md).

## Masalah

User lelah dengan dialog **Fokus**. Untuk mengerjakan project lain (misalnya Zenwel) di kanvas,
langkahnya sekarang: buka dialog Fokus → cari project → centang → tutup → klik **+** di node project.
Untuk membuka chat lama: buka Fokus → cari project → centang → cari chat → centang.

Terlalu banyak langkah untuk hal yang sebenarnya cuma "pergi ke project X" atau "buka chat Y".

## Tujuan

- Palet **Ctrl+K** yang sudah ada menjadi pintu utama untuk memfokuskan project, membuat chat baru
  di project, dan memilih chat lama.
- Target alur:
  - **Kerjakan Zenwel**: Ctrl+K → ketik `zen` → Enter di **Chat baru di Zenwel** (3 langkah).
  - **Recall chat lama**: Ctrl+K → ketik judul → Enter (1 langkah setelah palet terbuka).

## Keputusan (disetujui user 2026-12-15)

1. **Palet Ctrl+K jadi pintu utama.** Komponen yang dipakai tetap
   `packages/ui/src/command-center/CommandCenterDialog.tsx`; tidak ada palet kedua.
2. **Bagian baru Project** di palet (hanya scope **Semua**): mencari semua project Host berdasarkan
   nama.
   - **Enter** pada project = project difokuskan dan muncul di kanvas.
   - Tiap project punya baris kedua **Chat baru di {nama}** = fokuskan project + buat chat baru
     di project itu. Jalurnya sama dengan tombol **+** di node project (`onCreateTask`).
3. **Memilih chat dari palet** (hasil bagian Percakapan) = chat dibuka seperti sekarang, **dan chat
   difokuskan** sehingga **menetap** di kanvas sampai user klik **Selesai** di node.
4. **Mengetik huruf saat kanvas aktif** (fokus tidak sedang di input, composer, atau area teks; tanpa
   Ctrl/Alt/Meta) membuka palet dengan huruf itu sebagai awal query.
5. **Dialog Fokus tetap ada** untuk beres-beres massal. Tidak dihapus dan tidak diubah perilakunya.
6. **Tidak ada data, DB, atau protokol baru.** Fokus memakai `preferences.setProjectFocused` dan
   `setTaskFocusedByUser` yang sudah ada (`packages/ui/src/project-sidebar/index.tsx`).
7. **Pemilik tunggal preferensi fokus tetap ProjectSidebar.** Palet hanya mengirim **permintaan**
   lewat store kecil di folder `project-sidebar/canvas/` (pola sama dengan `requestCanvasNoteFocus`
   di `canvas-note-search.ts`). ProjectSidebar yang membaca permintaan dan menerapkannya.

## Definisi

- **Permintaan fokus**: pesan satu kali dari palet ke ProjectSidebar, berisi salah satu dari
  `focusProject(projectKey)`, `newChatInProject(projectKey)`, atau `focusTask(taskKey)`. Setelah
  diterapkan, permintaan dihapus (tidak dipersist).
- **Menetap**: chat yang difokuskan lewat palet tetap ada di daftar fokus walau sudah tidak dibuka.
  Hanya **Selesai** yang mengeluarkannya.

## Sumber data

| Data | Sumber | Catatan |
| --- | --- | --- |
| Daftar project Host | `fullTree.projects` (sama dengan `knownProjectIds` catatan kanvas) | Semua project, bukan hanya yang difokuskan. |
| Daftar chat | Pencarian chat yang sudah ada di palet | Tidak ada query baru; hanya ditampilkan di bagian Percakapan. |
| Status fokus | `preferences.focusedProjects` / `focusedTasks` | Dibaca dan ditulis ProjectSidebar saja. |
| Kunci | `projectKey` = `[hostId, projectId]`; `taskFocusKey` = `[hostId, workspaceKey, taskId]` | Sama dengan kanvas. Aman untuk remote. |

## Interaksi

| Aksi | Perilaku |
| --- | --- |
| Ctrl+K | Palet terbuka, seperti sekarang. Scope default tetap. |
| Ctrl+K → ketik nama project | Bagian **Project** muncul (scope **Semua**) berisi project yang cocok. |
| Enter / klik pada baris **Project** | Project difokuskan (`setProjectFocused(project, true)`). Node muncul di kanvas. Palet tutup. |
| Enter / klik pada baris **Chat baru di {nama}** | Project difokuskan lalu chat baru dibuat di project itu, memakai jalur **+** (`onCreateTask`). Draf terbuka di area kanan dengan chip project terisi. Palet tutup. |
| Enter / klik pada hasil **Percakapan** | Chat dibuka (jalur navigasi yang ada) **dan** difokuskan (`setTaskFocusedByUser(task, true)`) sehingga menetap. Palet tutup. |
| Mengetik huruf di kanvas aktif | Palet terbuka dengan huruf itu sebagai query. Tidak berlaku saat fokus di input, composer, atau area teks, dan tidak bila ada Ctrl/Alt/Meta. |
| Dialog Fokus (HUD, klik kanan latar) | Tetap seperti sekarang. |
| **Selesai** di node chat | Tetap seperti sekarang (`setTaskFocused(false)` + Urungkan). |

Tombol yang **dikecualikan** dari pembukaan palet (T5, 2026-12-15): Spasi; tombol bukan karakter cetak
tunggal (Enter, Esc, Tab, F2, panah, dan sejenisnya); kombinasi dengan Ctrl/Alt/Meta (termasuk AltGr di
Windows, yang memakai Ctrl+Alt); auto-repeat; IME composing; event yang sudah `defaultPrevented`;
fokus di input, textarea, select, atau contenteditable; dan saat ada dialog modal terbuka (termasuk
palet itu sendiri). Di kode kanvas saat ini belum ada pintasan huruf tunggal. Tombol muat semua di
toolbar tidak memakai tombol `F`, walau tertulis di [kanvas.md](kanvas.md). Pintasan window
(`useAppKeyboard`) memanggil `preventDefault` lebih dulu, jadi pintasan itu tetap menang.

Catatan: membuka chat dari palet ikut **memfokuskan project induknya** (disengaja). Chat fokus tidak
menarik project-nya (docs/project-focus.md, aturan 2), sehingga pembukaan dari palet memastikan project
tampil lebih dulu (`setProjectFocused(project, true)` di `canvas-search-intent.ts`) sebelum chat difokuskan.

Catatan: label **Fokus** di baris project palet tidak dibuat (UI minimalis, 2026-12-15). Enter pada
project yang sudah difokuskan tetap tidak mengubah apa-apa (idempoten).

## Diagram urutan

Pemilik: **Palet** hanya membaca dan mengirim permintaan. **ProjectSidebar** memiliki preferensi fokus
dan navigasi chat. Store permintaan hanya perantara.

```mermaid
sequenceDiagram
  participant U as User
  participant P as Palet (CommandCenterDialog)
  participant Q as Store permintaan (canvas/)
  participant S as ProjectSidebar (pemilik fokus)
  participant F as preferences (fokus)
  participant N as Navigasi chat (yang ada)

  U->>P: Ctrl+K, atau ketik huruf di kanvas
  U->>P: Enter pada "Project X"
  P->>Q: focusProject(projectKey)
  Q-->>S: permintaan terbaca, lalu dihapus
  S->>F: setProjectFocused(project, true)
  F-->>S: tree fokus berubah
  Note over S: node project muncul di kanvas

  U->>P: Enter pada "Chat baru di X"
  P->>Q: newChatInProject(projectKey)
  Q-->>S: permintaan terbaca
  S->>F: setProjectFocused(project, true)
  S->>N: onCreateTask (jalur +)
  Note over S: draf terbuka dengan chip project

  U->>P: Enter pada hasil Percakapan
  P->>Q: focusTask(taskKey)
  Q-->>S: permintaan terbaca
  S->>F: setTaskFocusedByUser(task, true)
  S->>N: buka chat
  Note over S: chat menetap sampai Selesai
```

Urutan dan batas:

- Palet tidak memanggil `preferences` atau navigasi langsung. Satu jalur tulis per aksi.
- Permintaan diterapkan sekali. Bila ProjectSidebar belum ter-mount, permintaan menunggu (state
  tidak dipersist, sama seperti `focusRequest` catatan). ProjectSidebar selalu ter-mount di layar
  utama, jadi biasanya tidak menunggu.
- Duplikat: menekan Enter dua kali pada aksi yang sama harus idempoten untuk fokus (sudah fokus =
  tidak berubah). Untuk **Chat baru**, tiap Enter membuat satu draf (aksi sekali jalan dari user).

## Tampilan

- Bagian **Project** dan baris **Chat baru di {nama}** memakai komponen palet yang sudah ada.
  Tidak ada gaya baru di luar token yang ada.
- Ikon kecil per baris sesuai jenis (project, chat baru, chat). Semua ikon `size-3.5`, sesuai aturan
  menu kanvas.
- Tema terang dan gelap memakai token yang sama dengan palet dan kanvas
  ([tema-warna.md](tema-warna.md)).

## Penyimpanan

- Tidak ada. Permintaan hanya di memori dan dihapus setelah dibaca.
- Fokus hasil palet ditulis lewat preferensi yang sudah ada, sehingga ikut sinkron seperti biasa.

## Bukan tujuan

- Mengganti dialog Fokus atau menghapusnya.
- Menambah palet kedua atau mengubah cara pencarian chat.
- Mencari project di scope selain **Semua**.
- Memindahkan kamera otomatis saat project difokuskan (lihat keputusan terbuka 1).
- Mengubah protokol, Host, CLI, atau DB.

## Rencana

1. **T1** spec (dokumen ini). Selesai 2026-12-15.
2. **T2** jembatan permintaan palet → ProjectSidebar.
3. **T3** bagian **Project** di palet + baris **Chat baru di {nama}**.
4. **T4** pilih chat dari palet → fokus menetap.
5. **T5** mengetik huruf di kanvas membuka palet dengan query awal.
6. **T6** uji jendela nyata, tema terang dan gelap.

Rincian per task: [cari-langsung-kanvas-tasks.md](cari-langsung-kanvas-tasks.md).

## Penerimaan

1. Ctrl+K menampilkan bagian **Project** di scope **Semua**; mengetik `zen` menampilkan Zenwel.
2. Enter pada **Zenwel** memfokuskan project; node Zenwel muncul di kanvas tanpa membuka dialog Fokus.
3. Enter pada **Chat baru di Zenwel** memfokuskan Zenwel dan membuka draf baru dengan chip Zenwel
   terisi. Alur kerjakan Zenwel selesai dalam 3 langkah.
4. Enter pada hasil **Percakapan** membuka chat dan chat itu tetap ada di kanvas setelah berpindah
   chat, sampai **Selesai** diklik.
5. Mengetik huruf saat kanvas aktif membuka palet dengan huruf itu di kotak pencarian. Mengetik di
   composer atau input tidak membuka palet. Ctrl+huruf tidak membuka palet dari kanvas.
6. Dialog Fokus tetap bisa dibuka dari HUD dan klik kanan latar; centang dan tutup berfungsi seperti
   sebelumnya.
7. Project yang sudah difokuskan tidak diberi label (tidak dibuat, UI minimalis); Enter pada project
   itu tidak mengubah fokus.
8. Tema terang dan gelap sama-sama benar untuk bagian Project, baris **Chat baru**, dan ikon.
9. Pencarian chat yang sudah ada (bagian Percakapan dan Catatan) tetap bekerja.
10. Idempoten: Enter ganda pada **Project X** tidak menggandakan fokus atau node.
11. Tidak ada perubahan DB, protokol, Host, atau CLI. `pnpm typecheck`, `pnpm lint`, dan
    `pnpm architecture:check --changed` lulus.

## Keputusan terbuka (usulan, belum dibantah)

1. **Kamera saat project difokuskan dari palet:** usulan tidak memindahkan kamera. Node muncul di
   posisi tata letak biasa. Bila terasa jauh dari pandangan, kamera bisa di-fit ke node baru di T3.
2. **Label Fokus di bagian Project:** tidak dibuat, UI minimalis (2026-12-15). Keputusan ini
   menggantikan usulan label kecil.
3. **Mengetik huruf di kanvas saat palet sudah tertutup:** usulan hanya dari kanvas aktif
   (`workspaceMainView === "chat"`, bukan mobile remote), sama dengan kondisi kanvas tampil.
