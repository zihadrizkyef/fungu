# Qwen Code CLI lewat ACP

> Fitur Fungu (rencana). Mesin luar ketiga setelah [Claude CLI](claude-subscription.md) dan [opencode](opencode-subscription.md), lewat jembatan yang sama ([mesin-luar-agnostik.md](mesin-luar-agnostik.md)). Papan kerja: [qwen-cli-tasks.md](qwen-cli-tasks.md).
>
> Spec ini dikunci (Q1, 2026-12-10) dari **Temuan Q0** terhadap binary `qwen` 0.29.8 yang terpasang; perbedaan perilaku terhadap opencode ada di tabel [Beda opencode vs Qwen](qwen-cli-tasks.md#beda-opencode-vs-qwen).

## Tujuan

User yang sudah memasang Qwen Code (`qwen`, paket npm `@qwen-code/qwen-code`) dan sudah login di terminal bisa chat dengan model Qwen dari composer Fungu: grup "Qwen" di pemilih model, tool dan dialog izin sama seperti chat lain, batal, antrean, resume, dan catch-up.

## Aturan yang tidak boleh dilanggar

1. **Satu jembatan.** Qwen masuk lewat registry mesin luar (runtime `external-engine/`, UI `packages/ui/src/external-engine/`). Kode bersama tidak boleh menyebut `qwen` atau bercabang per providerId.
2. **ACP dipakai ulang, bukan disalin.** Qwen Code berbicara Agent Client Protocol (`qwen --acp`; `--experimental-acp` alias usang), sama seperti opencode. Bagian ACP yang hari ini hidup di `opencode-acp-runtime/` dan `shared/opencode/acp.ts` diangkat dulu menjadi adapter ACP generik (task Q2–Q3); Qwen dan opencode sama-sama memakainya. Menyalin `opencodeSession.ts` menjadi `qwenSession.ts` dilarang.
3. **Akun milik user.** Fungu tidak menyimpan token Qwen dan tidak menjalankan login OAuth sendiri; login tetap di terminal (`qwen` → `/auth`). Profil uji wajib terisolasi (lihat memori/`identitas-dan-isolasi.md`).
4. **Perilaku Claude dan opencode tidak berubah** selama refaktor Q2–Q3: tes bootstrap opencode yang ada lolos tanpa mengubah ekspektasi.

## Id dan pemilik status

| Hal | Nilai/pemilik |
| --- | --- |
| providerId | `qwen-cli` (konstanta `QWEN_CLI_PROVIDER_ID` di `packages/shared/src/qwen-cli/contract.ts`) |
| Nilai model | format custom model value yang sama dengan opencode (`encodeCustomModelValue`) |
| Sakelar | AppSettings `qwenCliEnabled`, `qwenVisibleModels` (pola `opencodeFreeEnabled`/`opencodeVisibleModels`) |
| Binary + daftar model | `qwen-cli-service` di Host lokal (pola `packages/services/src/opencode/`) |
| Proses dan giliran | sesi engine ACP generik per sesi Fungu |
| Resume id | session entry lewat `writeEngineSessionEntry` |

## Capability (dari source Qwen Code, dipastikan probe Q0; keputusan Q1)

| Capability | qwen-cli | Alasan |
| --- | --- | --- |
| `effort` | ya (Q15, 2026-12-18; membatalkan keputusan Q1) | 0.29.8+ menyediakan `reasoning_effort` (category `thought_level`, opsi none/low/medium/high, per-model) di configOptions; dipetakan lewat `session/set_config_option` yang sama dengan model/mode. Daftar level dilaporkan `qwen-cli-service` dari hasil `session/new` (tidak pernah hardcode) |
| `steer` | tidak | sama dengan opencode, input diantre |
| `quota` | tidak | Qwen tidak punya endpoint pemakaian proaktif (`/usage` CLI hanya membaca ledger token lokal `~/.qwen/usage/token-usage-*.jsonl`, bukan kuota langganan; diverifikasi 2026-12-18 terhadap bundle 0.30.6). Capability `quota` (polling akun + lanjut otomatis) tetap milik Claude — menyalakannya untuk Qwen akan memicu `useClaudeAccountUsage` |
| `quotaReactive` | ya (Q16, 2026-12-18) | Satu-satunya sinyal kuota = penolakan prompt saat kredit habis: galat JSON-RPC `-32603` dengan `data.subscriptionQuota {type:"subscription_quota", memberType, resetAt(unix s), requestId?}` (qwen-code `subscriptionQuotaFromError`, dipakai `acpAgent.#endFailedModelRound`). Panel kuota Fungu karenanya hanya muncul **setelah** engine melaporkan habis — tanpa persen pemakaian, tanpa polling |
| `login` | tidak | login di terminal |
| `autoTitle` | ya (berisiko, wajib verifikasi Q7/Q10) | emitter `session_info_update` ada di source tapi **tidak teramati saat probe Q0** (judul malah tercatat ke `chats/<sessionId>.title.json`, `source:"prompt"`); jalur autoTitle perlu **fallback judul dari prompt pertama** bila update tidak pernah datang |
| `idleReap` | ya | helper bersama |
| `retry` | tidak | |

Perubahan baris `effort`/`quota` (Q15/Q16, 2026-12-18) ikut diperbarui di tabel Capability [mesin-luar-agnostik.md](mesin-luar-agnostik.md).

## Perilaku produk

1. **Composer.** Grup "Qwen" muncul bila `qwen` ditemukan dan sakelar aktif. Model diambil dari `models.availableModels` di hasil `session/new` (configOptions `model` memuat daftar yang sama); **modelId berlangganan berformat `<base>(<authType>)`**, mis. `qwen4-max(qwen-subscription)` — diperlakukan sebagai opaque string (tanda kurung aman di `encodeCustomModelValue`). Ganti model lewat `session/set_config_option` (`configId: "model"`); result-nya memuat **daftar `configOptions` penuh terbaru** dan itu satu-satunya sumber `currentValue` (jangan mengasumsikan sukses). ConfigOptions tak dikenal (`workflow_mode`) ditoleransi, tidak pernah error.
   **Effort (Q15).** configOption `reasoning_effort` (category `thought_level`, opsi none/low/medium/high) dipetakan ke pemilih effort composer: level dibaca dari hasil `session/new` (`qwen-cli-service` melaporkannya di `QwenModelList.effortLevels`, tidak pernah hardcode), pilihan user dikirim sebelum prompt lewat `session/set_config_option` (`configId: "reasoning_effort"`) dengan aturan `currentValue` yang sama seperti model. Nilai bawaan tampilan = `medium` (default Qwen) selama user belum memilih; nilai tak dikenal di daftar engine dilewati tanpa error (turn tidak boleh gagal hanya karena effort). Effort ikut dipersist di entry model-selection engine supaya cold restore membawanya.
2. **Proses.** Satu proses ACP per sesi Fungu, cwd = `workspacePath`. Di Windows `spawn('qwen')` tanpa shell → **ENOENT** (shim `qwen.cmd` = `node "%~dp0\node_modules\@qwen-code\qwen-code\cli-entry.js" %*`): resolver shim (Q5) menarget `cli-entry.js` lalu spawn `node <cli-entry.js> --acp` — pola baca shim sama dengan opencode, tapi targetnya file JS + node, bukan `.exe`. Installer **standalone** menulis shim dua tingkat (`%LOCALAPPDATA%\qwen-code\bin\qwen.cmd` = forwarder `call "<root>\qwen-code\bin\qwen.cmd" %*`; shim dalam `set "ROOT=%~dp0.."` + `"%ROOT%\node\node.exe" "%ROOT%\lib\cli-entry.js" %*`) — resolver mengikuti forwarder (maks 2 tingkat), mengekspansi variabel shim (`%~dp0`/`%dp0%`/`%VAR%` dari baris `set`), dan memakai `node.exe` bundle bila file itu ada; bila tidak, fallback node sebelah shim/PATH seperti cmd-shim (diverifikasi 2026-12-18 terhadap install nyata). Jangan memakai `--experimental-acp` (usang). Warning stderr Node 24 ("high temporary memory usage…", upstream #15165) bukan galat. **Mode default ACP = `auto`** (classifier auto-approve aksi aman → tanpa kartu izin), jadi setelah `session/new` Fungu **wajib menyetel mode eksplisit** sesuai policy sesi — tidak mengandalkan default. Idle 10 menit → ditutup (`idleReap`).
3. **Stream.** `session/update` → segmen teks, thinking, tool, lewat adapter ACP generik. Nama tool Qwen ada di **`_meta.toolName`** (bukan field `name` top-level seperti opencode; fallback `kind`): `read_file`, `run_shell_command`, `edit`, `write_file`, `glob`, `grep_search`, `list_directory`, `web_fetch`, `web_search`, `todo_write`, `agent`, `skill`, `exit_plan_mode` — dipetakan ke tool Fungu di `qwenTools.ts` (Q8). `tool_call` awal bisa `status:"pending"` dengan `rawInput:{}` dan `_meta.phase:"preparing"`; `rawInput`/`locations`/title lengkap baru tiba di `tool_call_update`. **`tool_call_update` bisa datang tanpa `status`** (hanya `_meta.toolLifecycle`) — adapter tidak boleh mengasumsikan setiap update membawa status.
4. **Izin.** `session/request_permission` → kartu izin Fungu; jawab lewat interaction bridge bersama dengan `{outcome:{outcome:"selected",optionId}}`. **optionId selalu dipilih dari `options` yang benar-benar dikirim** (pilih by `kind`, seperti opencode); optionId yang tidak ditawarkan membuat Qwen melempar galat. Exec (mode `default`) mengirim persis 4: `proceed_always_project`, `proceed_always_user` (allow_always), `proceed_once` (allow_once), `cancel` (reject_once). Tabel jawaban final (Q9): izinkan sekali → `proceed_once`; izinkan selalu → opsi allow_always **pertama yang benar-benar dikirim** (`proceed_always_project` untuk exec/mcp, `proceed_always` untuk edit); tolak → `cancel`; keluar plan setujui → `proceed_once` (edit tetap minta izin), keluar plan tolak/masukan teks → `cancel`. Keluar plan menawarkan `restore_previous` sebagai allow_once **pertama** (qwen-code `permissionUtils.ts` case `plan`) — tidak pernah dipilih (`qwenPermission.ts`): mode sesi adalah wilayah Fungu, dikembalikan lewat `set_config_option`, bukan diserahkan ke engine. Kartu persetujuan plan menjawab accept+content untuk "Approve" maupun masukan teks; hanya nilai `approve` yang berarti setuju (semantik `plan_approval_feedback` broker v3). Fallback literal (`QWEN_PERMISSION_OPTION_FALLBACKS`) hanya bila request tidak membawa `kind` yang dikenali.
   **Mode final (dikunci Q9)** lewat `session/set_config_option` (`configId: "mode"`), dicocokkan dengan pemetaan `opencodePermission.ts`/policy opencode: tanya biasa → `default` (bukan `auto` bawaan binary), terima edit otomatis → `auto-edit`, guarded/Autonomous → `auto`, izinkan semua (dontAsk/yolo) → `yolo`, plan → `plan`; **mode Fungu tanpa padanan → `default`**. Keputusan guarded → `auto` (mempertahankan Q4): opencode memetakan guarded ke auto-allow sisi klien karena tidak punya classifier; Qwen punya classifier sisi engine di mode `auto` (aksi aman lolos, aksi berisiko tetap tanya) — persis semantik guarded, sama seperti mode `auto` Claude.
5. **Batal.** `session/cancel`; prompt berakhir `{stopReason:"cancelled"}` (tanpa `_meta`). Hasil `end_turn` bisa membawa `_meta.qwen.branchPoint`; result prompt Qwen tidak teramati membawa `usage` → pembacaan usage harus lenient.
6. **Resume.** `session/load {sessionId, cwd, mcpServers: []}` (Qwen mengiklankan `loadSession: true`). Qwen me-replay seluruh riwayat sebagai `session/update` **sebelum** result (termasuk `user_message_chunk`; update replay membawa `_meta.qwenTranscript.sourceRecordIds`; `tool_call` replay sudah bentuk gabungan) — adapter wajib menelan semuanya (mekanisme flag replay yang sama dengan opencode). Result `session/load` **bukan kosong**: `{modes, models}` lengkap. Riwayat hidup di `~/.qwen/projects/<project_id>/chats/<sessionId>.jsonl` (+ `.title.json`). Sesi hilang → **`-32002`** (perhatikan: opencode memakai `-32602`) → sesi baru + catch-up bersama.
7. **Galat.** `initialize` **tidak pernah menolak** walau belum login; galat auth baru muncul di **`session/new`**: `-32000` berprefiks "Authentication required: " (+ `data.authMethods`); refresh gagal → `-32000` "Authentication failed: …". **Jebakan (Q0):** file kredensial (`~/.qwen/subscription_credentials.json`) saja tidak cukup — ACP juga mewajibkan `~/.qwen/settings.json` berisi `security.auth.selectedType`; keduanya dibaca oleh Qwen, Fungu tidak menyentuhnya. Deteksi `needsLogin` (Q6) = `-32000` dari `session/new`; petunjuk login (Q13) harus menyebut **memilih model/provider di `/auth`**, bukan hanya sign-in. Binary hilang / galat lain → pesan jelas di giliran, bukan crash; teks galat dari Qwen diteruskan (pesan kuota Qwen sudah ramah user, mis. "You've used up your weekly credits…").
   **Kuota langganan (Q16, reaktif).** Saat kredit langganan habis, `session/prompt` ditolak `-32603` dengan `data.subscriptionQuota {type:"subscription_quota", memberType, resetAt}` (`resetAt` = unix detik; `memberType` lite/plus/pro menentukan jendela mingguan di formatter Qwen). Runtime menangkap `data` itu (hook descriptor `subscriptionQuotaFromError` di lapisan ACP generik), menyimpan snapshot terakhir per sesi, dan memancangnya di payload `ModelComplete.engineQuota` sehingga proyeksi v4 memutakhirkan `snapshot.usage.engineQuota` (pola `claudeQuota`, tapi generik per engine — tanpa nama provider di lapisan bersama). UI menampilkan panel kuota di popover konteks selama provider draft = engine pemilik snapshot (`engineQuota.engine`); isinya status habis + waktu reset, tanpa persen (Qwen tidak melaporkannya). Tidak ada polling/popup proaktif: sebelum penolakan pertama tidak ada sinyal apa pun.
8. **Gerbang kesiapan.** Qwen menjadi `ExternalEngineReadinessSource` yang sah.

## Skenario penerimaan

1. Qwen terpasang + login → grup Qwen muncul, kirim prompt, jawaban stream.
2. Prompt yang membaca file dan menjalankan perintah → baris tool tampil, kartu izin muncul **pada mode Fungu yang meminta izin** (disesuaikan Q1 dari fakta Q0: mode bawaan Qwen `auto` menyetujui sendiri aksi aman sehingga `request_permission` tidak muncul; uji memakai mode Fungu yang dipetakan ke `default`), izinkan/tolak bekerja.
3. Stop di tengah giliran → giliran berhenti, prompt berikutnya jalan.
4. Dua prompt saat sibuk → masuk antrean, dijalankan berurutan.
5. Tutup app, buka lagi, lanjut sesi → konteks tersambung (resume atau catch-up).
6. Ganti model Claude → Qwen di sesi yang sama → catch-up berlabel `Assistant (Qwen)`.
7. `qwen` tidak terpasang → grup tidak muncul, tidak ada galat di log selain `info`.
8. Claude dan opencode tetap berfungsi seperti sebelumnya.
9. (Q15) Model Qwen terpilih → pemilih effort muncul dengan level dari `session/new`; ganti effort → prompt berikutnya jalan dengan `reasoning_effort` yang dipilih (respons `set_config_option` mengonfirmasi `currentValue`); restart app → effort terpilih tetap dibawa (entry model-selection).
10. (Q16) Prompt ditolak karena kredit langganan habis → giliran menampilkan pesan Qwen, popover konteks menampilkan panel "kuota habis + waktu reset"; sesi provider lain tidak menampilkan panel itu.

## Status implementasi

Lihat [qwen-cli-tasks.md](qwen-cli-tasks.md).
