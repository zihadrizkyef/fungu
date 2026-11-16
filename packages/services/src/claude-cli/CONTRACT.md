# claude-cli-service

Cek dan login langganan Claude lewat binary `claude` resmi milik user (K-03, K-59). Dipakai pengaturan (T-207) dan runtime (T-209). Tidak menyimpan apa pun ke database.

Invarian:

- Hanya menjalankan `claude --version`, `claude auth status`, `claude auth login`, dan `where`/`which` untuk lokasi. Tidak membaca berkas token, tidak membuat alur login sendiri.
- Tidak pernah mengembalikan atau mencatat token, email, atau data akun. Hanya `loggedIn`/`loginExpiresAt` yang dibaca.
- Perintah tanpa shell (`execFile`), batas waktu 10 dtk.
- Login: satu proses per pengelola. Pemanggilan kedua selagi berjalan memakai proses yang sama. Selesai saat status berubah jadi sudah login, proses keluar, 5 menit lewat, atau dibatalkan.
- Tautan sign-in hanya dicari dari keluaran (`https://...`). Tidak dicatat ke log.

Antarmuka RPC (T-207, `IClaudeCliService`, kanal `claude-cli-service`):

- Hanya didaftarkan di Host lokal desktop. Remote tidak punya binary `claude` di mesin user.
- `getView()` memeriksa ulang binary dan login. Pemeriksaan yang bersamaan memakai satu pemanggilan.
- `mulaiLogin()` menandai login berjalan dulu, lalu menunggu tautan. Saat login selesai, `onDidChange` mengirim view baru. Pemanggilan kedua selagi berjalan tidak membuat login baru.
- `batalLogin()` menghentikan proses dan mengosongkan status berjalan.
- Tipe `ClaudeCliView` ada di `@zcode/shared/claude-cli`, bukan di layanan, agar UI tidak mengimpor implementasi layanan.
