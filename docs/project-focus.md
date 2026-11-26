# Fokus: project pilihan dan chat yang masih berjalan

> Fitur Fungu. Spec untuk basis ZCode v4.0.0.

## Tujuan

Sidebar hanya menampilkan pekerjaan yang sedang berjalan. User sendiri yang memutuskan kapan sebuah chat selesai dengan menekan **Selesai**; chat itu lalu hilang dari sidebar. Fungu tidak mendeteksi selesai secara otomatis (status agen, waktu idle, dan sebagainya tidak dipakai). User juga bisa menandai project mana yang boleh tampil. Data project dan sesi tidak diubah; ini murni tampilan.

Beda dengan Arsip: Arsip adalah status sesi di Host (ikut ke HP/remote, dipakai halaman Arsip). Selesai hanya preferensi tampilan sidebar di perangkat ini dan bisa dibatalkan kapan saja tanpa menyentuh sesi.

## Perilaku produk

### Menandai chat selesai

- Baris chat di sidebar (tampilan Per project, Tersemat, Terbaru, Belum dibaca) punya tombol hover **Selesai** (ikon centang lingkaran, `task-done-<taskId>`), di samping tombol Arsip.
- Menu klik kanan baris chat berisi **Tandai selesai** / **Tandai belum selesai** (`task-done-menu`).
- Setelah ditandai, chat langsung hilang dari sidebar, termasuk bila sedang dibuka. Isi chat yang terbuka di area utama tidak ditutup.
- Chat selesai tetap bisa dibuka lewat pencarian (Command Center), notifikasi, dan navigasi lain.

### Menandai project fokus

- Menu "lainnya" dan klik kanan pada baris project berisi **Fokuskan project** / **Lepas fokus project**.
- Bila ada minimal satu project bertanda (yang masih ada di daftar), hanya project bertanda yang tampil. Chat di luar project bertanda (termasuk chat tanpa project dan chat tersemat dari project lain) ikut disembunyikan. Bila belum ada project bertanda, semua project tampil.
- Pengecualian: chat yang sedang dibuka tetap tampil walau di luar project bertanda, supaya chat baru tidak langsung hilang. Pengecualian ini tidak berlaku untuk chat bertanda selesai.

### Melihat dan membatalkan

- Menu filter sidebar (ikon filter di samping pencarian) punya kotak centang **Tampilkan yang disembunyikan** (`sidebar-show-hidden`). Dicentang: semua project dan chat tampil; chat selesai diredupkan dan tombol hovernya berubah menjadi **Tandai belum selesai** (ikon putar balik).
- Selama ada yang disembunyikan, judul daftar sidebar menampilkan label **Fokus** (`sidebar-focus-badge`).
- Aturan berlaku sama untuk semua tampilan (Per project, Per grup, Terbaru, Belum dibaca) dan bagian Tersemat. Di tampilan Per grup baris chat belum punya tombol Selesai (komponen barisnya terpisah); penyaringan tetap berlaku.

### Yang tidak terpengaruh

- Pemilih project di composer, pencarian, navigasi dari notifikasi/App Control, pengaturan project, dan halaman Arsip tetap melihat semua project dan chat.
- Badge belum dibaca di dock/sistem dihitung seperti biasa.

## Pemilik state dan penyimpanan

- Pemilik tunggal: `useProjectSidebarPreferences` (preferensi sidebar milik renderer), objek yang sama dengan urutan, tampilan, dan status buka/tutup project, disimpan di `localStorage` key `zcode-project-sidebar-preferences`.
- Field: `showHidden: boolean`, `focusedProjects: string[]` (kunci `projectKey` = `[hostId, projectId]`), `doneTasks: string[]` (kunci `taskFocusKey` = `[hostId, workspaceKey, taskId]`).
- Sinkron antarjendela lewat event `storage` seperti field lain; penerima tidak menulis balik.
- Tanda yang menunjuk project/chat yang sudah tidak ada dibiarkan dan tidak dihitung.
- Tidak ada perubahan protokol, Host, CLI, atau skema DB. Preferensi per perangkat (tidak ikut ke laptop lain atau ke HP).

```text
tombol Selesai / menu ─▶ preferences.setTaskDone / setProjectFocused ─▶ localStorage + state
                                                                          │
Host readTree ─▶ ProjectDirectory tree ─▶ applyProjectFocus(tree, focus, chat aktif) ─▶ render sidebar
                                       └─▶ navigasi / composer / pencarian (tanpa filter)
```

Filter adalah fungsi murni `applyProjectFocus` di `packages/ui/src/project-sidebar/focus.ts`. Status selesai sampai ke baris lewat `ProjectTaskListContext` (bukan langganan directory per baris) supaya pembaruan aktivitas tidak me-render ulang semua baris.

## Penerimaan (E2E `packages/desktop/test/e2e/conversation-session/task-management/fungu-project-focus.test.ts`)

1. Belum ada tanda: sidebar sama seperti sebelum fitur ada, tanpa label Fokus.
2. Klik **Selesai** pada chat: baris hilang dari sidebar, label Fokus muncul.
3. Centang **Tampilkan yang disembunyikan**: chat muncul lagi dalam keadaan redup; klik **Tandai belum selesai** lalu matikan centang: chat tetap tampil, label Fokus hilang.
4. Klik kanan → **Tandai selesai**: chat hilang lagi; tanda bertahan setelah reload.
5. **Fokuskan project** pada project lain: project chat itu tidak tampil lagi; **Lepas fokus project** mengembalikannya.
