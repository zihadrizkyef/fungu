@AGENTS.md

## Khusus Claude Code

Semua aturan bersama ada di AGENTS.md di atas. Bagian ini hanya berisi tambahan yang memakai fitur Claude Code.

- Pakai `claude` sebagai bagian `<agent>` di nama sesi, misalnya `S-2026-11-03-claude-scaffold`.
- **Kode aplikasi ada di `apps/` dan `packages/` di repo ini** (branch `main`), bukan di `app/` (legacy). Sejak T-176 seluruh fork digabung ke `main`; branch `zcode-fork` hanya riwayat. Lihat `docs/FORK.md`.
- **Perubahan UI:** pakai skill `claude-design` untuk membuat mockup di `design/acuan/` sebelum menulis komponen. Mockup dan kode sama-sama di repo ini (`main`).
- **Butuh credential** (token, API key, password): pakai skill `ask-credential` (popup), jangan minta lewat chat.
- **Pratinjau:** mockup HTML bisa dibuka di browser pane untuk dicek. Setelah selesai, kembalikan viewport ke ukuran desktop.
