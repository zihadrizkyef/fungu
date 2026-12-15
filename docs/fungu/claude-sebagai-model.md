# Claude sebagai model (bukan mesin terpisah)

> Fitur Fungu (rencana, belum dikerjakan; dicatat 2026-12-15). Peta file contoh kode: [referensi-opencode.md](referensi-opencode.md). Acuan konsep: provider `claude-agent` di repo opencode (`packages/core/src/plugin/provider/claude-agent/`, spec `specs/v2/claude-agent-provider.md`, dibaca 2026-12-15).

## Tujuan

Hari ini Claude di Fungu adalah **mesin luar**: [Claude CLI](claude-subscription.md) menjalankan agent-nya sendiri (tool, izin, subagent, riwayat milik `claude`), Fungu hanya tampilan depan. Fitur ini menambah jalur kedua: Claude sebagai **model biasa** di dalam agent ZCode.

Hasilnya:

- Model Claude muncul di pemilih model seperti provider lain dan bisa **ganti model di tengah sesi** (Claude ↔ GLM ↔ lainnya) dengan riwayat yang sama.
- Satu sistem tool, izin, dan subagent: milik runtime ZCode.
- Login tetap **langganan Claude lewat OAuth milik `claude`**; user tidak perlu API key.

## Kenapa mungkin (bukti kode)

- Runtime ZCode membuat model lewat Vercel AI SDK: `apps/zcode-cli/packages/adapters/src/model/model-execution.ts` (sekitar baris 296-370) punya `switch` provider (`openai`, `anthropic`, `openai-compatible`) yang mengembalikan `LanguageModel` dari paket `ai` (v6).
- opencode melakukan hal yang sama: `claude-agent/language-model/` adalah `LanguageModel` buatan sendiri (~1.000 baris) yang membungkus `@anthropic-ai/claude-agent-sdk`, didaftarkan lewat hook `sdk` (`aisdk.ts`).
- ZCode sudah punya tool Agent dengan override model (`core/src/tool/handlers/agent.ts`, `subagentModelOverride`), jadi subagent bisa memakai model Claude tanpa jalur khusus.

## Aturan yang tidak boleh dilanggar

1. **Tanpa API key.** Jalankan `claude` milik user (dicari di `PATH`, override lewat env). Fungu tidak membaca token/berkas login dan tidak membuat alur login sendiri; login tetap `claude auth login --claudeai` seperti di [claude-subscription.md](claude-subscription.md). Langganan, API key, dan akun cloud yang sudah dipakai `claude` tetap jalan, tapi Fungu tidak pernah memintanya.
2. **Tool Claude dimatikan, tool ZCode dipakai.** Claude diberi tool runtime ZCode lewat server MCP in-process. Saat Claude memanggil tool, panggilan **ditahan**, runtime ZCode mengeksekusinya (termasuk dialog izin dan mode Ask/Guarded/Full access), lalu hasilnya dikirim balik ke Claude. Bila tool ZCode tidak bisa diberikan, request **gagal**; tidak pernah jatuh balik ke tool bawaan Claude Code.
3. **Subagent wajib tetap bisa.** Prompt seperti "buat subagent haiku 5.5, cari tahu tentang X" harus menghasilkan subagent lewat tool Agent ZCode dengan model yang diminta (di opencode perilaku ini sudah terbukti jalan, dicek user 2026-12-15). Subagent berjalan sebagai sesi anak ZCode (panel/aktivitas subagent bawaan ZCode), bukan subagent internal Claude Code.
4. **Setting Claude Code tidak diwarisi.** Tidak membaca `~/.claude`, `.claude/`, `CLAUDE.md`, hooks, MCP, skills Claude. Auto compaction dan memori otomatis Claude dimatikan; compaction dan instruksi (AGENTS.md, skills) milik ZCode.
5. **Tanpa cabang per provider di kode bersama.** Ini jalur *provider* (model), bukan jalur mesin luar; jangan menyentuh registry `external-engine/` dan jangan menambah `if (provider === "claude-agent")` di kode bersama. Provider baru masuk lewat satu case di factory model + descriptor.
6. **Jalur `claude-cli` lama tetap ada** berdampingan sampai pengguna memutuskan lain. Tidak ada perubahan perilakunya.
7. Hanya desktop lokal (butuh menjalankan proses `claude`), sama seperti `claude-cli`.

