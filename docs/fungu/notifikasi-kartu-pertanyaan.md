# Bunyi notifikasi kartu pertanyaan

Kartu yang menunggu jawaban user (izin tool `permission` dan pertanyaan `userInput`, misalnya
`AskUserQuestion`) memutar **bunyi notifikasi yang sama dengan bunyi "sesi selesai"** saat kartu
muncul, termasuk ketika jendela Fungu sedang aktif dan user sedang di depan app.

## Masalah

Bunyi notifikasi Fungu hanya diputar oleh jalur notifikasi sistem: renderer meminta
`showTaskNotification`, lalu main process memutuskan menampilkan notifikasi atau tidak.
`dispatchTaskNotification` menolak semua notifikasi selama ada jendela app yang fokus
([desktopNotifications.ts](../../packages/desktop/src/main/desktopNotifications.ts)), jadi kartu
yang muncul di depan mata tidak pernah berbunyi. Jalur itu juga hanya memantau percakapan yang
sedang terbuka, sehingga kartu di chat lain di peta tetap senyap.

## Aturan

- Sumber fakta tetap `sessions-index`: setiap `SessionSummary.pendingInteraction` membawa
  `interactionId`, `kind`, dan `toolName` (tanpa isi pertanyaan).
- Bunyi diputar oleh renderer dari dua titik, dan **didedupe per `interactionId`** supaya satu
  kartu hanya berbunyi sekali:
  1. `ConversationSnapshot.pendingInteractions` untuk percakapan yang sedang dibuka → bunyi
     langsung saat kartu muncul.
  2. `sessions-index` untuk semua sesi di workspace (termasuk chat lain di peta) → bunyi saat
     sebuah sesi yang sudah ada di daftar mendapat `interactionId` baru.
- Frame pertama (buka app, pulihkan sesi, ganti workspace) hanya menjadi baseline; kartu lama
  tidak diputar ulang. Beberapa kartu pada frame yang sama memakai satu pemutar audio, jadi tetap
  terdengar satu kali.
- Bunyi memakai preferensi yang sama dengan notifikasi tugas
  (`settings.notificationSound` + sakelar notifikasi). Kalau user mematikan bunyi notifikasi, kartu
  juga tidak berbunyi.
- Notifikasi sistem **tidak berubah**: tetap hanya muncul saat tidak ada jendela app yang fokus.
  Supaya tidak bunyi dua kali, main process (desktop) dan platform Web hanya mengirim/memutar
  bunyi untuk status terminal (`completed` / `failed`); status `permission_request` /
  `elicitation_request` tidak lagi memicu bunyi dari jalur notifikasi sistem.
- `workspaceHookReview` tidak pernah menjadi kartu notifikasi (tetap hanya di Settings → Hooks),
  jadi tidak ikut berbunyi.

## Alur

```text
CLI/runtime projection
  -> ConversationSnapshot.pendingInteractions  (chat yang dibuka)
       - interactionId baru -> playTaskNotificationSoundForInteraction (langsung)
       - showTaskNotification -> main/Web (fokus menentukan notifikasi + bunyi terminal)
  -> sessions-index (SessionSummary.pendingInteraction.interactionId, semua sesi)
       - interactionId baru -> playTaskNotificationSoundForInteraction (dedupe interactionId)
```

## Skenario

1. Chat yang sedang dibuka meminta izin tool saat jendela Fungu fokus → kartu tampil, bunyi
   "sesi selesai" terdengar sekali.
2. Chat lain di peta (tidak sedang dibuka) mendapat kartu izin/pertanyaan saat jendela fokus →
   tetap berbunyi sekali; badge kartu di peta menandai chat yang menunggu.
3. Jendela Fungu tidak fokus saat kartu muncul → notifikasi sistem tetap muncul (tetap senyap di
   sistem, bunyi berasal dari renderer) dan bunyi terdengar sekali.
4. Buka app / ganti workspace saat ada kartu yang sudah menunggu → tidak ada bunyi susulan.
5. Matikan Pengaturan → Notifikasi → "Bunyi notifikasi" → kartu berikutnya tidak berbunyi.
