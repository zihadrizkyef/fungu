# Batas auto-compact

> Fitur Fungu. Berlaku untuk semua engine: runtime ZCode (semua provider di dalamnya, termasuk "Claude Agent") dan mesin luar (Claude CLI, opencode, Qwen CLI).

## Masalah

Model dengan jendela konteks 1M baru dipadatkan saat jendela hampir penuh. Setiap giliran mengirim ulang konteks sebesar itu, sehingga token dan kuota boros.

## Aturan

1. Satu setelan: `AppSettings.externalEngineAutoCompactTokens` (nama lama dipertahankan agar setelan tersimpan tidak hilang), pemilik Host. Pilihan: 100k, 200k, 300k, **400k (default, "Auto")**, 500k, 600k, 800k, 1M, dan "Ikuti mesin" (`0`).
2. Bisa dipilih di Pengaturan → Perilaku Agent dan di panel Context pada chat (baris **Auto-compact at**). Keduanya membaca dan menulis setelan yang sama.
3. Batas hanya **menurunkan** ambang. Model dengan jendela lebih kecil tetap memakai ambangnya sendiri. `contextWindow` tidak diubah, jadi anggaran output tetap.
4. "Ikuti mesin" = Fungu tidak mencampuri.
5. Perubahan berlaku pada sesi yang sedang hidup mulai pesan berikutnya.
6. Panel Context memakai `min(jendela model, batas)` sebagai pembagi. Pilihan yang nilainya sudah terlampaui pemakaian sekarang ditandai "Akan langsung meringkas".

## Penerapan per engine

| Engine | Cara | Kapan memadatkan |
| --- | --- | --- |
| Runtime ZCode | `getAutoCompactThreshold` = `min(ambang model, batas)`; ambang microcompact diturunkan dari angka yang sama | di antara langkah model, termasuk di tengah giliran |
| Claude CLI | env `CLAUDE_CODE_AUTO_COMPACT_WINDOW` pada proses `claude` (menang atas `/autocompact` milik user) | oleh CLI sendiri |
| opencode, Qwen CLI (lapisan ACP) | descriptor menyebut `compactCommand`; sesi ACP mencatat `used` dari `usage_update` | sebelum prompt berikutnya, bila `used` ≥ batas |

Alasan opencode dan Qwen tidak memakai knob bawaan: opencode hanya punya `compaction.buffer` dan Qwen hanya pecahan jendela; keduanya tidak bisa menyatakan batas token tanpa menimpa konfigurasi user.

Batasan:

- Claude CLI: env hanya dibaca saat proses mulai, jadi proses dimatikan lalu dibuka lagi dengan `--resume` pada pesan berikutnya. Bila masih ada pekerjaan background atau giliran berjalan, proses lama dipertahankan dan nilai baru berlaku setelah proses itu berganti.
- ACP: satu giliran yang sangat panjang bisa melewati batas. Teks balasan perintah compact tidak masuk transkrip; Stop selama pemadatan membatalkan giliran; pemadatan gagal hanya dicatat di log. Setelah app dibuka ulang, pemakaian baru diketahui sejak `usage_update` pertama.

## Alur

```
Pengaturan / panel Context → AppSettings (Host)
  ├─ session/requestRuntimePreferences       → nilai awal sesi
  └─ workspace/updateAutoCompactPreferences  → nilai terbaru di proses CLI (semua sesi)
CLI: resolveAutoCompactTokens() = nilai terbaru ?? nilai awal
  ├─ runtime ZCode: config.compact.resolveMaxThresholdTokens
  └─ mesin luar: ExternalEngineControllerDeps.autoCompactTokens()
```

Host lama atau CLI tanpa Host tidak mengirim nilai = "Ikuti mesin".

## Penerimaan

- Runtime ZCode: model 1M dengan batas 400k memadatkan di 400k; model 200k tetap di ambangnya sendiri; "Ikuti mesin" tidak mengubah ambang; ambang microcompact ikut turun.
- Nilai yang diganti saat sesi hidup dipakai pada pengecekan berikutnya.
- Claude CLI: proses sesi baru membawa env sesuai pilihan; setelah diganti, pesan berikutnya memakai proses baru dengan nilai baru.
- ACP: dengan `used` di atas batas, `compactCommand` dikirim sebelum prompt user; di bawah batas tidak.
- Panel Context: dropdown tampil, memilih nilai mengubah pembagi, tema terang dan gelap terbaca.
- Uji otomatis: `pnpm --dir apps/zcode-cli/packages/bootstrap exec vitest run tests/external-engine-auto-compact.test.ts`.