## Yang hilang dibanding jalur mesin luar (harga yang diterima)

Subagent/hooks/skills/memori **milik Claude Code**, tool bawaan Claude Code, dan plan mode Claude Code tidak dipakai. Padanannya memakai fitur ZCode. Untuk pengalaman Claude Code utuh, pakai jalur `claude-cli`.

## Perilaku produk (rencana)

- Pengaturan → Model: entri provider **Claude Agent** dengan titik status (hijau = `claude` ada dan sudah login, kuning = perlu login, merah = tidak ditemukan), sakelar aktif, tombol Login/Periksa ulang, dan daftar model dari SDK dengan kotak centang. Pola sama seperti panel Langganan Claude.
- Pemilih model composer: grup **Claude Agent** terpisah dari grup **Claude** (mesin luar) agar jelas bedanya. Nama final grup diputuskan saat C5.
- Effort: dari `supportedEffortLevels` model, dikirim lewat opsi SDK.
- Kuota 5 jam/mingguan: memakai meter akun yang sudah ada ([kuota-claude-akun.md](kuota-claude-akun.md)); banner kuota habis memakai kode yang sama.

## Hal yang harus diverifikasi (risiko)

| # | Pertanyaan | Cara memastikan | Jawaban |
| --- | --- | --- | --- |
| R1 | Apakah `LanguageModel` buatan opencode cocok dengan spesifikasi `ai` v6 milik ZCode (`specificationVersion`, bentuk stream part)? | Probe C0: buat model kosong, jalankan satu prompt lewat `runModelTextRequest` | **Terjawab (C0, 2026-12-15): ya.** `ai` 6.0.193 + `@ai-sdk/provider` 3.0.10 menerima `specificationVersion: "v3"` dan stream part V3 persis seperti opencode; lolos lewat runner stream ZCode sampai `ModelStreamEvent`. Detail di Log. |
| R2 | Apakah SDK resmi memakai login langganan tanpa `ANTHROPIC_API_KEY`? Env anak harus dibersihkan seperti di `claude-subscription.md` | Probe C0 dengan profil terisolasi | **Terjawab (C0, 2026-12-15): ya.** Run nyata ke `claude` 2.1.335 yang sudah login: `system/init.apiKeySource = "none"`, jawaban benar, tanpa API key, env anak dibersihkan. Detail di Log. |
| R3 | Menahan panggilan tool di tengah stream lalu melanjutkan: apakah cocok dengan loop tool ZCode (`streaming-tool-coordinator`, `providerExecuted` filter)? | Baca `provider-tool-rounds/CONTRACT.md` dan `tool/executor`; prototipe C2 | - |
| R4 | Daftar tool ZCode berubah di tengah sesi: SDK tidak bisa menukar tool saat jalan (opencode me-restart proses `claude`) | Terima restart; ukur biayanya di C2 | - |
| R5 | Syarat penamaan SDK ("Claude Agent" boleh, "Claude Code" tidak sebagai nama produk) | Pakai nama "Claude Agent" di UI | - |
| R6 | Dependensi baru `@anthropic-ai/claude-agent-sdk` di zcode-cli: ukuran bundel, lisensi, dan perlakuan di build desktop/Web | Cek di C1 sebelum menambah dependensi | - |

## Papan kerja

Status: `todo` (C0 `done`). Satu task = satu sesi; baca spec ini dulu, kerjakan satu task, perbarui tabel dan Log. Buntu → `blocked` dengan alasan.

| ID | Task | Status | Bergantung | Risiko |
| --- | --- | --- | --- | --- |
| C0 | Probe: model Claude Agent minimal (satu prompt, tanpa tool) lewat factory model ZCode; jawab R1 dan R2 | done (2026-12-15; R1 dan R2 terjawab; gate `architecture:check` merah, lihat Log) | - | sedang |
| C1 | Kunci keputusan: dependensi SDK (R6), lokasi kode (`adapters/src/model/claude-agent/`), id provider, aturan nama; perbarui spec | todo | C0 | rendah |
| C2 | `LanguageModel` lengkap: stream teks/thinking/usage, tool ditahan dan dieksekusi runtime ZCode, restart saat daftar tool berubah (R3, R4) | todo | C1 | tinggi |
| C3 | Subagent: tool Agent dengan override model Claude berjalan sebagai sesi anak ZCode; tes skenario "buat subagent haiku, cari tahu X" | todo | C2 | sedang |
| C4 | Layanan status/login/daftar model di Host lokal (pola `claude-cli-service`; login lewat `claude auth login --claudeai`, tanpa baca token) | todo | C1 | sedang |
| C5 | UI: panel Pengaturan → Model, grup di pemilih model, effort, banner login/kuota | todo | C4 | sedang |
| C6 | Ganti model di tengah sesi (Claude Agent ↔ provider lain): riwayat, compaction, dan reasoning metadata tetap valid | todo | C2 | tinggi |
| C7 | Uji penerimaan jendela nyata (`pnpm dev:desktop:queue`): chat, izin, batal, subagent, ganti model, login; tutup dengan `pnpm dev:desktop:stop` | todo | C3, C5, C6 | sedang |

