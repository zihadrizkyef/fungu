# claude-cli

Parser murni untuk output `claude -p --output-format stream-json` (NDJSON). Dipakai runtime Claude (T-209 ke atas). Tidak ada proses, berkas, atau database di sini.

**Niat:** satu pintu untuk mengubah baris JSON dari `claude` menjadi event dengan `kind` yang stabil. Tampilan dan tindakan ada di runner, bukan di sini.

**Tidak ada titik irisan dengan modul lain.** Modul ini hanya bergantung pada dirinya sendiri (`requires: []`).

Tidak ada aturan persisten. Baris yang tidak dikenal tidak pernah dibuang: jadi `other` dengan `raw` utuh.

Invarian:

- `parseLine` tidak pernah melempar. Baris kosong, bukan JSON, atau bukan objek menghasilkan `{ ok: false }`.
- `LineSplitter` menahan potongan baris sampai `\n` datang. Bila aliran byte dipecah lewat `TextDecoder`/`StringDecoder` dengan mode streaming, karakter multi-byte tidak rusak.
- Pemetaan ke kind dan tabel lengkap ada di `docs/CLAUDE-CLI.md` (bagian "Pemetaan stream-json → protokol v4").
