# Esc di panel chat kanvas: tekan = tutup, tahan = stop

Disetujui pengguna 2026-12-23. `Shift+Esc` ditolak karena menambah langkah.

## Aturan

Berlaku hanya saat panel chat mengambang di kanvas dan terlihat (bukan full view).

| Gestur | Hasil |
| --- | --- |
| Tekan lalu lepas `Esc` | Panel chat ditutup (fungsi yang sama dengan tombol X). AI tetap jalan. |
| Tahan `Esc` 600 ms saat AI bisa dihentikan | AI dihentikan, panel tetap terbuka. Melepas tombol sesudahnya tidak menutup panel. |
| Tahan `Esc` saat AI diam | Sama dengan tekan: panel ditutup saat dilepas. |

1. Menu, dialog, popover, kartu tanya/izin, input edit, voice input, kartu baca draf, dan menu
   kanvas memakai `Esc` lebih dulu; tekanan itu tidak menutup panel dan tidak menghentikan AI.
2. Tooltip yang sedang tampil **bukan** pemilik `Esc`. Radix memanggil `preventDefault` untuk
   tooltip, sehingga tanpa pengecualian ini `Esc` gagal saat kursor berada di atas tombol Stop.
3. `Esc` di side pane dan terminal di kolom chat milik isi pane tersebut.
4. `Esc` dengan Ctrl/Alt/Shift/Meta dan saat IME menyusun huruf diabaikan.
5. Jendela kehilangan fokus, panel ditutup dengan cara lain, atau giliran selesai/berganti sesi saat
   tombol ditahan: tidak ada stop. Giliran yang selesai saat ditahan juga tidak menutup panel.
6. Selama ditahan, tombol Stop menampilkan cincin yang terisi (mulai 120 ms supaya tekan singkat tidak
   berkedip). Saat ada teks di kotak pesan tombolnya adalah Kirim, jadi cincin tidak tampil, tetapi
   tahan tetap menghentikan AI.
7. Tooltip tombol Stop menampilkan "Tahan Esc" (mengikuti bahasa aplikasi); judul tombol X memuat `(Esc)`.

8. Saat panel tersembunyi `Esc` tidak menghentikan AI. Tanpa aturan ini, `Esc` kedua sesudah menutup
   panel mematikan giliran yang berjalan di belakang.

Chat layar penuh, chat di side pane, dan web/HP tidak berubah: `Esc` langsung menghentikan giliran
([esc-stop-dan-batal-edit.md](esc-stop-dan-batal-edit.md)).

## Pemilik dan urutan

```text
keydown ─ capture window : catat lapisan yang terbuka
        ─ bubble window  : layak? → armed (+ timer 600 ms bila ada target stop)
keyup   ─ armed, timer belum habis → tutup panel
timer   ─ target stop masih sesi yang sama → stop
```

- `packages/ui/src/chat-panel-escape/` pemilik tunggal keputusan tekan/tahan.
- Shell memberi syarat aktif dan `hideChatPanel`; `SessionPane` hanya mendaftarkan target stop
  selama `canStop`, dan tidak memasang listener `Esc` sendiri di dalam panel mengambang.

## Verifikasi

Diuji di Fungu Dev 2026-12-23 (Haiku, input keyboard lewat CDP): tekan saat diam dan saat berjalan,
`Esc` kedua saat panel tersembunyi, tahan dengan cincin, tahan dengan tooltip Stop tampil, menu kanvas,
dialog Fokus, pemilih model, fokus di kanvas dan di kotak pesan. Belum diuji di jendela: side pane,
terminal, dan kartu tanya/izin. E2E belum ditambahkan.
