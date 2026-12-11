# Pengaturan notifikasi dan jam tenang

Notifikasi tugas dan bunyinya punya satu halaman sendiri: **Pengaturan → Notifikasi**. Halaman ini
berisi sakelar notifikasi, sakelar bunyi, pilihan nada, dan **jam tenang**, yaitu jam ketika
notifikasi sistem dan bunyi dibungkam.

## Masalah

- Sakelar notifikasi dan bunyi ada di Pengaturan → Umum, bercampur dengan pengaturan sistem lain.
- Tidak ada cara untuk membungkam notifikasi pada jam tertentu (mis. malam hari). User harus
  mematikan notifikasi secara total lalu menyalakannya lagi.

## Aturan

- **Sakelar tetap sama**: `notificationEnabled` dan `notificationSoundEnabled` tidak berubah
  maknanya. Hanya lokasinya yang pindah dari Umum ke Notifikasi. Pilihan nada juga ikut pindah.
- **Jam tenang** (default: mati). Saat aktif, dua jam diisi:
  - **Mulai** dan **Selesai**, format 24 jam `HH:mm`, waktu perangkat.
  - Jendela boleh melewati tengah malam (mis. 22:00–07:00).
  - Mulai = Selesai dianggap tidak aktif. Halaman menampilkan pesan singkat.
  - Default saat pertama kali diaktifkan: 22:00–07:00.
- **Yang dibungkam** saat jam tenang: notifikasi sistem (desktop dan Web) dan bunyi notifikasi,
  termasuk bunyi kartu izin/pertanyaan.
- **Yang tidak dibungkam**: kartu izin dan pertanyaan di dalam app tetap tampil dan tetap bisa
  dijawab. Pesan di dalam chat tidak berubah.
- **Tidak ditunda**: notifikasi yang terjadi selama jam tenang dilewati. Saat jam tenang berakhir,
  tidak ada notifikasi tertunda yang dikirim.
- **Sakelar tidak berubah**: jam tenang tidak mematikan sakelar bunyi. Setelah jam tenang lewat,
  bunyi kembali sesuai sakelar. Tombol Putar di halaman ini tetap memutar bunyi walau sedang jam
  tenang, karena user sedang meminta mendengar.
- **Per perangkat**: jam tenang disimpan di localStorage (`zcode-notification-quiet-hours-*`).
  Tidak disinkronkan ke perangkat lain, sama seperti preferensi notifikasi lain.
- **Input tidak lengkap**: saat user menghapus salah satu jam, draft tetap tampil di form. Hanya
  nilai `HH:mm` yang valid yang disimpan. Jika tersimpan nilai rusak, dipakai default.

## Kepemilikan

| Data | Tempat | Pemilik |
| ---- | ------ | ------- |
| Sakelar notifikasi, bunyi, nada | localStorage (`zcode-notification-*`) | `packages/ui/src/lib/taskNotificationPreferences.ts` |
| Jam tenang (aktif, mulai, selesai) | localStorage (`zcode-notification-quiet-hours-*`) | `packages/ui/src/lib/taskNotificationPreferences.ts` |
| Gerbang jam tenang | satu fungsi `isTaskNotificationQuietNow()` | `packages/ui/src/lib/taskNotificationPreferences.ts` |
| Halaman Notifikasi | komponen UI | `packages/ui/src/settings/NotificationSettingsSection.tsx` |

Semua pengecekan jam tenang memakai fungsi yang sama:

- `playTaskNotificationSound()` lewat `isTaskNotificationSoundEnabled()`, sehingga bunyi
  kartu izin dan bunyi sesi selesai ikut terbungkam.
- `showTaskNotification` di `useTaskNotifications.ts` (notifikasi tugas dan kartu) dan
  `useOffPeakTaskNotifications.ts` (tugas off-peak).

Tidak ada gerbang lain di main process: notifikasi desktop hanya dikirim dari renderer, jadi satu
titik gerbang di renderer sudah cukup.

## Alur

```text
notifikasi/kartu/bunyi akan dipicu
  -> isTaskNotificationQuietNow(now)
       enabled && jam sekarang ada di [mulai, selesai)  (melewati tengah malam jika selesai < mulai)
       true  -> lewati notifikasi sistem / bunyi (tidak ditunda)
       false -> perilaku seperti sebelumnya
```

## Skenario

1. Buka Pengaturan → Notifikasi. Sakelar Notifikasi, Bunyi notifikasi, dan Nada tampil di kartu
   pertama, seperti sebelumnya di Umum.
2. Nyalakan **Jam tenang**. Mulai 22:00 dan Selesai 07:00 muncul. Pada pukul 23:00, sesi selesai
   tidak menampilkan notifikasi sistem dan tidak berbunyi.
3. Pukul 07:00 lewat, sesi berikutnya kembali berbunyi. Notifikasi dari jam 23:00 tidak muncul
   belakangan.
4. Saat jam tenang, kartu izin tool muncul di chat. Kartu tampil, tetapi tidak berbunyi dan tidak
   ada notifikasi sistem.
5. Atur Mulai = Selesai (mis. 09:00 dan 09:00). Pesan "tidak boleh sama" tampil dan jam tenang
   tidak aktif.
6. Pilih Mulai 23:00, Selesai 06:00 lalu tutup dan buka lagi halaman. Nilai yang sama tampil.
7. Saat jam tenang, klik Putar pada pemilih nada. Bunyi tetap terdengar.
8. Matikan sakelar Notifikasi. Halaman Jam tenang tetap bisa diatur, tetapi tidak berpengaruh
   selama notifikasi mati.
9. Cari "jam tenang" di pencarian Pengaturan. Hasilnya membawa ke halaman Notifikasi.

## Catatan

- Halaman ini tidak punya pengaturan per jenis notifikasi (mis. hanya sesi selesai). Itu di luar
  lingkup spec ini.
- Pengaturan Umum tidak lagi memuat sakelar notifikasi. Dokumen lain yang masih menyebut
  "Pengaturan → Umum" untuk bunyi perlu dibaca sebagai "Pengaturan → Notifikasi".