## Log

- 2026-12-15: dicatat dari analisis repo opencode (clone dangkal, hanya dibaca). Belum ada kode. Keputusan pengguna: subagent wajib tetap bisa (aturan 3); login lewat OAuth langganan tanpa API key (aturan 1).
- 2026-12-15 (C0, probe): **R1 dan R2 terjawab: keduanya ya.** Kode probe: `apps/zcode-cli/packages/adapters/src/model/claude-agent/` (`types.ts`, `convert-claude-stream.ts`, `claude-agent-language-model.ts`, `index.ts`) dan `apps/zcode-cli/packages/adapters/tests/claude-agent-language-model.test.ts`. Model menerima fungsi `query` lewat injeksi dan **tidak mengimpor SDK**: dependensi `@anthropic-ai/claude-agent-sdk` TIDAK ditambahkan ke `package.json`/lockfile (keputusan C1). Run nyata memuat SDK 0.3.347 dari folder sementara di luar repo (`npm i --omit=optional`), lewat env `FUNGU_CLAUDE_AGENT_PROBE_SDK=<folder>` (hanya untuk tes live; tanpa env itu tes live dilewati). Jalankan: `FUNGU_CLAUDE_AGENT_PROBE_SDK=<folder> pnpm --dir apps/zcode-cli/packages/adapters exec vitest run tests/claude-agent-language-model.test.ts`.
  - **R1 (ya).** `ai` 6.0.193 memakai `@ai-sdk/provider` 3.0.10; `LanguageModel` harus `specificationVersion: "v3"` (jalur lain menolak versi selain v3/v2). Bentuk stream part V3 sama dengan opencode: `stream-start`, `response-metadata {id, modelId}`, `text-start/delta/end` dan `reasoning-start/delta/end` (`id`, `delta`), `finish {finishReason: {unified, raw}, usage: {inputTokens: {total, noCache, cacheRead, cacheWrite}, outputTokens: {total, text, reasoning}}}`, `error {error}`. Diuji lewat jalur asli ZCode: `AiSdkModelAdapter` -> `model.streamText` -> `runStreamText` (runtime = `ai.streamText` asli dengan `model` diganti model Claude Agent) menghasilkan `ModelStreamEvent`: `start`, `text_start`, `text_delta`, `text_end`, `finish {finishReason: "stop", usage {inputTokens, outputTokens, totalTokens, cacheReadTokens, cacheWriteTokens}, providerMetadata.rawFinishReason}`. Reasoning menjadi `reasoning_delta` (diverifikasi lewat query tiruan; run nyata Haiku tanpa opsi `thinking` tidak menghasilkan reasoning). Hasil `result` error menjadi stream part `error` dan keluar sebagai `AiSdkModelAdapterError` (`code: "model_request_failed"`) dengan pesan asli Claude di `cause` (`ClaudeAgentRequestError`). Batal dari pemanggil menutup query SDK (abort controller).
  - **R2 (ya).** Run nyata 2026-12-15 lewat jalur yang sama: `claude` 2.1.335 dari PATH (`pathToClaudeCodeExecutable`), login claude.ai milik user, tanpa `ANTHROPIC_API_KEY`. Pesan `system/init` melaporkan `apiKeySource: "none"` (OAuth/langganan, bukan API key), model `claude-haiku-5-5`, prompt "balas pong" dijawab `pong`, usage 1.168 input / 4 output. Env anak = `sanitizeClaudeChatEnv` (`@zcode/shared/claude-cli`, dipakai ulang, bukan salinan) + isolasi setting Claude Code. Proses probe sendiri berjalan di dalam sesi Claude Code (env `CLAUDE_CODE_*` ada) dan tetap sukses karena env dibersihkan. Fungu tidak membaca berkas token; hanya `claude auth status` yang dijalankan untuk memastikan sudah login. Opsi SDK yang dipakai: `settingSources: []`, `settings: {disableAllHooks: true}`, `tools: []`, `skills: []`, `strictMcpConfig`, `permissionMode: "dontAsk"`, `persistSession: false`, `includePartialMessages`, `verbatimPrompts`, `maxTurns: 1`, `settingsDelivery: "initialize"`.
  - **Untuk C1 (R6, penting):** (1) SDK 0.3.347: paket utama 5,3 MB, dengan dependensi transitif sekitar 62 MB di `node_modules` (104 paket) bila `optionalDependencies` dilewati. (2) `optionalDependencies` berisi **8 binary `claude` per platform, masing-masing sekitar 315 MB** (`...-win32-x64` 315.127.008 B, `...-linux-x64` 313.025.869 B). `pnpm-workspace.yaml` menetapkan `supportedArchitectures` semua OS/CPU, jadi `pnpm install` biasa bisa menarik semuanya (sekitar 2,5 GB) padahal Fungu memakai `claude` milik user (`pathToClaudeCodeExecutable`). C1 harus mengecualikannya (mis. `ignoredOptionalDependencies`) dan memastikan SDK tidak jatuh ke binary bawaan. (3) Peer dependency: `zod ^4` (ZCode 4.6.5, cocok), `@anthropic-ai/sdk >=0.93.0`, `@modelcontextprotocol/sdk ^1.29.0` (ZCode memakai `@modelcontextprotocol/client` 2.0.0, paket berbeda). (4) Lisensi bukan OSS: `LICENSE.md` = "© Anthropic PBC. All rights reserved", tunduk pada Legal Agreements/Commercial Terms Anthropic; perlu dicatat di `THIRD-PARTY-NOTICES.md` dan diputuskan boleh tidaknya dibundel di build desktop. (5) `settingsDelivery: "initialize"` butuh Claude Code >= 2.1.327 dan `verbatimPrompts` butuh >= 2.1.248; tanpa `settingsDelivery` SDK memberi `DeprecationWarning`. Perlu cek versi minimum `claude` di status/login (C4). (6) `CLAUDE_CODE_ENTRYPOINT`: opencode menimpanya karena label bawaan SDK `sdk-ts` konon menghabiskan kuota 5 jam lebih cepat (klaim belum diverifikasi di sini); putuskan di C1.
  - **Untuk C2:** (1) `doGenerate` sengaja melempar error; ZCode memakai `generateText` bila `shouldStreamModelText()` false (judul, compact, verifier), jadi C2 perlu `doGenerate` yang mengumpulkan stream. (2) Probe hanya mengirim system dan pesan user terakhir; riwayat multi-giliran, tool (R3/R4), dan reasoning dari `thinking` SDK belum diuji (C2/C6). (3) Dengan `tools: []` dan system prompt kosong, request tetap membawa sekitar 1,17k token input dasar (overhead Claude Code), biaya tetap per request. (4) Pesan error `result` perlu diklasifikasikan ke kode ZCode (`fungu.claude.loginRequired`, `fungu.claude.quotaExhausted`): pesan asli tersedia di `cause`; `convert-claude-stream.ts` opencode punya contoh `rate_limit_event` dan `api_error_status` yang belum dipakai probe. (5) `createFactory` di `model-execution.ts` belum disentuh: probe menyuntik model di batas `AiSdkModelRuntime.streamText` (pola yang sama dengan tes adapter). Case provider di factory adalah bagian C1/C2.
  - **Gate:** `pnpm typecheck` (root) lulus; `pnpm --dir apps/zcode-cli/packages/adapters typecheck` dan `pnpm lint` lulus tanpa temuan di berkas probe; tes `claude-agent-language-model.test.ts` 7/7 lulus (6 tanpa login + 1 live). **`pnpm architecture:check --changed` GAGAL**: 4 pelanggaran `unmanaged-new-file` (berkas baru di `claude-agent/` jatuh ke modul `zcode-cli` yang belum managed). Belum dibereskan karena menambah modul managed mengubah `architecture-policy.yaml`; C1 memutuskan modul (`pnpm architecture:adopt <id> --root apps/zcode-cli/packages/adapters/src/model/claude-agent`) atau lokasi lain.
