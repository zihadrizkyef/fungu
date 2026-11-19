@AGENTS.md

## Khusus Claude Code

Semua aturan bersama ada di AGENTS.md di atas. Bagian ini hanya berisi tambahan yang memakai fitur Claude Code.

- Pakai `claude` sebagai bagian `<agent>` di nama sesi, misalnya `S-2026-11-03-claude-scaffold`.
- **Kode aplikasi ada di `apps/` dan `packages/` di repo ini** (branch `main`), bukan di `app/` (legacy). Sejak T-176 seluruh fork digabung ke `main`; branch `zcode-fork` hanya riwayat. Lihat `docs/FORK.md`.
- **UI baru / tata letak berubah (jalur penuh):** pakai skill `claude-design` untuk membuat mockup di `design/acuan/` sebelum menulis komponen. Perubahan kecil tidak perlu mockup (lihat "Dua jalur kerja" di AGENTS.md).
- **Butuh credential** (token, API key, password): pakai skill `ask-credential` (popup), jangan minta lewat chat.
- **Pratinjau:** mockup HTML bisa dibuka di browser pane untuk dicek. Setelah selesai, kembalikan viewport ke ukuran desktop.
