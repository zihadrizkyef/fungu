# Rencana kerja: Qwen Code CLI lewat ACP

> Papan progres lintas sesi untuk [qwen-cli.md](qwen-cli.md). File ini **satu-satunya sumber status**. Setiap agen membaca file ini, spec-nya, dan [mesin-luar-agnostik.md](mesin-luar-agnostik.md) dulu, mengerjakan **satu task**, lalu memperbarui status dan Log di sini.
>
> Task ditulis agar bisa dikerjakan model kecil. Bila langkah tidak cocok dengan kode (nama file/fungsi berbeda), **berhenti dan tandai `blocked`**, jangan menebak.

## Aturan untuk agen

1. Pilih task teratas berstatus `todo` yang semua dependensinya `done`. Ubah status jadi `in-progress (tgl, sesi/laptop)`, commit kecil, `git push`, supaya agen lain tidak mengambil task yang sama.
2. Kerjakan **hanya** cakupan task. Temuan lain → **Catatan terbuka**.
3. Kode bersama (`external-engine/`, `acp-engine/`, UI `external-engine/`) tidak boleh menyebut `qwen`/`opencode`/`claude` atau bercabang per providerId. Perbedaan lewat descriptor/capability.
4. Q2–Q3 tidak boleh mengubah perilaku opencode/Claude; jangan mengubah ekspektasi tes yang ada.
5. Persiapan per worktree: `pnpm install` bila perlu, lalu `node scripts/check-workspace-freshness.mjs`.
6. Sebelum commit kode: `pnpm typecheck`, `pnpm lint`, `pnpm architecture:check --changed`, plus tes yang disebut task. Tes bootstrap: `pnpm --filter @zcode/bootstrap exec vitest run tests/<file>`. Jangan jalankan tes `*-real-*` kecuali task memintanya.
7. AGENTS.md berlaku: tanpa unit test App baru, logger yang benar, komentar Bahasa Indonesia, jangan ganti nama `@zcode/*`.
8. Uji yang butuh akun Qwen memakai profil terisolasi (HOME/USERPROFILE palsu), **bukan** akun asli user. Uji jendela lewat `pnpm dev:desktop:queue`, tutup dengan `pnpm dev:desktop:stop`.
9. Selesai: status `done`, isi Log (tanggal, commit, penyimpangan, catatan untuk task berikutnya), commit, `git push` ke `main`.
10. Buntu: status `blocked`, alasan di Log, commit + push, berhenti.

## Ringkasan status

| ID | Task | Status | Bergantung | Risiko |
| --- | --- | --- | --- | --- |
| Q0 | Probe singkat: pastikan fakta source pada binary terpasang | done (2026-12-10) | - | rendah |
| Q1 | Kunci spec + daftar beda opencode vs Qwen | in-progress (2026-12-10, sesi orkestrator qwen-cli-impl) | Q0 | rendah |
| Q2 | Angkat klien ACP murni dari `shared/opencode` ke `shared/acp` | todo | Q1 | sedang |
| Q3 | Angkat sesi ACP runtime ke `acp-engine/` (opencode jadi descriptor) | todo | Q2 | tinggi |
| Q4 | `shared/qwen-cli`: contract, policy, model value | todo | Q1 | rendah |
| Q5 | `shared/qwen-cli/node`: cari binary + spawn (Windows shim) | todo | Q4 | sedang |
| Q6 | `qwen-cli-service` di Host + sumber kesiapan | todo | Q5 | sedang |
| Q7 | Runtime: daftarkan engine `qwen-cli` di atas `acp-engine` | todo | Q3, Q5 | sedang |
| Q8 | Pemetaan tool Qwen → tool Fungu | todo | Q7 | sedang |
| Q9 | Izin + mode | todo | Q7 | sedang |
| Q10 | Resume + catch-up + label agen | todo | Q7 | rendah |
| Q11 | AppSettings `qwenCliEnabled` / `qwenVisibleModels` | todo | Q4 | rendah |
| Q12 | UI: descriptor registry + grup model composer | todo | Q6, Q11 | sedang |
| Q13 | UI: kartu pengaturan Qwen | todo | Q11 | rendah |
| Q14 | Uji penerimaan penuh + README | todo | Q8–Q10, Q12, Q13 | sedang |

Bisa paralel setelah Q1: jalur **Q2→Q3** dan jalur **Q4→Q5→Q6**, plus Q11. Setelah Q7: Q8, Q9, Q10 paralel (file berbeda). Q12 dan Q13 paralel.

## Rujukan source Qwen Code (baca dulu, jangan menebak)

Source: `https://github.com/QwenLM/qwen-code` (Apache-2.0), dipetakan dari commit `76d8fe5d` (2026-12-10, `package.json` 0.29.7). Binary di laptop user: `qwen` 0.29.8. Nomor baris bisa bergeser; cari dengan nama simbol. Clone dangkal ke scratchpad bila butuh detail: `git clone --depth 1 https://github.com/QwenLM/qwen-code.git`. **Jangan menjalankan skrip dari repo itu.**

