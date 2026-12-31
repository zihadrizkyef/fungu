# Identitas Fungu: nama, ikon, dan pemisahan Fungu terpasang vs Fungu Dev

## Tujuan

- Semua nama yang dilihat pengguna adalah **Fungu**, bukan ZCode. Ikon aplikasi, splash, dan logo title bar memakai ikon jamur Fungu (`design/ikon/fungu-ikon.svg`).
- Fungu dipasang di laptop sebagai aplikasi kerja. Pengembangan Fungu dilakukan **dari dalam** Fungu terpasang (agent Fungu terpasang menjalankan `pnpm dev:desktop` di repo ini). Fungu Dev tidak boleh mengganggu Fungu terpasang, dan keduanya tidak boleh mengganggu ZCode asli bila terpasang.

## Ikon

- Dipilih user 2026-12-31: **Melompat**, satu jamur amber miring seperti tertangkap di tengah pantulan, di kotak hijau Hutan. Tanpa mata atau wajah. Pembandingnya ada di [design/ikon/ikon-jamur-tanpa-mata.html](../../design/ikon/ikon-jamur-tanpa-mata.html).
- Sumber: `design/ikon/ikon-kanvas/melompat.svg` dan `melompat-kecil.svg` (bintik lebih sedikit, untuk 16 dan 24 px serta `fungu-logo.svg`). `python design/ikon/pasang.py` membuat ulang semua PNG, ICO, ICNS, dan favicon.
- ICNS memakai ruang tepi 86 px dan tanpa tepi bawah tebal, karena macOS memberi bayangannya sendiri.
- Splash, title bar, login, dan About menggambar jamurnya langsung di kode, tanpa titik latar: `packages/desktop/src/renderer/index.html`, `packages/ui/src/root/RootStartupLoading.tsx`, `packages/desktop/src/main/aboutWindow.ts`. Bila bentuknya berubah, ubah ketiganya bersama supaya splash tidak berganti gambar di tengah jalan.

## Batas penggantian nama

- Diganti: teks yang tampil (locale UI, menu, tray, dialog main process, judul jendela, About, nama produk installer).
- Tidak diganti: nama di kode (`@zcode/*`, `ZCODE_*`, `.zcode/`, perintah `zcode`), komentar, pesan log, dan pesan error internal yang dicocokkan sebagai teks. Alasannya: sinkron upstream tetap mudah dan protokol tidak berubah.

## Tiga aplikasi, tiga rumah

| | Fungu terpasang | Fungu Dev (`pnpm dev:desktop`) | ZCode asli |
| --- | --- | --- | --- |
| Nama aplikasi / judul jendela | `Fungu` | `Fungu Dev` | `ZCode` |
| App id / AUMID Windows | `dev.fungu.app` | `dev.fungu.app.dev` | `dev.zcode.app` |
| Profil Electron (single-instance lock) | `%APPDATA%\Fungu\desktop` | `%APPDATA%\Fungu Dev` | `%APPDATA%\ZCode` |
| Data (proyek, sesi, setting, agent CLI) | `~/.fungu/.zcode` | `~/.fungu-dev/.zcode` | `~/.zcode` |
| Folder program | `%LOCALAPPDATA%\Programs\Fungu Desktop` | `node_modules/electron` | `%LOCALAPPDATA%\Programs\ZCode` |
| Protokol `zcode://` | didaftarkan | tidak didaftarkan | didaftarkan |
| Auto-update / force-update | auto-update aktif dari GitHub Releases Fungu, force-update mati ([pembaruan-otomatis.md](pembaruan-otomatis.md)) | mati (dev) | aktif |

