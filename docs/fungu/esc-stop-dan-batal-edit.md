# Esc menghentikan giliran & "Batalkan dan edit"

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
2. **"Batalkan dan edit"** tampil di bawah pesan user yang `canEdit` jika giliran berstatus
   `interrupted`, termasuk yang sudah punya jawaban sebagian. Klik membuka mode edit (jalur `onEdit` yang sama
   dengan tombol pensil), sehingga kirim ulang memakai `editUserQuery` dan merollback giliran
   yang dihentikan.
3. Selama belum dikirim tidak ada yang dihapus: giliran yang diedit hanya diredupkan
   ([animasi.md](animasi.md#mode-edit-opsi-a)) dan Batal mengembalikan semuanya.

## Pemilik state

- Penghentian: `SessionPane` (`handleStop`), dengan keputusan Esc di `escapeStop.ts`.
- Rollback dan kirim ulang: Host/CLI melalui `editUserQuery`. UI tidak menyimpan salinan kedua.

## Verifikasi

- `pnpm typecheck`, `pnpm lint`.
- E2E yang perlu ditambahkan di `packages/desktop/test/e2e/conversation-session/`:
  Esc saat menu terbuka tidak menghentikan; Esc di kotak pesan menghentikan; giliran yang
  dihentikan (tanpa atau dengan balasan sebagian) menampilkan tombol dan klik membuka mode edit.
