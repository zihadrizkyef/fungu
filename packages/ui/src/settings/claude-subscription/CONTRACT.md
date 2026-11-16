# claude-subscription-setting

Sakelar "Langganan Claude" di Pengaturan → Model (T-207, mockup `design/acuan/Fungu Langganan Claude.html`). Hanya tampilan dan tombol. Logika deteksi dan login ada di `claude-cli-service`.

Invarian:

- Status (binary, versi, login) hanya diperiksa saat sakelar nyala. Mati tidak menjalankan `claude`.
- Nyala/mati disimpan lewat `update({ claudeSubscriptionEnabled })`, bukan di memori komponen.
- Tombol Login hanya memanggil `mulaiLogin` / `batalLogin`. Tautan untuk "Salin tautan" datang dari layanan dan tidak pernah dicatat ke log.
- Tanpa `claudeCliService` (web, remote): komponen tidak tampil.

Titik sambung dengan modul lain:

- Composer (`ComposerModelMenu`): mati = grup model Claude disembunyikan. Itu dikerjakan di T-208 karena grup belum ada di composer.
