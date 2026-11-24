# Arsip Fungu (2026-11-24)

**Branch ini adalah arsip.** Isinya seluruh Fungu: fork ZCode pada v3.18.2, lapisan peta node, dukungan langganan Claude, redesign halaman, locale Indonesia, dokumen keputusan (`docs/`), dan mockup (`design/`).

Sejak 2026-11-24, `main` bukan lagi Fungu. `main` = **ZCode v4.0.0 bersih tanpa satu pun berkas Fungu**, dipakai apa adanya untuk menilai keandalan ZCode. Tidak ada Fungu yang dibangun ulang di `main`.

## Kalau mau melihat atau melanjutkan Fungu

```sh
git switch arsip/fungu-2026-11-24
```

Ada juga tag `arsip-fungu-2026-11-24` (commit Fungu terakhir, `7b8593b6`, sebelum file ini ditambahkan).

Dokumen yang paling berguna di sini:

| Berkas | Isi |
|---|---|
| `AGENTS.md` | aturan kerja Fungu, perintah harian, jebakan |
| `docs/KEPUTUSAN.md` | K-01 … K-97, alasan tiap keputusan |
| `docs/FORK.md` | daftar berkas upstream yang ditambal + cara sinkron |
| `docs/NODE-PROYEK.md` | model node = proyek (K-97) |
| `docs/PETA.md` | rencana paritas peta |
| `docs/PROGRESS.md` | catatan serah-terima sesi terakhir |
| `design/acuan/` | seluruh mockup HTML |

## Keadaan terakhir Fungu

- Milestone MN (node peta = proyek) selesai: T-266–T-270, uji ujung-ke-ujung 6/6 lulus.
- Satu task terbuka: T-263 (node baru muncul dekat induknya walau induk sudah digeser).
- Bug yang sedang dikejar saat arsip: model Claude kadang ditandai "tidak tersedia" dan sesi tidak menjawab di profil dev.
