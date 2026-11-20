# Fungu 🍄

Control tower pribadi untuk agent coding, berbentuk **kanvas node tree** ala Obsidian Canvas:
grup bisa bertingkat bebas, ujung tree selalu chat dengan agent, dan status tiap pekerjaan terlihat sekilas.

## Arah proyek (K-68)

Fungu **dibangun sebagai fork** dari [ZCode](https://github.com/zai-org/ZCode) (Apache-2.0), bukan dari nol.
Harness agent — tool, MCP, izin, subagent, todo, hook, skill, plugin, provider — dipakai dari upstream.
Yang Fungu tambahkan hanya **lapisan navigasi kanvas**: satu layar untuk melihat dan berpindah antar proyek.

- Kode aplikasi: `apps/` + `packages/` di branch `main` (fork ZCode, sejak T-176). Dulu ada di branch `zcode-fork`; branch itu kini hanya riwayat.
- Repo ini juga berisi dokumen, mockup, dan kode Fungu lama (`app/`, acuan port; riwayat penuhnya di `legacy-fungu`).
- Basis upstream terakhir: **ZCode v3.18.2** (sinkron 2026-11-20, T-264). Riwayat rilis upstream ada di [README ZCode](https://github.com/zai-org/ZCode).

## Isi repo

| Folder | Isi | Aturan |
|---|---|---|
| `app/` | Kode Fungu **lama** (Electron + React + TS) — acuan port kanvas | Legacy, lihat [app/README.md](app/README.md) |
| `design/` | Mockup HTML | Helper |
| `docs/` | Visi, arsitektur, keputusan, papan tugas, progres, peta fork | Helper |
| `scripts/` | Skrip bantu pengembangan | Helper |
| `media/` | Video/gambar demo | Helper |

Untuk agent: mulai dari [AGENTS.md](AGENTS.md), lalu [docs/FORK.md](docs/FORK.md).
Status proyek: lihat [docs/TASKS.md](docs/TASKS.md) dan [docs/PROGRESS.md](docs/PROGRESS.md).
