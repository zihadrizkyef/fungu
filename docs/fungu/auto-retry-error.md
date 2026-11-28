# Auto retry giliran setelah error transient

## Ringkasan

Ketika satu giliran chat berakhir karena error yang sifatnya sementara (mis. `user concurrency limit exceeded`),
Fungu menjalankan ulang **input user yang sama** otomatis setelah 5 detik, lalu 10 dan 20 detik. Tidak ada pesan
baru yang ditambahkan: percobaan ulang memakai perintah `editUserQuery` yang sudah dipakai untuk edit/retry
(rewind branch + kirim ulang teks, attachment, dan kutipan asli). User melihat hitung mundur di atas banner error
dan bisa membatalkan, atau menekan **Retry** untuk mengulang sekarang.

Fitur ini milik Fungu dan hidup di renderer (`packages/ui/src/auto-retry`), di atas jalur retry v4 upstream.
Tidak ada perubahan protokol, skema DB, atau kebijakan retry adapter/core.

## Mengapa mengirim ulang input yang sama (bukan prompt "continue")

- Adapter mengirim ulang `messages` yang identik saat retry (`runner-stream.ts`), dan breakpoint cache
  (`finalizeLatestNonSystemMessageCacheControl` di `runtime/helpers/provider-request-messages.ts`) dipasang pada
  pesan non-system terakhir. Mengulang input yang sama membuat array pesan sama persis, breakpoint tetap di titik
  yang sama, dan prefix percakapan yang sudah ter-cache tetap terbaca.
- Menambah pesan user baru ("continue") menggeser breakpoint ke pesan itu, menambah token tail yang belum
  ter-cache, dan meminta model melanjutkan sisa stream yang gagal — bukan mengulang giliran. Biaya lebih besar
  dan hasilnya lebih tidak pasti.
- `editUserQuery` melakukan rewind ke pesan user lalu mengirim ulang teks aslinya, jadi transkrip tetap punya
  satu baris pesan user (tidak ada duplikat) dan attachment/kutipan ikut terkirim ulang.

## Pemilik state

| State                              | Pemilik                                                       | Pembaca                 |
| ---------------------------------- | ------------------------------------------------------------- | ----------------------- |
| Error terminal giliran, fase sesi  | `snapshot.control.lastError` / `control.phase` (proyeksi CLI) | hook auto-retry, banner |
| Baris pesan user yang bisa diulang | `snapshot.rows.window` (proyeksi CLI)                         | hook auto-retry         |
| Jadwal retry + jumlah percobaan    | `useAutoRetryFailedTurn` (memori renderer, per pane)          | `AutoRetryNotice`       |
| Teks hitung mundur                 | `AutoRetryNotice` (tick lokal 1 detik)                        | —                       |

Tidak ada state yang dipersistensikan dan tidak ada jalur tulis kedua: eksekusi tetap lewat perintah CLI
`editUserQuery`.

```text
control.lastError (transient) + phase="error" + !canStop
  + baris userInput terakhir origin="realUser" canEdit + queue kosong
        │
        ▼
useAutoRetryFailedTurn ── 5s ──▶ handleEdit(row, teks asli, attachments, "preserve", quotes)
        │  10s ──▶ …            └─▶ editUserQuery (rewind + resend identik)
        │  20s ──▶ berhenti
        ▼
phase running → completedSuccess → hitungan direset
```

## Aturan perilaku

1. **Syarat aktif** (semua harus benar): sesi live dan dimiliki pane ini; `phase === "error"`; `!canStop`;
   `retryActionsEnabled` (bukan read-only / selection side chat); antrean input kosong; `apiRetry` null; engine
   bukan `claude-cli`; dan ada baris `userInput` `origin === "realUser"` terakhir dengan `actions.canEdit === true`.
