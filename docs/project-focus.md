# Fokus: sidebar hanya berisi yang kamu kerjakan

> **2026-12-31:** dialog Fokus menjadi **History** dan "Lepas fokus" menjadi "Hide from canvas". Tampilan dan interaksinya ada di [fungu/history.md](fungu/history.md); dokumen ini tetap berlaku untuk penyimpanan dan aturan masuk/keluar daftar.

> Fitur Fungu, selalu aktif (bukan mode, tidak ada sakelar). Spec untuk basis ZCode v4.0.0.

## Tujuan

Fungu dibuat supaya user bisa fokus: tidak ada sisa pekerjaan lama yang memperkeruh pikiran. Sidebar hanya menampilkan project dan chat yang ada di **daftar fokus**. Yang masuk dan keluar daftar fokus hanya ditentukan oleh tindakan user, bukan deteksi otomatis (status agen, waktu idle, dan sebagainya tidak dipakai). Data project dan chat tidak pernah diubah atau dihapus; ini murni tampilan.

## Aturan

### Yang tampil di sidebar

1. Chat tampil bila ada di daftar fokus. Chat juga tampil selama **sedang dibuka** (misalnya dibuka dari pencarian), supaya user tahu sedang di mana; setelah pindah chat, ia hilang lagi bila tidak difokuskan.
2. Project tampil bila ada di daftar fokus, atau bila memiliki chat yang tampil karena sedang dibuka (chat sedang dibuka di project yang tidak difokuskan tetap tampil di bawah nama project-nya). Chat fokus di project yang tidak difokuskan **tidak** menarik project-nya: centangnya hanya disimpan (lihat aturan project–chat).
3. Di bawah project hanya chat yang tampil menurut aturan 1. Project fokus tanpa chat fokus tetap tampil dengan daftar kosong, sampai user melepas fokusnya.
4. Chat tanpa project dan chat tersemat mengikuti aturan 1.
5. Aturan berlaku sama untuk semua tampilan (Per project, Per grup, Terbaru, Belum dibaca).
6. Bila tidak ada yang tampil, sidebar menampilkan keadaan kosong dengan ajakan membuka **Fokus**.

Pengecualian "sedang dibuka" di atas hanya milik sidebar. **Kanvas lebih ketat**: project yang tidak difokuskan tidak digambar sama sekali, termasuk chat yang sedang dibuka di dalamnya (lihat [kanvas.md](fungu/kanvas.md) §Isi).

### Masuk fokus otomatis (karena user sendiri yang membuatnya)

- Project yang user buat atau tambahkan lewat Fungu (dialog Buat project / tambah project remote / dari composer).
- Chat baru yang user mulai: chat yang muncul di daftar setelah aplikasi dibuka dan menjadi chat yang sedang dibuka.
- Chat ber-worktree yang user buat (centang "baru worktree" di composer atau **Fork ke worktree**): begitu muncul di daftar, langsung masuk fokus walau tidak menjadi chat yang sedang dibuka. Worktree dibuat di Host secara asinkron; bila user sudah membuka composer lain ketika worktree selesai, sesi itu memang tidak dibuka (agar composer baru tidak disela), jadi syarat "menjadi chat yang sedang dibuka" tidak akan pernah terpenuhi. Chat worktree hanya dibuat oleh tindakan user, jadi otomatis masuk fokus aman. Penandanya `worktreeRoot` pada baris task, bukan status aktif.

- Chat yang dibuat agent atas permintaan user (tool `CreateSession`, mis. "buat sesi baru, kerjakan task A"): begitu muncul di daftar, langsung masuk fokus **beserta project-nya**, tanpa dibuka (panel chat tidak berpindah). Di kanvas ia mengikuti aturan cabang chat baru, tetapi tidak memakai permintaan "Chat baru di sini" yang sedang menunggu. Penandanya `createdByAgent` pada task, diturunkan Host dari resi `session_creation_commands` ber-`command_id` `app-control-*` (pemanggil jenis klien tidak dihitung; tanpa migrasi). Hanya berlaku untuk chat yang dibuat setelah jendela ini dibuka.

Yang **tidak** otomatis masuk: project dan chat yang sudah ada sebelum fitur ini, dan chat yang dibuat otomatis tanpa dibuka user (automation, bot). Pertama kali fitur ini aktif pada instalasi yang sudah dipakai (sudah punya preferensi sidebar), sidebar kosong. Pada instalasi baru (belum ada preferensi sidebar sama sekali), project yang ada saat pemuatan pertama (misalnya project bawaan) ikut difokuskan supaya sidebar tidak kosong di hari pertama.

### Masuk fokus secara manual

