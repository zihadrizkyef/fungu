# Referensi kode: repo opencode

> Bukan fitur Fungu. Catatan untuk agen: ada salinan lokal repo [anomalyco/opencode](https://github.com/anomalyco/opencode) yang boleh dibaca sebagai **contoh kode** (hanya dibaca, jangan disalin mentah-mentah; cek lisensi bila menyalin). Dicatat 2026-12-15.

## Lokasi

- Folder: `D:\Dev\Claude\Projects\opencode-ref` (di luar repo Fungu, supaya tidak ikut commit). Sibling dari `Fungu`.
- Versi yang dibaca: branch `dev`, commit `c7a2088e690b9460fccf540d034459374ad74c25` (2026-12-14), clone dangkal (`--depth 1`).
- Folder ini **hanya-baca**: jangan edit, jangan jalankan `pnpm install` atau skrip build di dalamnya (kode tak tepercaya). Cari dengan Grep/Glob/Read saja.

Belum ada di laptop lain? Clone di folder yang sama dengan `Fungu`:

```bash
git clone --depth 1 https://github.com/anomalyco/opencode D:/Dev/Claude/Projects/opencode-ref
```

Perbarui (bila perlu versi terbaru): `git -C D:/Dev/Claude/Projects/opencode-ref pull --depth 1`, lalu perbarui commit di atas.

## Peta file yang berguna

Semua path relatif ke `opencode-ref/`.

### Claude sebagai model (acuan [claude-sebagai-model.md](claude-sebagai-model.md))

| Topik | File |
| ----- | ---- |
| Spec perilaku provider (nama, login, tool, setting yang dimatikan) | `specs/v2/claude-agent-provider.md` |
| Folder provider | `packages/core/src/plugin/provider/claude-agent/` |
| Daftar provider lain (pola `ChatGPT`, Copilot, Ollama, dll.) | `packages/core/src/plugin/provider/` |
| `LanguageModel` AI SDK yang membungkus SDK Claude | `.../claude-agent/language-model/claude-agent-language-model.ts` |
| Stream Claude → stream part AI SDK | `.../language-model/convert-claude-stream.ts` |
| Pesan AI SDK → pesan Claude | `.../language-model/convert-to-claude-message.ts` |
| System prompt dan instruksi | `.../language-model/system-prompt.ts`, `.../claude-agent/instructions.ts` |
| Usage/token | `.../language-model/usage.ts` |
| Pendaftaran model ke AI SDK (hook `sdk`) | `.../claude-agent/aisdk.ts` |
| Opsi `query()` SDK (tool dimatikan, setting dimatikan, `pathToClaudeCodeExecutable`) | `.../claude-agent/claude/query-options.ts` |
| Sesi/proses `claude` (mulai, restart saat tool berubah) | `.../claude/session.ts`, `.../claude/sessions.ts`, `.../claude/io.ts` |
| Cek status binary dan login (`claude auth`) | `.../claude/probe.ts`, `.../claude/status.ts`, `.../claude/accounts.ts` |
| Metode login (hanya mencatat pilihan, token tak pernah dibaca) | `.../claude-agent/integration.ts` |
| Tool opencode diberikan ke Claude (server MCP in-process), tool ditahan lalu hasil dikirim balik | `.../claude-agent/tools/server.ts`, `tools/pending.ts`, `tools/result.ts`, `tools/hooks.ts`, `tools/names.ts` |
| Sinkron riwayat saat ganti model (catch-up, checkpoint, fingerprint) | `.../claude-agent/sync/` |
| Web search lewat Claude | `.../claude-agent/websearch.ts`, `.../claude/websearch.ts` |
| Klasifikasi error | `.../language-model/claude-agent-error.ts` |

### Protokol dan klien lain

| Topik | File |
| ----- | ---- |
| Server ACP (`opencode acp`, SDK `@agentclientprotocol/sdk`, stdio) | `packages/cli/src/commands/handlers/acp.ts`, `packages/cli/src/acp/agent.ts`, `packages/cli/src/acp/` |
| Klien MCP | `packages/core/src/tool/mcp.ts`, `packages/schema/src/config/mcp.ts` |
| Lapisan model netral provider (`@opencode/ai`) | `packages/ai/` (README, `src/protocols/anthropic-messages.ts`) |
| Subagent / tool task | cari `task` di `packages/core/src/tool/` |

## Catatan penggunaan

- Konsep, bukan salinan: runtime ZCode memakai paket `ai` v6; opencode memakai spesifikasi `LanguageModel` miliknya. Cocokkan versinya dulu (risiko R1 di [claude-sebagai-model.md](claude-sebagai-model.md)).
- Perbedaan arsitektur: opencode **hanya** punya jembatan agent luar untuk Claude; provider lain berupa panggilan API. Fungu punya jembatan mesin luar generik (`external-engine/`). Jangan mencampur keduanya.
- Bila file di atas pindah di versi baru, cari ulang dengan `Grep` pada kata `claude-agent` di `packages/core/src/plugin/provider/`.
