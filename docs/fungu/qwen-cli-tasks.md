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
| Q1 | Kunci spec + daftar beda opencode vs Qwen | done (2026-12-10) | Q0 | rendah |
| Q2 | Angkat klien ACP murni dari `shared/opencode` ke `shared/acp` | done (2026-12-10) | Q1 | sedang |
| Q3 | Angkat sesi ACP runtime ke `acp-engine/` (opencode jadi descriptor) | **dipecah (2026-12-10) → Q3a + Q3b** (estimasi diff ~2.900 baris > 600) | Q2 | tinggi |
| Q3a | Angkat stream ACP ke `acp-engine/` (hook toolInfo/mapTool/judul per engine) | done (2026-12-10) | Q2 | sedang |
| Q3b | Angkat sesi + controller ACP ke `acp-engine/` + `AcpEngineDescriptor` (opencode menyusut jadi descriptor) | done (2026-12-10) | Q3a | tinggi |
| Q4 | `shared/qwen-cli`: contract, policy, model value | done (2026-12-10) | Q1 | rendah |
| Q5 | `shared/qwen-cli/node`: cari binary + spawn (Windows shim) | done (2026-12-10) | Q4 | sedang |
| Q6 | `qwen-cli-service` di Host + sumber kesiapan | done (2026-12-10) | Q5 | sedang |
| Q7 | Runtime: daftarkan engine `qwen-cli` di atas `acp-engine` | done (2026-12-10) | Q3b, Q5 | sedang |
| Q8 | Pemetaan tool Qwen → tool Fungu | in-progress (2026-12-10, sesi orkestrator qwen-cli-impl) | Q7 | sedang |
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

