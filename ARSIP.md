# Arsip Fungu (2026-11-24)

**Branch ini adalah arsip.** Isinya seluruh Fungu: fork ZCode pada v3.18.2, lapisan peta node, dukungan langganan Claude, redesign halaman, locale Indonesia, dokumen keputusan (`docs/`), dan mockup (`design/`).

Sejak 2026-11-24, `main` bukan lagi Fungu. `main` = **ZCode v4.0.0 bersih tanpa satu pun berkas Fungu** (commit `e7fc7ebd`, isinya = `upstream/main` `a4b44451`), dipakai apa adanya untuk menilai keandalan ZCode. Tidak ada Fungu di `main`.

Keputusan lengkapnya: [K-98](docs/KEPUTUSAN.md#k-98--fungu-dibekukan-main--zcode-v400-bersih).

## Mulai sesi Fungu berikutnya dari sini

```sh
git switch arsip/fungu-2026-11-24
git pull --ff-only origin arsip/fungu-2026-11-24
```

Baca urut: `AGENTS.md` → `docs/TASKS.md` → 3 entri teratas `docs/PROGRESS.md` → bagian FORK.md yang disebut task.

- **Satu task terbuka:** T-263 (node baru muncul dekat induknya walau induk sudah digeser).
- **Bug yang belum beres saat pembekuan:** model Claude kadang ditandai "tidak tersedia" dan sesi tidak menjawab di profil dev. Tiga commit terakhir sebelum arsip (`9fb91878`, `1bf3e0a7`, `7b8593b6`) semuanya menyentuh area itu.
- **Kalau arahnya bangun ulang di atas ZCode v4.0.0:** jangan lanjutkan branch ini apa adanya. Buat branch baru dari `upstream/main` (`a4b44451`) lalu port hanya yang masih dipakai, dengan patch sesempit mungkin. Dokumen di sini dipakai sebagai acuan keputusan, bukan kode yang disalin utuh.

## Keadaan terakhir kode Fungu

- Ujung kode Fungu: `7b8593b6` (tag `arsip-fungu-2026-11-24`), ZCode v3.18.2 + seluruh lapisan Fungu.
- Milestone MN (node peta = proyek) selesai: T-266–T-270, uji ujung-ke-ujung 6/6 lulus.

Dokumen yang paling berguna di sini:

| Berkas | Isi |
|---|---|
| `AGENTS.md` | aturan kerja Fungu, perintah harian, jebakan |
| `docs/KEPUTUSAN.md` | K-01 … K-98, alasan tiap keputusan |
| `docs/FORK.md` | daftar berkas upstream yang ditambal + cara sinkron (historis) |
| `docs/NODE-PROYEK.md` | model node = proyek (K-97) |
| `docs/PETA.md` | rencana paritas peta |
| `docs/PROGRESS.md` | catatan serah-terima; entri reset 2026-11-24 di paling atas |
| `docs/TASKS.md` | papan task (dibekukan) |
| `design/acuan/` | seluruh mockup HTML |

## Catatan mesin untuk sesi berikutnya

- Node 24.22.1, pnpm 10.33.2, CMake 4.4.4, dan VS Build Tools 2022 sudah terpasang.
- `pnpm bootstrap` dan build **wajib** dijalankan dengan `PATH="/c/Windows/System32:$PATH"` supaya bsdtar Windows yang dipakai. Tanpa itu GNU tar Git Bash gagal: `tar (child): Cannot connect to D: resolve failed`.
- Jendela dev membuka CDP di port 9229 (log `[electron] DevTools listening on ws://127.0.0.1:9229/...`); menutupnya bisa lewat `window.close()` dari CDP.
- Jangan build installer dari `main`: identitasnya `ZCode`/`dev.zcode.app` dan bisa menimpa ZCode terpasang milik user.