2. **Error yang diulang** (transient): `attribution.retryable === true`; atau kode `model_rate_limited`,
   `model_request_timeout`, `model_request_failed` dengan alasan network/server/overloaded; atau business code
   `3008/3009/3010`, `1302/1303/1305`; atau HTTP 429/5xx; atau pola pesan concurrency/rate limit/busy/timeout/
   ECONNRESET.
3. **Error yang tidak diulang**: auth (`provider_not_configured`, 401/403), `model_not_found`,
   `model_config_missing`, `invalid_model_request`, `model_context_exceeded`, `model_request_cancelled`,
   `fungu.claude.loginRequired`, `fungu.claude.quotaExhausted` (ditangani banner lanjut otomatis,
   lihat [claude-quota-continue.md](claude-quota-continue.md)), `fault.runtime.hookBlocked`, kode kuota
   jangka panjang (`1113`, `1261`, `1304`, `1308`, `1309`, `1310`, `1311`, `1313`, `insufficient_quota`),
   dan error baca konfigurasi request-verification yang sudah punya alur manual sendiri.
4. **Jadwal**: 5s → 10s → 20s, maksimum 3 percobaan per tanda tangan error (`sessionId + code + message`).
   Total ±35 detik, masih di dalam TTL prompt cache, sehingga tiap percobaan murah. Setelah habis, rantai berhenti
   dan banner error tetap tampil dengan tombol **Retry**.
5. **Reset**: giliran berikutnya sukses, tanda tangan error berubah, ganti sesi, user stop, user menutup banner,
   atau ACK perintah ditolak. Error yang sudah dibatalkan atau habis tidak dijadwalkan lagi sampai ada giliran
   sukses/error baru.
6. **Batalkan dan ulang sekarang**: tombol **Batalkan** menghentikan timer dan menandai tanda tangan error ini
   tidak diulang. Tombol **Retry** pada banner menjalankan percobaan ulang saat itu juga.
7. **Tanpa duplikasi**: retry memakai baris user terakhir dan teks sebelum `epilogueStart` (tanpa catatan engine),
   jadi tidak ada pesan user kedua dan tidak ada kehilangan attachment/kutipan.
8. **Di background**: timer tetap berjalan saat jendela desktop di-hide ke tray (renderer tetap hidup). Chromium
   dapat menunda timer halaman tersembunyi, jadi retry bisa datang lebih lambat dari 5 detik; perilakunya tetap
   benar.

## Batasan versi ini

- Engine `claude-cli` belum ikut: jalur Claude belum punya rewind/retry kanonik, jadi retry otomatis dilewati.
- Hanya untuk error sesi yang tampil sebagai banner error generik. Error yang digantikan banner lain
  (mis. model tidak tersedia) atau banner kuota Start Plan mengikuti alurnya masing-masing; untuk
  concurrency Start Plan runtime sudah mencoba 1s dan 2s sebelum menampilkan banner upgrade.
- Tidak ada sakelar di Pengaturan; perilaku selalu aktif dan bisa dibatalkan per error.
- Kebijakan retry adapter/core upstream (termasuk `3008` yang sengaja non-retry di chat utama) tidak diubah.

## Skenario uji

E2E: `packages/desktop/test/e2e/conversation-session/runtime/manual-review/pending/conversation-session-auto-retry-transient-error.test.ts`.

1. Giliran gagal dengan concurrency limit → hitung mundur tampil, setelah 5 detik retry jalan, giliran kedua sukses,
   transkrip tetap punya satu baris pesan user, banner hilang.
2. Tekan **Batalkan** → tidak ada percobaan ulang berikutnya dan banner tetap.
3. Tiga kegagalan berurutan → hitung mundur berhenti, banner tetap dengan tombol **Retry**; menekannya menjalankan
   satu percobaan lagi.
4. Error yang tidak transient (mis. kuota habis atau context exceeded) → tidak ada hitung mundur.
5. Jendela di-hide ke tray saat hitung mundur berjalan → retry tetap terjadi (mungkin lebih lambat).