- Tombol **Fokus** (ikon target) di header daftar sidebar membuka dialog **Fokus** dua kolom (2026-12-30, menggantikan accordion; acuan tampilan dan interaksi: opsi A di [design/focus-dialog-cari-task.html](../design/focus-dialog-cari-task.html)). Centang/uncentang langsung berlaku; tidak ada tombol simpan. Kotak centang selalu di kiri, menempel dengan nama.
- **Kolom kiri: project**, urut pemakaian. Skor = jumlah `0,5^(umur/7 hari)` dari chat tidak diarsip yang `updatedAt`-nya dalam 30 hari terakhir; seri diurutkan jumlah chat lalu `position`. Bagian: **Sering dipakai** (skor > 0), **Lama tidak dipakai** (punya chat, skor 0), **Belum ada chat**, lalu **Lainnya** ("Tanpa project", tanpa kotak centang, hanya bila ada chat-nya). Urutan project dan chat dikunci saat dialog dibuka supaya baris tidak melompat; item baru masuk di akhir bagiannya. Klik nama memilih project, kotak centang memfokuskan. Saat dibuka, project teratas terpilih.
- **Kolom kanan: chat** project terpilih, dikelompokkan **Hari ini** (hari kalender), **7 hari terakhir**, **Lebih lama**, dengan umur ringkas di kanan. Judul panjang membungkus, tidak dipotong.
- **Pencarian** mencakup semua project. Semua kata harus ada di judul chat + nama project, urutan bebas, tanpa membedakan huruf besar. Kolom kanan menampilkan chat yang cocok dari semua project dengan nama project dan sorotan kata; kolom kiri menampilkan **Semua project** dan project yang cocok dengan jumlah hasil, klik untuk mempersempit. Fokus tetap di kolom cari: panah atas/bawah memindah sorotan, Enter mencentang. Esc menghapus pencarian dulu, Esc berikutnya menutup dialog.
- **Aturan project–chat**: kotak chat menunjukkan keadaan efektif (chat difokuskan **dan** project-nya difokuskan). Tidak ada kotak yang dikunci. Mencentang chat di project yang tidak difokuskan ikut memfokuskan project-nya, dan centang lama chat lain di project itu dibersihkan supaya tidak muncul tanpa diminta. Melepas project tidak mengubah centang chat; mencentang project lagi mengembalikannya.
- **Aksi massal** ada di menu ⋯: centang/lepas semua chat di daftar yang sedang tampil di kolom kanan, dan centang/lepas semua project. Semua menulis preferensi per item.
- Header menampilkan jumlah project dan chat yang sedang difokuskan, tombol tambah project (menutup dialog ini dulu), menu ⋯, dan tutup.
- Baris chat yang tampil karena sedang dibuka punya tombol **Fokuskan**.
- Menu klik kanan project: **Fokuskan project**.

### Keluar fokus (hanya oleh user)

- Chat: tombol hover **Selesai** (ikon centang lingkaran, `task-done-<taskId>`) atau klik kanan → **Selesai**, di semua tampilan termasuk Per grup (di Per grup tombolnya berada sebelum Pindah ke atas/Tutup, dan item menunya paling atas). Chat hilang dari sidebar, termasuk bila sedang dibuka (pengecualian "sedang dibuka" tidak berlaku untuk chat yang baru saja diselesaikan sampai user membukanya lagi).
- Project: klik kanan / menu lainnya → **Lepas fokus project**.
- Dialog Fokus: hapus centang.
- Arsipkan chat (menu klik kanan, tombol arsip, atau dari kanvas): chat otomatis keluar fokus. Chat arsip tidak bisa diuncentang di dialog, jadi tidak boleh menahan project-nya di sidebar. Pemeriksaan ini juga membersihkan entri fokus lama untuk chat yang sudah diarsip.

Membuka lagi: lewat dialog Fokus (centang lagi) atau pencarian Ctrl+K lalu **Fokuskan** di baris chat.

### Yang tidak terpengaruh

- Pemilih project di composer, pencarian (Command Center), navigasi dari notifikasi/App Control, pengaturan project, dan halaman Arsip tetap melihat semua project dan chat.
- Badge belum dibaca di dock/sistem dihitung seperti biasa.

## Pemilik state dan penyimpanan

- Pemilik tunggal: `useProjectSidebarPreferences` (preferensi sidebar milik renderer), objek yang sama dengan urutan dan status buka/tutup project, `localStorage` key `zcode-project-sidebar-preferences`.
- Field: `focusedProjects: string[]` (kunci `projectKey` = `[hostId, projectId]`), `focusedTasks: string[]` (kunci `taskFocusKey` = `[hostId, workspaceKey, taskId]`). Field lama `doneTasks`/`showHidden`/`focusMode` diabaikan.
- Sinkron antarjendela lewat event `storage`; penerima tidak menulis balik.
- Per perangkat: tidak ikut ke laptop lain atau ke HP. Tidak ada perubahan protokol, Host, CLI, atau skema DB.

