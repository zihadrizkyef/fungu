# claude-model-group

Grup "Claude (langganan)" di pemilih model composer (T-208, K-38).

Tujuan: menampilkan model dari binary `claude` lewat `claude-cli-service`, hanya saat sakelar Langganan Claude nyala.

Tidak sepakat:

- Grup `null` bila sakelar mati, layanan tidak ada (web/remote), atau daftar belum dimuat. Composer tidak menampilkan grup kosong.
- Daftar berasal dari `getDaftarModel()`; hook tidak menyimpan cache sendiri (cache ada di layanan).
- Item memakai penyedia `claude-cli` (`encodeCustomModelValue`). Composer mengunci item ini sampai runtime Claude (T-209) selesai.

Titik kait dengan modul lain: `V4ComposerToolbar.tsx` menambahkan grup ke `modelSelectGroups` dan mengunci item lewat `isClaudeCliModelValue`.
