# qwen-cli-runtime

Fungu: menjalankan prompt satu sesi lewat proses `qwen --acp` milik user sendiri bila model selection memakai provider `qwen-cli` ([spec](../../../../../../docs/fungu/qwen-cli.md), [papan kerja](../../../../../../docs/fungu/qwen-cli-tasks.md)). Seluruh mekanik generik — sesi (spawn/initialize/`session/new`/`load`+replay/prompt/stop), controller (antrean, idle reaper, judul sekali, catch-up), izin (pilih-by-kind + outcome ACP), dan stream — hidup di [`../acp-engine/`](../acp-engine/CONTRACT.md); modul ini hanya berisi fakta khusus Qwen:

- `qwenDescriptor.ts`: `AcpEngineDescriptor` Qwen — spawn lewat `spawnQwenAcp` (Q5, pasangan `{command,args}`: `node <cli-entry.js> --acp`; opsi `command` string generik tidak dipakai, override lewat env `FUNGU_QWEN_BIN`), `initializeParams` = `QWEN_ACP_INITIALIZE_PARAMS` (tanpa `_meta` child-session, tanpa fs/terminal), `parseConfig` = `parseQwenConfig` (configOptions Qwen array string polos; result `session/load` = `{modes, models}`), `selectModel` lewat `session/set_config_option {configId:"model"}` dengan modelId opaque `<base>(<authType>)`, klasifikasi galat berbasis kode (`-32000` → `fungu.qwen.authRequired`; sesi hilang **hanya** `-32002`), `permissionOptionFallbacks` = `proceed_once`/`proceed_always`/`cancel`, policy mode dari `qwenPolicyFromSessionMode` (Q4; final di Q9). Invariant: mode default binary = `auto`, jadi lapisan generik selalu menyetel mode policy eksplisit sebelum prompt pertama.
- `qwenStream.ts`: hook stream — nama tool dari `_meta.toolName` (fallback `kind`/`title`); pemetaan tool **sementara** semua → baris tool generik (Q8 memetakan ke tool Fungu di `qwenTools.ts`); tanpa filter judul placeholder (bentuknya belum teramati, Q0).
- `engine.ts`: `qwenExternalEngine` — registrasi lewat registry generik external-engine di `app/create-app.ts`; `agentLabel` = `Qwen`, `agentName` = `qwen-cli`.
- `interactionBridge.ts`: instance factory bersama dengan prefiks interaksi `qwen:` (kartu izin `qwen:<toolCallId>`, stop, mode sync).
- `sessionResume.ts`: id sesi engine disimpan sebagai entri generik `fungu:qwen-cli-session-id` (`{qwenSessionId}`) untuk `session/load`.

Tanpa hook subagent: Qwen tidak punya kanal sesi anak — progres subagent datang sebagai `tool_call_update` induk (`_meta.subagentProgress`) dan diperlakukan Q8 sebagai tool biasa.

Judul sesi: `session_info_update.title` → jalur `autoTitle` bersama (diteruskan sekali per sesi oleh controller generik). Q0 **tidak mengamati** update itu walau judul tercatat ke `.title.json` milik Qwen; bila tidak pernah tiba, judul fallback dari prompt pertama (titleSource `first_input`) tetap milik core — engine tidak boleh menulis judul sendiri. Verifikasi runtime = Q10/Q14.

Update `available_commands_update`, `config_option_update`, `current_mode_update`, `usage_update`, dan `plan` diabaikan dengan aman oleh default-case stream generik (tidak dipetakan, tidak menggerakkan siklus hidup).
