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
| Q0 | Probe singkat: pastikan fakta source pada binary terpasang | in-progress (2026-12-10, sesi orkestrator qwen-cli-impl) | - | rendah |
| Q1 | Kunci spec + daftar beda opencode vs Qwen | todo | Q0 | rendah |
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
| Bin | npm bin `qwen` → `dist/index.js` (paket cli); Windows memakai shim `qwen.cmd`/`qwen.ps1` → node | `packages/cli/package.json` bin |
| initialize | `agentInfo {name:'qwen-code'}`; `loadSession: true`; `promptCapabilities {image, audio, embeddedContext}`; `sessionCapabilities {list, resume}`; `mcpCapabilities {sse, http}` | `packages/cli/src/acp-integration/acpAgent.ts` `initialize` (~:5937) |
| Auth | `authMethods` hanya `openai`. Login OAuth Qwen dilakukan user di terminal; kredensial `~/.qwen/oauth_creds.json`, setting `~/.qwen/settings.json`. Belum login → error `-32000` "Use /auth to sign in or configure a model first." dengan `data.authMethods`; refresh gagal → `-32000` "Authentication failed: …". `authenticate` tidak wajib dipanggil. | `acp-integration/authMethods.ts`, `errorCodes.ts`, `acpAgent.ts` `ensureAuthenticated`; `packages/core/src/config/storage.ts` |
| Metode | `initialize`, `authenticate`, `session/new`, `session/load`, `session/prompt`, `session/cancel`, `session/set_mode`, `session/set_config_option`, `unstable_setSessionModel`, `unstable_resumeSession`, `unstable_listSessions` + ext `qwen/...` (tidak dipakai Fungu) | `acpAgent.ts` `newSession`, `loadSession`, `prompt`, `cancel`, `setSessionConfigOption` |
| session/new | `{sessionId, models:{currentModelId, availableModels}, modes:{currentModeId, availableModes}, configOptions}`; configOptions: `mode`, `model`, opsional `workflow_mode` | `acpAgent.ts` `buildAvailableModels` dan builder modes/configOptions (~:19174–:19233) |
| Mode | `plan`, `default`, `auto-edit`, `auto`, `yolo` | `packages/core/src/config/approval-mode.ts` |
| session/update | `agent_message_chunk`, `agent_thought_chunk`, `user_message_chunk` (replay), `tool_call`, `tool_call_update`, `plan`, `available_commands_update`, `current_mode_update`, `config_option_update`, `session_info_update` (judul), `usage_update` | `acp-integration/session/emitters/` (`MessageEmitter.ts`, `PlanEmitter.ts`, `tool-call-emitter.ts`); judul di `session/Session.ts` (~:14095) |
| tool_call | `title` = `displayName: description`; `kind` via `KIND_MAP`; `_meta.toolName` = nama tool internal, `_meta.provenance` = builtin/mcp/subagent | `session/emitters/tool-call-emitter.ts` (`KIND_MAP` ~:57, `mapToolKind`) |
| Nama tool | lihat tabel Q8 | `packages/core/src/tools/tool-names.ts` |
| Izin | optionId = `ToolConfirmationOutcome`: `proceed_once` (allow_once), `cancel` (reject_once), `proceed_always` (allow_always, edit), `proceed_always_project`/`proceed_always_user` (allow_always, exec/mcp/info), `proceed_once_and_switch_to_default`, `restore_previous`. Keluar plan: `restore_previous`, `proceed_always` ("auto-accept edits"), `proceed_once` ("manually approve"), `cancel` ("keep planning"). optionId tak dikenal → error. | `acp-integration/session/permissionUtils.ts`; `packages/core/src/tools/tools.ts` `ToolConfirmationOutcome` |
| Cancel | `session/cancel` → prompt berakhir `stopReason: "cancelled"` (lain: `end_turn`, `max_tokens`) | `acpAgent.ts` `cancel`; `session/Session.ts` |
| Resume | riwayat di `~/.qwen/tmp/<project_id>/chats/`; `session/load` me-replay riwayat sebagai `session/update`; sesi hilang → `-32002` | `acp-integration/session/history-replayer.ts`; `packages/core/src/services/chatRecordingService.ts` |
| Subagent | tool `agent` (kind `other`); progres anak = `tool_call_update` pada `toolCallId` induk dengan `_meta {subagentType, provenance:'subagent', subagentProgress:true}` | `tool-call-emitter.ts` (~:350–:385), `session/SubAgentTracker.ts` |
| fs klien | `fs/read_text_file`/`fs/write_text_file` hanya bila klien mengiklankannya; selain itu baca/tulis disk lokal. Tidak ada `terminal/*`: shell jalan lokal. **Fungu tidak mengiklankan `fs`** (cek sama seperti opencode). | `acp-integration/service/filesystem.ts` |
| Kuota | tidak ada kode khusus kuota/rate limit di jalur ACP; galat model muncul sebagai galat prompt biasa → capability `quota` tidak | — |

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

_(diisi oleh Q0)_

## Catatan terbuka

- Qwen OAuth gratis punya batas harian; jalur ACP tidak punya sinyal kuota khusus (dicek di source). Capability `quota` = tidak.
- Panel subagent penuh untuk Qwen (`_meta.subagentProgress`) = fitur lanjutan, ikut [subagent-panel-claude.md](subagent-panel-claude.md).
- `usage_update` bisa dipakai indikator konteks nanti ([indikator-konteks-claude.md](indikator-konteks-claude.md)).

## Log

| Tanggal | Task | Commit | Catatan |
| --- | --- | --- | --- |
