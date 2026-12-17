# Indikator token Claude di popover context composer

## Ringkasan

Saat provider aktif adalah `claude-cli`, popover context di atas input chat (trigger lingkaran di
samping model selector, komponen `ChatContextUsage`) harus menampilkan pemakaian token Claude:
`used/total` dari jendela konteks model, bar pemakaian, dan persentasenya. Ini bagian dari
Langganan Claude ([claude-subscription.md](claude-subscription.md)); indikator kuota langganan
(5 jam/mingguan) adalah section terpisah di popover yang sama ([kuota-claude.md](kuota-claude.md)).

## Akar masalah

CLI `claude -p --output-format stream-json` sudah mengirim pemakaian token di baris `result`
(`result.usage`) dan adapter Fungu sudah meneruskannya lewat event `ModelComplete`. Namun
proyeksi v4 hanya membentuk `snapshot.usage.contextWindow` bila `maxTokens` diketahui:

```text
onModelComplete: maxTokens = payload.contextWindow ?? contextWindowState.maxTokens
                 maxTokens === null → usage.contextWindow = null
```

`ModelComplete` dari sesi Claude tidak mengirim `contextWindow`, dan model Claude bukan model
registry sehingga tidak ada context window yang di-seed saat sesi dibuat. Akibatnya
`taskUsage` di `V4ComposerToolbar` selalu `null`, `getRenderableTaskUsage` mengembalikan `null`,
dan indikator token tidak pernah dirender — hanya section kuota Claude yang tampil.

Selain itu `result.usage.input_tokens` dari CLI **tidak** memuat cache read/write, sedangkan
meter konteks v4 membaca `usage.inputTokens` sebagai seluruh jendela input (semantik usage
Anthropic di AI SDK v6). Menjumlahkan `input_tokens + output_tokens` saja akan menghasilkan angka
jauh lebih kecil dari konteks sebenarnya.

### Bug: used melebihi total (2.7M/1M)

`result.usage` menjumlahkan usage **semua panggilan API** dalam satu giliran. Giliran agentik
dengan banyak tool membaca ulang cache yang sama di tiap panggilan, jadi `cache_read` terhitung
berkali-kali dan `used` bisa jauh melewati jendela model. Isi konteks yang sebenarnya adalah usage
**panggilan model utama terakhir** (`message.usage` pada baris `assistant` terakhir, tanpa
`parent_tool_use_id`). `result.usage` hanya dipakai sebagai cadangan bila tidak ada baris
`assistant` pada giliran itu.

## Sumber data dan pemilik state

Baris `result` CLI juga membawa `modelUsage`, yaitu peta nama model → `contextWindow` (token).
Satu giliran bisa memuat model tambahan (subagent); model utama adalah entri yang paling banyak
mengonsumsi input, sehingga context window diambil dari entri tersebut.

```text
claude CLI (baris `result`, NDJSON)
 └─ readClaudeTurnResult — usage mentah + contextWindow dari modelUsage
     └─ ClaudeChatSession.finishTurn
         ├─ usage.inputTokens = input_tokens + cache_read + cache_creation (seluruh input)
         └─ ModelComplete payload.contextWindow = contextWindow
             └─ ProductProjection.onModelComplete → snapshot.usage.contextWindow
                 └─ V4ComposerToolbar.taskUsage → ChatContextUsage (indikator + popover)
```

Pemilik state tetap tunggal: session usage state pada snapshot v4. Tidak ada state kedua di
service/UI dan tidak ada panggilan tambahan ke CLI.

## Aturan perilaku

1. **Syarat tampil**: provider aktif `claude-cli` dan `snapshot.usage.contextWindow` sudah ada
   (setelah giliran Claude pertama). Sebelum itu indikator tidak dirender, sama seperti kuota.
2. **Angka used**: `input_tokens + cache_read_input_tokens + cache_creation_input_tokens +
output_tokens` dari **panggilan API utama terakhir** giliran itu (`readClaudeAssistantCallUsage`),
yaitu isi konteks yang dilihat model; bukan jumlah semua panggilan.
3. **Angka total**: `modelUsage[model utama].contextWindow` dari CLI, bukan konstanta di UI.
   Bila CLI tidak mengirim `modelUsage`, `contextWindow` tidak dikirim dan indikator tetap
   memakai state sebelumnya (tidak dikarang).
4. **Giliran tanpa data**: `result` error/tanpa usage tidak mengubah jendela maupun pemakaian;
   `ModelComplete` tetap dikirim dengan usage nol seperti sebelumnya.
5. **Bukan jalur kedua**: tidak ada perhitungan konteks di UI, tidak ada polling, tidak ada
   event usage baru; `ModelComplete` tetap satu-satunya sumber `usage`.

## Implementasi

- `packages/shared/src/claude-cli/chat.ts` — `readClaudeTurnResult` membaca
  `modelUsage[*].contextWindow` (entri dengan input terbesar) ke `ClaudeTurnResult.contextWindow`.
- `packages/shared/src/claude-cli/contract.ts` — field `contextWindow: number | null` (additive).
- `apps/zcode-cli/packages/bootstrap/src/claude-cli-runtime/claudeChatSession.ts` — melipat cache
  ke `usage.inputTokens` untuk `ModelComplete` dan meneruskan `contextWindow`.
- `apps/zcode-cli/packages/bootstrap/src/zcode-protocol-v4/product-projection.ts` — tidak
  berubah; sudah memproyeksikan `payload.contextWindow` ke `snapshot.usage.contextWindow`.
- `packages/ui/src/claude-subscription/claudeAgentProvider.ts` — `contextWindow` yang ditulis ke
  Registry untuk provider `claude-agent` = 1.000.000 (`CONTEXT_WINDOW`), hasil uji langsung CLI
  2.1.335 untuk alias opus, sonnet, dan haiku. Sebelumnya 200.000 dan itu salah. Entri Registry
  yang sudah tersimpan dengan 200.000 ikut ditulis ulang, karena `diffClaudeAgentModels` juga
  membandingkan `contextWindow` (bukan hanya level effort).

## Skenario penerimaan

1. Sesi Claude menjalankan satu giliran; popover context menampilkan `used/total` token dengan
   total = context window dari CLI (misalnya 1M), bukan 0 atau `null`.
2. `used` mencakup cache read/write, bukan hanya `input_tokens` mentah.
3. Giliran dengan subagent (dua entri `modelUsage`) memakai context window model utama.
4. `result` tanpa `modelUsage` tidak membuat indikator menampilkan total palsu.
6. Model `claude-agent` yang sudah ada di Registry dengan `contextWindow` 200.000 diganti ke
   1.000.000 saat sinkron berikutnya.
5. Sesi GLM/Coding Plan tidak berubah.

### Sinkron Registry sejak app start

Sinkron provider `claude-agent` (`useClaudeAgent`) dulu hanya jalan saat Pengaturan → Model dibuka,
sehingga entri lama 200k di `provider_config.json` bertahan walau konstanta sudah 1M. Hook kini juga
dipasang di `Root.tsx`, jadi Registry diperbarui otomatis tiap app dibuka (diverifikasi: 200k → 1M
tanpa membuka Pengaturan).