- Profil Fungu terpasang satu tingkat lebih dalam (`…\Fungu\desktop`) karena `%APPDATA%\fungu` dipakai Fungu legacy dan path Windows tidak membedakan huruf besar-kecil. Installer menggeser folder bawaan ke `…\Programs\Fungu Desktop` dengan alasan yang sama (`build/fungu-installer.nsh`).
- Data root diatur di Main sebelum service apa pun membuat folder, lalu diteruskan ke Host dan agent CLI lewat `ZCODE_DATA_BASE_DIR`. Setting "folder data" di aplikasi tetap menang bila diisi.
- Penunjuk folder data (`dataBaseDir`, `dataDirectorySelectionId`) milik Fungu dibaca **dan ditulis** di `<root bawaan>/.zcode/v2/setting.json` (`~/.fungu` atau `~/.fungu-dev`), diteruskan ke Host lewat `FUNGU_DATA_POINTER_FILE`. Nilai di `~/.zcode/v2/setting.json` milik ZCode asli tidak dibaca dan tidak diubah. "Kembalikan ke bawaan" kembali ke root Fungu.
- Jembatan ekstensi Chrome upstream dimatikan untuk flavor `fungu`: port `127.0.0.1:47821-47824` dan id aplikasinya sama dengan ZCode asli, sehingga keduanya akan berebut. Server tidak dijalankan, folder ekstensi tidak disinkronkan, dan baris setelannya disembunyikan.
- Pengecualian yang disengaja: setting lain di `setting.json` tetap di `~/.zcode/v2/setting.json` (perilaku upstream, karena berisi pilihan "folder data" itu sendiri). Kunci setting milik Fungu karena itu **tidak** disimpan di sana — ZCode asli membuang kunci yang tidak dikenal schema-nya setiap kali ia menyimpan berkas itu. Kunci Fungu disimpan di `{dataBaseDir}/.zcode/v2/setting.fungu.json` dan ditumpuk saat setting dibaca; daftar kuncinya `FUNGU_OWNED_SETTING_KEYS` (`packages/services/src/setting/settingService.ts`, penjelasan di [claude-subscription.md](claude-subscription.md#penyimpanan-sakelar-jangan-diubah-tanpa-membaca-ini)).

## Aturan anti-gangguan Fungu Dev

1. Fungu Dev selalu memakai `~/.fungu-dev`. Bila Fungu Dev dijalankan dari terminal/agent Fungu terpasang dan mewarisi `ZCODE_DATA_BASE_DIR` yang menunjuk ke `~/.fungu`, nilai itu dibuang. Nilai lain (misalnya folder e2e) tetap dihormati.
2. Fungu Dev tidak mendaftarkan protokol `zcode://`, supaya callback login milik Fungu terpasang tidak dibelokkan ke jendela dev. Bila perlu menguji deep link di dev: `FUNGU_DEV_REGISTER_PROTOCOL=1`.
3. Fungu Dev punya profil Electron sendiri, jadi single-instance lock, cache, dan localStorage tidak bentrok.
4. Fungu Dev punya AUMID sendiri, jadi taskbar Windows memisahkan ikon dan jendelanya.

## Penanda build development

- Build dari repo (`pnpm dev:desktop`) menampilkan pill merah `Dev` di title bar, tepat sebelum tombol versi. Tooltip: "Build development, bukan aplikasi Fungu yang terpasang".
- Sumber kebenarannya `platform.isLocalDevelopmentRuntime` (desktop di-inject `!app.isPackaged`), jadi Fungu terpasang, ZCode asli, dan web tidak pernah menampilkannya.
- Acuan visual: `design/acuan/Fungu Badge Dev.html` (T-239; varian yang dipakai pil penuh `#d93a30`).

## Build dan pasang

Dari root repo:

```powershell
pnpm fungu:install
```

Skrip membangun installer dengan identitas Fungu (`FUNGU_PRODUCT_IDENTITY=1`, `ZCODE_ENV=production`), lalu menjalankan installer. Hasil: `packages/desktop/dist/Fungu-<versi>-win-x64.exe`. Hanya membangun tanpa memasang: `pnpm fungu:bundle`. Installer tidak bertanda tangan, jadi SmartScreen bisa memperingatkan.

Installer Fungu selalu membuat shortcut Start Menu (`Fungu`) pada install senyap `/S` yang bersih — electron-builder default-nya `createStartMenuShortcut: false`, jadi opsi ini di-set `true` hanya saat flavor `fungu` (`electron-builder.config.js`, blok `nsis`) agar perilaku ZCode tidak berubah. Catatan perilaku NSIS: pada **install menimpa** (versi lama masih ada), macro `keepShortcuts` hanya memindahkan shortcut yang sudah ada dan tidak pernah membuat yang baru, meski opsi di-set `true` — instalasi yang kekurangan shortcut harus di-uninstall dulu, atau buat manual. Verifikasi 2026-11-28: install senyap fresh membuat `Fungu.lnk` (target `%LOCALAPPDATA%\Programs\Fungu Desktop\Fungu.exe`) dan tercatat `mode=silent` di `%TEMP%\ZCode-installer.log`.

## Skenario uji

1. Fungu terpasang berjalan → jalankan `pnpm dev:desktop` dari terminal Fungu terpasang → dua jendela terbuka (judul `Fungu` dan `Fungu Dev`), dua ikon taskbar terpisah, keduanya bisa dipakai.
2. Tutup/crash Fungu Dev → Fungu terpasang tetap berjalan, sesinya tidak hilang.
3. Proyek dibuat di Fungu Dev tidak muncul di Fungu terpasang, dan sebaliknya.
4. Splash, logo title bar, ikon taskbar, dan ikon installer memakai ikon jamur Fungu; teks UI tidak menyebut ZCode.
5. Badge `Dev` terlihat di title bar Fungu Dev, dan tidak ada di Fungu terpasang maupun di web.