Diisi Q1 (2026-12-10). Kolom opencode diverifikasi dari kode nyata (`shared/opencode/node.ts`, `policy.ts`, `models.ts`; `opencode-acp-runtime/opencodeSession.ts`, `opencodePermission.ts`, `opencodeTools.ts`, `opencodeSubagent.ts`, `opencodeStream.ts`) dan [Temuan T0](opencode-tasks.md#temuan-t0-2026-12-02); kolom Qwen dari Temuan Q0 (binary 0.29.8). Tabel ini input langsung `AcpEngineDescriptor` (Q3).

| Hal | opencode-acp (kode nyata + T0) | qwen-cli (Temuan Q0) | Implikasi untuk `AcpEngineDescriptor` (Q3) |
| --- | --- | --- | --- |
| Cara spawn + args | Resolver shim Windows `opencode.cmd` → **`opencode.exe`** (`readShimTarget`), spawn langsung `shell:false`, args `["acp"]`, cwd workspace, env digabung `buildOpencodeEnv`. macOS/Linux: `opencode` dari PATH. Versi: `opencode --version`. | `spawn('qwen')` tanpa shell → **ENOENT** (shim `qwen.cmd` = `node "%~dp0\node_modules\@qwen-code\qwen-code\cli-entry.js" %*`). Spawn aman = resolve shim → **`node <cli-entry.js> --acp`** (file JS, bukan .exe). `--experimental-acp` usang, jangan dipakai. stderr sekali warning Node 24 (#15165) — bukan galat. | `spawn(cwd, env)` harus menghasilkan `{command, args}` (opencode: exe+`["acp"]`; Qwen: `process.execPath`/node+`[cli-entry.js,"--acp"]`). Resolver shim Q5 menarget `.js`, tidak bisa menyalin resolver opencode yang menarget `.exe`; hanya pola baca shim yang bisa diangkat ke `shared/acp/node.ts`. stderr = tail diagnostik, bukan error. |
| Konfigurasi izin | Env **`OPENCODE_CONFIG_CONTENT`** disuntik saat spawn (`OPENCODE_ASK_CONFIG`: permissions v2 edit+shell = ask) → **setiap** edit/shell pasti tiba sebagai `session/request_permission`. Mode Fungu ditegakkan sisi klien (`opencodeAutoAllows`) + agent mode `build`/`plan` via `set_config_option {configId:"mode"}`. | Tidak ada env konfigurasi. Izin dikendalikan **mode** (5 approval-mode: `plan/default/auto-edit/auto/yolo`); **default ACP = `auto`** → classifier auto-approve aksi aman, kartu izin tidak muncul. Mode disetel via `session/set_config_option {configId:"mode"}` per sesi (flag `--approval-mode` hanya berlaku saat spawn). | `permissionConfig` per engine: opencode = env injection + agent mode; Qwen = **wajib setel mode eksplisit setelah `session/new`** sesuai policy Fungu (mode "tanya" → `default`, bukan mengandalkan default `auto`). Ganti mode tanpa respawn di kedua engine. |
| Cara pilih model + bentuk result `set_config_option` | `session/set_config_option {configId:"model", value}` sebelum tiap prompt (`applyConfig`); value = `provider/model` polos dari configOptions `model`; result = **`configOptions` lengkap** dan itu satu-satunya sumber `currentValue` (jangan asumsikan sukses). `session/set_model` tidak ada (-32601). | Metode dan bentuk result **sama** (configOptions penuh, termasuk entri `reasoning_effort` yang tidak ada di 0.29.7). Tapi **modelId = `<base>(<authType>)`**, mis. `qwen4-max(qwen-subscription)`; daftar dari `models.availableModels` hasil `session/new` (configOptions `model` juga memuatnya). `unstable_setSessionModel` ada tapi tidak dipakai. | `selectModel(conn, sessionId, modelId)` bisa satu signature generik; modelId opaque string per engine (tanda kurung Qwen aman di `encodeCustomModelValue`/`decodeCustomModelValue` karena separator `:` pertama). Membaca `configOptions` dari result = perilaku generik `acp-engine`. |
| Sumber nama tool | Field **`name` top-level**, huruf kecil (`read`, `write`, `edit`, `execute`, …); fallback `kind` lalu `title` (`toolToken`). `rawInput.path` **relatif** → di-resolve ke cwd sesi; `locations[].path` absolut. | **Tidak ada `name` top-level**; nama di **`_meta.toolName`** (`read_file`, `run_shell_command`, `edit`, `glob`, `grep_search`, …); fallback `kind` (KIND_MAP). `tool_call` awal: `status:"pending"`, `rawInput:{}`, title = displayName saja, `_meta.phase:"preparing"`; `rawInput`/`locations` baru terisi di `tool_call_update` pertama, path sudah absolut. | `mapTool(update)` per engine (Q8 untuk Qwen). Engine generik tidak boleh mengasumsikan field `name` atau rawInput terisi di `tool_call` awal; normalisasi path (relatif vs absolut) bagian dari mapTool. |
| `tool_call_update` tanpa `status` | Update selalu membawa `status` (`in_progress`/`completed`/`failed`). | Ada update **tanpa `status`** — hanya `_meta.toolLifecycle {v:1, phase:started/ended, executionStatus}`. Pola: pending → in_progress → lifecycle started → lifecycle ended → completed(+content). | Adapter stream di `acp-engine` tidak boleh mewajibkan `status`; update tanpa status diabaikan aman (atau log `debug`), `toolLifecycle` tidak dipetakan ke UI. |
| optionId izin | Options kinds `allow_once`/`allow_always`/`reject_once`; adapter memilih **berdasarkan kind** dengan fallback literal (`once`/`always`/`reject`) — `optionFor` di `opencodePermission.ts`. Jawaban `{outcome:{outcome:"selected",optionId}}`; akhir giliran `{outcome:{outcome:"cancelled"}}`. | Kind sama; exec (mode `default`) mengirim **persis 4**: `proceed_always_project`, `proceed_always_user` (allow_always), `proceed_once` (allow_once), `cancel` (reject_once). Bentuk jawaban sama persis. optionId yang tidak ditawarkan → Qwen melempar galat. | Logika pilih-by-kind + jawaban `{outcome:...}` **generik, angkat ke `acp-engine`**; literal optionId hanya fallback per engine. "Izinkan selalu" = opsi `allow_always` pertama yang benar-benar dikirim. |
| Bentuk subagent | Tool `subagent`/`task`; anak = sesi terpisah; update anak lewat notifikasi khusus **`opencode/session/child_update`**; penghubung = `rawOutput.metadata.sessionID` di `tool_call_update` induk (`OpencodeSubagentTracker`). | Tool `agent` (kind `other`); **tidak ada kanal sesi anak** — progres anak = `tool_call_update` pada `toolCallId` induk dengan `_meta {subagentProgress:true, subagentType, provenance:'subagent'}`. | Tracker subagent tetap khusus opencode (hook descriptor opsional); Qwen Q8 cukup perbarui kartu Agent / abaikan `_meta.subagentProgress` (panel penuh = Catatan terbuka). |
| Judul sesi (autoTitle) | `session_info_update {title}` **teramati** (T0, D2); diteruskan sekali per sesi Fungu (`onSessionTitle` → `persistGeneratedTitle`); placeholder `New session - <ISO>` difilter. | Emitter ada di source tapi **tidak teramati saat probe**; judul tercatat ke `chats/<sessionId>.title.json` (`source:"prompt"`). | Jalur `session_info_update` → `autoTitle` tetap generik; Qwen wajib verifikasi runtime Q7/Q10 + **fallback judul dari prompt pertama** bila update tidak pernah datang. Filter placeholder per engine (bentuk placeholder Qwen belum teramati). |
| Replay & result `session/load` | Replay sebelum result (termasuk `user_message_chunk`) ditelan lewat flag `replaying`; result = `configOptions` (2.4.3: model+mode, tanpa effort); sesi hilang → **`-32602`** "session not found" → `session/new` + catch-up penuh (`resumeFailed`). | Replay 12 update **sebelum** result (termasuk `user_message_chunk`; `tool_call` replay sudah bentuk gabungan, `_meta.qwenTranscript.sourceRecordIds`); result = **`{modes, models}`** lengkap (bukan configOptions); sesi hilang → **`-32002`**. Riwayat di `~/.qwen/projects/<project_id>/chats/<sessionId>.jsonl`. | Mekanisme "telan semua update antara request load dan result" generik (flag replay sama). **Kode galat sesi hilang beda per engine** (-32602 vs -32002) → klasifikasi di descriptor. Parsing result load per engine (configOptions vs modes/models). |
| Galat auth | Tidak ada kode khusus; `classifyOpencodeError` mengklasifikasi **teks** (`auth required\|authentication required\|not authenticated\|unauthorized` → `fungu.opencode.authRequired`). Petunjuk login `opencode auth login`. | `initialize` **tidak pernah menolak**; galat auth baru di **`session/new`**: `-32000` berprefiks "Authentication required: " + `data.authMethods`. Jebakan: kredensial saja tanpa `security.auth.selectedType` di `~/.qwen/settings.json` tetap `-32000`. Refresh gagal → `-32000` "Authentication failed: …". | Klasifikasi galat per engine (teks vs kode `-32000` di session/new). Q6: `needsLogin` = `-32000` dari `session/new` saat fetch daftar model. Q13: petunjuk login menyebut memilih model/provider di `/auth`, bukan hanya sign-in. |
| effort / reasoning | configOptions 2.4.3 punya `effort` (category `thought_level`: low/medium/high/xhigh/max/default) — ditoleransi dan diabaikan (capability `effort` = tidak). | configOptions 0.29.8 punya **`reasoning_effort`** (category `thought_level`: none/low/medium/high, per-model, default `medium`). | **Keputusan Q1: capability `effort` tetap `tidak`** untuk kedua engine; `reasoning_effort` tidak dipetakan dulu (fitur lanjutan lewat `set_config_option` yang sama — Catatan terbuka). `acp-engine` tidak boleh crash melihat configOptions tak dikenal. |
| Result prompt & cancel | Result `{stopReason, usage:{inputTokens,outputTokens,totalTokens,cachedReadTokens?}}`; cancel → `stopReason:"cancelled"`; deny → giliran `cancelled`. | Cancel → `{stopReason:"cancelled"}` (tanpa `_meta`); `end_turn` membawa `_meta.qwen.branchPoint`; tidak teramati `usage` di result prompt (`usage_update {used,size}` = context window, bukan kuota). | Pembacaan `usage` di result prompt harus opsional/lenient (Qwen bisa tanpa usage); `stopReason` diperlakukan generik. |


## Q2 — Angkat klien ACP murni ke `shared/acp`

**Tujuan:** tanpa perubahan perilaku. `packages/shared/src/opencode/acp.ts` (JSON-RPC stdio, tipe pesan ACP) dipindah menjadi modul baru `packages/shared/src/acp/` (`index.ts`, `contract.ts`, `module.ts`, `CONTRACT.md`, `contract.example.ts`; tiru bentuk `shared/opencode`).

- Bagian yang menyebut opencode (nama env, konfigurasi izin, normalisasi model) **tetap** di `shared/opencode`.
- `shared/opencode` me-re-export simbol yang dipindah supaya importir lama tetap jalan; lalu ganti importir ke `@zcode/shared/acp` dan hapus re-export.
- Daftarkan modul di `architecture-policy.yaml` dan `exports` `packages/shared/package.json` (cek pola entri `opencode`).

**Selesai bila:** typecheck, lint, architecture check lolos; tes `tests/opencode-acp-runtime.test.ts`, `opencode-subagent-*.test.ts`, `opencode-model-persistence.test.ts` lolos tanpa diubah.

## Q3 — Angkat sesi ACP runtime ke `acp-engine/`

> **Dipecah (2026-12-10):** estimasi diff whole-Q3 ~2.900 baris (>600), jadi Q3 dipecah sesuai aturan pecah: **Q3a (stream)** — angkat `opencodeStream.ts` + tipe turn/tool record + pembaca ACP generik (`AcpToolInfo`, teks hasil tool) ke `acp-engine/` dengan hook per engine (`toolInfo`, `mapTool`, `isPlaceholderTitle`); **Q3b (sesi+controller)** — angkat `opencodeSession.ts` + `controller.ts`, definisikan `AcpEngineDescriptor` lengkap (spawn, initializeParams, selectModel, permissionConfig, klasifikasi galat, capability, hook subagent), susut `opencode-acp-runtime/` jadi descriptor, lalu uji jendela opencode. Sisa bagian Q3 di bawah berlaku untuk Q3b.

**Tujuan:** tanpa perubahan perilaku opencode. Buat `apps/zcode-cli/packages/bootstrap/src/acp-engine/` berisi sesi + controller + stream ACP generik yang hari ini ada di `opencode-acp-runtime/opencodeSession.ts`, `controller.ts`, `opencodeStream.ts`.

- Definisikan `AcpEngineDescriptor` (isi final dari daftar beda di Q1), kira-kira: `providerId`, `agentLabel`, `spawn(cwd, env)`, `selectModel(conn, sessionId, modelId)`, `mapTool(update) → { tool, input, readOnly }`, `permissionConfig(mode)`, capability.
- `opencode-acp-runtime/` menyusut menjadi descriptor opencode + `opencodeTools.ts`, `opencodePermission.ts`, `opencodeSubagent.ts` (subagent tetap khusus opencode, dipanggil lewat hook descriptor opsional).
- Tidak ada `if (providerId === ...)` di `acp-engine/`.
- Pecah bila diff >600 baris: Q3a (stream), Q3b (sesi+controller). Tambahkan baris ke tabel bila dipecah.

**Selesai bila:** semua tes bootstrap opencode lolos tanpa diubah; `grep -rn "opencode" apps/zcode-cli/packages/bootstrap/src/acp-engine` kosong; uji jendela singkat opencode (satu prompt + satu tool + izin) di Fungu Dev.

### Q3a — stream (bagian pecahan Q3)

Buat modul `apps/zcode-cli/packages/bootstrap/src/acp-engine/` (daftarkan di `architecture-policy.yaml`) berisi stream ACP generik hasil angkat `opencodeStream.ts`: `AcpStreamPort` + `closeAcpSegments`, `handleSessionInfoUpdate`, `mergeToolInfo`, `ensureToolStarted`, `handleAcpUpdate`; tipe turn/tool record generik (`AcpActiveTurn`, `AcpToolRecord`); pembaca ACP generik (`AcpToolInfo`, teks hasil tool). Perbedaan per engine lewat hook di port: `toolInfo(update)` (sumber nama tool), `mapTool(info, cwd) → {tool, input, readOnly}`, `isPlaceholderTitle(title)`. `opencodeStream.ts` menyusut jadi hook opencode + alias/re-export; sesi, izin, dan subagent opencode memakai stream generik tanpa perubahan perilaku. `AcpEngineDescriptor` utuh didefinisikan di Q3b (hook Q3a adalah kandidat field `mapTool`/filter judul). **Selesai bila:** typecheck/lint/architecture lolos; semua tes bootstrap opencode lolos tanpa diubah (import path boleh berubah, catat); grep `opencode` di `acp-engine/` kosong. Tanpa uji jendela (ditunda ke Q3b).

### Q3b — sesi + controller + descriptor (bagian pecahan Q3)

Angkat `opencodeSession.ts` + `controller.ts` ke `acp-engine/` sebagai sesi/controller generik; definisikan `AcpEngineDescriptor` final (dari tabel beda Q1): `providerId`, `agentLabel`, `spawn(cwd, env)`, `initializeParams`, `selectModel(conn, sessionId, modelId)`, `mapTool`, `permissionConfig(mode)`, klasifikasi galat sesi-hilang (opencode `-32602`) dan auth, capability, hook opsional subagent; hook stream Q3a disuplai dari descriptor. `opencode-acp-runtime/` menyusut jadi descriptor opencode + `opencodeTools.ts`, `opencodePermission.ts`, `opencodeSubagent.ts`; registry engine tetap sama perilakunya. Perilaku generik Q1 yang harus hidup di sesi generik: telan replay `session/load` (flag `replaying`), pilih-izin-by-kind + `{outcome:{outcome:"selected",optionId}}` (angkat `opencodePermission.ts` bila memungkinkan tanpa perubahan perilaku), `tool_call_update` tanpa `status` aman, usage result prompt lenient. **Selesai bila:** syarat "Selesai bila" Q3 di atas (termasuk uji jendela opencode).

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
- **(Q0) `reasoning_effort` ada di configOptions 0.29.8** (category `thought_level`, opsi none/low/medium/high, per-model). Spec `qwen-cli.md` menyebut capability `effort` = tidak — Q1 harus memutuskan apakah ini berubah; bila dipakai, jalurnya `session/set_config_option` yang sama dengan model/mode. **(Keputusan Q1: capability `effort` tetap `tidak`; `reasoning_effort` tidak dipetakan dulu — fitur lanjutan, jalurnya sudah siap lewat `set_config_option`.)**
- **(Q0) `session_info_update` tidak teramati di probe** walau emitter-nya ada dan judul tercatat di `.title.json`. Q7/Q10 wajib verifikasi runtime sebelum mengandalkan `autoTitle`; siapkan fallback (judul dari prompt pertama) bila update tidak pernah datang.
- **(Q0) Warning stderr qwen di Node 24** ("high temporary memory usage during shell safety checks", upstream #15165) — jangan diperlakukan sebagai galat oleh spawn wrapper Q5.
- **(Q0) Mode default ACP = `auto`** (classifier auto-approve aksi aman). Pemetaan mode Fungu (Q9) harus eksplisit menyetel mode, tidak mengandalkan default, bila ingin kartu izin selalu muncul.

## Log

| Tanggal | Task | Commit | Catatan |
| --- | --- | --- | --- |
| 2026-12-10 | Q0 | 6b2b12f | **done.** Probe binary 0.29.8 lewat `node cli-entry.js --acp` (spawn `qwen` tanpa shell = ENOENT). 3 prompt model: 2 sesuai rencana + 1 prompt kecil flash (penyimpangan: mode default `auto` membuat `request_permission` tidak muncul di prompt 1, jadi perlu 1 prompt mode `default` untuk menangkap bentuk izin — tetap hemat, tanpa retry/loop). Penyimpangan lain: agen menambahkan `settings.json` (selectedType `qwen-subscription` + model) ke profil uji `_profil-qwen-uji` karena kredensial saja ditolak ACP (-32000); struktur meniru yang ditulis UI interaktif. Tabel rujukan dikoreksi di baris: Bin, initialize, Auth, session/new, Mode, session/update, tool_call, Izin, Cancel, Resume, Kuota. Untuk Q1: modelId berformat `<base>(qwen-subscription)`, configOptions memuat `reasoning_effort`, result `session/load` = `{modes, models}`, replay wajib ditelan adapter, `set_config_option` result memuat daftar configOptions penuh. Tidak ada perubahan kode produk; hanya file papan ini. |
| 2026-12-10 | Q1 | f2789c7 | **done.** Dokumen saja (papan + `qwen-cli.md`), tanpa push sesuai instruksi orkestrator. Tabel "Beda opencode vs Qwen" diisi 12 baris; sisi opencode diverifikasi dari kode nyata (`shared/opencode/{node,policy,models}.ts`, `opencode-acp-runtime/{opencodeSession,opencodePermission,opencodeTools,opencodeSubagent,opencodeStream}.ts`) + Temuan T0, sisi Qwen dari Temuan Q0. Keputusan Q1: capability `effort` tetap `tidak` walau 0.29.8 punya `reasoning_effort` (fitur lanjutan, dicatat di Catatan terbuka); `autoTitle` tetap `ya` tapi ditandai berisiko (emitter ada, tidak teramati saat probe) dengan fallback judul dari prompt pertama + verifikasi wajib Q7/Q10. Spec disesuaikan fakta Q0: spawn `node <cli-entry.js> --acp`, mode default `auto` wajib disetel eksplisit, modelId `<base>(<authType>)`, nama tool dari `_meta.toolName`, `tool_call_update` tanpa `status`, riwayat `~/.qwen/projects/.../chats/`, sesi hilang `-32002` (beda dari opencode `-32602`), auth `-32000` di `session/new` + jebakan `settings.json.selectedType`. Penyesuaian skenario penerimaan: hanya #2 (kartu izin diuji pada mode Fungu yang meminta izin, karena mode bawaan Qwen `auto` menyetujui sendiri aksi aman) — dituntut fakta Q0. Catatan untuk Q2: `shared/opencode/acp.ts` + perilaku replay/`replaying` dan pilih-izin-by-kind layak diangkat generik. Untuk Q3: descriptor minimal `spawn→{command,args}`, `selectModel`, `mapTool`, `permissionConfig` (env vs setel-mode), klasifikasi galat (teks vs `-32000`/`-32002` vs `-32602`), parsing result load (`configOptions` vs `{modes,models}`), hook subagent opsional. Untuk Q4: modelId Qwen opaque (tanda kurung aman di `encodeCustomModelValue`). Tidak ada penyimpangan cakupan. |
| 2026-12-10 | Q2 | 23747c4 (Q2a), 6d9c2ec (Q2b) | **done.** Modul baru `packages/shared/src/acp/` (`index.ts`, `contract.ts`, `client.ts`, `module.ts`, `CONTRACT.md`, `contract.example.ts`) berisi klien ACP murni yang dipindah dari `shared/opencode/acp.ts`: `AcpRpcError`, `ACP_METHOD_NOT_FOUND`, `AcpClientOptions`, `AcpPromptAttachment` (contract.ts), `AcpClient`, `acpPromptBlocks` (client.ts). Tetap di `shared/opencode` (menyebut opencode): `ACP_INITIALIZE_PARAMS` (memuat `_meta` `OPENCODE_CHILD_SESSION_UPDATES`), `OPENCODE_CHILD_SESSION_UPDATES`, `OPENCODE_CHILD_UPDATE_METHOD`, `OpencodeChildUpdate`, `parseOpencodeChildUpdate`. Migrasi dua tahap sesuai papan: (a) re-export transisi di `shared/opencode`, (b) 6 importir dipindah ke `@zcode/shared/acp` / `../acp/index.js` (`shared/opencode/node.ts`, `opencodeSession.ts`, `tests/opencode-acp-pure.test.ts`, `tests/opencode-acp-fake-peer.ts`; index.ts + acp.ts opencode dibersihkan dari re-export). Modul `acp` didaftarkan di `architecture-policy.yaml` + `exports` `package.json` (`./acp`); requires `opencode` dan `opencode-acp-runtime` (+`module.ts` masing-masing) ditambah `acp`. **Penyimpangan/keputusan:** (1) layer modul `acp` = `adapters`, bukan `domain` — rule `domain-io` menolak `setTimeout` di `AcpClient` (sama seperti `opencode`); (2) baris import dua file tes bootstrap ikut diubah (hanya path import, ekspektasi tidak disentuh) karena tahap (b) mewajibkan tidak ada importir lama tersisa; (3) komentar yang menyebut opencode di kode yang dipindah digenerikkan (tanpa perubahan perilaku). Verifikasi: `pnpm typecheck` OK; `pnpm lint` OK (538 warnings/0 errors, sama dengan baseline sebelum perubahan, tidak ada warning di file baru); `pnpm architecture:check --changed` OK (0 violation); `pnpm --filter @zcode/bootstrap typecheck` OK (setelah build dependensi); tes bootstrap 7 file (acp-runtime 41, acp-pure 12, child-update 5, node 6+1 skip, subagent-tracker 5, subagent-replay 1, model-persistence 2) = **71 passed, 1 skipped, 0 failed**, tanpa mengubah tes. Catatan lingkungan: worktree ini butuh `pnpm --filter @zcode/contracts build` dan `pnpm --filter @zcode/bootstrap... build` dulu agar typecheck/tes bootstrap bisa resolve `@zcode/*` (dist tidak di-commit). Tanpa push sesuai instruksi orkestrator. **Catatan untuk Q3:** `acp-engine/` mengimpor klien murni dari `@zcode/shared/acp` (satu-satunya implementasi JSON-RPC ACP); `ACP_INITIALIZE_PARAMS` tetap khusus opencode → descriptor Q3 harus menyuplai params `initialize` per engine (Qwen: tanpa `_meta` child-session, capability fs/terminal sama-sama false); `acpPromptBlocks` generik dan sudah dipakai bersama. |
| 2026-12-10 | Q3a | 10fa495a (pecah+in-progress), 2e27be6b (kode) | **done.** **Aturan pecah diterapkan:** estimasi diff whole-Q3 ~2.900 baris (>>600) → Q3 dipecah jadi Q3a (stream) + Q3b (sesi+controller+`AcpEngineDescriptor`), dua baris ditambah di tabel status, dependensi Q7 diubah ke Q3b. Hanya Q3a dikerjakan sesi ini. Modul baru `apps/zcode-cli/packages/bootstrap/src/acp-engine/` (layer adapters, requires `external-engine`+`zcode-cli`, didaftarkan via `pnpm architecture:adopt` lalu entri policy dirapikan manual): `acpStream.ts` (`AcpStreamPort` + `closeAcpSegments`, `handleSessionInfoUpdate`, `mergeToolInfo`, `ensureToolStarted`, `handleAcpUpdate` generik), `acpTurn.ts` (`AcpActiveTurn`, `AcpToolRecord` + field baru `readOnly` hasil `mapTool`), `toolInfo.ts` (`AcpToolInfo`, `readToolResultText` — dipindah dari `opencodeTools.ts`), + `index.ts`/`module.ts`/`contract.ts`/`contract.example.ts`/`CONTRACT.md`. Perbedaan per engine lewat hook di port: `toolInfo(update)` (sumber nama tool), `mapTool(info, cwd) → {tool, input, readOnly}`, `isPlaceholderTitle?(title)`. `opencode-acp-runtime/` menyusut: `opencodeStream.ts` 229→71 baris (hook opencode `opencodeStreamHooks` + alias/re-export nama lama), `opencodeTurn.ts` jadi alias, `opencodeTools.ts` kehilangan bagian generik; `opencodeSession.ts`/`opencodeSubagent.ts` hanya +spread hooks; `opencodePermission.ts` tidak berubah; requires modul +`acp-engine`. Perilaku generik Q1 di stream: `tool_call_update` tanpa `status` hanya merge info (tidak menggerakkan siklus hidup), announcement tool tetap ditunda sampai input nyata, placeholder judul difilter hook. **Penyimpangan:** (1) `architecture:adopt` menulis ulang format flow-list seluruh `architecture-policy.yaml` (~490 baris churn kosmetik di file upstream) → di-revert, dua perubahan dimaksud (entri `acp-engine`, requires opencode +`acp-engine`) diterapkan manual (+16/-0); (2) `pnpm fmt:check` gagal repo-wide **pre-existing** (9926/10293 file; tidak satu pun file bootstrap/src terdaftar — dikecualikan oxfmt), bukan akibat perubahan ini; (3) tidak ada file tes yang diubah (termasuk import path) — alias `OpencodeActiveTurn`/`OpencodeToolRecord`/`OpencodeStreamPort` dipertahankan. Verifikasi: `pnpm typecheck` root OK; `pnpm --filter @zcode/bootstrap exec tsc --noEmit` OK (tanpa rebuild dist, build Q2 masih ada); `pnpm lint` OK (538 warnings/0 errors = baseline Q2, nol warning di file baru/diubah); `pnpm architecture:check --changed` OK (0 violation); tes bootstrap 7 file opencode = **71 passed, 1 skipped, 0 failed** (identik baseline Q2, tanpa mengubah tes, tanpa build ulang); `grep -rn "opencode" src/acp-engine` = **kosong**. Uji jendela tidak dilakukan (hanya untuk Q3 penuh). Tanpa push sesuai instruksi orkestrator. **Catatan untuk Q3b:** `AcpEngineDescriptor` didefinisikan di Q3b; hook Q3a (`toolInfo`, `mapTool`, `isPlaceholderTitle`) adalah kandidat field descriptor (Q1: `mapTool(update) → {tool, input, readOnly}` — pertimbangkan menyatukan `toolInfo`+`mapTool` saat descriptor dibuat, stream memanggil keduanya berurutan di `mergeToolInfo`). `opencodeStreamHooks` dipakai dua tempat (sesi induk + streamPort anak di `opencodeSubagent.ts`); saat descriptor ada, subagent hook harus menerima stream hooks dari descriptor yang sama. Sisa angkat: `opencodeSession.ts` (replay flag `replaying`, klasifikasi galat `-32602`, usage lenient, `ACP_INITIALIZE_PARAMS` → `initializeParams` descriptor), `controller.ts` (idle reaper, title-once, catch-up), dan pertimbangkan angkat pilih-izin-by-kind dari `opencodePermission.ts` (literal `once`/`always`/`reject` = fallback per engine). |
| 2026-12-10 | Q3b | 4daca66d (in-progress), 31be1fa7 (kode) | **done.** Modul `acp-engine/` kini memuat seluruh mekanik generik: `descriptor.ts` (`AcpEngineDescriptor` + `AcpTurnError` + tipe proses/policy/config/subagent), `acpSession.ts` (`AcpEngineSession`: spawn→`initialize`→`session/load`/`new`, flag `replaying` menelan replay sebelum result, `resumeFailed` lewat `isSessionLostError`, model lewat hook `selectModel` + mode generik `set_config_option`, usage lenient, stop/cancel+grace, event order sama), `acpController.ts` (`createAcpController`: antrean prompt, idle reaper, title-once, catch-up lintas engine generik `acpCatchUp.ts` via `agentName`, simpan/baca id sesi via hook descriptor), `acpPermission.ts` (`handleAcpPermissionRequest`: pilih-by-kind + `{outcome:{outcome:"selected",optionId}}` generik; literal optionId + auto-allow dari port/descriptor). Bentuk final descriptor: `providerId`, `agentName`, `agentLabel`, `logModule`, `errorType`, `resultTurnPhase`, `interactionPrefix`, `idleProcessTimeoutMs`, `initializeParams`, `permissionOptionFallbacks`, `streamHooks`, `startProcess`, `isNotInstalledError`, `classifyError`, `isRetryableError`, `isSessionLostError?`, `policyFromSessionMode`, `autoAllows`, `parseConfig`, `selectModel`, `registerStop`, `registerInteraction`, `registerModeSync`, `read/writeStoredEngineSessionId`, `createSubagents?`. `opencode-acp-runtime/` menyusut: `opencodeDescriptor.ts` (baru; semua fakta opencode incl. tracker subagent via `createSubagents` yang menerima `streamHooks` descriptor), `opencodeSession.ts` 777→47 baris (fasad + `onOpencodeSessionId`), `controller.ts` 212→30 (pembungkus), `opencodePermission.ts` 144→26 (fallback `once`/`always`/`reject`), `contextCatchUp.ts` jadi pembungkus generik, `opencodeTools.ts` kehilangan reader generik (pindah ke `acp-engine/toolInfo.ts`, re-export dipertahankan), `opencodeSubagent.ts` +deps `streamHooks?` opsional; `engine.ts`/`index.ts`/pendaftaran registry tidak berubah. Pembaca generik `readRawInput`/`readLocations`/`readDiff` pindah ke `acp-engine/toolInfo.ts`. **Penyimpangan:** (1) field proses descriptor = `startProcess(options)→AcpProcessHandle`, bukan `spawn(cwd,env)→{command,args}`: mesin spawn nyata (resolver shim, env izin, wiring AcpClient, kill tree, stderr tail) hidup di `shared/*/node.ts` dan dipakai juga service Host; launcher generik di acp-engine akan menduplikasinya — Q5/Q7 menyuplai `spawnQwenAcp` berbentuk sama; (2) tidak ada field `capabilities` di descriptor: pemilik capability tetap registry UI `external-engine-ui`, belum ada konsumen runtime (catatan Q7/Q12); (3) `isSessionLostError` opencode = selalu `true` (perilaku T10 teruji: setiap kegagalan load saat proses hidup → sesi baru + catch-up; v2.4.3 menjawab `-32602`) — Q7 menyempitkan ke `-32002`; (4) `toolInfo`+`mapTool` TIDAK disatukan: `mergeToolInfo` memanggil keduanya berurutan dan penyatuan memaksa engine mengekstrak identitas ulang tiap merge; keduanya dikemas `AcpEngineStreamHooks` dan disuplai descriptor ke sesi induk DAN streamPort anak subagent; (5) `pnpm dev:desktop:stop` gagal memverifikasi pid (argv terkutip `node  scripts/...`), dev dihentikan lewat `taskkill /T /F` pada pid queue milik worktree ini; `dev:desktop:status` sesudahnya: proses mati (lock basi, diklaim ulang otomatis) + port 5174 bebas; (6) `pnpm fmt:check` tidak dijalankan (gagal repo-wide pre-existing, bukan gate). **Verifikasi:** `pnpm typecheck` root EXIT 0; `pnpm --filter @zcode/bootstrap exec tsc --noEmit` EXIT 0; `pnpm lint` EXIT 0, 538 warnings/0 errors (= baseline Q3a); scan oxlint terarah modul berubah: hanya 4 `no-useless-spread` warisan pola kode asli (spread sengaja: callback memutasi koleksi saat iterasi), 0 error; `pnpm architecture:check --changed` EXIT 0 (0 violation; requires `acp-engine` +`acp` diterapkan manual di `architecture-policy.yaml` + `module.ts`, tanpa `architecture:adopt`); 7 file tes bootstrap opencode = **71 passed, 1 skipped, 0 failed** identik baseline, tanpa satu pun file tes diubah; grep `opencode|qwen|claude` (case-insensitive) di `src/acp-engine` = **kosong** (rujukan doc berisi nama mesin digenerikkan). **Uji jendela opencode (Fungu Dev, worktree ini):** buka app via `pnpm dev:desktop:queue` (lock basi agen lama diklaim ulang otomatis), pilih grup "Opencode CLI · opencode" → model "MiMo-V2.6-Flash Free" di composer, kirim prompt "Jalankan perintah dir di folder kerja ini, lalu sebutkan tiga entri pertama" (mode "Ask before changes"); opencode spawn + `session/new` sukses, baris tool `shell` muncul, kartu izin "Permission required / dir / $ shell" muncul dan disetujui (Allow, Enter); giliran selesai "Worked for 1m 18s" dengan jawaban "Tiga entri pertama: .agents, .claude, .github" dan judul sesi terisi — seluruh jalur lewat kode hasil refactor. Dev ditutup (lihat penyimpangan 5). **Catatan untuk Q7:** contoh descriptor lengkap ada di `opencodeDescriptor.ts`; Qwen: `startProcess` = `spawnQwenAcp` (Q5), `initializeParams` tanpa `_meta` child-session, `parseConfig` boleh baca `configOptions` (result `session/new`/`set_config_option` memuatnya; result `session/load` = `{modes,models}` → parser sendiri), `selectModel` validasi terhadap `models.availableModels` bila diinginkan, `isSessionLostError` = `-32002`, `permissionOptionFallbacks` = `proceed_once`/`proceed_always*`/`cancel` (pilih selalu = opsi `allow_always` pertama yang dikirim), `policyFromSessionMode` memetakan mode Fungu ke 5 approval-mode Qwen (Q9), `streamHooks.toolInfo` dari `_meta.toolName`, placeholder judul belum teramati (hook opsional), verifikasi runtime `session_info_update` + fallback judul dari prompt pertama tetap wajib (Q0). Tanpa push sesuai instruksi orkestrator. |
| 2026-12-10 | Q4 | 9fd58acb (in-progress), af4da395 (kode) | **done.** Modul baru `packages/shared/src/qwen-cli/` (layer adapters, seluruhnya murni — tanpa IO node/proses; `node.ts` menyusul Q5), meniru bentuk `shared/opencode`: `contract.ts` (`QWEN_CLI_PROVIDER_ID="qwen-cli"`, `QWEN_CLI_SESSION_ENTRY_TYPE`, `QWEN_CLI_INTERACTION_PREFIX="qwen:"`, `QWEN_CLI_BINARY_ENV="FUNGU_QWEN_BIN"`, `QwenStatus`, `QWEN_APPROVAL_MODES`/`QwenApprovalMode`, `QWEN_DEFAULT_ACP_MODE="auto"`, `QWEN_AUTH_ERROR_CODE=-32000`, `QWEN_SESSION_LOST_CODE=-32002`, `QwenModel`/`QwenModelList`, `QwenErrorCode` `fungu.qwen.*`, `QwenPolicy`), `policy.ts` (`QWEN_PERMISSION_OPTION_IDS` + `QWEN_PERMISSION_OPTION_FALLBACKS` `{proceed_once, proceed_always, cancel}`, `qwenPolicyFromSessionMode`, `qwenAutoAllows`, `parseQwenVersion`, `classifyQwenError` — auth via kode `-32000`, `isQwenErrorRetryable`, `isQwenSessionLostError` — `-32002`), `models.ts` (`parseQwenModelId` untuk format `<base>(<authType>)`, `selectQwenModels` lenient dari `models.availableModels`, `encodeQwenModelValue`/`decodeQwenModelValue` di atas `custom-model-value` bersama, `toQwenModelList`, `filterVisibleQwenModels`), + `index.ts`/`module.ts`/`CONTRACT.md`/`contract.example.ts`. Registrasi **manual** (tanpa `architecture:adopt`, pelajaran Q3a): entri `qwen-cli` di `architecture-policy.yaml` (requires `claude-cli`+`shared`, entrypoints index/contract; `node.ts` ditambahkan Q5) + export `"./qwen-cli"` di `packages/shared/package.json`. Tes engineering baru `apps/zcode-cli/packages/bootstrap/tests/qwen-cli-pure.test.ts` (pola `opencode-acp-pure.test.ts`; 8 tes, fixture dari bentuk `session/new` nyata Q0) — **8 passed**. **Penyimpangan/keputusan:** (1) pemetaan mode: `guarded`/`auto` Fungu → approval mode **`auto`** Qwen (bukan `yolo` seperti opencode yang auto-allow klien) karena classifier `auto` Qwen semantiknya persis "guarded" (aksi aman lolos, berisiko tanya); `dontAsk`/`bypassPermissions` → `yolo`+`all`; `acceptEdits` → `auto-edit`+`edits`; default/tak dikenal → `default`+`none` — **Q9 memverifikasi/mengunci pemetaan final ini**; (2) `classifyQwenError` tidak punya cabang modelNotFound berbasis teks (bentuk galat model Qwen belum teramati; kode `fungu.qwen.modelNotFound` tetap ada di union untuk dilempar `selectModel` descriptor Q7, pola sama dengan opencode); (3) parser `configOptions` generik TIDAK diangkat/diduplikasi: `parseAcpConfigOptions` milik `shared/opencode` mengasumsikan opsi `{value,name}` sedangkan Qwen mengirim array string polos (Q0) — Q7 butuh parser sendiri untuk result `set_config_option`/`session/load` (catatan di bawah); (4) `pnpm typecheck` pertama gagal 6 error TS6305/TS7006 di `packages/desktop` (app-control-navigation) — **pre-existing state lokal** (terkonfirmasi identik dengan `git stash`: `tsconfig.app-navigation.tsbuildinfo` basi sementara `out/app-control-navigation/` terhapus); diperbaiki dengan menghapus tsbuildinfo (gitignored) + `tsc -b tsconfig.app-navigation.json`, bukan perubahan kode. **Verifikasi:** `pnpm typecheck` EXIT 0; `pnpm lint` EXIT 0, **538 warnings/0 errors = persis baseline**, nol warning di file baru; `pnpm architecture:check --changed` EXIT 0 (0 violation); tes baru 8/8 passed. `pnpm-lock.yaml` tidak berubah. Tanpa push sesuai instruksi orkestrator. **Catatan untuk Q5:** `QWEN_CLI_BINARY_ENV` + `QwenStatus` + `parseQwenVersion` sudah siap di contract/policy; tambahkan `node.ts` ke `publicEntrypoints` entri `qwen-cli` di yaml + `module.ts`, dan export `"./qwen-cli/node"` di `package.json` (pola opencode); resolver shim menarget `cli-entry.js` (bukan `.exe`); warning stderr Node 24 bukan galat. **Catatan untuk Q7/Q9/Q11:** `parseConfig` descriptor Qwen membaca `models.availableModels`+`modes.currentModeId` (result `session/new`/`session/load`) DAN `configOptions` bentuk-string (result `set_config_option`) — parser configOptions opencode tidak cocok; policy mode wajib disetel eksplisit setelah `session/new` (default binary `auto`); `permissionOptionFallbacks` = `QWEN_PERMISSION_OPTION_FALLBACKS`; `isSessionLostError` = `isQwenSessionLostError`; Q11 `qwenVisibleModels` menyimpan `QwenModel.value` (modelId opaque, konsisten dengan `filterVisibleQwenModels`). |
| 2026-12-10 | Q5 | d1cb954d (in-progress), 36f2c5a2 (kode+tes) | **done.** File baru `packages/shared/src/qwen-cli/node.ts` (satu-satunya file ber-IO di modul, sesuai CONTRACT.md): `QwenCommand {command,args}`, `resolveQwenCommand(env, platform)`, `readShimEntry` (internal), `resolveNodeExecutable` (internal), `spawnQwenAcp(options) → QwenAcpProcess {client, exited, alive, kill}`, `readQwenStatus`, `QwenNotInstalledError`, + killTree/trackProcess (anak qwen tidak outlive host). Registrasi manual (tanpa `architecture:adopt`): entrypoint `node.ts` + requires `acp` di `architecture-policy.yaml` & `module.ts`, export `"./qwen-cli/node"` di `packages/shared/package.json`, CONTRACT.md diperbarui. Tes engineering baru `apps/zcode-cli/packages/bootstrap/tests/qwen-cli-node.test.ts` (pola fixture `opencode-node.test.ts`; shim fixture = salinan `qwen.cmd` nyata, tanpa spawn binary di tes reguler). **Keputusan helper bersama vs resolver sendiri: resolver Qwen sendiri** — perbandingan kode nyata: shim opencode menarget `.exe` yang di-spawn langsung (resolver mengembalikan `string`), shim Qwen menarget **`.js`** (`cli-entry.js`) yang harus dijalankan lewat node sehingga resolver mengembalikan pasangan `{command,args}` + butuh resolver executable node (prioritas `node.exe` di sebelah shim seperti cabang `%dp0%\node.exe` cmd-shim → PATH → fallback `"node"`); lokasi konvensional fallback juga beda (`@opencode/cli/bin/opencode.exe` vs `@qwen-code/qwen-code/cli-entry.js`). Yang tersisa identik hanya ~8 baris regex baca shim — mengangkatnya ke `shared/acp/node.ts` menuntut refactor `opencode/node.ts` demi abstraksi ber-parameter ekstensi = abstraksi palsu (opsi kedua di papan). `killTree`/`trackProcess` juga tetap per-engine (set module-level; angkat = refactor opencode, di luar cakupan Q5 — kandidat bila Q6 butuh). **Invariant (komentar Bahasa Indonesia di kode):** `process.execPath` TIDAK dipakai sebagai node — di main Electron itu electron.exe (spawn arg JS = instance app kedua); `FUNGU_QWEN_BIN` override: file `.js` → lewat node, selain itu dianggap executable langsung; flag spawn `--acp` (bukan `--experimental-acp`); cwd disetel ke workspace walau `session/new` juga menerima cwd; env diteruskan apa adanya (Qwen tidak punya env konfigurasi izin, beda dari `buildOpencodeEnv`); warning stderr Node 24 (#15165) hanya ekor diagnostik saat crash, bukan galat. **Penyimpangan:** tidak ada; `fetchQwenModels` sengaja TIDAK dibuat (cakupan Q6). **Verifikasi:** `pnpm typecheck` EXIT 0; `pnpm lint` EXIT 0, 538 warnings/0 errors = persis baseline, nol warning di file baru; `pnpm architecture:check --changed` EXIT 0 (0 violation); tes `qwen-cli-node` (6 passed + 1 skip probe) + `opencode-node` tanpa diubah (5 passed + 1 skip) + `qwen-cli-pure` (8 passed) = **19 passed, 2 skipped, 0 failed**; probe nyata ber-gate `FUNGU_REAL_QWEN_PROBE=1` dijalankan sekali di mesin ini: resolver menemukan shim `%APPDATA%\npm\qwen.cmd` asli → `readQwenStatus` = installed, versi **0.29.8** (tanpa membuka sesi ACP). `pnpm-lock.yaml` tidak berubah. Tanpa push sesuai instruksi orkestrator. **Catatan untuk Q6:** `readQwenStatus(env)` → `QwenStatus` siap dipakai service; `fetchQwenModels` ditambah di `node.ts` (atau service) meniru `fetchOpencodeModels`: spawn via `spawnQwenAcp` di tmpdir, `initialize` (params Qwen tanpa `_meta` child-session — Q7), `session/new`, baca `models.availableModels` lewat `selectQwenModels` (Q4), `-32000` → `needsLogin` bukan galat; Qwen TIDAK punya `session/delete` di daftar metode Q0 — scratch session tidak bisa dihapus best-effort seperti opencode (biarkan, atau catat di spec Q6). **Catatan untuk Q7:** `spawnQwenAcp` sudah berbentuk `AcpProcessHandle`-compatible (`client`/`exited`/`alive`/`kill` sama dengan `startOpencodeAcp`); descriptor `startProcess` membungkusnya — perhatikan `StartAcpProcessOptions.command?: string` (satu path) tidak cukup untuk Qwen yang butuh pasangan `{command,args}`: teruskan `QwenCommand` utuh atau biarkan descriptor memanggil resolver sendiri. |
| 2026-12-10 | Q6 | 4204c6bd (in-progress), 88695c0e (kode+tes) | **done.** Modul baru `packages/services/src/qwen-cli/` (tiru persis `services/src/opencode/`): `contract.ts` (`IQwenCliService` = `getStatus()`/`getModels(refresh?)`, descriptor `ServiceChannels.QwenCli`), `qwenCliService.ts` (`createQwenCliService`: cache daftar model per versi binary + single-flight, hanya `source:"qwen"` yang di-cache, `needs-login`/`unavailable` dicoba ulang; logger `createServiceLogger("qwen-cli-service")`, info sekali per load), `node.ts`/`index.ts`/`module.ts`/`CONTRACT.md`/`contract.example.ts`. Fetch daftar model di `shared/qwen-cli/node.ts`: **`fetchQwenModels(env, command?)`** (pola `fetchOpencodeModels`): satu proses `spawnQwenAcp` pendek di tmpdir, `initialize` (`QWEN_ACP_INITIALIZE_PARAMS` — konstanta baru di contract.ts, tanpa `_meta` child-session, fs/terminal false; dipakai juga oleh descriptor Q7) + `session/new`, baca `models.availableModels` lewat `selectQwenModels` → `toQwenModelList` (Q4). **Perluasan contract Q4 (satu-satunya penyimpangan):** `QwenModelList.source` ditambah `"needs-login"` — `-32000` dari `session/new` (dikenali via `AcpRpcError.code`, bukan teks) dipetakan ke `{source:"needs-login", models:[]}` (status, bukan galat); kegagalan lain (tidak terpasang/crash/timeout 30 dtk) → `"unavailable"`; tidak pernah melempar. **Qwen tidak punya `session/delete`** (beda dari opencode yang menghapus sesi scratch best-effort — dicatat sesuai permintaan papan): sesi scratch ditinggal saat `kill()` di `finally`; riwayatnya milik folder sementara, tidak terlihat UI. Pendaftaran Host: `packages/desktop/src/host/index.ts` — instance `createQwenCliService()` di samping `createOpencodeService()`, `services.register(IQwenCliService, …)` di samping registrasi opencode (local-only), dan **sumber kesiapan baru** di `externalEngineReadinessSources` (lokasi nyata = host/index.ts → `createLocalServices` → `zcodeAgentService`; sumber yang ada tidak diubah): `isReady` = `(await qwenCliService.getModels()).models.length > 0` (needs-login tidak dihitung karena models kosong). **Tanpa gate sakelar AppSettings** — `qwenCliEnabled` baru ada di Q11 (di luar cakupan Q6); komentar di kode menandai wajibnya gate `settings.qwenCliEnabled === true` saat Q11, persis pola `opencodeFreeEnabled`. Registrasi arsitektur **manual** (tanpa `architecture:adopt`): entri modul `qwen-cli-service` di `architecture-policy.yaml` (layer adapters, requires `qwen-cli`+`services`+`shared`, entrypoints index/contract/node) + `module.ts`. Channel baru `ServiceChannels.QwenCli = "qwen-cli-service"` di `packages/shared/src/channels.ts`; export `IQwenCliService` di `services/src/index.ts` + `createQwenCliService` di `services/src/node.ts`. Tidak ada runtime/descriptor bootstrap (Q7), UI (Q12/Q13), atau AppSettings (Q11). **Tes:** tidak ada pola tes service opencode (services tidak punya test runner aktif; bootstrap tidak bergantung `@zcode/services`), jadi tes engineering menguji `fetchQwenModels` di `apps/zcode-cli/packages/bootstrap/tests/qwen-cli-fetch-models.test.ts` dengan **ACP palsu** (skrip node fixture bentuk Q0, spawn via `process.execPath` di tes): 4 tes (models/needs-login -32000/crash→unavailable/binary hilang→unavailable) + 1 probe nyata ber-gate `FUNGU_REAL_QWEN_PROBE=1` + `FUNGU_REAL_QWEN_PROFILE=<profil terisolasi>`. **Probe nyata dijalankan sekali di mesin ini (tanpa prompt model, hanya initialize+session/new):** profil `_profil-qwen-uji` → daftar model terbaca (`source:"qwen"`, >0 model), HOME kosong → `needs-login` — kedua fakta Q0 terbukti lewat jalur kode produksi. **Verifikasi:** `pnpm typecheck` EXIT 0; `pnpm --filter @zcode/bootstrap exec tsc --noEmit` EXIT 0; `pnpm lint` EXIT 0 **538 warnings/0 errors = persis baseline**, scan oxlint terarah file baru/diubah = 0 warning; `pnpm architecture:check --changed` EXIT 0 (0 violation); tes: `qwen-cli-fetch-models` 4+1(probe) passed, `qwen-cli-node` 6+1 skip, `qwen-cli-pure` 8, `opencode-node` 5+1 skip, suite opencode 6 file **66 passed tanpa satu pun tes diubah**. `pnpm-lock.yaml` tidak berubah. Tanpa push sesuai instruksi orkestrator. **Catatan untuk Q7:** pakai `QWEN_ACP_INITIALIZE_PARAMS` sebagai `initializeParams` descriptor; `fetchQwenModels` adalah contoh alur spawn→initialize→session/new→kill yang sudah menangani `-32000`. **Catatan untuk Q11:** gate `qwenCliEnabled === true` WAJIB ditambahkan ke sumber kesiapan qwen di `host/index.ts` (sudah ditandai komentar) + `qwenVisibleModels` menyimpan `QwenModel.value`. **Catatan untuk Q12:** wiring UI (`accessor.ts` `qwenCliService?`, proxy `remoteServiceAccess.ts`, hooks) sengaja TIDAK dibuat di Q6 (cakupan UI); service sudah terdaftar di channel `qwen-cli-service` dan siap dikonsumsi; `useQwenComposerModels` membaca `getModels()` — `source:"needs-login"` harus dibedakan dari `"unavailable"` (Q13: petunjuk `/auth` + pilih model/provider). |
| 2026-12-10 | Q7 | 8a93649c (in-progress), fa6252fc (kode+tes) | **done.** Modul baru `apps/zcode-cli/packages/bootstrap/src/qwen-cli-runtime/` di atas `acp-engine` (tanpa mengubah satu pun file generik): `qwenDescriptor.ts` (`AcpEngineDescriptor` Qwen + `parseQwenConfig` + `QWEN_AGENT_NAME="qwen-cli"` + idle 10 menit), `qwenStream.ts` (hook: nama tool dari `_meta.toolName`; mapping **sementara** semua tool → baris generik, Q8 yang merapikan), `engine.ts` (`qwenExternalEngine`, label `Qwen`), `interactionBridge.ts` (prefiks `qwen:`), `sessionResume.ts` (entri `fungu:qwen-cli-session-id` `{qwenSessionId}`), `module.ts`/`contract.ts`/`contract.example.ts`/`CONTRACT.md`/`index.ts`. Pendaftaran registry: satu baris `registerExternalEngine(qwenExternalEngine)` di `app/create-app.ts` (composition root, di samping claude/opencode). Registrasi modul **manual** di `architecture-policy.yaml` (id `qwen-cli-runtime`, requires acp/acp-engine/qwen-cli/external-engine/shared/zcode-cli; tanpa `architecture:adopt`). Fakta descriptor: `startProcess` = `spawnQwenAcp` (Q5) — opsi `command` string generik **tidak dipakai** (tidak bisa menyatakan pasangan `{command,args}`; override lewat `FUNGU_QWEN_BIN`/seam `start`, dicatat di komentar), `initializeParams` = `QWEN_ACP_INITIALIZE_PARAMS` (tanpa `_meta` child-session, fs/terminal false), `isSessionLostError` **sempit** = `AcpRpcError.code === -32002` (galat load lain menggagalkan giliran, beda dari opencode yang selalu true), auth `-32000` → `fungu.qwen.authRequired` non-retryable, `permissionOptionFallbacks` = `QWEN_PERMISSION_OPTION_FALLBACKS`, policy = `qwenPolicyFromSessionMode` (Q4, tidak diubah), `parseQwenConfig` menangani tiga bentuk nyata Q0 (`session/new`, respons `set_config_option` = configOptions array string polos, `session/load` = `{modes, models}`) + toleransi `workflow_mode`/`reasoning_effort`. Mode eksplisit: invariant "default binary `auto` tidak diandalkan" ditegakkan oleh `applyConfig` generik — karena `parseQwenConfig` melaporkan `currentModeId:"auto"` dari `session/new`, policy default Fungu (`default`) selalu dikirim lewat `set_config_option {configId:"mode"}` sebelum prompt pertama; dikunci tes. Tes baru `tests/qwen-cli-runtime.test.ts` + `tests/qwen-acp-fake-peer.ts` (fixture bentuk Q0): **16 passed** — event order prompt→stream→TurnComplete, mode eksplisit setelah `session/new` (+ plan), ganti model via `set_config_option`, model di luar daftar → `fungu.qwen.modelNotFound`, tiga bentuk parseConfig, `tool_call_update` tanpa `status` aman (satu baris tool, hasil sukses), `-32000` → needsLogin, `-32002` → sesi baru + `resumeFailed`, non-`-32002` TIDAK diperlakukan sesi hilang, replay load ditelan + switch model dari result `{modes,models}`, id sesi tersimpan/dipakai ulang, judul: `session_info_update` diteruskan sekali, replay judul ditelan, dan **absen → engine tidak menulis judul** (fallback `first_input` core tetap pemilik). **Probe nyata ber-gate (1 prompt flash, profil terisolasi `_profil-qwen-uji`, skrip di `_scratch-q7`):** `session_info_update` **TIDAK teramati** (0 kejadian, termasuk 30 detik pasca-giliran; update yang muncul: available_commands_update, agent_message/thought_chunk, usage_update) walau judul tercatat ke `.title.json` `source:"prompt"` — konfirmasi temuan Q0 di 0.29.8: jalur autoTitle engine praktis tidak aktif, fallback judul dari prompt pertama adalah jalur nyata; verifikasi di app hidup tetap milik Q10/Q14. `acp-engine`/`external-engine` tidak disentuh; grep `qwen\|opencode\|claude` di `src/acp-engine` tetap kosong. **Penyimpangan:** (1) update yang diabaikan (`available_commands_update`, `config_option_update`, `current_mode_update`, `usage_update`, `plan`) ditelan **tanpa log debug** oleh default-case stream generik — `AcpStreamPort` tidak punya logger dan menambahkannya berarti mengubah lapisan bersama untuk kosmetik; "abaikan dengan aman" terpenuhi (tidak crash, tidak menggerakkan siklus hidup); (2) tidak ada file tes yang diubah; (3) tanpa push sesuai instruksi orkestrator. **Verifikasi:** `pnpm typecheck` root EXIT 0; `pnpm --filter @zcode/bootstrap exec tsc --noEmit` EXIT 0; `pnpm lint` EXIT 0 **538 warnings/0 errors = persis baseline**, nol warning di file baru; `pnpm architecture:check --changed` EXIT 0 (0 violation); tes bootstrap 11 file (7 opencode baseline + qwen pure/node/fetch-models + runtime baru) = **105 passed, 3 skipped, 0 failed** — opencode 71 passed/1 skipped identik baseline tanpa diubah, qwen Q4–Q6 18 passed/2 skipped tetap lolos; `pnpm-lock.yaml` tidak berubah. **Catatan untuk Q8:** ganti `qwenMapTool` sementara dengan `qwenTools.ts` (tabel papan); nama tool baris saat ini = `_meta.toolName` apa adanya (mis. `read_file`) — tes Q7 `toolName`/`input.file_path`/`readOnly` harus diperbarui sesuai pemetaan final; `_meta.subagentProgress` diabaikan (panel penuh = catatan terbuka). **Untuk Q9:** policy Q4 dipakai apa adanya (`guarded`→`auto` belum diverifikasi app hidup); kartu izin = `qwen:<toolCallId>`; "izinkan selalu" = opsi `allow_always` pertama yang dikirim (`proceed_always_project` untuk exec). **Untuk Q10:** resume id + replay-telan + klasifikasi `-32002` sudah hidup dan teruji di level fake peer; sisa: catch-up label `Qwen` di app hidup + verifikasi judul runtime (probe Q7: `session_info_update` absen → jangan mengandalkan autoTitle engine). |