| Topik | Fakta | Lokasi di repo Qwen |
| --- | --- | --- |
| Flag | `qwen --acp` (`--experimental-acp` alias usang, mencetak warning). Lain: `--model`, `--approval-mode` (tidak boleh bersama `--yolo`), `--auth-type`. Tidak ada flag cwd: cwd dikirim per `session/new`. | `packages/cli/src/config/parse-arguments.ts` (~:69–:106, :223, :432) |
| Bin | **(dikoreksi Q0)** npm bin `qwen` → `cli-entry.js` (paket `@qwen-code/qwen-code`), bukan `dist/index.js`. Shim Windows `qwen.cmd` = `node "%~dp0\node_modules\@qwen-code\qwen-code\cli-entry.js" %*`. Node `spawn('qwen')` tanpa shell → `ENOENT` (terverifikasi); spawn aman = resolve shim → `node <cli-entry.js> --acp` | `packages/cli/package.json` bin; `%APPDATA%\npm\qwen.cmd` |
| initialize | **(dikoreksi Q0)** `agentInfo {name:'qwen-code', title:'Qwen Code', version}`; `loadSession: true`; `promptCapabilities {image, audio, embeddedContext}`; `sessionCapabilities {list:{}, resume:{}}` (objek, bukan boolean); `mcpCapabilities {sse, http}`; plus `_meta.imageCapability {autoHandlesWrongModel, maxBytes, maxImagesPerTurn}`. `initialize` **tidak pernah menolak** walau belum login | `packages/cli/src/acp-integration/acpAgent.ts` `initialize`; diverifikasi probe Q0 |
| Auth | **(dikoreksi Q0)** `authMethods` hanya `openai` (`_meta {type:'terminal', args:['--auth-type=openai']}`). Login Qwen Subscription (jalur user) menulis kredensial ke `~/.qwen/subscription_credentials.json` (bukan `oauth_creds.json`; itu jalur `qwen-oauth`). **ACP juga wajib `~/.qwen/settings.json` berisi `security.auth.selectedType`** (mis. `"qwen-subscription"`) + `model.name`/`model.baseUrl`; kredensial saja tanpa selectedType → tetap ditolak. Belum login → `session/new` error `-32000` "Authentication required: Use /auth to sign in or configure a model first." dengan `data.authMethods`; refresh gagal → `-32000` "Authentication failed: …". `authenticate` tidak wajib dipanggil. | `acp-integration/authMethods.ts`, `acpAgent.ts` `ensureAuthenticated` (~:18431–:18465, cek `getCurrentAuthType()` dari settings); UI persist selectedType di `ui/opentui/dialog-data.ts` (~:743–:746) |
| Metode | `initialize`, `authenticate`, `session/new`, `session/load`, `session/prompt`, `session/cancel`, `session/set_mode`, `session/set_config_option`, `unstable_setSessionModel`, `unstable_resumeSession`, `unstable_listSessions` + ext `qwen/...` (tidak dipakai Fungu) | `acpAgent.ts` `newSession`, `loadSession`, `prompt`, `cancel`, `setSessionConfigOption` |
| session/new | **(dikoreksi Q0)** `{sessionId, _meta.generatedUi, models:{currentModelId, availableModels}, modes:{currentModeId, availableModes}, configOptions}`; modelId berlangganan berformat `<base>(qwen-subscription)` dengan `_meta {contextLimit, authType, baseModelId, modalities, baseUrl}`; configOptions: `mode`, `model`, `workflow_mode` (selalu ada, `_meta.qwen.workflowMode.available:false`), **`reasoning_effort`** (category `thought_level`, opsi none/low/medium/high) — tidak ada di tabel 0.29.7 | `acpAgent.ts` `buildAvailableModels` dan builder modes/configOptions; diverifikasi probe Q0 |
| Mode | `plan`, `default`, `auto-edit`, `auto`, `yolo`; **default ACP = `auto`** (classifier auto-approve aksi aman → tanpa `request_permission` untuk tool aman) | `packages/core/src/config/approval-mode.ts`; diverifikasi probe Q0 |
| session/update | `agent_message_chunk`, `agent_thought_chunk`, `user_message_chunk` (replay), `tool_call`, `tool_call_update`, `plan`, `available_commands_update`, `current_mode_update`, `config_option_update`, `session_info_update` (judul), `usage_update` `{used, size}` (pemakaian context window, bukan kuota). Teramati probe: agent_message_chunk, agent_thought_chunk, tool_call, tool_call_update, available_commands_update, usage_update, user_message_chunk (replay). `session_info_update` ada di source (dipicu `setTitleRecordedCallback`) tapi **tidak teramati** di probe — judul malah tercatat ke `chats/<id>.title.json` (`source:"prompt"`); verifikasi ulang di Q7 | `acp-integration/session/emitters/` (`MessageEmitter.ts`, `PlanEmitter.ts`, `tool-call-emitter.ts`); judul di `session/Session.ts` (~:14088–:14101) |
| tool_call | **(dikoreksi Q0)** `tool_call` awal: `status:"pending"`, `title` = displayName saja ("ReadFile"/"Shell"), `rawInput:{}`, `_meta {toolName, provenance:"builtin", phase:"preparing"}`. Baru di `tool_call_update`: `title` = `DisplayName: description`, `rawInput` terisi, `locations`, `kind` via `KIND_MAP` (read/execute), `status:"in_progress"`→`"completed"` + `content[]`, `_meta {toolName, provenance, startedAt, durationMs, titleIsMachine}` dan `_meta.toolLifecycle {v:1, phase:started/ended, executionStatus, executionDurationMs}` | `session/emitters/tool-call-emitter.ts` (`KIND_MAP`, `mapToolKind`); diverifikasi probe Q0 |
| Nama tool | lihat tabel Q8 | `packages/core/src/tools/tool-names.ts` |
| Izin | optionId = `ToolConfirmationOutcome`: `proceed_once` (allow_once), `cancel` (reject_once), `proceed_always` (allow_always, edit), `proceed_always_project`/`proceed_always_user` (allow_always, exec/mcp/info), `proceed_once_and_switch_to_default`, `restore_previous`. Keluar plan: `restore_previous`, `proceed_always` ("auto-accept edits"), `proceed_once` ("manually approve"), `cancel` ("keep planning"). optionId tak dikenal → error. **Teramati probe (exec, mode `default`):** opsi persis `proceed_always_project` ("Always Allow in project: dir"), `proceed_always_user` ("Always Allow for user: dir"), `proceed_once` ("Allow"), `cancel` ("Reject"); `request_permission` datang sebagai request agent→klien (punya `id`), dijawab `{outcome:{outcome:"selected", optionId}}` | `acp-integration/session/permissionUtils.ts`; `packages/core/src/tools/tools.ts` `ToolConfirmationOutcome` |
| Cancel | `session/cancel` → prompt berakhir `stopReason: "cancelled"` (lain: `end_turn`, `max_tokens`). Hasil prompt `end_turn` membawa `_meta.qwen.branchPoint {assistantRecordUuid, checkpointUuid}` | `acpAgent.ts` `cancel`; `session/Session.ts`; diverifikasi probe Q0 |
| Resume | **(dikoreksi Q0)** riwayat di `~/.qwen/projects/<project_id>/chats/<sessionId>.jsonl` (+ `.title.json`), **bukan** `~/.qwen/tmp/<project_id>/chats/`; `session/load` me-replay riwayat sebagai `session/update` **sebelum** result (teramati: `user_message_chunk`, `agent_thought_chunk`, `agent_message_chunk`, `tool_call`, `tool_call_update` gabungan dengan `_meta.qwenTranscript.sourceRecordIds`), lalu result `{modes, models}` (bukan kosong); sesi hilang → `-32002` | `acp-integration/session/history-replayer.ts`; `packages/core/src/services/chatRecordingService.ts`; diverifikasi probe Q0 |
| Subagent | tool `agent` (kind `other`); progres anak = `tool_call_update` pada `toolCallId` induk dengan `_meta {subagentType, provenance:'subagent', subagentProgress:true}` | `tool-call-emitter.ts` (~:350–:385), `session/SubAgentTracker.ts` |
| fs klien | `fs/read_text_file`/`fs/write_text_file` hanya bila klien mengiklankannya; selain itu baca/tulis disk lokal. Tidak ada `terminal/*`: shell jalan lokal. **Fungu tidak mengiklankan `fs`** (cek sama seperti opencode). | `acp-integration/service/filesystem.ts` |
| Kuota | tidak ada kode khusus kuota/rate limit di jalur ACP; galat model muncul sebagai galat prompt biasa → capability `quota` tidak. **(tambahan Q0)** ada ledger pemakaian lokal `~/.qwen/usage/token-usage-YYYY-MM.jsonl` (total token per model/sesi, tanpa batas kuota) — bukan jalur ACP; `usage_update` = pemakaian context window | — |

