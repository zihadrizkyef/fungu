# History: pengganti dialog Fokus

> Disetujui user 2026-12-31. Bila dokumen ini berbeda dengan [project-focus.md](../project-focus.md)
> atau [kanvas.md](kanvas.md), dokumen ini yang berlaku.

## Alasan

**Enter branch** dan **Show only these** sudah menyempitkan tampilan kanvas. Dialog Fokus praktis hanya
dipakai untuk mencari dan membuka chat lama, jadi ia menjadi **History**, dan kata "focus" hilang dari UI.

Aturan untuk user: *project ada di kanvas sampai disembunyikan, chat ada sampai Selesai, sisanya di History.*

## Aturan

1. **History** (dulu Fokus) memakai dialog dua kolom yang sama: project di kiri, chat per waktu di kanan,
   pencarian semua project. Kotak centang dan aksi massal (menu ⋯) dihapus.
2. **Klik chat** (atau Enter pada baris tersorot): dialog tutup, chat dibuka, chat masuk kanvas lagi, dan
   kanvas berpindah ke node-nya. Bila project-nya tersembunyi, project ikut ditampilkan, dan chat lain di
   project itu yang masih tercatat tampil dibersihkan supaya tidak ikut muncul tanpa diminta.
3. Chat yang sedang ada di kanvas diberi teks kecil **On canvas**.
4. **Hide from canvas** di menu project (kanvas dan sidebar) menyembunyikan project beserta chat-nya; ada
   Urungkan di kanvas. Tidak ada data yang dihapus.
5. Project tersembunyi tetap ada di History, redup dengan ikon mata dicoret. Judul kolom kanan punya tombol
   **Show on canvas** / **Hide from canvas** untuk project terpilih. Show on canvas mengembalikan chat yang
   tampil sebelum disembunyikan.
6. Menu klik kanan node project di kanvas punya **History**: dialog terbuka dengan project itu terpilih.
   Menu latar kanvas dan tombol header sidebar membuka History tanpa pilihan khusus.
7. **Selesai** tidak berubah: chat keluar dari kanvas dan bisa dibuka lagi dari History.
8. "Focus again" (chat/project yang ditandai nanti) menjadi **Resume**.

## State

Tidak ada penyimpanan atau migrasi baru. `focusedProjects` = project yang tampil, `focusedTasks` = chat
yang tampil; pemiliknya tetap `useProjectSidebarPreferences`. Project yang sebelum pembaruan tidak
difokuskan otomatis berstatus tersembunyi, jadi kanvas tidak berubah mendadak. Aturan masuk otomatis
(project/chat yang dibuat user) tetap. Nama internal di kode (`focus*`, testid lama) sengaja dipertahankan.

```text
History: klik chat ──▶ ProjectSidebar ─┬─▶ preferences (project + chat tampil) ─▶ kanvas
                                       ├─▶ requestReveal(node chat)
                                       └─▶ onSelectTask (buka chat)
```

## Penerimaan

1. Selesaikan chat, buka History, klik chat itu: dialog tutup, chat terbuka, node kembali di kanvas.
2. Hide from canvas: node project dan chat hilang; Urungkan mengembalikannya.
3. Klik chat di project tersembunyi: project muncul hanya dengan chat itu.
4. Show on canvas dari History mengembalikan project dengan chat sebelumnya.
5. Klik kanan project → History: project itu sudah terpilih.
6. Cari, panah, Enter membuka chat; Esc menghapus pencarian dulu, lalu menutup.
7. Tidak ada kata "focus" untuk fitur ini di UI kelima bahasa.
