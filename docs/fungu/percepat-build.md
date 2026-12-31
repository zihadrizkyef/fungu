# Build dev dan publish yang lebih cepat

## Masalah

Diukur di laptop pengguna (2026-12-31):

- Langkah build agent pada `pnpm dev:desktop` memakan 156 detik walaupun tidak ada kode yang berubah,
  karena ±18 paket dibangun satu per satu tanpa cache.
- `pnpm fungu:publish` untuk rilis 4.7.0 memakan ±20 menit:

| Langkah | Waktu |
| --- | --- |
| Install dependensi | 37 dtk |
| `prepare:runtime-assets` | 290 dtk |
| `prepare:runtime-assets` diulang oleh script `build` | 238 dtk |
| Build tsup + Vite | ±35 dtk |
| electron-builder, di luar pembersihan sourcemap | ±409 dtk |
| Pembersihan sourcemap (extract + pack ulang `app.asar`) | 170 dtk |
| Upload | 24 dtk |

## Aturan

1. **Prepare sekali.** `bundle.mjs` menjalankan `prepare:runtime-assets` satu kali, lalu
   `build:no-runtime-assets`.
2. **Cache turbo untuk agent dan plugin.** `dev:desktop*` dan `fungu:release` memakai
   `ZCODE_DESKTOP_AGENT_BUILD_MODE=turbo` bila variabel itu belum diisi. Jalur turbo membangun plugin
   yang sama dengan jalur `pnpm` dan memeriksa artefaknya. Bawaan `build-desktop-agent-cli.mjs` sendiri
   tetap `pnpm`, supaya jalur upstream lain tidak berubah.
3. **Cache tidak boleh basi.** Setiap sumber di luar `apps/zcode-cli` yang memengaruhi hasil build harus
   tercatat di `apps/zcode-cli/turbo.json`, begitu juga setiap keluaran dan variabel environment.
   Paket yang baru dipakai agent atau plugin wajib ditambahkan di sana.
   Cache dipakai bersama semua git worktree, jadi isi terpasang dari dependensi yang di-patch juga masuk
   ke kunci cache (`scripts/patched-dependency-fingerprint.mjs`). `node_modules` tanpa patch tidak boleh
   mengisi cache yang dipakai rilis.
4. **Build penuh tetap ada.** `ZCODE_DESKTOP_AGENT_BUILD_MODE=pnpm` membangun ulang semuanya tanpa cache.
5. **Sourcemap tetap tidak ikut terbit.** Komentar `sourceMappingURL` di `app.asar` ditimpa di tempat
   dengan spasi sepanjang byte yang sama, lalu hash integritasnya dihitung ulang. Cara lama (extract +
   pack) dipakai otomatis bila isi arsip memang harus berubah: ada `.map`, ada native di dalam arsip,
   atau pemangkasan paket platform aktif. Sisa sourcemap menggagalkan build.

## Verifikasi

- Isi hasil build jalur turbo dibandingkan dengan jalur `pnpm`.
- Perubahan sumber di `packages/shared`, `adapters`, dan `office-runtime` membuat task terkait dibangun ulang.
- Test `packagedSourcemapCleanup.test.ts` untuk jalur cepat dan jalur cadangan.
- `pnpm fungu:release --dry-run`: installer dibandingkan dengan 4.7.0 dan waktunya dicatat.

## Hasil (2026-12-31)

Waktu `pnpm fungu:release --dry-run`, tanpa install dan upload:

| Build | Waktu |
| --- | --- |
| Basis 4.7.0, cache kosong | 674 dtk dan 571 dtk |
| Basis 4.7.0, cache terisi dan versi naik | 482 dtk dan 415 dtk |
| Setelah sinkron v4.2.0, 1 dari 19 task dari cache, laptop memakai baterai dan Fungu Dev lain aktif | 1450 dtk |

Pada build terakhir semua tahap melambat 2-4 kali, termasuk yang tidak berubah. Beban laptop adalah
dugaan terkuat; build v4.2.0 belum diukur ulang dalam kondisi yang sama dengan build sebelumnya.

Build agent dan plugin saja: 402 dtk dengan jalur `pnpm`, ±12 dtk tanpa perubahan, 118 dtk setelah satu
perubahan di `adapters`.
