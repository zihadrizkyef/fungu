# app/: kode aplikasi Fungu

> **LEGACY sejak K-68 (2026-11-10).** Fungu sekarang fork ZCode; kode aplikasi ditulis di `apps/` dan `packages/` di branch `main` (sejak T-176), bukan di sini. Folder ini dipertahankan sebagai **acuan port**: `src/renderer/kanvas/` (pohon, tata letak, gestur, kamera, animasi, aturan tampil) masih jadi sumber logika kanvas yang dipindah ke fork. Jangan menambah fitur baru di sini; riwayat lengkapnya juga ada di branch `legacy-fungu`.

Folder ini **ketat**:

- Hanya berisi kode, konfigurasi build, dan test aplikasi.
- Setiap file harus berada di folder yang tercantum di bawah.
- Butuh folder baru? Tambahkan dulu ke daftar ini, lalu catat di PROGRESS.md.

Catatan, mockup, dan skrip bantu **tidak boleh** ditaruh di sini. Tempatnya di `docs/`, `design/`, atau `scripts/` di root.

## Struktur

```
app/
├── package.json, tsconfig*.json, electron.vite.config.ts, …   ← konfigurasi (dibuat saat T-011)
├── build/                    aset pengemasan: icon.ico, icon.png (dibuat skrip `scripts/bikin-ikon.js`)
├── src/
│   ├── main/                 proses utama Electron (Node.js), tidak boleh import React
│   │   ├── index.ts          titik masuk: buat jendela, daftarkan IPC
│   │   ├── db/               SQLite: koneksi, migrasi, repo per tabel
│   │   │   └── schema.sql    SUMBER KEBENARAN struktur data
│   │   ├── agent/            pengelola sesi + satu subfolder per provider
│   │   │   ├── claude/       adapter cli_claude (spawn CLI, baca stream-json)
│   │   │   ├── openai/       loop agent bawaan untuk openai_compat
│   │   │   ├── opencode/
│   │   │   ├── commandcode/
│   │   │   └── izin/         jembatan permintaan izin ke UI
│   │   ├── ipc/              handler IPC, dikelompokkan per domain (node, sesi, provider)
│   │   ├── jendela/          ingatan posisi, ukuran, dan maksimal jendela utama antar sesi (T-116)
│   │   ├── log/              log diagnostik ke berkas harian di userData/logs (T-097), rahasia disamarkan
│   │   ├── provider-berkas/  `providers.json`: config provider & model yang bisa diubah agent luar, disinkronkan ke DB (T-109)
│   │   ├── rahasia/          simpanan kunci API (safeStorage/DPAPI, K-24)
│   │   ├── tray/             ikon tray: buka jendela, ringkasan status, keluar (T-126); teks murni di `ringkas.ts`
│   │   └── notif/            notifikasi Windows
│   ├── preload/              jembatan aman (contextBridge). Hanya fungsi yang benar-benar dipakai UI
│   ├── renderer/             UI React, tidak boleh akses Node/fs langsung
│   │   ├── kanvas/           node tree: tata letak, garis, kamera, animasi
│   │   ├── chat/             panel chat: pesan, thinking, kartu tool, izin
│   │   ├── pengaturan/       layar provider & preferensi
│   │   └── tema/             token warna gelap/terang, font
│   └── shared/               tipe & konstanta yang dipakai main dan renderer (tanpa logika berat)
└── tests/                    test, struktur foldernya mengikuti src/
```

Subfolder `agent/claude`, `agent/openai`, dll. dan `shared/` baru dibuat saat task-nya dikerjakan. Daftar di atas adalah tempat yang **sudah disetujui** untuk folder-folder itu.

## Perintah

Jalankan dari dalam `app/`:

| Perintah                          | Arti                             |
| --------------------------------- | -------------------------------- |
| `npm run dev`                     | jalan dengan hot reload          |
| `npm run build`                   | typecheck + build ke `out/`      |
| `npm run start`                   | pratinjau hasil build            |
| `npm run typecheck`               | cek tipe main/preload + renderer |
| `npm run lint`                    | ESLint (`eslint.config.mjs`)     |
| `npm run format` / `format:check` | Prettier (`.prettierrc.json`)    |
| `npm test` / `npm run test:watch` | Vitest (`tests/**/*.test.ts`)    |

Test memakai database `:memory:` — tidak menyentuh data aplikasi. Berkas test mengikuti struktur `src/` (mis. `tests/db/node-repo.test.ts` untuk `src/main/db/node-repo.ts`).

## Aturan kode

- **Arah import:**
  - `renderer` → `shared`, tidak boleh ke `main`.
  - `main` → `shared`.
  - `preload` hanya meneruskan.
- **Data dari main ke UI hanya lewat IPC** yang didefinisikan tipenya di `shared/`.
- **Satu provider = satu folder** di `agent/`. Semua adapter mengeluarkan format event Fungu yang sama (lihat docs/ARSITEKTUR.md).
- **Penamaan:**
  - File memakai kebab-case (`node-repo.ts`).
  - Komponen React memakai PascalCase (`KanvasNode.tsx`).
  - Nama domain mengikuti istilah di AGENTS.md (`node`, `sesi`, `grup`, `chat`).
- **Perubahan skema:** ubah `db/schema.sql` dan tambahkan migrasi bernomor. Jangan mengubah migrasi yang sudah dirilis.
  - `schema.sql` untuk database baru, `db/migrasi/index.ts` untuk database yang sudah terpasang. Naikkan `VERSI_SKEMA` di `db/koneksi.ts` saat keduanya berubah.
  - `schema.sql` diimpor sebagai teks (`?raw`), jadi jangan pindahkan berkas itu tanpa mengubah `db/koneksi.ts`.
- **CSP:** `renderer/index.html` memakai penanda `%CSP%`; plugin `fungu-csp` di `electron.vite.config.ts` mengisinya — longgar saat dev (hot reload), ketat saat build produksi. Jangan menulis CSP langsung di `index.html`.
