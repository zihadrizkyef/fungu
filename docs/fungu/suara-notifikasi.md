# Suara notifikasi yang bisa dipilih

Bunyi notifikasi Fungu tidak lagi terkunci pada satu file. User bisa memilih beberapa bunyi
bawaan, atau memakai file audio miliknya sendiri, lewat **Pengaturan → Notifikasi → Suara notifikasi**.

## Masalah

Saat ini `playTaskNotificationSound` memutar satu aset mp3 yang sama
([taskNotificationSound.ts](../../packages/ui/src/lib/taskNotificationSound.ts)) dan Pengaturan
hanya punya sakelar hidup/mati. User yang menginginkan bunyi berbeda (mis. lebih pelan, lebih
pendek, atau bunyi khas kantor) tidak punya pilihan selain mengganti file di dalam build.

## Aturan

- **Rantai preferensi tetap sama**: bunyi hanya diputar bila notifikasi tugas aktif **dan**
  `settings.notificationSound` aktif. Pilihan bunyi tidak mengubah kedua sakelar itu.
- **Bunyi bawaan** (dipilih lewat satu daftar yang sama):
  | id | Nama tampilan |
  | -- | ------------- |
  | `pop` | Pop (bawaan, bunyi lama) |
  | `chime` | Chime |
  | `bubble` | Bubble |
  | `bell` | Bell |
  Semua aset dibundel di `packages/ui/src/assets/notification-sounds/`; tidak ada unduhan
  jaringan saat notifikasi berbunyi.
- **Bunyi sendiri**:
  - User memilih file lewat pemilih file sistem (input file `audio/*`). Format yang diterima
    mengikuti format preview media yang sudah ada (mp3, wav, m4a, ogg, opus, flac, weba).
  - Isi file disimpan sebagai **Blob di IndexedDB** (`zcode-notification-sounds` / `sounds`,
    key `custom`), bukan di localStorage, karena file audio bisa beberapa MB.
  - Nama file dan id pilihan (`custom`) disimpan di localStorage bersama preferensi bunyi.
  - Batas ukuran file 5 MB; file yang lebih besar ditolak dengan pesan yang jelas.
  - Memilih file baru menimpa bunyi sendiri sebelumnya. Tersedia aksi **Hapus** yang
    mengembalikan pilihan ke `pop`.
- **Fallback aman**: bila blob bunyi sendiri hilang/rusak (data dibersihkan, file gagal dibaca,
  IndexedDB tidak tersedia), pemutar memakai bunyi `pop` tanpa mengganggu jalur notifikasi.
- **Putar percobaan** di Pengaturan memutar bunyi terpilih tanpa menunggu notifikasi, dan tetap
  berbunyi walau sakelar bunyi sedang mati (user secara eksplisit meminta mendengar).
- Dedupe per `interactionId`, baseline frame pertama, dan perilaku notifikasi sistem **tidak
  berubah** ([notifikasi-kartu-pertanyaan.md](notifikasi-kartu-pertanyaan.md)).
- Preferensi berlaku per profil aplikasi (localStorage + IndexedDB origin yang sama), sama seperti
  preferensi notifikasi lain; tidak disinkronkan ke perangkat lain.

## Kepemilikan data

| Data | Tempat | Pemilik |
| ---- | ------ | ------- |
| Sakelar notifikasi & bunyi, id bunyi terpilih, nama file kustom | localStorage (`zcode-notification-*`) | `packages/ui/src/lib/taskNotificationPreferences.ts` |
| Blob audio kustom | IndexedDB (`zcode-notification-sounds`) | `packages/ui/src/lib/notificationSoundStore.ts` |
| Daftar bunyi bawaan + URL aset | kode UI | `packages/ui/src/lib/taskNotificationSoundCatalog.ts` |
| Pemutaran + fallback + dedupe | kode UI | `packages/ui/src/lib/taskNotificationSound.ts` |

## Alur

```text
notifikasi muncul
  -> playTaskNotificationSound()
       baca isTaskNotificationSoundEnabled()  (notifikasi ON && bunyi ON)
       baca id bunyi terpilih
         bawaan  -> URL aset terbundel
         custom  -> blob IndexedDB -> object URL (cache)
       putar; gagal/hilang -> fallback pop
```

## Skenario

1. Pengaturan → Notifikasi → Suara notifikasi → pilih **Chime** → notifikasi sesi selesai berikutnya memutar
   Chime.
2. Pilih **File sendiri…** → pilih `nada-kantor.m4a` → nama file tampil, tombol Putar memutar file
   itu, dan notifikasi berikutnya memakai file yang sama setelah app dibuka ulang.
3. Pilih file > 5 MB atau file non-audio → muncul pesan penolakan, pilihan lama tidak berubah.
4. Setelah memilih file sendiri, klik **Hapus** → pilihan kembali ke Pop dan blob di IndexedDB
   dihapus.
5. Matikan sakelar **Bunyi notifikasi** → notifikasi tidak berbunyi, tetapi tombol Putar di
   Pengaturan tetap bisa memutar bunyi untuk pratinjau.
6. Hapus data situs/profil sehingga blob hilang tetapi id `custom` masih tersimpan → notifikasi
   tetap berbunyi memakai Pop.