## Q0 — Probe singkat pada binary terpasang

**Tujuan:** memastikan tabel rujukan di atas berlaku untuk `qwen` yang terpasang (0.29.8), bukan memetakan ulang dari nol. Tidak ada perubahan kode produk.

1. Siapkan HOME/USERPROFILE terisolasi yang sudah login Qwen (user yang login di terminal; agen tidak memasukkan kredensial).
2. Skrip probe di scratchpad (bukan repo): spawn `qwen --acp`, kirim `initialize` (clientCapabilities kosong), `session/new` (cwd folder uji), `session/set_config_option` model, `session/prompt` "baca README.md lalu jalankan `dir`", jawab `session/request_permission` dengan `proceed_once`, lalu `session/cancel` di prompt kedua, lalu proses baru + `session/load`.
3. Simpan potongan JSON nyata (tanpa token/data pribadi) di **Temuan Q0**: hasil `initialize`, `session/new` (singkat), satu `tool_call` + `tool_call_update` per jenis tool yang muncul, satu `request_permission`, `session_info_update`, `stopReason` setelah cancel, galat bila HOME belum login.
4. Tandai baris tabel rujukan yang **tidak cocok** dengan binary; perbaiki tabelnya.

**Selesai bila:** Temuan Q0 terisi, tabel rujukan sudah dikoreksi.

## Q1 — Kunci spec + daftar beda opencode vs Qwen

