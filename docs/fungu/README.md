# Fungu

> Folder ini khusus dokumen Fungu. Dokumen lain di `docs/` milik upstream ZCode dan ikut berubah saat sinkron; jangan menaruh dokumen Fungu di luar folder ini.

## Apa itu Fungu

**Fungu = ZCode + Project Management + Langganan Claude.**

| Bagian | Isi | Status |
| ------ | --- | ------ |
| ZCode | Basis dari upstream (ZCode v4.0.0): agent, tool, MCP, plugin, desktop, web. Dipakai apa adanya. | Basis |
| Project Management | User bisa melihat project mana dan task mana yang perlu dikerjakan, serta mana yang sudah dan belum selesai. | Kanvas P1: [kanvas.md](kanvas.md) |
| Langganan Claude | User bisa memakai langganan Claude (Pro/Max) di Fungu lewat Claude CLI mode `stream-json`, tanpa API key. | [claude-subscription.md](claude-subscription.md) |
| opencode (model gratis) | User bisa memilih model gratis opencode di composer; dijalankan oleh `opencode acp` milik user lewat abstraksi mesin luar. | [opencode-subscription.md](opencode-subscription.md) |
| Mesin luar agnostik | Claude dan opencode lewat satu jembatan (registry UI, capability, helper runtime bersama); fitur mesin luar ditulis sekali. | [mesin-luar-agnostik.md](mesin-luar-agnostik.md), papan: [mesin-luar-agnostik-tasks.md](mesin-luar-agnostik-tasks.md) |

Fitur lain di luar dua pilar ini boleh ditambah, tapi harus mendukung salah satunya atau dicatat alasannya di sini.

Referensi kode (bukan fitur): salinan lokal repo opencode untuk dibaca sebagai contoh, peta file di [referensi-opencode.md](referensi-opencode.md).

## Aturan dokumen Fungu

- Semua spec fitur Fungu ada di `docs/fungu/<nama-fitur>.md`.
- Setiap fitur juga dicatat di tabel [fitur.md](fitur.md) dan [fitur.en.md](fitur.en.md).
- Setup, build, dan packaging ada di [pengembangan.md](pengembangan.md). README di akar repo hanya untuk pengguna.
- Kode Fungu di file upstream diberi komentar yang menunjuk spec di folder ini (misalnya `docs/fungu/claude-subscription.md`), supaya mudah dikenali saat sinkron.
