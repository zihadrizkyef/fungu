# Fokus Project dan Sesi

> Fitur Fungu. Spec untuk basis ZCode v4.0.0.

## Tujuan

User bisa menandai project mana yang boleh muncul di sidebar, dan sesi chat mana yang boleh muncul. Dengan **Mode fokus** menyala, sidebar hanya menampilkan yang ditandai, sehingga daftar panjang project dan sesi tidak mengganggu. Data project dan sesi tidak diubah; ini murni tampilan.

## Perilaku produk

### Menandai

- **Project:** menu "lainnya" dan klik kanan pada baris project berisi **Fokuskan project** / **Lepas fokus project**.
- **Sesi:** klik kanan pada baris sesi (tampilan Per project, Terbaru, Belum dibaca) berisi **Fokuskan sesi** / **Lepas fokus sesi**.
- Menandai dan melepas bisa dilakukan kapan saja, baik mode fokus menyala atau mati.

### Mode fokus

- Sakelar **Mode fokus** ada di menu filter sidebar (ikon filter di samping pencarian), di bawah pilihan tampilan.
- Mati (default): semua tampil seperti biasa.
- Menyala:
  1. **Project:** bila ada minimal satu project bertanda (yang masih ada di daftar), hanya project bertanda yang tampil. Sesi di luar project bertanda (termasuk sesi tanpa project dan sesi tersemat dari project lain) ikut disembunyikan. Bila belum ada project bertanda, semua project tampil.
  2. **Sesi:** di dalam project yang tampil, bila project itu punya minimal satu sesi bertanda, hanya sesi bertanda yang tampil. Bila tidak ada, semua sesinya tampil.
  3. Sesi yang sedang dibuka tetap tampil walau tidak bertanda, supaya chat baru tidak langsung hilang dari sidebar.
  4. Aturan berlaku sama untuk semua tampilan (Per project, Per grup, Terbaru, Belum dibaca) dan untuk bagian Tersemat.
- Judul daftar sidebar menampilkan label **Fokus** saat mode menyala, supaya user tahu ada yang disembunyikan.

### Yang tidak terpengaruh

- Pemilih project di composer, pencarian (Command Center), navigasi dari notifikasi/App Control, dan pengaturan project tetap melihat semua project dan sesi.
- Badge belum dibaca dihitung seperti biasa (tidak difilter).

## Pemilik state dan penyimpanan

- Pemilik tunggal: `useProjectSidebarPreferences` (preferensi sidebar milik renderer), objek yang sama dengan urutan, tampilan, dan status buka/tutup project, disimpan di `localStorage` key `zcode-project-sidebar-preferences`.
- Field baru: `focusMode: boolean`, `focusedProjects: string[]` (kunci `projectKey` = `[hostId, projectId]`), `focusedTasks: string[]` (kunci `[hostId, workspaceKey, taskId]`).
- Sinkron antarjendela lewat event `storage` seperti field lain; penerima tidak menulis balik.
- Tanda yang menunjuk project/sesi yang sudah tidak ada dibiarkan (tidak dibersihkan otomatis) dan tidak dihitung saat menentukan "ada yang bertanda".
- Tidak ada perubahan protokol, Host, CLI, atau skema DB. Preferensi per perangkat (tidak ikut ke laptop lain atau ke HP).

```text
klik menu (Fokuskan) ─▶ preferences.toggleFocus* ─▶ localStorage + state
                                                     │
Host readTree ─▶ ProjectDirectory tree ─▶ applyProjectFocus(tree, focus, sesi aktif) ─▶ render sidebar
                                       └─▶ navigasi / composer / pencarian (tanpa filter)
```

Filter adalah fungsi murni `applyProjectFocus` di `project-sidebar/focus.ts`; tree asli tetap dipakai untuk navigasi dan status belum dibaca.

## Penerimaan

1. Mode fokus mati: sidebar sama persis dengan sebelum fitur ada.
2. Tandai project A, nyalakan mode fokus: hanya A yang tampil di Per project; sesi project lain hilang dari Terbaru dan Tersemat.
3. Tandai satu sesi di A: hanya sesi itu yang tampil di bawah A; lepas tandanya: semua sesi A tampil lagi.
4. Buat chat baru di A saat mode fokus: sesi baru tetap tampil selama sedang dibuka.
5. Matikan mode fokus: semua tampil lagi, tanda tetap tersimpan setelah reload.