Perbarui [qwen-cli.md](qwen-cli.md) dari Temuan Q0 dan isi tabel **Beda opencode vs Qwen** di bawah (input langsung untuk descriptor Q3). Bandingkan dengan `opencode-acp-runtime/` dan [Temuan T0 opencode](opencode-tasks.md#temuan-t0-2026-12-02). Minimal baris: cara spawn + args, konfigurasi izin (opencode: env `OPENCODE_CONFIG_CONTENT`; Qwen: mode lewat `set_config_option`/`--approval-mode`), cara pilih model, sumber nama tool (`_meta.toolName` vs cara opencode), optionId izin, bentuk subagent, judul sesi, replay saat `session/load`, galat auth. Dokumen saja.

### Beda opencode vs Qwen

_(diisi oleh Q1)_

## Q2 — Angkat klien ACP murni ke `shared/acp`

**Tujuan:** tanpa perubahan perilaku. `packages/shared/src/opencode/acp.ts` (JSON-RPC stdio, tipe pesan ACP) dipindah menjadi modul baru `packages/shared/src/acp/` (`index.ts`, `contract.ts`, `module.ts`, `CONTRACT.md`, `contract.example.ts`; tiru bentuk `shared/opencode`).

- Bagian yang menyebut opencode (nama env, konfigurasi izin, normalisasi model) **tetap** di `shared/opencode`.
- `shared/opencode` me-re-export simbol yang dipindah supaya importir lama tetap jalan; lalu ganti importir ke `@zcode/shared/acp` dan hapus re-export.
- Daftarkan modul di `architecture-policy.yaml` dan `exports` `packages/shared/package.json` (cek pola entri `opencode`).

**Selesai bila:** typecheck, lint, architecture check lolos; tes `tests/opencode-acp-runtime.test.ts`, `opencode-subagent-*.test.ts`, `opencode-model-persistence.test.ts` lolos tanpa diubah.

## Q3 — Angkat sesi ACP runtime ke `acp-engine/`

**Tujuan:** tanpa perubahan perilaku opencode. Buat `apps/zcode-cli/packages/bootstrap/src/acp-engine/` berisi sesi + controller + stream ACP generik yang hari ini ada di `opencode-acp-runtime/opencodeSession.ts`, `controller.ts`, `opencodeStream.ts`.

- Definisikan `AcpEngineDescriptor` (isi final dari daftar beda di Q1), kira-kira: `providerId`, `agentLabel`, `spawn(cwd, env)`, `selectModel(conn, sessionId, modelId)`, `mapTool(update) → { tool, input, readOnly }`, `permissionConfig(mode)`, capability.
- `opencode-acp-runtime/` menyusut menjadi descriptor opencode + `opencodeTools.ts`, `opencodePermission.ts`, `opencodeSubagent.ts` (subagent tetap khusus opencode, dipanggil lewat hook descriptor opsional).
- Tidak ada `if (providerId === ...)` di `acp-engine/`.
- Pecah bila diff >600 baris: Q3a (stream), Q3b (sesi+controller). Tambahkan baris ke tabel bila dipecah.

**Selesai bila:** semua tes bootstrap opencode lolos tanpa diubah; `grep -rn "opencode" apps/zcode-cli/packages/bootstrap/src/acp-engine` kosong; uji jendela singkat opencode (satu prompt + satu tool + izin) di Fungu Dev.

## Q4 — `shared/qwen-cli` (bagian murni)

Modul `packages/shared/src/qwen-cli/` (tiru `shared/opencode`, bagian murni saja): `QWEN_CLI_PROVIDER_ID = "qwen-cli"`, helper nilai model, policy izin/mode murni dari temuan Q0. Daftarkan di policy arsitektur + `package.json` exports. Typecheck, lint, architecture check.

## Q5 — `shared/qwen-cli/node`: binary + spawn

Tiru `packages/shared/src/opencode/node.ts`: cari `qwen` di PATH (Windows: baca shim nyata `%APPDATA%\npm\qwen.cmd` dan resolve ke file JS yang ditunjuknya, seperti resolver shim opencode), `spawnQwenAcp(cwd, env)` = `qwen --acp` (cwd tetap diset ke workspace walau ACP juga menerima cwd per sesi), versi dari `qwen --version`. Jangan memakai `--experimental-acp`. Bila logika shim identik dengan opencode, angkat ke helper bersama di `shared/acp/node.ts` (bukan disalin). Tes engineering untuk resolver shim bila ada tes serupa untuk opencode.

## Q6 — `qwen-cli-service` di Host

Tiru `packages/services/src/opencode/`: `IQwenCliService` (status terpasang, versi, daftar model). Daftar model: spawn `qwen --acp` sekali, `initialize` + `session/new` di folder sementara, baca `models.availableModels`, lalu tutup proses (tiru cara opencode-service membaca model). Belum login (`-32000`) → status `needsLogin`, bukan galat. Daftarkan di `packages/desktop/src/host/index.ts` di samping `createOpencodeService` dan tambahkan sebagai `ExternalEngineReadinessSource` di `zcodeAgentService.ts`. Log lewat `createServiceLogger`.

## Q7 — Runtime: engine `qwen-cli`

Folder `apps/zcode-cli/packages/bootstrap/src/qwen-cli-runtime/`: descriptor ACP untuk Qwen (spawn dari Q5, pilih model, label `Qwen`) dan pendaftaran di registry engine (cek `app/create-app.ts`, cara opencode didaftarkan). Ganti model: `session/set_config_option {configId:"model", value}`. Judul: `session_info_update.title` → jalur `autoTitle` bersama. Abaikan dengan aman (log `debug`): `available_commands_update`, `config_option_update`, `current_mode_update`, `usage_update`. `plan` diperlakukan seperti di opencode. Klien **tidak** mengiklankan `fs`/`terminal`. Mapping tool sementara: semua tool → baris tool generik (Q8 merapikan). Tes bootstrap `tests/qwen-cli-runtime.test.ts` dengan ACP palsu (tiru `opencode-acp-runtime.test.ts`): prompt → teks stream → TurnComplete.

## Q8 — Pemetaan tool

`qwen-cli-runtime/qwenTools.ts`: kunci dari `_meta.toolName` (fallback: `kind`). Tiru `opencodeTools.ts`. Tes per baris tabel di `qwen-cli-runtime.test.ts`. Bila nama tool Fungu di kolom ketiga tidak ada di kode Fungu, pakai nama yang dipakai `opencodeTools.ts` untuk tool setara dan catat di Log.

| `_meta.toolName` | Input Qwen | Tool Fungu | Pemetaan input | readOnly |
| --- | --- | --- | --- | --- |
| `read_file` | `file_path`, `offset?`, `limit?`, `pages?` | Read | `file_path`, `offset`, `limit` | ya |
| `write_file` | `file_path`, `content` | Write | sama | tidak |
| `edit` | `file_path`, `old_string`, `new_string`, `replace_all?` | Edit | sama | tidak |
| `run_shell_command` | `command`, `is_background`, `timeout?`, `description?`, `directory?` | Bash | `command`, `description`, `timeout`, `run_in_background`←`is_background` | tidak |
| `glob` | `pattern`, `path?` | Glob | sama | ya |
| `grep_search` | `pattern`, `path?`, `glob?`, `limit?` | Grep | `pattern`, `path`, `glob`, `head_limit`←`limit` | ya |
| `list_directory` | `path`, `ignore?` | LS (atau Glob bila LS tak ada) | `path` | ya |
| `web_fetch` | `url`, `prompt`, `format?` | WebFetch | `url`, `prompt` | ya |
| `web_search` | `query` | WebSearch | `query` | ya |
| `todo_write` | `todos` | TodoWrite | `todos` (cek bentuk item) | ya |
| `agent` | `description`, `prompt`, `subagent_type?`, `model?` | Agent/Task (kartu subagent) | sama | ya |
| `skill` | `skill`, `args?` | Skill | sama | ya |
| `exit_plan_mode` | `plan` | ExitPlanMode | `plan` | ya |
| lainnya / MCP (`_meta.provenance:"mcp"`) | bebas | baris tool generik, `title` dari ACP | `rawInput` apa adanya | tidak |

Subagent: progres anak datang sebagai `tool_call_update` dengan `_meta.subagentProgress: true` pada `toolCallId` milik `agent`. Untuk Q8 cukup jangan menjadikannya tool baru (perbarui kartu Agent atau abaikan); panel subagent penuh = fitur lanjutan di Catatan terbuka.

## Q9 — Izin + mode

`qwen-cli-runtime/qwenPermission.ts`: `session/request_permission` → kartu izin lewat interaction bridge bersama (`isAllowAnswer`/`isRememberAnswer`).

| Jawaban Fungu | optionId Qwen |
| --- | --- |
| Izinkan sekali | `proceed_once` |
| Izinkan selalu | opsi pertama ber-`kind: "allow_always"` yang ditawarkan (`proceed_always` untuk edit, `proceed_always_project` untuk exec/mcp) |
| Tolak | `cancel` |
| Keluar plan, setujui | `proceed_once` (edit tetap minta izin) |
| Keluar plan, tolak | `cancel` |

Selalu pilih dari `options` yang benar-benar dikirim; optionId yang tidak ditawarkan membuat Qwen melempar galat.

Mode Fungu → mode Qwen lewat `session/set_config_option {configId:"mode"}` (atau `session/set_mode`): mode tanya biasa → `default`, terima edit otomatis → `auto-edit`, izinkan semua → `yolo`, plan → `plan`. Cocokkan dengan mode yang dipetakan `opencodePermission.ts`; mode Fungu tanpa padanan → `default` dan catat di spec. Tes: izinkan sekali, izinkan selalu, tolak, keluar plan setuju/tolak.

## Q10 — Resume + catch-up

`session/load {sessionId, cwd, mcpServers: []}` dengan id dari session entry bersama. Qwen me-replay seluruh riwayat sebagai `session/update` (termasuk `user_message_chunk`): adapter **wajib menelan replay ini** dan tidak memancarkannya ke transkrip Fungu (tiru cara opencode menangani replay `session/load`; bila belum ada, tambahkan di `acp-engine/` sebagai perilaku generik dan catat). Galat `-32002` (sesi hilang, mis. `~/.qwen/tmp` dibersihkan) → `session/new` + `formatCatchUpEntries`. `agentLabel` = `Qwen`. Tes: resume id tersimpan dan dipakai; catch-up dari giliran Claude berlabel benar.

## Q11 — AppSettings

`packages/shared/src/validationAppSettings.ts`: `qwenCliEnabled`, `qwenVisibleModels` (di kedua schema, tiru `opencodeFreeEnabled` baris ~589 dan ~696). Cek `settingsSyncService.ts` dan `settingService.ts` untuk daftar field yang perlu ditambah.

## Q12 — UI registry + composer

- `packages/ui/src/external-engine/registry.ts`: descriptor `QWEN_CLI_PROVIDER_ID` dengan capability dari Q1.
- Modul `packages/ui/src/qwen-cli-engine/` (tiru `opencode-engine/`): `useQwenComposerModels` (daftar model dari service + `qwenVisibleModels`), sumber kesiapan untuk `combineExternalEngineReadiness`.
- Sambungkan grup di pemilih model tanpa cabang providerId (lihat cara `SessionPane.tsx`/`V4ComposerToolbar.tsx` memakai grup opencode; bila masih ada cabang per mesin, angkat ke registry dulu dan catat di Log).
- i18n semua bahasa yang ada. `pnpm lint` (cek `react/exhaustive-deps`). Uji jendela tema terang + gelap.

## Q13 — UI kartu pengaturan

`QwenCliCard.tsx` (tiru `OpencodeFreeCard.tsx`): sakelar, status terpasang/versi, petunjuk login di terminal (`qwen` lalu `/auth`), pilihan model terlihat. Ikuti `DESIGN.md`. Uji jendela.

## Q14 — Uji penerimaan + README

Jalankan 8 skenario di [qwen-cli.md](qwen-cli.md#skenario-penerimaan) di Fungu Dev dengan profil terisolasi; catat hasil per skenario di Log. Tambah baris Qwen ke tabel Capability di `mesin-luar-agnostik.md` dan ke tabel "Fitur tambahan Fungu" di `README.md` dan `README.en.md`.

## Temuan Q0

Probe 2026-12-10 terhadap binary `qwen` 0.29.8 (npm global Windows, `agentInfo.version` = "0.29.8") dari worktree `qwen-cli-impl`. Skrip probe di `Fungu-worktrees\_scratch-q0` (di luar repo); profil terisolasi `_profil-qwen-uji` (HOME + USERPROFILE), akun qwen-subscription. Sumber pembanding: tag `v0.29.8` repo QwenLM/qwen-code (clone dangkal, hanya dibaca). Total 3 prompt model: 2 sesuai rencana (qwen4-max) + 1 prompt kecil tambahan (qwen3.8-flash, mode `default`) karena mode default ACP = `auto` sehingga `request_permission` tidak muncul di prompt pertama — lihat Log.

### Shim Windows

- `spawn('qwen', ...)` tanpa `shell:true` → **`ENOENT`** (terverifikasi empiris). `qwen` di PATH adalah `qwen.cmd`.
- Isi `qwen.cmd` menjalankan: `node "%~dp0\node_modules\@qwen-code\qwen-code\cli-entry.js" %*` → resolver shim (Q5) harus menarget `cli-entry.js`, **bukan** `dist/index.js`.
- Probe memakai `spawn(process.execPath, [cli-entry.js, '--acp'])` tanpa shell; stdio JSON-RPC (newline-delimited) bekerja normal.
- stderr sekali cetak warning: "Node.js 24.22.1 can cause high temporary memory usage during shell safety checks…" (isu upstream #15165; tidak memengaruhi protokol).

### initialize (clientCapabilities fs false/false)

```json
{
  "protocolVersion": 1,
  "agentInfo": { "name": "qwen-code", "title": "Qwen Code", "version": "0.29.8" },
  "authMethods": [
    { "id": "openai", "name": "Use OpenAI API key",
      "description": "Requires setting the `OPENAI_API_KEY` environment variable",
      "_meta": { "type": "terminal", "args": ["--auth-type=openai"] } }
  ],
  "agentCapabilities": {
    "loadSession": true,
    "promptCapabilities": { "image": true, "audio": true, "embeddedContext": true },
    "sessionCapabilities": { "list": {}, "resume": {} },
    "mcpCapabilities": { "sse": true, "http": true },
    "_meta": { "imageCapability": { "autoHandlesWrongModel": true, "maxBytes": 10380902, "maxImagesPerTurn": 4 } }
  }
}
```

`initialize` **tidak pernah menolak** walau HOME belum login (galat auth baru muncul di `session/new`).

### session/new (singkat)

```json
{
  "sessionId": "19f93791-…",
  "_meta": { "generatedUi": { "version": 1, "enabled": false, "reason": "unsupported-client" } },
  "models": {
    "currentModelId": "qwen4-max(qwen-subscription)",
    "availableModels": [
      { "modelId": "qwen4-max(qwen-subscription)", "name": "Qwen4-Max", "description": "…",
        "_meta": { "contextLimit": 1000000, "authType": "qwen-subscription", "baseModelId": "qwen4-max",
                   "modalities": { "image": true, "video": true }, "baseUrl": "https://api.qwen.ai/compatible-mode/v1", "isRuntime": false } },
      { "modelId": "qwen3.8-max(qwen-subscription)", "…": "…" },
      { "modelId": "qwen3.8-flash(qwen-subscription)", "…": "…" }
    ]
  },
  "modes": {
    "currentModeId": "auto",
    "availableModes": [ {"id":"plan","…":"…"}, {"id":"default","…":"…"}, {"id":"auto-edit","…":"…"}, {"id":"auto","…":"…"}, {"id":"yolo","…":"…"} ]
  },
  "configOptions": [
    { "id": "mode", "category": "mode", "type": "select", "currentValue": "auto", "options": ["plan","default","auto-edit","auto","yolo"] },
    { "id": "model", "category": "model", "type": "select", "currentValue": "qwen4-max(qwen-subscription)", "options": ["…3 model…"] },
    { "id": "workflow_mode", "type": "select", "currentValue": "off", "_meta": { "qwen.workflowMode": { "available": false, "effective": false, "reason": "workflow_unavailable" } } },
    { "id": "reasoning_effort", "category": "thought_level", "type": "select", "currentValue": "medium",
      "options": ["none","low","medium","high"], "_meta": { "qwenCode/reasoning": { "defaultEffort": "medium" } } }
  ]
}
```

Penting untuk Q1/Q4: **modelId berlangganan = `<baseModelId>(qwen-subscription)`** (bukan id polos), ada **`reasoning_effort`** di configOptions (spec lama menyebut capability `effort` = tidak — perlu diputuskan Q1), dan mode default = `auto`.

`session/set_config_option {configId:"model", value:"qwen4-max(qwen-subscription)"}` → result `{configOptions: […daftar penuh terbaru…]}` (bukan kosong). Set `model` ke `qwen3.8-flash(qwen-subscription)` dan `mode` ke `default` juga berhasil dengan bentuk result sama.

### tool_call / tool_call_update (read_file)

```json
{ "sessionUpdate": "tool_call", "toolCallId": "call_f23a…", "status": "pending",
  "title": "ReadFile", "content": [], "locations": [], "kind": "read", "rawInput": {},
  "_meta": { "toolName": "read_file", "provenance": "builtin", "phase": "preparing" } }
```
```json
{ "sessionUpdate": "tool_call_update", "toolCallId": "call_f23a…", "status": "in_progress",
  "title": "ReadFile: README.md",
  "locations": [{ "path": "C:\\…\\workspace-uji\\README.md", "line": null }], "kind": "read",
  "rawInput": { "file_path": "C:\\…\\workspace-uji\\README.md" },
  "_meta": { "toolName": "read_file", "provenance": "builtin", "startedAt": 1796855663656, "titleIsMachine": true } }
```
```json
{ "sessionUpdate": "tool_call_update", "toolCallId": "call_f23a…", "status": "completed",
  "content": [{ "type": "content", "content": { "type": "text", "text": "# Workspace uji Q0\n" } }],
  "_meta": { "toolName": "read_file", "provenance": "builtin", "startedAt": 1796855663656, "durationMs": 1574 },
  "rawOutput": "" }
```

### tool_call / tool_call_update (run_shell_command)

```json
{ "sessionUpdate": "tool_call", "toolCallId": "call_75bc…", "status": "pending",
  "title": "Shell", "kind": "execute", "rawInput": {},
  "_meta": { "toolName": "run_shell_command", "provenance": "builtin", "phase": "preparing" } }
```
```json
{ "sessionUpdate": "tool_call_update", "toolCallId": "call_75bc…", "status": "in_progress",
  "title": "Shell: dir (Menjalankan perintah dir di direktori kerja)", "kind": "execute",
  "rawInput": { "command": "dir", "description": "Menjalankan perintah dir di direktori kerja" },
  "_meta": { "toolName": "run_shell_command", "provenance": "builtin", "titleIsMachine": false } }
```

Di antara keduanya ada dua `tool_call_update` berisi hanya `_meta.toolLifecycle` (tanpa `status`):

```json
{ "sessionUpdate": "tool_call_update", "toolCallId": "call_f23a…",
  "_meta": { "toolLifecycle": { "v": 1, "kind": "tool", "sessionId": "19f93791-…", "executionId": "5eb36b4f-…",
    "callId": "call_f23a…", "toolName": "read_file", "phase": "started", "executionStatus": "running", "startedAt": 1796855665219 } } }
```
```json
{ "…": "…", "_meta": { "toolLifecycle": { "v": 1, "phase": "ended", "outcome": "success",
    "executionStatus": "success", "executionDurationMs": 9, "…": "…" } } }
```

Pola lifecycle per tool: `tool_call` (pending, rawInput kosong) → `tool_call_update` in_progress (rawInput/title/locations terisi) → `toolLifecycle` started → `toolLifecycle` ended → `tool_call_update` completed (+content). Adapter Q8 harus siap `tool_call_update` **tanpa** `status` (hanya `_meta`).

### Update lain yang teramati

- `usage_update`: `{ "used": 10846, "size": 1000000 }` (pemakaian context window; teramati 2×, bukan kuota).
- `available_commands_update`: daftar slash command (`status`, `advisor`, `tasks`, `workflows`, …) dengan `_meta.source:"builtin-command"`.
- `session_info_update`: **tidak teramati** di probe. Judul sesi tercatat ke `~/.qwen/projects/<project_id>/chats/<sessionId>.title.json`: `{"version":1,"displayName":"Baca README.md lalu jalankan perintah `dir`. Jawab singkat saja.","source":"prompt","updatedAt":"…"}`. Emitter ada di `session/Session.ts` ~:14088–:14101 (`setTitleRecordedCallback` → `session_info_update` + ext `qwen/notify/session/title-update`), kemungkinan terpicu di luar jendela hidup proses probe. Capability `autoTitle` tetap "ya" tapi wajib diverifikasi runtime di Q7/Q10.
- Tidak teramati: `plan`, `current_mode_update`, `config_option_update` (mode/model diganti lewat `set_config_option` yang result-nya sudah memuat daftar terbaru).

### session/request_permission (run_shell_command, mode `default`) + jawaban

Datang sebagai **request agent→klien** (`id` dari sisi agen, teramati `id:0`):

```json
{
  "sessionId": "19f93791-…",
  "options": [
    { "optionId": "proceed_always_project", "name": "Always Allow in project: dir", "kind": "allow_always" },
    { "optionId": "proceed_always_user", "name": "Always Allow for user: dir", "kind": "allow_always" },
    { "optionId": "proceed_once", "name": "Allow", "kind": "allow_once" },
    { "optionId": "cancel", "name": "Reject", "kind": "reject_once" }
  ],
  "toolCall": { "toolCallId": "call_e100…", "status": "pending",
    "title": "dir (Menjalankan perintah dir di direktori kerja)", "kind": "execute",
    "rawInput": { "command": "dir", "description": "…" },
    "_meta": { "toolName": "run_shell_command" } }
}
```

Dijawab `{ "outcome": { "outcome": "selected", "optionId": "proceed_once" } }` → tool jalan → prompt selesai `stopReason: "end_turn"`. Catatan: title di `toolCall` izin = `command (description)` tanpa prefiks "Shell: ".

### stopReason setelah cancel

Prompt kedua (qwen4-max, mode `auto`) dibatalkan dengan `session/cancel` setelah `agent_message_chunk` pertama: result prompt = `{ "stopReason": "cancelled" }` (tanpa `_meta`).

### session/load (proses baru, replay)

Result **bukan kosong** — memuat `{modes, models}` lengkap seperti `session/new`. Replay 12 update datang **sebelum** result: `user_message_chunk` ×2, `agent_thought_chunk` ×2, `agent_message_chunk` ×4, `tool_call` ×2, `tool_call_update` ×2. `tool_call` replay sudah bentuk gabungan (status `in_progress`, rawInput terisi, `_meta.titleIsMachine`) — bukan urutan pending→lengkap seperti live. Setiap update replay membawa `_meta.qwenTranscript.sourceRecordIds`:

```json
{ "sessionId": "19f93791-…",
  "update": { "sessionUpdate": "user_message_chunk",
    "content": { "type": "text", "text": "Baca README.md lalu jalankan perintah `dir`. Jawab singkat saja." },
    "_meta": { "timestamp": 1796855660039,
      "qwenTranscript": { "sourceRecordIds": ["2347b8a8-…"], "segmentId": "2347b8a8-…:0" } } } }
```

Replay tuntas ~105 ms. Adapter Q10 wajib menelan semua update antara `session/load` dikirim dan result diterima.

### Galat belum login (HOME kosong)

`initialize` sukses normal; yang menolak `session/new`:

```json
{ "code": -32000,
  "message": "Authentication required: Use /auth to sign in or configure a model first.",
  "data": { "authMethods": [ { "id": "openai", "name": "Use OpenAI API key", "…": "…" } ] } }
```

**Jebakan terkonfirmasi:** profil uji yang sudah punya `subscription_credentials.json` pun tetap ditolak dengan galat yang sama selama `~/.qwen/settings.json` (berisi `security.auth.selectedType`) tidak ada. `ensureAuthenticated` (acpAgent.ts ~:18436) membaca auth type dari settings, bukan mendeteksi file kredensial. Probe harus melengkapi `settings.json` (`{"security":{"auth":{"selectedType":"qwen-subscription"}},"model":{"name":"qwen4-max","baseUrl":"https://api.qwen.ai/compatible-mode/v1"}}` — struktur yang sama dengan yang ditulis UI interaktif di `dialog-data.ts` ~:743–:746) sebelum `session/new` diterima. Profil asli user punya berkas ini; profil uji tadinya tidak. Implikasi Q6: deteksi `needsLogin` = `-32000`; implikasi Q13: petunjuk login harus menyebut memilih model/provider di `/auth`, bukan hanya login.

### Riwayat & data di profil

- Riwayat chat: `~/.qwen/projects/<project_id>/chats/<sessionId>.jsonl` (+ `.title.json`, `.prompt-time.json`) — bukan di `~/.qwen/tmp` seperti dugaan tabel lama.
- Ledger token: `~/.qwen/usage/token-usage-YYYY-MM.jsonl` per model (`inputTokens`, `outputTokens`, `cachedTokens`, `thoughtsTokens`, `totalTokens`, `apiDurationMs`; tanpa field batas kuota). Tidak ada sinyal kuota/rate-limit yang terbaca lewat ACP selama probe.
- Flag `--help`: `--acp` ada; `--experimental-acp` tersembunyi tapi masih ada di `parse-arguments.ts` (:100–:106) dengan warning deprecation (:432–:435); `--approval-mode` choices persis 5 mode; `--auth-type` choices termasuk `qwen-subscription`.

## Catatan terbuka

- Qwen OAuth gratis punya batas harian; jalur ACP tidak punya sinyal kuota khusus (dicek di source). Capability `quota` = tidak. Q0 menguatkan: selama probe tidak ada sinyal kuota; ledger token lokal `~/.qwen/usage/token-usage-*.jsonl` hanya total pemakaian tanpa batas, dan `usage_update` = konteks window.
- Panel subagent penuh untuk Qwen (`_meta.subagentProgress`) = fitur lanjutan, ikut [subagent-panel-claude.md](subagent-panel-claude.md).
- `usage_update` bisa dipakai indikator konteks nanti ([indikator-konteks-claude.md](indikator-konteks-claude.md)). Q0: bentuknya `{used, size}`.
- **(Q0) `reasoning_effort` ada di configOptions 0.29.8** (category `thought_level`, opsi none/low/medium/high, per-model). Spec `qwen-cli.md` menyebut capability `effort` = tidak — Q1 harus memutuskan apakah ini berubah; bila dipakai, jalurnya `session/set_config_option` yang sama dengan model/mode.
- **(Q0) `session_info_update` tidak teramati di probe** walau emitter-nya ada dan judul tercatat di `.title.json`. Q7/Q10 wajib verifikasi runtime sebelum mengandalkan `autoTitle`; siapkan fallback (judul dari prompt pertama) bila update tidak pernah datang.
- **(Q0) Warning stderr qwen di Node 24** ("high temporary memory usage during shell safety checks", upstream #15165) — jangan diperlakukan sebagai galat oleh spawn wrapper Q5.
- **(Q0) Mode default ACP = `auto`** (classifier auto-approve aksi aman). Pemetaan mode Fungu (Q9) harus eksplisit menyetel mode, tidak mengandalkan default, bila ingin kartu izin selalu muncul.

## Log

| Tanggal | Task | Commit | Catatan |
| --- | --- | --- | --- |
| 2026-12-10 | Q0 | 6b2b12f | **done.** Probe binary 0.29.8 lewat `node cli-entry.js --acp` (spawn `qwen` tanpa shell = ENOENT). 3 prompt model: 2 sesuai rencana + 1 prompt kecil flash (penyimpangan: mode default `auto` membuat `request_permission` tidak muncul di prompt 1, jadi perlu 1 prompt mode `default` untuk menangkap bentuk izin — tetap hemat, tanpa retry/loop). Penyimpangan lain: agen menambahkan `settings.json` (selectedType `qwen-subscription` + model) ke profil uji `_profil-qwen-uji` karena kredensial saja ditolak ACP (-32000); struktur meniru yang ditulis UI interaktif. Tabel rujukan dikoreksi di baris: Bin, initialize, Auth, session/new, Mode, session/update, tool_call, Izin, Cancel, Resume, Kuota. Untuk Q1: modelId berformat `<base>(qwen-subscription)`, configOptions memuat `reasoning_effort`, result `session/load` = `{modes, models}`, replay wajib ditelan adapter, `set_config_option` result memuat daftar configOptions penuh. Tidak ada perubahan kode produk; hanya file papan ini. |
