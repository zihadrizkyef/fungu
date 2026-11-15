# scripts/: skrip bantu

Skrip untuk membantu pengembangan, misalnya seed data contoh, cek link dokumen, atau bersih-bersih. Skrip di sini **bukan bagian aplikasi** dan tidak ikut dikemas.

> **Sejak K-68:** semua skrip di tabel bawah menyasar **Fungu lama** (`app/`, branch `legacy-fungu`) — DB `%APPDATA%\fungu`, `npm run dev`, ikon `app/build/`. Skrip untuk fork ZCode (mis. cek daftar berkas patch dan rebase upstream, T-175) akan ditambahkan dan dicatat di sini.

Setiap skrip diberi komentar singkat di baris atas: apa gunanya dan cara menjalankannya.

## Daftar skrip

| Skrip | Gunanya |
|---|---|
| `isi-contoh.js` | Isi pohon node contoh ke DB Fungu (`node scripts/isi-contoh.js`), hapus lagi dengan `--bersih`. Tutup aplikasi dulu. |
| `bedah-chat.js` | Debug satu chat: baca riwayat + status dari DB Fungu secara read-only (`node scripts/bedah-chat.js <id \| nama \| --terakhir \| --daftar>`). `--log [N]` membaca log proses utama (`%APPDATA%\fungu\logs`, T-097). Aplikasi boleh tetap jalan. Hasil T-095. |
| `rekam-demo.js` | Rekam video demo 30 detik (`media/fungu-demo-30s.mp4`, hasil T-053). |
| `bikin-ikon.js` | Render `design/ikon/fungu-ikon.svg` ke `app/build/icon.ico` + `icon.png` (`cd app && ./node_modules/.bin/electron ../scripts/bikin-ikon.js`). |
| `dev-desktop-isolated.ps1` | **Fork ZCode.** Jalankan `pnpm dev:desktop` dengan **profil terpisah** (`.\scripts\dev-desktop-isolated.ps1`, data di `%LOCALAPPDATA%\fungu-dev-isolated`, atau `-Root <folder>`). Wajib dipakai agent untuk menjalankan/menguji Fungu: `pnpm dev:desktop` biasa membaca akun ZCode asli user. Hasil T-201. |
| `jalankan-fungu.vbs` | Buka Fungu versi npm (`npm run dev`) dari shortcut Desktop "Fungu (npm)" tanpa jendela terminal. Log: `%TEMP%\fungu-npm-dev.log`. Hasil T-125. |