```text
tindakan user (Fokus dialog / Selesai / Fokuskan / menu project) ─┐
project dibuat lewat Fungu (onSaved) ─────────────────────────────┤─▶ preferences.setTaskFocused / setProjectFocused
chat baru muncul di tree lalu dibuka (useAutoFocusNewTasks) ──────┘        │
                                                                           ▼
Host readTree ─▶ ProjectDirectory tree ─▶ applyProjectFocus(tree, focus, chat aktif) ─▶ render sidebar
                                       │                              └─▶ applyCanvasProjectFocus ─▶ kanvas
                                       └─▶ dialog Fokus / navigasi / composer / pencarian (tree lengkap)
```

`applyProjectFocus` adalah fungsi murni di `packages/ui/src/project-sidebar/focus.ts`. Status fokus sampai ke baris lewat `ProjectTaskListContext` supaya pembaruan aktivitas tidak me-render ulang semua baris. `applyCanvasProjectFocus` (fungsi murni yang sama-sama ada di `focus.ts`) membuang project yang tidak difokuskan beserta chat-nya sebelum tree diberikan ke kanvas, sehingga kanvas tidak mewarisi pengecualian "chat sedang dibuka" milik sidebar.

Deteksi chat baru (`useTaskFocus`): kunci chat di tree pertama yang selesai dimuat dicatat sebagai "lama". Chat yang muncul sesudahnya dicatat "baru"; chat baru yang menjadi chat aktif, memiliki `worktreeRoot`, **atau** `createdByAgent` (dibuat sesudah jendela dibuka) dimasukkan ke fokus satu kali. Chat lama yang dibuka tidak dimasukkan.

## UI

- Tombol Fokus: `Button variant="ghost" size="icon-sm"` dengan ikon `Target`, di samping tombol cari, tooltip "Fokus" (`sidebar-focus-open`).
- Dialog Fokus memakai `Dialog` bersama (tanpa animasi tambahan), lebar 860px, tinggi `min(600px, 85vh)`; input cari mendapat fokus saat dibuka. Di bawah 720px kedua kolom ditumpuk (project 38% tinggi). Testid: `focus-dialog`, `focus-dialog-search`, `focus-dialog-menu` dan itemnya (`focus-dialog-check-chats`, `focus-dialog-uncheck-chats`, `focus-dialog-check-projects`, `focus-dialog-uncheck-projects`), `focus-group-<projectKey>` (pemilih project), `focus-project-<projectId>` dan `focus-task-<taskId>` (label kotak centang dengan `data-state`; baris chat juga membawa `data-owner-key`/`data-owner-project-id`). Pilihan project, pencarian, dan sorotan hanya state tampilan dialog.
- Aksen dialog (project terpilih, kotak centang tercentang, sorotan pencarian) memakai brand Fungu lewat satu blok CSS `.fungu-focus-dialog` di `styles.css`, supaya varian warna lain nanti cukup mengganti variabel lokal di blok itu tanpa mengubah struktur komponen.
- Baris chat yang difokuskan tidak diberi penanda (semua yang tampil memang fokus). Baris yang hanya tampil karena sedang dibuka diredupkan (`opacity-60`) dan tombol hovernya **Fokuskan** (ikon `Target`).
- Baris chat tidak menampilkan tombol hover **Arsipkan**; Fungu memakai **Selesai** sebagai cara utama mengeluarkan chat dari sidebar. Di Per project tombol hover yang tersisa adalah **Selesai** dan, untuk chat tersemat, **Lihat file**. Menu klik kanan tetap menyediakan **Arsipkan**, dan tampilan Per grup tetap punya **Tutup**; halaman Arsip tidak berubah.

## Penerimaan (E2E `packages/desktop/test/e2e/conversation-session/task-management/fungu-project-focus.test.ts`)

1. Chat baru yang dibuat user langsung tampil di sidebar (masuk fokus).
2. Klik **Selesai**: chat hilang dari sidebar.
3. Dialog Fokus: chat tercantum tidak tercentang; centang → chat tampil lagi; tanda bertahan setelah reload.
4. Tampilan Per grup: tombol **Selesai** dan klik kanan → **Selesai** sama-sama menghilangkan chat; dialog Fokus memasukkannya kembali. Kembali ke Per project, klik kanan → **Selesai**: chat hilang lagi.
5. Project yang dibuat lewat Fungu tampil; project yang ada di Host tapi belum difokuskan tidak tampil; centang di dialog → tampil; **Lepas fokus project** → hilang.
6. Dialog Fokus: melepas project membuat kotak chat-nya tampil tidak tercentang; mencentang project lagi mengembalikan centangnya. Mencentang chat di project yang tidak difokuskan ikut mencentang project-nya, tanpa memunculkan chat lain di project itu.
7. Menu ⋯ mencentang/melepas semua chat di daftar yang tampil dan semua project. Klik nama project mengganti kolom kanan tanpa mengubah centang. Pencarian menampilkan chat dari semua project; Enter mencentang baris yang disorot; Esc menghapus pencarian lalu menutup.
8. Minta agent "buat sesi baru, kerjakan task A": sesi baru tampil di sidebar dan kanvas tanpa dibuka, chat yang sedang dibuka tidak berpindah; setelah **Selesai** ia tidak muncul lagi (juga sesudah reload).
