# Lanjut otomatis saat kuota Claude kembali

## Ringkasan

Saat langganan Claude kena batas (5 jam, mingguan, atau Opus), giliran berhenti dengan error
`fungu.claude.quotaExhausted`. Fungu menampilkan banner berisi waktu reset dan checkbox
**"Lanjutkan otomatis saat kuota kembali"**. Bila dicentang, Fungu menjadwalkan satu giliran
lanjutan pada waktu reset; begitu kuota pulih, sesi melanjutkan sendiri tanpa user mengetik.

Fitur ini murni jembatan UI di atas kemampuan CLI yang sudah ada: proses `claude` tetap hidup
antar giliran, dan stream-json sudah mengirim `rate_limit_event` berisi `rate_limit_info.resetsAt`.
Tidak ada retry engine baru di runtime, tidak ada perubahan protokol, tidak ada skema DB baru.

## Temuan tentang Claude CLI

CLI reference resmi tidak menyediakan flag retry/antre/menunggu saat limit (`-p`, `--resume`,
`--max-turns`, dst. tidak menunggu batas langganan). Jadi perilaku "auto retry" Claude Desktop
tidak bisa diwarisi dari CLI; Fungu perlu memicu giliran lanjutan sendiri. Dua bahan yang sudah
tersedia dipakai sebagai sumber kebenaran:

- **Proses hidup**: pesan berikutnya cukup ditulis ke stdin proses `claude` yang sama, jadi
  "lanjut" bukan menerbitkan proses baru.
- **`rate_limit_event`**: parser Fungu sudah mengenali baris ini sebagai kind `quota`
  (`packages/shared/src/claude-cli/parser.ts`), tetapi sebelumnya dibuang. Kini dibaca
  `rate_limit_info.resetsAt` (epoch detik), `rateLimitType`, dan `status`.

Bila CLI kelak menambahkan retry/menunggu bawaan, lapisan jadwal ini bisa dilepas tanpa mengubah UI.

## Aturan perilaku

1. **Deteksi**: error giliran Claude dengan code `fungu.claude.quotaExhausted`. Code ini dibuat
   `classifyClaudeChatError` dari pola teks batas langganan (`usage limit`, `limit reached`,
   `5-hour`, `weekly`, `opus`, `out of extra usage`) atau dari `rate_limit_event` berstatus
   `rejected` yang punya waktu reset. Teks error mentah yang tidak memuat waktu reset tetap
   menghasilkan code ini tanpa waktu reset.
2. **Waktu reset** diambil berurutan: ISO/epoch di pesan error (classifier Fungu menulis ISO),
   `resetsAt` dari `rate_limit_event`, lalu pola teks CLI (`|<epoch>`, `resets at HH:MM`,
   `resets in Nh Nm`). Waktu di luar jendela wajar (lebih dari 60 detik ke belakang atau lebih
   dari 8 hari ke depan) dianggap tidak dikenal.
3. **Banner** tampil di bottom dock, di atas composer: judul menurut jenis batas, waktu reset,
   checkbox "Lanjutkan otomatis saat kuota kembali" (default tidak dicentang), tombol
   **Lanjutkan sekarang**, dan **X** untuk membatalkan.
4. **Jadwal**: bila dicentang, percobaan dijadwalkan `resetAt + 10 detik`; tanpa waktu reset,
   setiap 5 menit. Batas total menunggu satu rantai 12 jam (rantai = sejak episode kuota pertama
   sampai ada giliran sukses); setelah itu banner berhenti menjadwalkan dan hanya menyediakan
   tombol manual.
5. **Aksi lanjut**: satu giliran baru berisi instruksi tetap `CLAUDE_QUOTA_CONTINUE_PROMPT`
   (lanjut dari titik berhenti, jangan mengulang, jangan merangkum) dengan
   `source: { kind: "quotaResume" }` dikirim lewat perintah `sendText` (`requestedDelivery: "startNow"`, selection provider
   `claude-cli` dengan model/effort/mode dari konfigurasi sesi). Permintaan asli sudah ada di
   konteks CLI, jadi satu baris ini cukup dan tidak menduplikasi pesan user sebelumnya.
6. **Gagal lagi**: bila giliran lanjutan tetap kena kuota, banner tetap tampil dan jadwal dihitung
   ulang dari error baru (reset baru, atau +5 menit). Bila giliran sukses, status dibersihkan.
7. **Reset**: giliran sukses, error berganti ke non-kuota, user menghapus centang / menutup banner,
   ganti sesi, atau batas 12 jam. Jendela kuota baru (waktu reset berubah) memunculkan banner lagi
   walau sebelumnya ditutup.
8. **Tidak tumpang tindih** dengan auto retry 5s/10s/20s: code `fungu.claude.quotaExhausted`
   masuk daftar non-retryable di `packages/ui/src/auto-retry/retryPolicy.ts`.
9. **Banner disembunyikan saat giliran berjalan**, termasuk giliran lanjutan yang baru dikirim;
   status menunggu hanya relevan ketika sesi terhenti.
