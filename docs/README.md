# Dokumen Fungu

> **Historis sejak 2026-11-24 (K-98).** `main` = ZCode v4.0.0 bersih tanpa Fungu; seluruh dokumen di folder ini menjelaskan branch `arsip/fungu-2026-11-24`. Mulai dari [../ARSIP.md](../ARSIP.md).

Folder `docs/` berisi dua jenis dokumen yang tercampur:

- **Dokumen Fungu**: daftar di bawah ini. Hanya ini yang perlu kamu kenal.
- **Dokumen upstream ZCode**: semua berkas dan folder lain (kebanyakan nama Inggris berhuruf kecil, misalnya `mcp-*.md`, `coding-plan-*.md`, `v4-*`, `agents/`). **Abaikan**, kecuali task-mu menyentuh fitur upstream itu. Berkas upstream tidak dipindah supaya sinkron ke upstream tetap mudah.

## Dibaca setiap sesi

| Dokumen | Isi |
|---|---|
| [../AGENTS.md](../AGENTS.md) | Aturan kerja semua agent, perintah harian, lokasi kode |
| [TASKS.md](TASKS.md) | Task yang masih terbuka |
| [PROGRESS.md](PROGRESS.md) | Catatan serah-terima; baca 3 entri teratas |

## Dibaca sesuai task

| Dokumen | Kapan dibaca |
|---|---|
| [FORK.md](FORK.md) | Menyentuh kode fork (`apps/`, `packages/`). Ikuti "Cara baca" di atasnya |
| [PETA.md](PETA.md) | Menyentuh Peta Proyek (`packages/ui/src/project-sidebar/workspace-map/`) |
| [NODE-PROYEK.md](NODE-PROYEK.md) | Task milestone MN (node peta = proyek ZCode, T-266–T-270) |
| [CLAUDE-CLI.md](CLAUDE-CLI.md) | Task milestone MC (langganan Claude lewat CLI) |
| [KEPUTUSAN.md](KEPUTUSAN.md) | Ragu apakah sesuatu sudah diputuskan. Cari nomor `K-xx` dengan grep, jangan baca seluruhnya |
| [PRD-PETA-REDESIGN.md](PRD-PETA-REDESIGN.md) | Task milestone MU (paritas Peta + redesign 10 halaman) |
| [REDESIGN-10.md](REDESIGN-10.md) | Task T-25x: 10 halaman yang didesain ulang, brief per halaman, Area tiap task, status |
| [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) | Menulis atau mengubah UI Fungu: token warna, tipografi, radius, gerak, dan aturan pemakaiannya |
| [VISI.md](VISI.md) | Butuh gambaran produk: masalah, pengguna, batasan |
| [ARSITEKTUR.md](ARSITEKTUR.md) | Arsitektur fork (bagian atas); sisanya arsitektur Fungu lama |
| [../design/README.md](../design/README.md) | Mockup mana yang dipakai |

## Arsip (cari dengan grep, jangan dibaca seluruhnya)

| Dokumen | Isi |
|---|---|
| [TASKS-ARSIP.md](TASKS-ARSIP.md) | Task `done` dan `batal` |
| [PROGRESS-ARSIP.md](PROGRESS-ARSIP.md) | Entri progres lama |
| [GAP-FITUR.md](GAP-FITUR.md) | Perbandingan fitur ZCode vs Fungu lama (tidak dipakai sejak K-68) |
