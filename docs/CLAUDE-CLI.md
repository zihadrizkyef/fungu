# Langganan Claude lewat Claude CLI (fork)

> Dokumen proyek lintas sesi untuk milestone **MC** di [TASKS.md](TASKS.md#mc--langganan-claude-lewat-claude-cli-sejak-k-81-2026-11-16).
> Dibuat 2026-11-16 oleh `S-2026-11-16-claude-rencanacli`. Keputusan arah: [K-81](KEPUTUSAN.md#k-81--langganan-claude-di-fork--runtime-claude-cli-yang-dipetakan-ke-protokol-v4).
> **Wajib dibaca** sebelum mengambil task T-204–T-225. Perbarui dokumen ini setiap kali task MC selesai: tabel pemetaan, status fitur, dan temuan baru.

## Tujuan

1. **Pengaturan → Model** punya sakelar **"Langganan Claude"** (nyala/mati).
2. Saat nyala, **pemilih model di composer** menampilkan grup "Claude (langganan)" yang **diambil dari CLI**, bukan ditulis di kode, karena model bisa bertambah kapan saja (K-38).
3. Chat yang memakai model itu dijalankan oleh **binary `claude` resmi milik user** sebagai backend. Fungu hanya menjadi tampilan depan.
4. Fitur Claude CLI **tersambung ke UI fork yang sudah ada**, bukan sekadar teks masuk dan keluar. Contohnya: kartu tool, dialog izin, todo/rencana, subagent, menu `/`, pemakaian, dan resume.

Konsep ini sudah jalan di Fungu legacy (`app/src/main/agent/claude/`, M3 di TASKS.md). Di fork, logikanya **di-port**, bukan disalin, dan UI-nya memakai komponen ZCode.

## Aturan yang tidak boleh dilanggar

- **K-03 / K-59:** hanya lewat binary `claude` yang tidak dimodifikasi dan sudah login oleh user sendiri.
  - Jangan ambil token, jangan membuat alur login sendiri, dan jangan memanggil API dengan kredensial langganan.
  - **Agent SDK dan ACP tidak dipakai saat runtime.** Tipe `sdk.d.ts` boleh dipakai sebagai acuan pengembangan saja.
- **Jangan pakai `--bare`**, karena opsi itu melewati login langganan.
- Login dilakukan oleh `claude auth login` milik user (pola legacy `login.ts`). Fungu hanya membaca tautan sign-in untuk tombol "Salin tautan".
- Fungu tidak membundel binary `claude`. Kalau binary tidak ada, tampilkan petunjuk pemasangan.
- Skema tabel upstream tidak diubah. Data milik Fungu masuk ke `meta_json` atau sidecar Fungu. Setiap berkas fork yang disentuh dicatat di [FORK.md](FORK.md).
- Uji selalu dengan `scripts/dev-desktop-isolated.ps1`, jangan pakai profil ZCode asli (T-201).

## Opsi arsitektur

Diputuskan final di **T-204** (spike). Usulan saat ini adalah **opsi B**.

| Opsi | Cara | Untung | Rugi |
|---|---|---|---|
| **A. Runtime di Host** | Layanan baru di `packages/services` men-spawn `claude` per chat, lalu memancarkan snapshot/delta v4 sendiri. `zcodeAgentService` memilih jalur ini kalau runtime sesi = `claude-cli`. | Tidak menyentuh `apps/zcode-cli`. | Proyeksi baris, penyimpanan pesan, antrean, broker interaksi, dan sinkron task harus ditulis ulang. Host berasumsi satu proses per `workspaceKey`. |
| **B. Backend sesi di zcode-cli** *(usulan)* | Di `apps/zcode-cli`, sesi ber-runtime `claude-cli` tidak menjalankan agent loop ZCode. Sebagai gantinya, `claude` di-spawn dan stream-json-nya diubah menjadi `SessionEvent` yang sama dengan runtime ZCode. | Proyeksi v4, session store SQLite, riwayat, broker izin, antrean, todo, dan sinkron task **dipakai ulang**. Patch-nya terkumpul di satu titik. | Perlu memahami kontrak `session-execution/contract.ts` dan `SessionEvent`. Jumlah berkas patch di CLI lebih banyak. |
| C. Terminal `claude` di chat | PTY interaktif. | Paling lengkap. | **Ditolak K-59**, karena UI sendiri adalah ciri Fungu. |
| D. Agent SDK / ACP (`claude-code-acp`) | Memakai SDK resmi. | Protokol rapi. | **Ditolak K-59**, karena aturan Anthropic melarang menyalurkan langganan lewat SDK. |

Jawaban T-204 (2026-11-16, dari kode; keputusan di [K-83](KEPUTUSAN.md#k-83--titik-sambung-claude-cli--backend-sesi-di-zcode-cli-opsi-b-dikonfirmasi-lewat-kode-t-204)):
- **Titik potong:** `apps/zcode-cli/packages/bootstrap/src/app/input-facade.ts` `sendInput` → `deps.runtime.admitPrompt` (baris 195–207). Satu sesi = satu `AgentRuntime` (`create-app.ts:857`), jadi cabang per sesi tidak membelah `agent-runtime.ts`. Belum ada cabang `claude-cli` di kode.
- **Proses:** satu `claude` per chat. Satu `zcode-cli` per workspace memegang banyak anak.
- **`session_id` Claude:** `tasks.meta_json` di Host. Dikirim ke CLI saat giliran dimulai. Dipastikan di T-209.
- **Riwayat:** dari session store SQLite CLI (`resumeFromStore`, `create-app.ts:583`). Impor `~/.claude` (`packages/services/src/session/claude-native/`) hanya baca-saja, cadangan.

**Bukti CLI berhasil** (2026-11-16, setelah user login ulang). Stream-json dengan prompt "halo" dibalas `claude-haiku-5-5` dengan teks dan `result` tanpa error. Tampilan di UI v4 belum diuji, karena runner dibuat di T-209.

## Peta titik sambung di fork

Hasil pemetaan 2026-11-16. Path relatif ke root repo.

**Pengaturan → Model**
- UI: `packages/ui/src/settings/ModelProviderSection.tsx` dan `packages/ui/src/settings/model-provider-section/*` (`Navigation`, `Detail`, `ApiKeyInput`, `ProviderStatusIndicator`, …).
- Hook: `packages/ui/src/hooks/useModelProviders.ts` dan `useProviderSettingsView.ts`.
- Layanan RPC: `packages/services/src/model-provider/providerFacadeServices.ts`, yang berisi `IProviderSettingsService` dan `IModelSelectionService`.
- Domain: `packages/provider/src/` (`config-service.ts`, `registry.ts`, `config/schema.ts`, `effective-model-selection.ts`).
- Disk: `packages/provider-node/src/`. Isinya `provider_config.json`, yang diteruskan ke CLI lewat `ZCODE_PERSONAL_PROVIDER_CONFIG_FILE`.

**Pemilih model di composer**
- `packages/ui/src/chat-input-toolbar/ComposerModelMenu.tsx`, `ComposerProviderMenu.tsx`, `modelSelection.ts`, dan `ThoughtLevelCycleControl.tsx`.
- `packages/ui/src/v4/composer/V4ComposerToolbar.tsx` memanggil `buildRegistryModelSelectGroups` dari `packages/ui/src/lib/modelSelectionGroups.ts`.
- Sumber datanya `useModelSelectionView.ts`, yang membaca `IModelSelectionService`.
- Pilihan per sesi disimpan di `sessionConfigStateSchema` (`packages/shared/src/zcode-protocol-v4/session-config.ts`).

**Eksekusi giliran**
- Di Host, `packages/services/src/zcode-agent/` (`zcodeAgentProcessManager.ts`, `zcodeAgentService.ts`) menjalankan satu `zcode-cli` per `workspaceKey` lewat stdio.
- Di CLI:
  - Protokol: `apps/zcode-cli/packages/bootstrap/src/zcode-protocol*/` (`v4-bridge.ts`, `interaction-broker.ts`, `product-projection.ts`, `event-normalizer.ts`, `session-execution/contract.ts`).
  - Loop agent: `apps/zcode-cli/packages/core/src/runtime/agent-runtime.ts` dan `agent/turn-machine.ts`.
  - Event internal: `apps/zcode-cli/packages/contracts/src/events/session.events.ts`.

**Skema yang dirender UI** (`packages/shared/src/zcode-protocol-v4/`)
- `rows.ts`: `UserInputRow`, `AssistantTextRow`, `ReasoningRow`, `ToolCallRow`, `SubagentRow`, `HookInvocationRow`, `TimelineMarkerRow`, dan lainnya.
- `snapshot.ts`: `PendingInteraction` (izin, input user, elicitation), `PlanState` (todo), `SubagentProjectionState`, `SessionUsageState`, `QueueState`.
- `command.ts`: `resolveInteraction` dan perintah antrean.

**Izin**
- Alurnya: `core/src/tool/executor/permission-flow.ts` → `interaction-broker.ts` → `PendingInteraction` jenis `permission` (opsi `allowOnce`/`allowAlways`/`deny`/`custom`).
- UI menampilkannya lewat `packages/ui/src/v4/V4InteractionDialogs.tsx` dan `PermissionDialog.tsx`.
- Jawaban user dikirim lewat `resolveInteraction`, yang ditangani `commands/handlers/interaction-background.ts`.

**Penyimpanan**
- Indeks task di Host: `packages/services/src/session/tasksDatabase/schema-v1.ts`, tabel `tasks` (sudah punya kolom `provider` dan `meta_json`).
- Pesan: session store CLI `apps/zcode-cli/packages/adapters/src/storage/session-store/sqlite-session-store.ts`.

**Yang tidak bisa dipakai ulang:** ACP sudah dipensiunkan upstream. Impor `~/.claude` hanya berupa riwayat baca-saja, dan kompatibilitas plugin marketplace hanya memproyeksikan berkas, tidak menjalankan `claude`.

## Cara memanggil CLI (acuan legacy, diverifikasi di 2.1.314–2.1.322)

```
claude -p --output-format stream-json --input-format stream-json --verbose
       --include-partial-messages --forward-subagent-text
       --permission-prompt-tool stdio
       [--resume <session_id>] [--model <nilai>] [--effort <level>] [--permission-mode <mode>]
```

- Satu pesan user = satu baris JSON di stdin. Prosesnya tetap hidup per chat, sehingga pesan bisa disisipkan (steer) dan server MCP sempat tersambung.
- **Daftar model dan perintah** didapat dengan mengirim `control_request` `initialize`. Balasannya berisi `models` (nilai `--model`, nama tampil, level effort) dan `commands` (perintah, skill, plugin). Lihat legacy `daftar-model.ts` dan `daftar-perintah.ts`. Hasilnya di-cache, dengan fallback ke alias `opus`/`sonnet`/`haiku`.
- **Izin:** `control_request` `can_use_tool` dijawab dengan `control_response` (`allow` + `updatedInput`/`updatedPermissions`, atau `deny`). Lihat legacy `izin-claude.ts` (K-48).
- **Login:** `claude auth status` untuk mengecek, `claude auth login` untuk login. Lihat legacy `login.ts`.
- **Hentikan:** bunuh pohon proses (`taskkill /T /F`), atau kirim `control_request` `interrupt` supaya proses tetap hidup.

## Pemetaan stream-json → protokol v4

Dilengkapi di T-205 dari output nyata `claude` 2.1.325 (fixture di `packages/shared/test/fixtures/claude-cli/`) dan tipe `sdk.d.ts` dari `@anthropic-ai/claude-agent-sdk@0.3.325` (versi sama dengan CLI). **sdk.d.ts hanya acuan tipe saat pengembangan. Jangan dipasang atau dipakai di runtime (K-03/K-59).** Kolom "Kind" adalah nilai `ClaudeEventKind` di `packages/shared/src/claude-cli/parser.ts`. Kolom "Task" menunjukkan siapa yang mewujudkannya.

**Cara membaca:** `parseLine` hanya memberi kind. Baris yang tidak dikenal tetap ada sebagai `other` dengan `raw` utuh. Runner (T-209 ke atas) yang memutuskan tampilannya, misalnya `control_request` dibaca dari `raw.type`.

### Pesan tingkat atas

| Pesan CLI (`type` / `subtype`) | Kind | Tujuan di fork | Task |
|---|---|---|---|
| `system/init` | `system` (`model`, `session_id`) | `session_id` untuk resume, model aktif, daftar tool | T-209, T-212 |
| `system/status` (`requesting`, dll.) | `system` | indikator status chat | T-213 |
| `system/hook_started`, `system/hook_response` | `system` | `HookInvocationRow` | T-223 |
| `system/compact_boundary`, `system/api_retry` | `system` | penanda timeline | T-223 |
| `system/thinking_tokens` | `system` | hitungan thinking (opsional) | T-209 |
| `system/task_summary`, `task_started`, `task_updated`, `task_progress`, `task_notification`, `background_tasks_changed` | `system` | tugas latar | T-218 |
| `system/commands_changed` | `system` | daftar perintah `/` (cadangan) | T-215 |
| `system/post_turn_summary` | `system` | ringkasan giliran (opsional) | T-219 |
| `stream_event` (`message_start`, `content_block_*`, `message_delta`, `message_stop`) | `stream` (`event` = `BetaRawMessageStreamEvent`) | teks dan thinking bertahap | T-209 |
| `assistant` (blok `text`, `thinking`, `redacted_thinking`) | `text` / `thinking` | baris final | T-209 |
| `assistant` (ada blok `tool_use`) | `tool_use` | `ToolCallRow` (tampilan dari `toolDisplay.ts`) | T-210 |
| `user` (blok `tool_result`) | `tool_result` | hasil tool, digabung ke `ToolCallRow` | T-210 |
| `user` (blok isi, bukan ketikan) | `injected` | isi skill yang dipanggil CLI, bukan ketikan user (T-117) | T-209 |
| `user` (`content` string) | `user_message` | ketikan user. Fungu menyimpan ketikannya sendiri | – |
| `rate_limit_event` | `quota` (`rate_limit_info.status`: `allowed` / `allowed_warning` / `rejected`) | `SessionUsageState` / popover kuota peta | T-219 |
| `result` (`subtype: success`, `is_error: false`) | `result` | akhir giliran: biaya, token, `stop_reason` | T-209, T-219 |
| `result` (`subtype` `error_*`, `is_error: true`) | `result` | akhir giliran dengan galat (`error_during_execution`, `error_max_turns`, `error_max_budget_usd`, `error_max_structured_output_retries`) | T-213 |
| `control_request` `can_use_tool` | `other` (`raw`) | `PendingInteraction` `permission` ↔ `resolveInteraction` | T-211 |
| `control_request` `elicitation` | `other` (`raw`) | dialog elicitation MCP | T-222 |
| `control_response` (balasan `initialize`, `set_model`, dll.) | `other` (`raw`) | daftar model/perintah dari `initialize` | T-208, T-215 |
| `control_cancel_request`, `keep_alive` | `other` (`raw`) | batalkan permintaan kontrol; `keep_alive` diabaikan | T-211, T-209 |
| `tool_progress`, `tool_use_summary` | `other` (`raw`) | progres tool yang lama (opsional); ringkasan tool | T-210 / nanti |
| `auth_status` | `other` (`raw`) | status login dari CLI | T-206, T-213 |
| `prompt_suggestion`, `active_goal` | `other` (`raw`) | saran prompt, goal (belum dipakai) | nanti |
| pesan yang belum dikenal | `other` (`raw`) | kartu cadangan yang rapi, bukan hilang | T-213 |

### Catatan dari fixture nyata (2.1.325)

- Fixture diambil dengan `--include-partial-messages`, jadi `stream_event` ada. Perilaku tanpa flag ini belum diuji.
- `thinking` muncul di fixture `baca-berkas-tool` (`--effort medium`, model `haiku`). Fixture `halo-sederhana` tanpa `--effort` tidak punya thinking.
- `system/init` datang setelah dua baris `hook_started`/`hook_response` (`SessionStart`).
- `rate_limit_event` muncul sebelum `result` di kedua fixture.
- **Giliran selesai di `result`, tapi `system` masih datang sesudahnya** (`task_summary`, `post_turn_summary`). T-209 jangan menutup chat hanya dari baris `system` terakhir.
- Di fixture tidak ada `control_*` dan `keep_alive`, karena fixture diambil tanpa `--input-format stream-json`. Bentuknya dari `sdk.d.ts`. Diverifikasi di T-208/T-211.

### Pemetaan kind legacy → fork (T-205)

| Legacy `jenis` (`app/.../claude/parser.ts`) | Fork `kind` |
|---|---|
| `sistem` | `system` |
| `stream` | `stream` |
| `teks` | `text` |
| `thinking` | `thinking` |
| `tool_use` | `tool_use` |
| `tool_result` | `tool_result` |
| `pesan_user` | `user_message` |
| `suntikan` | `injected` |
| `hasil` | `result` |
| `kuota` | `quota` |
| `error` | `error` (tidak dihasilkan parser; untuk runner) |
| `lain` | `other` |

## Katalog fitur CLI → Fungu

Label: **MVP** (fase 1), **F2** (fase 2), **nanti**, **tidak** (bertentangan dengan aturan, atau sudah ditangani CLI sendiri).

| Fitur Claude CLI | Wujud di Fungu | Label | Task |
|---|---|---|---|
| Login langganan | status + tombol Login di pengaturan, kartu galat login di chat | MVP | T-206, T-213 |
| Daftar model | grup composer dari `initialize` | MVP | T-208 |
| Chat teks + thinking bertahap | baris v4 | MVP | T-209 |
| Tool (Read/Edit/Write/Bash/Grep/…) | kartu tool + diff | MVP | T-210 |
| Izin + mode izin (`default`/`acceptEdits`/`plan`/`bypassPermissions`/`auto`) | dialog izin + pemilih mode composer | MVP | T-211 |
| Resume sesi | `--resume`, riwayat bertahan | MVP | T-212 |
| Effort / thinking | `ThoughtLevelCycleControl` per model | F2 | T-214 |
| Perintah `/`, skill, plugin | menu `/` composer dari `initialize.commands` | F2 | T-215 |
| Todo + plan mode | `TodoPanel`, dialog rencana | F2 | T-216 |
| AskUserQuestion | dialog input user | F2 | T-217 |
| Subagent & tugas latar | `SubagentRow`, drilldown | F2 | T-218 |
| Biaya, token, konteks, kuota | indikator konteks + kuota | F2 | T-219 |
| Antrean, sisipkan (steer), interrupt | antrean composer upstream | F2 | T-220 |
| Lampiran gambar/berkas | lampiran composer upstream | F2 | T-221 |
| MCP (server user + elicitation) | status server, dialog elicitation | F2 | T-222 |
| Hook, compact, retry | baris hook / penanda timeline | F2 | T-223 |
| Judul chat otomatis | judul task dari Claude | F2 | T-224 |
| Fork sesi | `--resume <id>` + `--fork-session` → `forkAssistant` | F2 | T-233, T-234 |
| Checkpoint/rewind berkas | tidak bisa: adapter tidak menghasilkan checkpoint/`fileChanges` | tidak | T-225, T-233 |
| `/login`, `/model`, `/config`, `/clear` interaktif | diganti kendali Fungu | tidak | – |
| Pengaturan `~/.claude` (memori, settings.json) | dibaca CLI sendiri; editor terpisah bila diminta | nanti | – |

## Fase dan urutan

1. **Fase 0, fondasi:** T-204 (spike + keputusan titik sambung) dan T-205 (parser + tabel pemetaan + fixture).
2. **Fase 1, MVP** (chat Claude bisa dipakai sehari-hari): T-206 → T-207 → T-208 → T-209 → T-210 → T-211 → T-212 → T-213.
3. **Fase 2, fitur CLI:** T-214 sampai T-224. Urutannya bebas asal kolom "Butuh" terpenuhi. Kerjakan yang paling sering dipakai lebih dulu: effort, `/`, todo, subagent, pemakaian.
4. **Nanti:** T-225 selesai sebagai riset; T-233 selesai sebagai verifikasi + keputusan. Implementasi fork sesi = T-234; rewind berkas tidak dikejar.

Perubahan UI (T-207, T-208, T-213, dan task F2 yang menambah tampilan) **wajib membuat mockup di `design/acuan/` lebih dulu**. Uji di tema terang dan gelap.

## Catatan T-208 (daftar model dari CLI)

- **Balasan `initialize` nyata** (`claude` 2.1.325, sdk 0.3.325): satu baris `control_response` dengan `response.request_id` = id yang kita kirim, dan `response.response.models` berisi 14 entri (entri `default` dibuang, jadi 13). Field per model: `value` (nilai `--model`), `displayName`, `description`, `resolvedModel`, `supportsEffort`, `supportedEffortLevels`, `supportsFastMode`, `supportsThinkingOff`. Model lama (mis. Haiku 4.5) tidak punya `supportsEffort` → effort kosong.
- Balasan juga memuat `commands` (146), `agents`, `account` (email, organisasi), dan path pengguna. Fixture `initialize-2.1.325.ndjson` sudah diredaksi: `account` diganti, `pid` = 0, path diganti, `commands` dipotong ke 3 dan `agents` ke 2. **Jangan** menyalin field akun ke fixture atau log.
- Permintaan: `{"type":"control_request","request_id":"fungu-daftar-model","request":{"subtype":"initialize"}}` lewat stdin `claude -p --input-format stream-json --output-format stream-json --verbose`, dijalankan di folder temp. Proses dimatikan setelah balasan (Windows: `taskkill /T /F`). Batas 30 dtk.
- **Cache:** hanya jawaban CLI, terikat ke versi binary (`kondisi.versi`). Ganti versi atau `getDaftarModel(true)` = ambil ulang. Alias cadangan (`fable`, `opus`, `sonnet`, `haiku`, 5 level effort) tidak di-cache, sehingga dicoba lagi saat pemanggilan berikutnya.
- **Composer:** grup "Claude (langganan)" tampil hanya bila `claudeSubscriptionEnabled` nyala dan layanan tersedia. Item dikunci (`isModelOptionLocked`) sampai runtime Claude (T-209) selesai, karena nilai pilihan belum bisa dijalankan.
- Fixture dari versi 2.1.325. Binary di mesin dev = 2.1.325.

## Catatan T-207 (sakelar Langganan Claude)

- Sakelar disimpan di `AppSettings.claudeSubscriptionEnabled` (field opsional). Tidak ada tabel baru.
- Layanan lokal `IClaudeCliService` memberi status binary, login, dan tombol Login. UI memeriksa status hanya saat sakelar nyala.
- Tombol Login memanggil `claude auth login` lewat `PengelolaLoginClaude`. Tombol "Salin tautan" hanya menyalin tautan dari keluaran CLI.
- **Belum selesai:** model Claude di composer. Grup "Claude (langganan)" baru ada di T-208. Di sana grup itu harus memeriksa `claudeSubscriptionEnabled` supaya mati = model hilang dari composer.
- **Sudah diuji di aplikasi berjalan (profil dev terisolasi):** sakelar nyala dan mati, status "Terpasang v2.1.325" dan "Sudah login", tombol Cek ulang, tema terang dan gelap. Status sakelar tetap setelah app dimuat ulang. Mockup sudah dicek terang dan gelap.
- **Tombol Login diuji** dengan config CLI kosong (`CLAUDE_CONFIG_DIR`), supaya login CLI utama tidak tersentuh. Login: status "Menunggu login di browser…", tombol Salin tautan menampilkan toast "Tautan disalin", tombol Batal mengembalikan status ke "Belum login". Pada percobaan pertama login selesai sendiri (browser sudah masuk), jadi status jadi "Sudah login". Folder uji sudah dibersihkan.

## Catatan T-209 (runtime chat)

- **Yang sudah ada:** `packages/shared/src/claude-cli/chat.ts` (argumen, baris stdin, env, potongan teks/thinking, penanda `result`), `packages/services/src/claude-cli/claudeCliChat.ts` (runner lama, satu proses per chat), dan **adapter integrasi** `apps/zcode-cli/packages/bootstrap/src/app/claudeChatSession.ts` (baru, T-209). Runner lama tetap ada untuk acuan; integrasi memakai adapter baru karena `apps/zcode-cli` tidak mendependensi `@zcode/services`.
- **Argumen:** `-p --output-format stream-json --input-format stream-json --verbose --include-partial-messages --permission-prompt-tool stdio`, lalu `--resume`, `--model`, `--effort`, dan `--permission-mode` bila ada (T-211). Tanpa `--bare` (K-03).
- **Izin (T-211/K-48):** `control_request` `can_use_tool` → `PermissionRequested` dengan `requestId = "claude:" + request_id` (penanda jembatan). UI menjawab lewat `resolveInteraction`; `claudePermissionBridge` meneruskannya ke stdin sebagai `control_response` (`behavior: allow`/`deny`, `updatedPermissions` dengan `destination: "session"` untuk "izinkan selalu"), lalu adapter memancarkan `PermissionResolved`/`PermissionDenied` supaya `settlePermission` menutup dialog. `request_id` harus mengulang id permintaan. `control_request` selain `can_use_tool` dibalas `subtype: "error"` agar CLI tidak menggantung (elicitation MCP menyusul di T-222). Mode composer `plan` → `--permission-mode plan`.
- **Giliran:** satu baris `{"type":"user",...}` per pesan. Giliran selesai di `result`, bukan di baris `system` sesudahnya. Teks dan thinking datang dari `stream_event` `content_block_delta` (`text_delta`, `thinking_delta`).
- **Hentikan:** `control_request` `interrupt` lewat stdin. Bila `result` tidak datang dalam 5 dtk, proses dibunuh (`taskkill /T /F` di Windows). Perilaku interrupt terhadap CLI nyata **belum diuji** (lihat temuan).
- **Env:** dibersihkan lewat `bersihkanEnvChat` (K-85).
- **Penanda runtime (K-83):** `input-facade.ts` `sendInput` mencabang sebelum `admitPrompt` bila `options.intent.modelSelection.providerId === "claude-cli"`. Satu `ClaudeChatSesi` dibuat malas per sesi, memakai `model` dari `modelId` dan `effort` dari `options.reasoningLevel`. Tidak ada field baru di `AgentRuntimeConfig` maupun tabel upstream.
- **Event ke v4:** `TurnStarted` (inputId sama dengan `sendInput`, `messageId`, `turnNumber`), `ModelStreaming` (`text_start`/`text_delta`/`text_end` dan `reasoning_*`, dengan `assistantMessageId` + `partId`), lalu `TurnComplete` (`resultType` `success`/`error_during_execution`/`cancelled`). Semua lewat `deps.runtime.appendEvent` agar eventStore, proyeksi, dan sink ikut; baris pesan user/assistant ditulis terpisah lewat `sessionStore.saveMessage`/`savePart`.
- **Resume (T-212):** `session_id` dari `system/init` disimpan sebagai entri generik `fungu:claude-session-id` di session store CLI lewat `saveSessionEntry` (tipe entri bebas, `data` bebas — tidak ada tabel/kolom upstream baru, tidak ada perubahan Host). Saat adapter dibuat ulang, `bacaSesiClaude` mengembalikan id terakhir dan `input-facade` mengirimkannya sebagai `--resume`. Transcript user/assistant/tool sudah tersimpan di store yang sama, jadi `resumeFromStore` menampilkan riwayat. Belum diverifikasi dengan binary nyata.
- **Ganti model/effort (T-212):** bila pilihan model berubah di giliran berikutnya, adapter menulis `control_request` `{"subtype":"set_model","model":"..."}`; effort memakai `apply_flag_settings` dengan `settings.effortLevel` (acuan SDK 0.3.220, belum diverifikasi di CLI 2.1.325). `control_response` yang balik diabaikan.
- **Galat & status (T-213):** helper `klasifikasiGalatChatClaude` memetakan teks CLI ke `fungu.claude.loginExpired` / `cliNotFound` / `processDied` / `generic` dengan pesan Indonesia. Adapter memancarkan `TurnError` berkode; `product-projection.onTurnError` mengisi `snapshot.control.lastError`, dipakai `ChatErrorBanner` (tombol Login untuk `loginExpired` lewat `claudeCliService.mulaiLogin()`) dan status kartu peta (`phase: error` → `failed`). Pesan CLI yang belum dikenal muncul sebagai kartu cadangan `[Pesan CLI belum dikenal: …]`; `prompt_suggestion`/`active_goal`/`tool_progress`/`auth_status` diabaikan.
- **Belum:** uji interrupt/stream ke CLI nyata dan verifikasi tampilan v4 di aplikasi berjalan. `claude auth status` masih `loggedIn: false`, jadi user perlu menjalankan `claude auth login` di terminal sendiri. Kartu tool (T-210), jembatan izin (T-211), resume (T-212), dan status/galat (T-213) sudah selesai di level kode dan tes, belum diuji dengan CLI nyata.

## Verifikasi fork/rewind dan rewind file (T-233)

Sumber bukti: `claude --help` 2.1.325 disimpan utuh di `packages/shared/test/fixtures/claude-cli/claude-help-2.1.325.txt` (315 baris). Probe dijalankan 2026-11-17. Login lagi expired (`claude auth status` → `loggedIn: false`), jadi uji end-to-end dengan giliran nyata tertahan sampai user login ulang.

| Opsi / mekanisme | Hasil verifikasi | Kesimpulan |
|---|---|---|
| `--fork-session` | Ada di help: *"When resuming, create a new session ID instead of reusing the original (use with --resume or --continue)"*. Diterima print mode: `claude -p --fork-session --resume 00000000-0000-0000-0000-000000000000 --output-format stream-json "halo"` menghasilkan galat `No conversation found with session ID`, bukan `unknown option`. | **Bisa** dipakai untuk `forkAssistant` bila id sesi Claude induk tersedia. |
| `-c`, `--continue` | Ada di help, tetapi berarti *"Continue the most recent conversation in the current directory"*. | Tidak cocok untuk fork dari pesan tertentu; tetap pakai `--resume <id>`. |
| `control_request` `rewind_files` | String `rewind_files`, `sdk_rewind_files`, dan `rewind_files_failed` ada di biner 2.1.325 (di samping `get_plan`, `mcp_call`, `get_binary_version`). | CLI punya subtype itu, tetapi adapter Fungu tidak memproduksi checkpoint/snapshot yang dibutuhkannya. |
| `checkpointRestored` / `applyFileRewind` di v4 | Guard di `product-projection.ts` menolak `applyFileRewind` bila `row.fileChanges` kosong atau `actions.canRewindFiles !== true`. Adapter Claude tidak pernah menghasilkan `CheckpointCreated`/`snapshotRef`/`fileChanges`; `checkpointRestored` hanya timeline marker tanpa UI. | **Tidak dipetakan** untuk chat Claude. |
| Entri `fungu:claude-session-id` saat fork | `commitForkBundle` di `session-fork.ts` hanya menyalin verifier entry, model selection, dan execution state — entri generik tidak ikut. | Chat hasil fork menjadi konteks CLI baru. Lihat K-86. |

**Pemetaan aksi v4 → CLI (hasil T-233):**

| Aksi v4 | Jalur Claude CLI | Status |
|---|---|---|
| `forkAssistant` | `--resume <id induk> --fork-session` → id baru, transkrip induk disalin | Bisa, implementasi di T-234 |
| `editUserQuery` / `retryTurn` | giliran baru lewat `--resume <id>` (riwayat CLI tetap append-only) | Bisa |
| `applyFileRewind` / `fileRewindPreview` | `rewind_files` tidak tersambung dari adapter | Tidak bisa |
| `checkpointRestored` | tidak ada emitter di adapter | Tidak bisa |

**Keputusan (K-86):** salin `fungu:claude-session-id` ke bundle fork, **wajib sepasang** dengan penanda `--fork-session` pada giliran pertama chat anak. Tanpa penanda itu anak akan `--resume` sesi induk (dua chat menulis ke satu sesi CLI) — lebih buruk daripada chat baru. Batasan yang harus dikatakan jujur ke user: CLI menyalin **seluruh** transkrip induk, tidak bisa memotong di pesan target seperti Fungu; transkrip tampilan Fungu tetap dipotong di titik fork.

**Implementasi (T-234, 2026-11-17):** `commitAtomicConversationFork` menyalin entri sesi Claude induk ke child bundle dengan id `${KUNCI}:${childSessionId}` dan `data.forkDariInduk: true` (kecuali selection side chat). `bacaSesiClaude` membaca penanda itu, `input-facade` meneruskannya ke adapter sekali saat spawn, dan `susunArgumenChatClaude` menambah `--resume <id induk> --fork-session`. Begitu `system/init` memberi id CLI baru, `simpanSesiClaude` menimpa entri yang sama — penanda hilang otomatis pada giliran berikutnya. Konstanta kunci dipindah ke `@zcode/shared/claude-cli` supaya core dan bootstrap memakai satu sumber. Tes: 26 shared + 53 CLI hijau; typecheck dan lint bersih. **Belum diuji dengan binary nyata** (login masih `loggedIn: false`).

## Acuan port dari legacy

| Legacy (`app/src/main/agent/`) | Isi | Dipakai di |
|---|---|---|
| `claude/parser.ts` | parse baris NDJSON → event | T-205 (sudah jadi `packages/shared/src/claude-cli/parser.ts`) |
| `claude/adapter.ts`, `pengelola-sesi.ts` | spawn, stdin/stdout, satu proses per chat, hentikan | T-209 |
| `claude/izin-claude.ts`, `izin.ts`, `mode-izin.ts` | jembatan izin stdio + saran "jangan tanya lagi" | T-211 |
| `claude/daftar-model.ts` | `initialize` → model + effort | T-208 |
| `claude/daftar-perintah.ts` | `initialize` → perintah/skill | T-215 |
| `claude/login.ts` | `claude auth status/login` | T-206 |
| `claude/judul.ts`, `judul-otomatis.ts` | judul otomatis | T-224 |
| `claude/env-custom.ts` | provider custom lewat Claude CLI (T-075) | di luar MC |

Dokumen legacy yang relevan: [ARSITEKTUR.md § Claude lewat CLI resmi](ARSITEKTUR.md#claude-lewat-cli-resmi), K-38, K-48, K-59.

## Catatan temuan

Tulis temuan baru di bawah ini dengan format `tanggal · sesi · temuan`.

- 2026-11-16 · S-2026-11-16-claude-titiksambung · spike "halo" lewat `claude -p` stream-json gagal dua kali dengan "Failed to authenticate: OAuth session expired and could not be refreshed" (exit 1, `is_error`). `claude auth status` sebelum spike `loggedIn: true` (sampai 2026-12-07), sesudahnya `loggedIn: false`, dengan atau tanpa variabel `CLAUDE_CODE_*` dihapus. Kemungkinan percobaan spike ikut memicu gagal refresh. Tidak ada token yang dibaca. **Perlu login ulang oleh user** (`claude auth login` di terminal sendiri). Untuk T-206: deteksi login harus menangani kasus "tadinya login, lalu kedaluwarsa". Untuk T-209: proses anak mewarisi variabel `CLAUDE_CODE_*` dari host desktop; bersihkan saat spawn.
- 2026-11-16 · S-2026-11-16-claude-titiksambung · setelah user login ulang, spike "halo" berhasil. `loginExpiresAt` kini 2026-12-14. Balasan datang sebagai `stream_event` (text delta), `assistant`, lalu `result` dengan `is_error: false`. Di baris pertama ada `system/hook_started` dan `hook_response` untuk `SessionStart`. Pemetaan ke v4 di tabel di atas.
- 2026-11-16 · S-2026-11-16-claude-rencanacli · `claude` di mesin dev = 2.1.322. Host fork berasumsi satu `zcode-cli` per `workspaceKey`. Tabel `session` di session store CLI tidak punya kolom provider/runtime, sehingga runtime harus dibawa lewat config sesi.
- 2026-11-16 · S-2026-11-16-claude-parser · fixture dari `claude` 2.1.325 (sdk 0.3.325) dengan `--allowedTools Read` tidak meminta izin. Baris `system` (`task_summary`, `post_turn_summary`) masih datang setelah `result`. Untuk T-209: giliran selesai di `result`, bukan di baris `system` terakhir.
- 2026-11-16 · S-2026-11-16-claude-deteksi · `claude --version` = `2.1.325 (Claude Code)`. `claude auth status` berupa JSON dengan `loggedIn`, `loginExpiresAt` (string ISO), dan field akun (`email`, `orgName`, `subscriptionType`, dll.). Fork hanya membaca dua field pertama. Di Windows `where claude` menunjuk `claude.exe` di folder `.local\bin` pada profil user. **Belum diuji:** (a) `claude` yang terpasang sebagai `.cmd` (npm global) diduga tidak ditemukan, karena `execFile` tanpa shell tidak menjalankan `.cmd` di Windows; (b) status login saat host membawa variabel `CLAUDE_CODE_*`. Cek (b) di T-209 bersama pembersihan env proses anak.
- 2026-11-16 · S-2026-11-16-claude-runtime · uji nyata `claude` 2.1.325 dengan argumen dan stdin dari `ChatClaude`: CLI menerima argumen, proses tetap hidup setelah giliran, dan `tutup` mematikannya. Balasan gagal dengan "Failed to authenticate: OAuth session expired and could not be refreshed". Muncul sebagai `result` dengan `subtype: success`, `is_error: true`, dan `stop_reason: stop_sequence`. `claude auth status` menunjukkan `loggedIn: false`, baik dengan maupun tanpa variabel `CLAUDE_CODE_*` (sudah dicek). **Perlu login ulang oleh user** (`claude auth login` di terminal sendiri) sebelum uji interrupt dan tampilan.
- 2026-11-17 · S-2026-11-16-claude-mc · **T-225 (riset checkpoint/rewind & fork):** di repo ini mode `-p` hanya terbukti mendukung `--resume`; tidak ada bukti `--fork-session`, `--continue`, checkpoint id, atau `control_request` rewind untuk print mode. `--fork-session` yang muncul di `docs/ARSITEKTUR.md` ternyata milik commandcode/opencode, bukan Claude CLI. Tidak ada keluaran `claude --help` yang tersimpan saat itu — **sudah ditangkap di T-233**, dan verdict "tidak ada `--fork-session`" ternyata keliru: opsi itu ada di 2.1.325. Aksi v4 `editUserQuery`/`retryTurn`/`forkAssistant` bisa dipakai dengan semantik jujur: Fungu memotong transkripnya sendiri lalu mengirim giliran baru lewat `--resume` (riwayat CLI tetap append-only). `canRewindFiles` + `applyFileRewind` **tidak bisa** dipakai: adapter tidak pernah menghasilkan `CheckpointCreated`/`snapshotRef`/`fileChanges`. Fork ZCode juga belum menyalin entri `fungu:claude-session-id`, jadi chat hasil fork menjadi konteks CLI baru, bukan fork sesi. Lihat task lanjutan T-233.
