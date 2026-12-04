# Kuota langganan Claude di popover context composer

> **Sebagian digantikan** oleh [kuota-claude-akun.md](kuota-claude-akun.md) (2026-12-04): sumber utama kuota kini getter `/usage` level akun, bukan snapshot sesi. Aturan 3 (syarat tampil) dan 6 (tanpa jalur kedua) berubah; alur `rate_limit_event` → snapshot di bawah tetap ada sebagai cadangan.

## Ringkasan

Popover context di atas input chat (trigger lingkaran di samping model selector, komponen
`ChatContextUsage`) saat ini menampilkan kuota GLM ("Context windows", "Average cache hit rate",
"Today's balance"). Fitur ini menambahkan section kuota langganan Claude — jendela **5 jam** dan
**mingguan** — pada slot yang sama, saat model aktif berasal dari Claude CLI (`claude-cli`).

Angka yang ditampilkan adalah **persen terpakai** (utilization), bentuk asli data dari CLI Claude,
bukan sisa kuota seperti meter GLM. Tiap meter menampilkan label jendela, `terpakai%` (mono,
foreground) dengan `reset <waktu>` di kanan baris yang sama (ui-xs, subtle), lalu bar yang
lebar-nya mengikuti persen terpakai (makin penuh = makin hampir habis). Baris nilai sengaja satu
baris + truncate: di kolom selebar 140px, membiarkan teks reset membungkus membuat dua meter
saling tidak sejajar.

Fitur ini bagian dari Langganan Claude (lihat [claude-subscription.md](claude-subscription.md)):
tidak ada panggilan HTTP baru, tidak membaca token atau data akun, dan tidak mengubah protokol
desktop upstream — hanya field additive pada event/proyeksi v4 yang sudah ada.

## Sumber data dan pemilik state

CLI `claude -p --output-format stream-json` memancarkan baris `rate_limit_event`:
`rate_limit_info.unifiedWindows.five_hour` / `seven_day` berisi `utilization` (0–1) dan
`resetsAt` (unix detik), plus `rate_limit_info.status` (`allowed` / `allowed_warning` /
`rejected`). Parser Fungu sudah memetakan baris ini ke kind `"quota"`
(`packages/shared/src/claude-cli/parser.ts`), sebelumnya tidak dikonsumsi siapa pun.

Pemilik state tunggal: **session usage state** yang diproyeksikan CLI (`ProductProjection`).
Tidak ada salinan state kedua di service atau UI; UI membaca lewat snapshot v4 yang sudah ada.

```text
claude CLI (rate_limit_event, NDJSON)
 └─ ClaudeChatSession.handleLine — ekstraksi murni readClaudeQuota() (packages/shared/claude-cli)
     └─ ModelComplete payload.claudeQuota  (event journal → ikut terpersist, replay restore otomatis)
         └─ ProductProjection.onModelComplete → snapshot.usage.claudeQuota (v4 snapshot/delta)
             └─ ConversationComposer → V4ComposerToolbar → ChatContextUsage
                 └─ ChatClaudeQuotaPanel (packages/ui/chat-input-toolbar)
                     saat provider aktif = claude-cli dan data ada
```

Kuota hanya diperbarui saat/after giliran Claude berjalan (CLI memancarkan event per giliran).
Kuota adalah fakta per sesi: sesi lama yang belum pernah menjalankan Claude tidak menampilkan
section; setelah restore, data kembali lewat replay event journal tanpa penyimpanan tambahan.

## Aturan perilaku

1. **Meter terpakai**: angka = utilization ter-clamp 0–100; bar lebar = persen terpakai.
   Warna bar naik level mendekati habis: normal (<80%), peringatan (≥80%), habis (100% atau
   `status === "rejected"`).
2. **Reset time**: dari `resetsAt` (ISO), diformat dengan helper reset-time yang sama dipakai
   meter GLM (adaptif: jam hari ini, atau tanggal). Tanpa `resetsAt` → hanya persen.
3. **Syarat tampil**: provider aktif `claude-cli` **dan** `usage.claudeQuota` ada pada snapshot
   sesi. Sebelum ada event kuota (belum pernah memakai Claude di sesi itu) section tidak tampil.
4. **Kuota terbaru menang**: beberapa `rate_limit_event` dalam satu giliran → yang terakhir
   dipakai. Event tanpa jendela yang dikenali → tidak mengubah kuota terakhir.
5. **Section GLM tidak berubah**: section Coding Plan / Today's balance tetap perilaku upstream;
   keduanya sudah ter-filter per provider sehingga tidak muncul bersamaan dengan section Claude.
6. **Tanpa jalur kedua**: tidak ada polling HTTP kuota Claude, tidak ada state kuota di UI store.
   Satu jalur tulis: `ModelComplete` payload → proyeksi → snapshot.

## Implementasi

- `packages/shared/src/claude-cli/contract.ts` + `chat.ts` + `index.ts` — tipe
  `ClaudeQuotaWindow`/`ClaudeQuotaSnapshot` dan fungsi murni `readClaudeQuota(raw)` (pola
  `kuotaDariEvent` dari branch arsip `arsip/fungu-2026-11-24`).
- `apps/zcode-cli/packages/contracts/src/events/session.events.ts` —
  `ModelCompletePayload.claudeQuota?` (additive, opsional).
- `apps/zcode-cli/packages/bootstrap/src/claude-cli-runtime/claudeChatSession.ts` — simpan kuota
  terakhir dari event kind `"quota"` (juga saat belum ada giliran aktif), lampirkan ke
  `ModelComplete` di akhir giliran.
- `apps/zcode-cli/packages/bootstrap/src/zcode-protocol-v4/product-projection.ts` —
  `onModelComplete` meneruskan `claudeQuota` ke patch `usage`.
- `packages/shared/src/zcode-protocol-v4/snapshot.ts` — `sessionUsageStateSchema` + field
  `claudeQuota` opsional (additive; klien lama mengabaikan).
- `packages/ui/src/claude-subscription/ClaudeSubscriptionQuota.tsx` — panel + meter; dipasang di
  `contextUsage.tsx` (slot section kuota), prop diteruskan dari `V4ComposerToolbar.tsx`.
- i18n `chat.claudeQuota.*` di kelima locale (`en-US` base; `zh-CN`, `ja-JP`, `ko-KR`, `ru-RU`).

## Skenario penerimaan

1. Sesi Claude menjalankan satu giliran → hover lingkaran context menampilkan section
   "Langganan Claude" dengan meter 5 jam dan mingguan (persen terpakai + reset time).
2. Utilization mendekati habis (≥80% / `rejected`) → bar berubah warna sesuai level.
3. Sesi tanpa event kuota (belum pernah memakai Claude, atau sesi GLM) → section tidak tampil.
4. Model GLM aktif → popover identik dengan sebelumnya (section Claude tidak muncul).
5. Sesi Claude direstore → setelah replay, kuota terakhir tampil kembali tanpa fetch baru.
