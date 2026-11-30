# Loading sidebar saat subagent bekerja

## Masalah

Indikator loading di baris sidebar saat ini hanya membaca `SessionSummary.phase`. Selama agen
utama masih berpikir, `phase` adalah `prewarming`/`running` sehingga baris berputar seperti
biasa. Masalah muncul saat pekerjaan sebenarnya diteruskan ke subagent:

- Subagent background (`Agent` dengan `run_in_background`) membuat giliran utama bisa selesai
  lebih dulu. Setelah giliran selesai `phase` menjadi `completedSuccess`, tetapi subagent masih
  bekerja di belakang.
- Kondisi yang sama terjadi saat subagent menunggu izin (`waiting`) atau terblokir (`blocked`).

Akibatnya baris chat terlihat diam (hanya menampilkan waktu relatif), padahal masih ada
pekerjaan berjalan. Pengguna tidak bisa membedakan chat yang benar-benar selesai dari chat yang
subagent-nya masih bekerja.

## Aturan

- Baris chat menampilkan loading (spinner yang sama dengan "agent sedang berpikir") bila sesi
  punya minimal satu subagent yang sedang bekerja.
- "Sedang bekerja" berarti entri `ConversationSnapshot.subagents.running` yang berstatus
  `running`, `waiting`, atau `blocked`. Subagent yang sudah berakhir (`success`/`failed`/
  `cancelled`) atau hilang saat cold recovery tidak menyalakan loading.
- Prioritas indikator leading tetap seperti sebelumnya: `error > unread > loading`. Loading tidak
  menggantikan titik unread.
- Sumber tunggal sinyal adalah proyeksi otoritatif subagent di CLI. Turunannya:

  ```text
  ConversationSnapshot.subagents.running (CLI, sudah divalidasi seedSubagents saat cold recovery)
    └─ SessionSummary.hasRunningSubagent            (sessions-index topic)
         ├─ mapSessionSummaryToTaskMeta → TaskListRowActivity.hasRunningSubagent   (renderer langsung)
         └─ WindowHostControllerTaskActivity.hasRunningSubagent                    (Host / Web / mobile)
              └─ deriveTaskLeadingIndicator → "loading"
  ```

  UI tidak menebak dari baris chat, daftar tool, atau teks notifikasi.

- Baris yang menampilkan loading tetap masuk lapisan "running" pada pengurutan dua lapis, sama
  seperti `phase` running dan `hasBackgroundWork`, supaya baris berputar tidak ikut berpindah
  karena `updatedAt` berubah terus.
- Field baru bersifat opsional di protokol. Frame atau klien lama tanpa field dianggap
  `false`; frame baru yang membawanya tetap kompatibel dengan klien lama.

## Cakupan

- Desktop dan Web yang membaca sessions-index atau activity dari Host.
- Tidak mengubah spinner untuk background bash atau workflow run: background bash tetap hanya
  `hasBackgroundWork` (tidak menyalakan spinner), dan workflow run tetap memakai baris run-nya
  sendiri.
- Cold recovery: status subagent hasil replay sudah dinormalisasi `seedSubagents`, jadi sesi
  historis yang subagent-nya tidak benar-benar berjalan tidak menyalakan loading.

## Verifikasi

- Golden test CLI `apps/zcode-cli/packages/bootstrap/tests/sessions-index-projection.test.ts`
  (kasus `hasRunningSubagent`) memastikan: giliran utama `completedSuccess` + subagent masih
  running menghasilkan `hasRunningSubagent: true`, snapshot yang sama tidak memproduksi frame
  berulang, dan `SubagentStopped` mengembalikannya ke `false`.
- Perilaku UI mengikuti `deriveTaskLeadingIndicator`; pemeriksaan manual: buka chat yang
  menjalankan `Agent` background, tunggu giliran utama selesai, dan pastikan baris sidebar tetap
  berputar sampai subagent selesai.