10. **Satu popup untuk satu fakta**: error proyeksi yang sama juga mengemudikan banner error
    generik (`ChatErrorBanner` di composer), sehingga tanpa aturan ini user melihat dua notifikasi
    sekaligus saat kuota habis. Selama error ber-code `fungu.claude.quotaExhausted` dan sesi memakai
    langganan Claude (predikat `usesClaudeSubscriptionQuota`), banner khusus dianggap mengambil alih
    error itu dan banner generik tidak menampilkan fakta yang sama — pola yang sama dengan
    `quotaBanner.takesOverError` milik banner kuota model. Menutup (X) banner khusus tidak
    memunculkan kembali banner generik: menutup berarti user tidak ingin melihat notifikasi itu.
    Error non-kuota tetap memakai banner generik seperti biasa (aturan 7).
11. **Tanpa bubble**: baris user bersumber `quotaResume` tampil sebagai penanda tipis
    "Limit reset · jam" (jam = saat giliran dikirim), bukan bubble. Teks instruksi
    tidak bisa diedit, tidak masuk navigator pertanyaan, dan tidak menjadi bahan judul di Claude CLI.
    Berlaku sama untuk Claude Agent dan Claude CLI, saat live maupun setelah sesi dibuka ulang.
    Bila lanjutan gagal karena login, kirim ulang setelah login tetap membawa sumber yang sama.

## Pemilik state

| State                      | Pemilik                                                        | Pembaca                      |
| -------------------------- | -------------------------------------------------------------- | ---------------------------- |
| Waktu reset + status kuota | `ClaudeChatSession` (memori proses CLI, per giliran)           | classifier saat `finishTurn` |
| Code + pesan error kuota   | proyeksi CLI (`snapshot.control.lastError`)                    | hook, banner                 |
| Centang, jadwal, percobaan | `claudeQuotaContinue` store (memori renderer, per `sessionId`) | banner                       |
| Timer                      | `useClaudeQuotaContinue` (hidup selama pane ter-mount)         | —                            |

Tidak ada persistence: menutup aplikasi menghentikan jadwal dan tidak ada pesan yang dikirim
tanpa sepengetahuan user. Tidak ada jalur tulis kedua — pengiriman tetap perintah CLI `sendText`.

```text
rate_limit_event ──▶ ClaudeChatSession.lastQuotaInfo
result gagal ──▶ classifyClaudeChatError ──▶ TurnError(quotaExhausted, ISO reset)
                                                │
                            control.lastError ──▶ useClaudeQuotaContinue
                                                │  checkbox → store per sesi
                                                │  timer = resetAt + 10s (atau 5 menit)
                                                ▼
                                      sendText(instruksi, source: quotaResume)
                                                ▼
                                    ClaudeChatSession.admitPrompt → stdin
```

## Batasan versi ini

- Hanya kuota langganan Claude. Kuota Coding Plan/ZCode tetap memakai banner kuota provider.
- Jadwal hidup selama aplikasi berjalan; menutup aplikasi membatalkan jadwal (tidak ada job Host).
- Instruksi lanjut tetap tersimpan sebagai pesan user di transkrip (model butuh satu input untuk
  memulai giliran). Halaman share publik tidak membawa `source`, jadi di sana teksnya masih terlihat.
- Jawaban yang terpotong tidak disambung dari kata terakhir; model memulai respons baru dari konteks.
- Sesi berisi `quotaResume` yang dibuka di versi lama menampilkan baris itu sebagai "tidak terbaca".
- Bila CLI tidak memberi waktu reset dan teks error juga tidak memuatnya, Fungu hanya bisa
  memeriksa tiap 5 menit (maks 12 jam).

## Pembawa sumber

`source` memakai kontrak [ConversationInputSource](../../apps/zcode-cli/docs/design/v2/conversation-input-source.md).
Claude Agent lewat runtime ZCode, yang sudah membawanya. Claude CLI dulu tidak meneruskan intent ke
`TurnStarted` maupun pesan tersimpan; `externalSourcedIntent` di `external-engine/transcript.ts`
kini meneruskannya untuk input bersumber. opencode tidak punya capability `quota`, jadi tidak pernah
mengirim `quotaResume`.

## Skenario uji

CLI: `apps/zcode-cli/packages/bootstrap/tests/claude-chat-quota.test.ts` (3 kasus: reset dari
`rate_limit_event`, reset dari epoch di teks error, dan proses tetap hidup sehingga pesan continue
memulai giliran baru). UI: `packages/ui/test/browser/manual-review/pending/claude-quota-continue.fixture.tsx`.

1. Kuota 5 jam habis → banner tampil dengan waktu reset; centang → status menunggu muncul.
2. Waktu reset lewat → satu giliran "continue" terkirim otomatis, banner hilang saat giliran jalan.
3. Giliran lanjutan sukses → status centang dibersihkan.
4. Giliran lanjutan gagal karena kuota lagi → banner tetap dan jadwal dihitung ulang.
5. Hapus centang atau klik X → tidak ada pengiriman otomatis berikutnya.
6. Error non-kuota (login, proses mati) → banner kuota hilang, alur error biasa berjalan.
7. CLI tanpa waktu reset → banner menyebut pemeriksaan tiap 5 menit.
8. Kuota habis → hanya banner kuota khusus yang tampil; banner error generik tidak ikut muncul
   (regresi: dua popup sekaligus), termasuk setelah banner khusus ditutup user.
9. Lanjut (otomatis atau tombol) → penanda tipis dengan jam, tanpa bubble; tetap begitu setelah sesi
   dibuka ulang, untuk Claude Agent dan Claude CLI.
