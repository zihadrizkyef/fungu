@AGENTS.md

## Khusus Claude Code

Semua aturan bersama ada di AGENTS.md di atas. Bagian ini hanya berisi tambahan yang memakai fitur Claude Code.

- Pakai `claude` sebagai bagian `<agent>` di nama sesi, misalnya `S-2026-11-03-claude-scaffold`.
- **Kode aplikasi ada di worktree fork** `D:/Dev/Claude/Projects/zcode-fork` (branch `zcode-fork`), bukan di `app/`. Jalankan Claude dengan folder kerja di sana saat menyentuh kode; repo ini untuk dokumen. Lihat `docs/FORK.md`.
- **Perubahan UI:** pakai skill `claude-design` untuk membuat mockup di `design/acuan/` sebelum menulis komponen — mockup tetap disimpan di repo ini, bukan di worktree fork.
- **Butuh credential** (token, API key, password): pakai skill `ask-credential` (popup), jangan minta lewat chat.
- **Pratinjau:** mockup HTML bisa dibuka di browser pane untuk dicek. Setelah selesai, kembalikan viewport ke ukuran desktop.
