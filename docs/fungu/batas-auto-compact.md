# Batas auto-compact mesin luar

> Fitur Fungu. Berlaku untuk semua mesin luar (Claude CLI, opencode, Qwen CLI), lihat [mesin luar agnostik](mesin-luar-agnostik.md).

## Masalah

Model dengan jendela konteks 1M baru dipadatkan oleh mesinnya saat jendela hampir penuh. Setiap giliran mengirim ulang konteks sebesar itu, sehingga token dan kuota boros. Claude CLI punya batas atas auto-compact; Fungu menyediakannya untuk semua mesin luar.

## Aturan

- Pengaturan → Perilaku Agent → **Batas auto-compact mesin luar**. Pilihan: 100k, 200k, 300k, **400k (default)**, 500k, 600k, 800k, 1M, dan "Ikuti mesin".
- "Ikuti mesin" (nilai `0`) = Fungu tidak mencampuri; perilaku sama seperti sebelum fitur ini.
- Nilai dibaca saat runtime sesi dibuat atau dipulihkan dingin. Sesi yang sedang hidup memakai nilai lama.
- Batas yang lebih besar dari jendela model tidak berpengaruh: auto-compact bawaan mesin tetap bekerja lebih dulu.
- Tidak berlaku untuk model provider ZCode, termasuk "Claude Agent" (compaction-nya milik ZCode).

## Penerapan per mesin

| Mesin | Cara | Kapan memadatkan |
| --- | --- | --- |
| Claude CLI | env `CLAUDE_CODE_AUTO_COMPACT_WINDOW` pada proses `claude` (menang atas `/autocompact` milik user) | oleh CLI sendiri, termasuk di tengah giliran |
| opencode, Qwen CLI (lapisan ACP) | descriptor menyebut `compactCommand` (`/compact`, `/compress`); sesi ACP mencatat `used` dari `usage_update` | sebelum prompt berikutnya, bila `used` ≥ batas |

Alasan opencode dan Qwen tidak memakai knob bawaan: opencode hanya punya `compaction.buffer` (ruang sisa, berlaku untuk semua model) dan Qwen hanya pecahan jendela (`context.autoCompactThreshold`); keduanya tidak bisa menyatakan batas token tanpa tahu jendela model dan menimpa konfigurasi user.

Konsekuensi jalur ACP:

- Satu giliran yang sangat panjang bisa melewati batas; pemadatan terjadi di awal giliran berikutnya.
- Teks balasan perintah compact tidak masuk transkrip. Stop selama pemadatan membatalkan giliran.
- Pemadatan gagal = dicatat di log, prompt tetap dikirim.
- Setelah app dibuka ulang, pemakaian baru diketahui sejak `usage_update` pertama.

## Alur

```
Pengaturan (AppSettings.externalEngineAutoCompactTokens, pemilik: Host)
  → session/requestRuntimePreferences
  → zcode-cli createApp → ExternalEngineControllerDeps.autoCompactTokens
  → Claude: env proses | ACP: cek used sebelum session/prompt
```

Host lama atau CLI tanpa Host tidak mengirim nilai = "Ikuti mesin".

## Penerimaan

- Claude: proses `claude` sesi baru membawa env sesuai pilihan; "Ikuti mesin" tanpa env.
- ACP: dengan `used` di atas batas, `compactCommand` dikirim sebelum prompt user; di bawah batas tidak.
- Uji otomatis: `pnpm --dir apps/zcode-cli/packages/bootstrap exec vitest run tests/external-engine-auto-compact.test.ts`.
