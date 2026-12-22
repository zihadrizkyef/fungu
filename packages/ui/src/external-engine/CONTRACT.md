# external-engine (UI)

Fungu: registry UI untuk mesin luar ([spec](../../../../docs/fungu/mesin-luar-agnostik.md)). Hanya data statis dan predicate; tidak memegang status.

- Satu jembatan: semua mesin luar (Claude CLI, opencode) dibaca UI lewat registry ini, bukan jalur terpisah per mesin. Fitur mesin luar baru harus berlaku untuk kedua mesin; bila hanya satu, tambahkan capability dan jelaskan di spec.
- `EXTERNAL_ENGINE_UI_DESCRIPTORS`: descriptor per mesin (`providerId`, `capabilities`). Claude CLI: `effort`, `steer`, `quota`, `login`, `autoTitle`, `idleReap`. opencode: `effort` (per model), `idleReap`, `autoTitle` (fase D2). qwen-cli: `effort` (Q15), `quotaReactive` (Q16), `idleReap`, `autoTitle`.
- `AutoCompactLimitRow`, `formatAutoCompactTokens`: baris "Auto-compact at" di panel Context (docs/fungu/batas-auto-compact.md). Berlaku untuk semua engine termasuk runtime ZCode; tanpa status sendiri.
- `ChatEngineQuotaPanel`: panel kuota reaktif generik (capability `quotaReactive`, docs/fungu/qwen-cli.md §Galat) — proyeksi `snapshot.usage.engineQuota` (status habis + waktu reset), tanpa persen/polling/refresh. `quota` (proaktif, polling akun + lanjut otomatis) tetap capability Claude; `quotaReactive` tidak boleh menyalakan jalur Claude (`usesClaudeSubscriptionQuota`).
- `isExternalEngineProvider(providerId)`: `true` untuk provider yang dijalankan mesin luar.
- `externalEngineHas(providerId, capability)`: `false` untuk provider bukan mesin luar. Join point UI bertanya lewat capability, bukan membandingkan providerId konkret.
- `getExternalEngineDescriptor(providerId)`: descriptor atau `undefined`.
- `isExternalEngineModelValue(value)`: decode nilai model composer lalu cek providerId.
- Tipe `ExternalEngineModelReadiness` (`checking | ready | missing`) dan `ExternalEngineCapability` didefinisikan di `contract.ts`.
- `buildEngineThoughtOption({levels, currentValue, defaultLevel})`: satu-satunya pembuat kontrol effort mesin luar; level selalu dari engine, daftar kosong = `null`.
- `combineExternalEngineReadiness(values)`: gabungan kesiapan beberapa sumber model. `ready` bila ada yang ready; selain itu `checking` bila ada yang checking; selain itu `missing`.

Mengubah capability = perubahan perilaku; perbarui spec mesin terkait dan tabel di spec mesin luar agnostik.
