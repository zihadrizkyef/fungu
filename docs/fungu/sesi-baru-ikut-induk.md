# Sesi baru buatan agent ikut pengaturan induk

> Fitur Fungu. Berlaku untuk tool `CreateSession` versi App (desktop). Versi CLI mandiri tidak berubah.

## Aturan

1. Tanpa parameter, sesi baru memakai **level izin**, **model**, dan **effort** sesi yang memanggil tool (termasuk plan mode).
2. Agent boleh mengatur lewat parameter bila user memintanya di prompt:
   - `mode`: `build` (tanya dulu), `guarded`, `yolo` (akses penuh);
   - `model`: `modelId` atau `providerId/modelId` dari `ListModels`;
   - `effort`: level reasoning yang didukung model. Nilai yang tidak didukung ditolak dengan daftar yang boleh, sesi tidak dibuat.
3. Ganti model tanpa `effort`: effort induk dipertahankan bila model baru mendukungnya, selain itu memakai level tertinggi model itu.
4. `mode` yang diisi mematikan plan mode warisan.
5. Pemanggil jenis klien (ekstensi) tidak punya induk dan perilakunya tetap (`build` + model pilihan).

Keputusan user (2026-12-23): default mengikuti induk, termasuk akses penuh. Ini mengganti aturan upstream "sesi baru selalu `build`". `mode` yang lebih tinggi dari induk tidak diblokir; pengamannya persetujuan tool `CreateSession` di sesi induk (mengikuti level izin induk).

## Pemilik state

Host (`app-control/execution.ts`) membaca `config` snapshot sesi induk saat `CreateSession` dan menetapkan submission pertama sebelum dikirim. Tidak ada state baru, migrasi, atau perubahan protokol.

## Penerimaan

1. Induk akses penuh, model X, effort `low`: "buat sesi baru, kerjakan A" menghasilkan sesi akses penuh, X, `low`.
2. "buat sesi baru dengan izin tanya dulu dan effort high, kerjakan B": sesi `build`, `high`, model induk.
