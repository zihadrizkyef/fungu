# auto-retry (UI)

Fungu: auto retry giliran setelah error transient ([spec](../../../../docs/fungu/auto-retry-error.md)).

- `isAutoRetryableError`: keputusan retryable. Hanya kegagalan sementara (concurrency/rate limit,
  network, timeout, 5xx, provider overloaded). Auth, model hilang, konteks terlampaui, pembatalan,
  kuota jangka panjang, `fungu.claude.loginRequired`, dan error baca konfigurasi request-verification
  tidak diulang.
- `AUTO_RETRY_DELAYS_MS` / `AUTO_RETRY_MAX_ATTEMPTS`: 5s, 10s, 20s (tiga percobaan). Rantai selesai
  ±35 detik supaya masih di dalam TTL prompt cache.
- `useAutoRetryFailedTurn`: pemilik tunggal timer dan jumlah percobaan. Menjadwalkan ulang giliran
  yang gagal saat `phase === "error"`, berhenti saat giliran sukses, tanda tangan error berubah,
  user membatalkan/menutup banner, antrean tidak kosong, atau perintah retry ditolak.
- `AutoRetryNotice`: baris hitung mundur + tombol Batalkan. Tampilan saja; tick 1 detik hanya
  me-render komponen ini, bukan SessionPane.

Invariants: eksekusi tetap lewat perintah CLI `editUserQuery` (rewind + kirim ulang input asli) yang
dikirim pemanggil, jadi tidak ada pesan user duplikat dan prefix prompt cache tetap terpakai. Tidak
ada state yang dipersistensikan dan tidak ada jalur tulis kedua.
