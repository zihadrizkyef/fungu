# qwen-cli

Fungu: helper untuk menjalankan chat lewat proses `qwen --acp` milik user ([spec](../../../../docs/fungu/qwen-cli.md); fakta protokol dari probe binary 0.29.8 di [Temuan Q0](../../../../docs/fungu/qwen-cli-tasks.md#temuan-q0)). Daftar model = apa pun yang dilaporkan akun user lewat `models.availableModels`; Fungu tidak pernah membaca berkas auth Qwen, tidak menulis konfigurasi Qwen, dan tidak memasang apa pun. Bagian murni hidup di `contract.ts`/`policy.ts`/`models.ts`; bagian node (`node.ts`, Q5) adalah satu-satunya file yang boleh menyentuh IO.

- Klien ACP murni (`AcpClient` / `AcpRpcError` / `acpPromptBlocks`) hidup di modul [`acp`](../acp/CONTRACT.md); sesi/controller/stream generik hidup di `acp-engine` (bootstrap). Modul ini hanya menyimpan fakta khusus Qwen.
- `QWEN_CLI_PROVIDER_ID` (`qwen-cli`): id provider pseudo di `modelSelection.providerId`; nilai model composer lewat `encodeQwenModelValue`/`decodeQwenModelValue` (format custom-model-value yang sama dengan opencode).
- `parseQwenModelId` / `selectQwenModels` / `filterVisibleQwenModels` / `toQwenModelList`: modelId berlangganan berformat `<base>(<authType>)` (mis. `qwen4-max(qwen-subscription)`) dan diperlakukan sebagai string opaque.
- `qwenPolicyFromSessionMode` / `qwenAutoAllows`: mode Fungu -> approval mode Qwen (`plan`, `default`, `auto-edit`, `auto`, `yolo`) + siapa menjawab izin. Pemetaan final diverifikasi Q9.
- `QWEN_PERMISSION_OPTION_IDS` / `QWEN_PERMISSION_OPTION_FALLBACKS`: literal optionId izin (`ToolConfirmationOutcome`); pemilihan sebenarnya by `kind` dari `options` yang dikirim di lapisan ACP generik.
- `classifyQwenError` / `isQwenErrorRetryable` / `isQwenSessionLostError` / `parseQwenVersion`: kode stabil `fungu.qwen.*` (notInstalled, authRequired, modelNotFound, processExited, error).
- `QWEN_ACP_INITIALIZE_PARAMS`: params `initialize` Fungu (tanpa capability `fs`/`terminal`, tanpa `_meta` child-session); dipakai fetch daftar model (Q6) dan descriptor engine (Q7).
- `node.ts`: `resolveQwenCommand` (Windows: parse shim `qwen.cmd` → `cli-entry.js`, spawn `node <entry> --acp`; `FUNGU_QWEN_BIN` meng-override — file `.js` lewat node, selain itu langsung), `spawnQwenAcp` (proses + `AcpClient`; flag `--acp`, bukan `--experimental-acp`; warning stderr Node 24 bukan galat), `readQwenStatus` (`--version` → `QwenStatus`), `fetchQwenModels` (satu proses pendek: `initialize` + `session/new` di folder sementara → `QwenModelList`; `-32000` = `needs-login`, kegagalan lain = `unavailable`, tidak pernah melempar; Qwen tidak punya `session/delete` sehingga sesi scratch cukup ditinggal saat proses ditutup), `QwenNotInstalledError`.

## Aturan yang dipaku probe Q0 (qwen 0.29.8, 2026-12-10)

- **Default ACP = `auto`.** Sesi baru mulai di mode `auto` (classifier auto-approve aksi aman, tanpa kartu izin). Fungu wajib menyetel mode policy secara eksplisit setelah `session/new` (`session/set_config_option`, `configId:"mode"`) — tidak pernah mengandalkan default binary.
- **Auth hanya terlihat di `session/new`.** `initialize` tidak pernah menolak walau belum login; galat auth = `-32000` ("Authentication required: …" / "Authentication failed: …"). Jebakan: kredensial saja tanpa `~/.qwen/settings.json` `security.auth.selectedType` tetap `-32000` — petunjuk login harus menyebut memilih model/provider di `/auth`.
- **Sesi hilang = `-32002`** (opencode memakai `-32602`); riwayat hidup di `~/.qwen/projects/<project_id>/chats/<sessionId>.jsonl`.
- **Izin.** optionId selalu dipilih dari `options` yang benar-benar dikirim; optionId yang tidak ditawarkan membuat Qwen melempar galat. Exec (mode `default`) mengirim persis 4 opsi: `proceed_always_project`, `proceed_always_user` (allow_always), `proceed_once` (allow_once), `cancel` (reject_once). Keluar plan: `restore_previous`, `proceed_always`, `proceed_once`, `cancel`.
- **Capability.** `effort` = tidak (`reasoning_effort` ada di configOptions 0.29.8 tapi tidak dipetakan, keputusan Q1); `quota` = tidak (tidak ada sinyal kuota di jalur ACP; `usage_update {used,size}` = pemakaian context window).

Invariant: `index.ts` browser-safe (tanpa import node); hanya `node.ts` yang menyentuh proses dan file. Proses anak dimatikan saat host keluar.
