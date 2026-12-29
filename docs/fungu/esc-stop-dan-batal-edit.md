# Esc menghentikan giliran & edit pesan yang dihentikan

## Masalah

Esc di jendela sesi selalu menghentikan giliran yang sedang berjalan. Akibatnya Esc yang
ditekan tidak sengaja (mis. saat menutup menu atau saat merangkai huruf dengan IME) mematikan
giliran tanpa balasan. Pengguna lalu mengirim ulang teks yang sama sebagai chat baru.

> Di panel chat mengambang kanvas, `Esc` singkat menghentikan giliran dan tahan `Esc` menutup panel:
> [esc-panel-chat.md](esc-panel-chat.md).

## Aturan

1. **Esc diabaikan saat:**
   - IME sedang menyusun teks (`isComposing`);
   - target event berada di dalam dialog, menu, listbox, combobox, tooltip, atau popover
     (termasuk slot `*-content` Radix);
   - target event sendiri adalah kontrol yang sedang terbuka (`aria-expanded="true"`).
   Esc hanya menghentikan giliran jika tidak ada satu pun kondisi di atas.
2. **Tidak ada tombol "Batalkan dan edit".** Sejak 2026-12-28 tombol itu dihapus karena sama persis
   dengan tombol pensil. Pada giliran `interrupted`, tombol di bawah pesan user selalu terlihat (tidak
   menunggu hover). Pensil membuka mode edit; kirim ulang memakai `editUserQuery` dan merollback giliran
   yang dihentikan.
3. Selama belum dikirim tidak ada yang dihapus: jawabannya hanya dilipat
   ([animasi.md](animasi.md#mode-edit)) dan Batal mengembalikan semuanya.

## Esc menarik pesan yang menunggu

Pesan yang dikirim saat AI masih bekerja tampil sebagai bubble "Waiting to steer the current run…"
sampai disisipkan ke giliran. Selama bubble itu ada:

1. `Esc` menghapus pesan dari antrean dan mengembalikannya ke composer. AI **tetap jalan**; `Esc`
   berikutnya baru menghentikan. Tombol Stop tidak berubah.
2. Beberapa pesan ditarik sekaligus, urut waktu kirim, dipisah baris kosong. Draf yang sedang diketik
   tidak hilang: pesan ditambahkan di belakangnya, begitu juga lampiran dan kutipan.
3. Pesan yang sudah terlanjur dipakai model tidak muncul lagi di composer (`deleteQueueItem` = `noop`).
4. Yang tidak ditarik: pesan antrean biasa (untuk giliran berikutnya), pesan yang sedang diedit atau
   dikirim sekarang. Saat composer dalam mode edit, `Esc` langsung menghentikan.
5. Aturan pengabaian `Esc` di atas dan tekan/tahan di [panel chat kanvas](esc-panel-chat.md) tetap
   berlaku; tombol yang ditahan (auto-repeat) diabaikan.
6. Kutipan kembali sebagai chip. Komentar kode, elemen web, dan elemen PPTX kembali sebagai blok teks.

```text
Esc ─ SessionPane.handleEscape
        ├─ ada pesan menunggu? ─ tidak ─► stop
        └─ ya ─► deleteQueueItem (CLI) ─ accepted ─► composer: teks + lampiran + kutipan
                                        └ noop ────► tidak ada perubahan
```

## Pemilik state

- Penghentian: `SessionPane` (`handleStop`), dengan keputusan Esc di `escapeStop.ts`.
- Rollback dan kirim ulang: Host/CLI melalui `editUserQuery`. UI tidak menyimpan salinan kedua.

## Verifikasi

- `pnpm typecheck`, `pnpm lint`.
- E2E yang perlu ditambahkan di `packages/desktop/test/e2e/conversation-session/`:
  Esc saat menu terbuka tidak menghentikan; Esc di kotak pesan menghentikan; giliran yang
  dihentikan (tanpa atau dengan balasan sebagian) menampilkan pensil tanpa hover dan klik membuka mode edit.
