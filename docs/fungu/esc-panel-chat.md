# Esc di panel chat kanvas: tekan = stop, tahan = tutup

Disetujui pengguna 2026-12-23. `Shift+Esc` ditolak karena menambah langkah.
Dibalik atas permintaan pengguna 2026-12-25 (sebelumnya tekan = tutup, tahan = stop).

## Aturan

Berlaku hanya saat panel chat mengambang di kanvas dan terlihat (bukan full view).

| Gestur | Hasil |
| --- | --- |
| Tekan lalu lepas `Esc` saat AI bisa dihentikan | AI dihentikan saat tombol dilepas, panel tetap terbuka. |
| Tekan lalu lepas `Esc` saat AI diam | Tidak terjadi apa-apa. |
| Tahan `Esc` 600 ms (AI jalan atau diam) | Panel chat ditutup (fungsi yang sama dengan tombol X). AI tetap jalan. |

1. Menu, dialog, popover, kartu tanya/izin, input edit, voice input, kartu baca draf, dan menu
   kanvas memakai `Esc` lebih dulu; tekanan itu tidak menutup panel dan tidak menghentikan AI.
2. Tooltip yang sedang tampil **bukan** pemilik `Esc`. Radix memanggil `preventDefault` untuk
   tooltip, sehingga tanpa pengecualian ini `Esc` gagal saat kursor berada di atas tombol Stop.
3. `Esc` di side pane dan terminal di kolom chat milik isi pane tersebut.
4. `Esc` dengan Ctrl/Alt/Shift/Meta dan saat IME menyusun huruf diabaikan.
5. Jendela kehilangan fokus atau panel ditutup dengan cara lain saat tombol ditahan: tidak ada stop.
   Giliran yang selesai atau berganti sesi saat ditahan: melepas tombol tidak menghentikan apa pun.
6. Selama ditahan, tombol X menampilkan cincin yang terisi (mulai 120 ms supaya tekan singkat tidak
   berkedip).
7. Tooltip tombol Stop menampilkan "Esc"; judul tombol X memuat "Tahan Esc" (mengikuti bahasa
   aplikasi).
8. Saat panel tersembunyi `Esc` tidak menghentikan AI: giliran yang berjalan di belakang tidak boleh
   mati oleh tombol yang tidak terlihat sasarannya.

Saat panel tersembunyi dan kanvas berada di dalam cabang, tahan `Esc` keluar dari cabang lewat pemilik
tekan/tahan yang sama ([pohon-kanvas.md](pohon-kanvas.md#keluar-cabang-dengan-tahan-esc)).

Chat layar penuh, chat di side pane, dan web/HP tidak berubah: `Esc` langsung menghentikan giliran
([esc-stop-dan-batal-edit.md](esc-stop-dan-batal-edit.md)).

## Pemilik dan urutan

```text
keydown ─ capture window : catat lapisan yang terbuka
        ─ bubble window  : layak? → armed + timer 600 ms
keyup   ─ armed, timer belum habis, target stop masih sesi yang sama → stop
timer   ─ tutup panel
```

- `packages/ui/src/chat-panel-escape/` pemilik tunggal keputusan tekan/tahan.
- Shell memberi syarat aktif dan `hideChatPanel`; `SessionPane` hanya mendaftarkan target stop
  selama `canStop`, dan tidak memasang listener `Esc` sendiri di dalam panel mengambang.

## Verifikasi

Uji sebelum dibalik: diuji di Fungu Dev 2026-12-23 (Haiku, input keyboard lewat CDP): tekan saat diam dan saat berjalan,
`Esc` kedua saat panel tersembunyi, tahan dengan cincin, tahan dengan tooltip Stop tampil, menu kanvas,
dialog Fokus, pemilih model, fokus di kanvas dan di kotak pesan. Belum diuji di jendela: side pane,
terminal, dan kartu tanya/izin. E2E belum ditambahkan.
