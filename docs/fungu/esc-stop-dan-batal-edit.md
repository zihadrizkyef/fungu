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

## Pemilik state

- Penghentian: `SessionPane` (`handleStop`), dengan keputusan Esc di `escapeStop.ts`.
- Rollback dan kirim ulang: Host/CLI melalui `editUserQuery`. UI tidak menyimpan salinan kedua.

## Verifikasi

- `pnpm typecheck`, `pnpm lint`.
- E2E yang perlu ditambahkan di `packages/desktop/test/e2e/conversation-session/`:
  Esc saat menu terbuka tidak menghentikan; Esc di kotak pesan menghentikan; giliran yang
  dihentikan (tanpa atau dengan balasan sebagian) menampilkan pensil tanpa hover dan klik membuka mode edit.
