# Rencana kerja: opencode (model gratis) lewat ACP

> Papan progres lintas sesi untuk fitur [opencode via ACP](opencode-subscription.md). File ini **satu-satunya sumber status**. Setiap agen membaca file ini dulu, mengerjakan **satu task**, lalu memperbarui status dan log di sini sebelum selesai.

## Latar belakang (baca sekali)

- Percobaan pertama: commit `a92c4367` (fitur lengkap, ±5.000 baris) lalu di-revert di `02c030a5`. Alasan revert: model gratis opencode dinilai kurang mampu untuk kerja harian, **bukan** karena kode rusak. Revisi "tampilkan semua model" diarsipkan di branch lokal `arsip/opencode-wip-2026-12-02` (`8cfdcbe4`).
- Keputusan sekarang: lanjutkan, **hanya model gratis** (sesuai tujuan awal). Bila nanti user ingin semua model, lihat diff `8cfdcbe4`.
- Abstraksi `external-engine` (`b4b3ddc9`) masih ada di `main` dan dipakai Claude CLI. Helper generiknya (antrean, transkrip, catch-up, dll.) **ikut ter-revert**, jadi perlu diekstrak ulang (T2).
- Kode lama adalah **acuan**, bukan untuk dipulihkan sekaligus. Ambil per bagian: `git show a92c4367:<path>`. Pulihkan hanya file milik task yang sedang dikerjakan, sesuaikan dengan kondisi `main` saat ini.
- opencode terpasang di laptop ini sekarang **v2.4.3**; fakta protokol di spec lama berasal dari **v2.0.18**. Jangan berasumsi sama sebelum T0 selesai.

## Aturan untuk agen

1. Pilih task teratas berstatus `todo` yang semua dependensinya `done`. Ubah statusnya jadi `in-progress (tgl, nama sesi/laptop)` lalu commit kecil supaya sesi lain tidak mengambil task yang sama.
2. Kerjakan hanya cakupan task itu. Temuan di luar cakupan: tulis di **Catatan terbuka**, jangan dikerjakan.
3. Selesai bila semua "Selesai bila" terpenuhi. Ubah status jadi `done`, isi baris di **Log** (tanggal, commit, penyimpangan dari rencana, hal yang perlu diketahui task berikutnya).
4. Buntu: status `blocked`, tulis alasannya di Log, berhenti. Jangan menambal dengan bypass.
5. Perubahan kode: `pnpm typecheck` dan `pnpm lint` harus lolos sebelum commit; lalu `git push` ke `main` (aturan AGENTS.md). Cek lengkap pre-push hanya bila user memintanya.
6. Ikuti AGENTS.md: spec dulu, architecture check (`pnpm architecture:check --changed`), logger yang benar, komentar Bahasa Indonesia/Mandarin untuk bugfix, tanpa unit test App baru (tes bootstrap CLI boleh).
7. Uji jendela nyata hanya lewat `pnpm dev:desktop:queue`, dan cek tema terang + gelap untuk perubahan UI.

## Ringkasan status

| ID | Task | Status | Bergantung |
| --- | --- | --- | --- |
| T0 | Probe ulang protokol opencode v2.4.3 | done | - |
| T1 | Pulihkan dan perbarui spec | done | T0 |
| T2 | Ekstrak helper generik external-engine (Claude tanpa ubah perilaku) | done | - |
| T3 | `shared/opencode`: klien ACP murni, filter model gratis, kebijakan, galat | done | T1 |
| T4 | `shared/opencode/node`: cari binary + spawn | done | T3 |
| T5 | `opencode-service` di Host lokal | done | T4 |
| T6 | Runtime inti: sesi, stream teks, selesai/galat, registrasi engine | done | T2, T4 |
| T7 | Pemetaan tool | done | T6 |
| T8 | Izin + mode | done | T7 |
| T9 | Batal, antrean, kirim sekarang | done | T6 |
| T10 | Resume + catch-up lintas mesin | done | T6 |
| T11 | UI: grup "opencode (gratis)" di composer | done | T5, T6 |
| T12 | Gerbang kesiapan untuk user yang hanya punya opencode | done | T11 |
| T13 | Uji penerimaan penuh di Fungu Dev + rilis | done (2026-12-03) | T7–T12 |

T2 dan T0 bisa jalan paralel. Setelah T6, T7/T9/T10/T11 bisa paralel di worktree berbeda (perhatikan file `opencodeSession.ts` yang dipakai bersama; gabungkan hati-hati).

---

## T0 — Probe ulang protokol opencode v2.4.3

**Tujuan:** pastikan fakta di spec lama masih benar untuk versi sekarang. Tanpa kode produksi.

**Kerjakan:**
- Jalankan `opencode acp` manual (skrip sementara di luar repo atau di `%TEMP%`) dan catat: respons `initialize`, `session/new` (`configOptions`: daftar model, mode), apakah `session/set_config_option` masih ada, bentuk `session/update` (text, thought, tool_call, tool_call_update), `session/request_permission`, `session/cancel`, `session/load` (masih replay?).
- Uji izin lewat `OPENCODE_CONFIG_CONTENT` dengan `permissions` v2 — masih memicu permintaan izin?
- Model gratis apa saja yang ditawarkan sekarang, dan pola id-nya (`-free`, `:free`, label "Free", `opencode/big-pickle`?).
- Windows: apakah shim `.cmd` masih menunjuk `node_modules\@opencode\cli\bin\opencode.exe`? (lokasi saat ini: `C:\Users\LENOVO\AppData\Roaming\npm\opencode`).
- Acuan: `git show a92c4367:apps/zcode-cli/packages/bootstrap/tests/opencode-real-probe.test.ts`.

**Selesai bila:** Log T0 berisi daftar "sama / berubah" per poin di atas, plus daftar model gratis saat ini. Tidak ada kredensial atau isi auth di log.

## Temuan T0 (2026-12-02)

Probe langsung `opencode acp` v2.4.3 di Windows (binary `...\npm\node_modules\@opencode\cli\bin\opencode.exe`, JSON-RPC stdio). Skrip probe sementara di `%TEMP%\fungu-opencode-probe\` (di luar repo, tidak di-commit).

### initialize

- **Sama**: `protocolVersion: 1`. `agentCapabilities.loadSession: true`, `promptCapabilities.{embeddedContext,image}: true`.
- **Berubah/baru**: ada `agentCapabilities.sessionCapabilities` (`additionalDirectories`, `close`, `delete`, `fork`, `list`, `resume`), `mcpCapabilities` (`http: true`, `sse: false`), `authMethods: [{id:"opencode-login", ...}]`, `agentInfo:{name:"OpenCode",version:"2.4.3"}`, dan `_meta.steering.supported: true`. Tidak ada kredensial di respons.

### session/new

- **Sama**: mengembalikan `{sessionId, configOptions}`; `configOptions` berisi `model` dan `mode` (`build`/`plan`) dengan `currentValue`; nilai `sessionId` berawalan `ses_`.
- **Berubah**: kini ada tiga config option: `model`, `effort` (category `thought_level`, opsi `low/medium/high/xhigh/max/default`), `mode`. Spec lama menyatakan tidak ada kontrol effort — di protokol 2.4.3 opsinya **ada**, meski belum wajib dipetakan Fungu.
- **Berubah**: daftar model 121 entri dari 4 provider: `anthropic`, `kenari`, `opencode`, dan `opencode-go` (dua provider terakhir baru/berbeda dari spec lama). Contoh default `currentValue` = `opencode-go/beam-contributor`.
- Bentuk opsi tetap `{value, name}`; `name` berformat `"Provider / Model"`.

### session/set_config_option

- **Sama**: masih ada; request `{sessionId, configId, value}`; respons berisi `configOptions` lengkap yang sudah ter-update (`currentValue` berubah). Berlaku untuk `model` dan `mode`.
- **Sama**: `session/set_model` tetap **tidak ada** (`-32601 Method not found`).
- Tidak ada respons `{}`; klien harus membaca `configOptions` dari respons (bukan hanya menganggap sukses).

### session/update

Notifikasi berbentuk `{sessionId, update}`; varian `sessionUpdate` yang teramati:

- **Sama**: `agent_message_chunk` dan `agent_thought_chunk` → `{messageId, content:{type:"text",text}}`.
- **Sama**: `tool_call` → `{toolCallId, name, title, kind, status:"pending", locations:[], rawInput:{}}` (input belum ada).
- **Sama**: `tool_call_update` → `{toolCallId, status: "in_progress"|"completed"|"failed", kind, title, locations:[{path}], rawInput, content:[{type:"content",content:{type:"text",text}}], rawOutput}`.
- **Baru**: `session_info_update` (`{title}` — judul sesi dari AI), `usage_update` (`{used, size, cost:{amount,currency}}`), `available_commands_update`, dan `user_message_chunk` (hanya saat replay `session/load`).
- **Perlu penyesuaian pemetaan**: `name` tool kini huruf kecil (`read`, `write`, …); `rawInput` memakai `path` **relatif** (`read`: `{path}`; `write`: `{path, content}`), bukan `file_path`/`old_string` seperti asumsi spec lama. `locations[].path` sudah absolut.
- Hasil `session/prompt` tetap `{stopReason, usage:{inputTokens,outputTokens,totalTokens,cachedReadTokens?}, _meta}`.

### session/request_permission

- **Sama**: masih ada; `{sessionId, toolCall:{toolCallId,name,title,kind,status,locations,rawInput,content?}, options:[{optionId,kind,name}]}`. Opsi tetap `once`/`allow_once`, `always`/`allow_always`, `reject`/`reject_once`; `content` berisi `diff`.
- **Sama**: menjawab `reject` → `session/prompt` selesai `stopReason:"cancelled"` dan tool `failed` (bukan error protokol).

### session/cancel

- **Sama**: notifikasi `session/cancel {sessionId}` mengakhiri prompt yang berjalan dengan `stopReason:"cancelled"` (teramati ~35 ms setelah notifikasi), tanpa `usage`.

### session/load

- **Sama**: masih **replay riwayat** sebelum hasil: `user_message_chunk`, `agent_thought_chunk`, `agent_message_chunk`, `available_commands_update`. Replay **harus tetap dibuang** oleh Fungu.
- **Berubah**: respons `session/load` hanya memuat `configOptions` untuk `model` dan `mode` (tanpa `effort`); model aktif yang tersimpan dipertahankan. Konteks percakapan tetap pulih (uji: model mengingat angka dari giliran sebelumnya).
- **Baru/berguna**: sesi tidak ada → `-32602 "Invalid params: session not found: <id>"`; `session/delete` untuk id tak dikenal mengembalikan `{}` (aman untuk best-effort).

### Izin lewat `OPENCODE_CONFIG_CONTENT`

- **Sama**: env `OPENCODE_CONFIG_CONTENT` dengan format v2 `{"permissions":[{"action":"edit","resource":"*","effect":"ask"}]}` memicu `session/request_permission`. Tanpa env, tidak ada permintaan izin.
- **Berubah**: format v1 `{"permission":{"edit":"ask","bash":"ask"}}` **juga** memicu permintaan izin di 2.4.3 (spec lama menyebut kunci v1 tidak berlaku). T8 boleh tetap memakai v2, tetapi jangan mengandalkan perilaku "v1 diabaikan".

### Model gratis saat ini (v2.4.3, `configOptions`)

Pola lama (`-free` / `:free` / label "Free" / `opencode/big-pickle`) masih menangkap 15 model:

- `kenari/glm-4-6v-flash:free` (nama tanpa "Free")
- `kenari/glm-4-7-flash:free`
- `kenari/nemotron-3-ultra-550b-a55b:free`
- `kenari/solar-mini4:free`
- `opencode/big-pickle`
- `opencode/deepseek-v4.1-flash-free`
- `opencode/flint-40b-free`
- `opencode/hy4-flash-free`
- `opencode/iceman-free`
- `opencode/mimo-v2.6-flash-free`
- `opencode/nemotron-3.5-lightning-free`
- `opencode/nemotron-3.5-super-vl-free`
- `opencode/seaglass-alpha-free`
- `opencode/tidepool-alpha-free`
- `opencode-go/iceman-contributor-free`

Ambigu (tidak tertangkap pola lama, tanpa penanda harga di `configOptions`): `opencode-go/beam-contributor` (default opencode), `kenari/muse-spark-1-2-contributor`, `kenari/muse-spark-1-3-contributor`, `opencode-go/muse-spark-1.2-contributor`, `opencode-go/muse-spark-1.3-contributor`. Nama "contributor" kemungkinan gratis, tetapi tidak ada bukti di protokol; jangan diasumsikan gratis tanpa keputusan eksplisit.

### Windows shim

- **Sama**: `C:\Users\LENOVO\AppData\Roaming\npm\opencode.cmd` masih menunjuk `"%dp0%\node_modules\@opencode\cli\bin\opencode.exe"`; `.exe` ada dan berjalan dengan `shell: false`. Resolusi shim → `.exe` di spec lama tetap valid.

### Implikasi untuk task berikutnya

- **T3**: sesuaikan filter gratis dengan provider `opencode-go` dan pola `:free`/`-free` (bukan hanya label); putuskan perlakuan `*-contributor`; jangan mengasumsikan `configOptions` hanya `model`+`mode` (`effort` ada, boleh diabaikan tapi jangan crash); `set_config_option` mengembalikan `configOptions` baru — pakai itu sebagai sumber `currentValue`.
- **T4**: tidak berubah; pertahankan resolusi `.cmd` → `.exe` + `shell:false`.
- **T5**: daftar model gratis yang dilaporkan ke UI harus sama dengan daftar di atas; sertakan `opencode-go`.
- **T8**: v2 `permissions` tetap dipakai; ketahui v1 `permission` juga berlaku. Opsi izin tetap `once/always/reject`. Deny → giliran `cancelled`.
- **T10**: `session/load` masih replay → buang; respons load tanpa `effort`; `-32602 session not found` → buat sesi baru; `session/delete` idempoten.
- **T7** (di luar cakupan T0, dicatat): `rawInput` tool memakai `path` relatif dan `content`; sesuaikan pemetaan `read`/`write` dan konversi path absolut.
- **T9** (dicatat): `session/prompt` kedua saat sibuk ditolak `-32603 "Session already has an active ACP prompt"`; `_meta.steering.supported` ada tetapi mekanismenya belum diuji — antrean lama tetap aman.

## T1 — Pulihkan dan perbarui spec

**Tujuan:** spec jadi acuan semua task berikutnya.

**Kerjakan:**
- Pulihkan `docs/fungu/opencode-subscription.md` dari `a92c4367`, perbarui dengan temuan T0 (ganti "v2.0.18" bila perlu).
- Tambah baris fitur di tabel "Fitur tambahan Fungu" di `README.md` dan `README.en.md`, dan di `docs/fungu/README.md` (lihat diff `a92c4367` untuk teks lama).
- Tambahkan di spec bagian **Status implementasi** yang menunjuk ke file ini.

**Selesai bila:** spec konsisten dengan T0; README dua bahasa diperbarui; commit dokumen saja (tanpa typecheck).

## T2 — Ekstrak helper generik external-engine

**Tujuan:** siapkan helper bersama agar mesin kedua tidak menyalin kode Claude. **Perilaku Claude tidak boleh berubah.**

**Kerjakan:**
- Pulihkan/ekstrak ke `apps/zcode-cli/packages/bootstrap/src/external-engine/`: `promptQueue.ts`, `streamSegments.ts`, `transcript.ts`, `catchUp.ts`, `sessionEntry.ts`, `permissionAnswer.ts`, ekspor di `index.ts`, perbarui `CONTRACT.md`.
- Delegasikan `claude-cli-runtime/claudeChatStream.ts`, `contextCatchUp.ts`, `transcriptPersistence.ts` ke helper itu (acuan: diff `a92c4367` pada file-file tersebut).
- Cek dulu apakah `main` sudah berubah di file Claude sejak `a92c4367`; jangan menimpa perubahan baru.

**Selesai bila:** typecheck, lint, `pnpm architecture:check --changed` lolos; tes bootstrap terkait Claude (`pnpm --filter <bootstrap> exec vitest run tests/<claude*>`) lolos; satu obrolan Claude nyata di Fungu Dev (kirim, antre, stop, buka ulang sesi) berjalan seperti sebelumnya.

## T3 — `shared/opencode` (bagian murni)

**Tujuan:** logika tanpa IO yang bisa dites terpisah.

**Kerjakan:**
- Pulihkan `packages/shared/src/opencode/`: `acp.ts` (klien JSON-RPC ACP), `models.ts` (parse `configOptions`, **filter gratis**), `policy.ts` (mode → kebijakan izin), `contract.ts`, `index.ts`, `module.ts`, `CONTRACT.md`, `contract.example.ts`. Sesuaikan dengan hasil T0 (mis. pola id model gratis).
- Ekspor `"./opencode"` di `packages/shared/package.json`; entri modul `opencode` di `architecture-policy.yaml` (acuan diff `a92c4367`).
- Tes murni: pulihkan `tests/opencode-acp-pure.test.ts` (bootstrap) dan sesuaikan.

**Selesai bila:** typecheck, lint, architecture check, tes pure lolos.

## T4 — `shared/opencode/node`: binary + spawn

**Kerjakan:**
- Pulihkan `packages/shared/src/opencode/node.ts`: resolusi binary (`FUNGU_OPENCODE_BIN` → PATH; Windows `.cmd` shim → `.exe`, `shell: false`), spawn dengan env user + `OPENCODE_CONFIG_CONTENT` gabungan, bunuh pohon proses.
- Ekspor `"./opencode/node"` di `package.json`.

**Selesai bila:** typecheck/lint lolos; skrip kecil atau tes probe membuktikan binary ditemukan dan `initialize` dijawab di Windows laptop ini; path tidak ada → galat `notInstalled`.

## T5 — `opencode-service` di Host lokal

**Kerjakan:**
- Pulihkan `packages/services/src/opencode/*` (status binary + daftar model gratis, cache per versi; sesi sementara dihapus best-effort).
- Daftarkan: `services/src/accessor.ts`, `index.ts`, `node.ts`, `shared/src/channels.ts`, `client/src/remoteServiceAccess.ts`, `desktop/src/host/index.ts` (**Host lokal saja**). Entri `opencode-service` di `architecture-policy.yaml`.

**Selesai bila:** typecheck/lint/architecture lolos; di Fungu Dev, panggilan layanan (lewat devtools/log) mengembalikan daftar model gratis yang sama dengan T0.

## T6 — Runtime inti

**Tujuan:** skenario 1 (pong), 10 (tidak terpasang), 11 (model tidak tersedia) dari spec.

**Kerjakan:**
- Pulihkan `apps/zcode-cli/packages/bootstrap/src/opencode-acp-runtime/` bagian inti: `opencodeSession.ts` (spawn malas, handshake, `set_config_option`, prompt, stream teks/reasoning, `ModelComplete`/`TurnComplete`, galat `fungu.opencode.*`, tolak model non-gratis), `opencodeStream.ts`, `opencodeTurn.ts`, `controller.ts`, `engine.ts`, `index.ts`, `module.ts`, `contract*.ts`, `CONTRACT.md`.
- Untuk sementara tool/izin/resume boleh minimal (ditandai TODO yang menunjuk T7/T8/T10), asal tidak crash.
- Registrasi di `app/create-app.ts`. Entri `opencode-acp-runtime` di `architecture-policy.yaml`.
- Tes: pulihkan `tests/opencode-acp-fake-peer.ts` + bagian pong/galat dari `tests/opencode-acp-runtime.test.ts`.

**Selesai bila:** tes lolos; probe nyata (`FUNGU_REAL_OPENCODE_PROBE=1`) menjawab "pong" dengan model gratis.

## T7 — Pemetaan tool

**Kerjakan:** `opencodeTools.ts`; tunda `ToolCallScheduled/Started` sampai input ada; peta `read/edit/execute/search/fetch` ke `Read/Edit/Write/Bash/Grep/Glob/LS/WebFetch`; path relatif → absolut; lampiran gambar sebagai blok `image`.

**Selesai bila:** skenario 2 lolos di tes peer tiruan dan probe nyata.

## T8 — Izin + mode

**Kerjakan:** `opencodePermission.ts`, `interactionBridge.ts`; `OPENCODE_CONFIG_CONTENT` (sesuai T0); mode Ask / Guarded / Full access / Plan; `switchCollaborationMode` langsung berlaku.

**Selesai bila:** skenario 3, 4, 5 lolos (tes + probe nyata). Deny → giliran `cancelled`, bukan error.

## T9 — Batal, antrean, kirim sekarang

**Kerjakan:** stop (tutup dialog izin, `session/cancel`, bunuh proses setelah 5 detik); antrean via `createExternalPromptQueue` dari T2; "kirim sekarang" = stop lalu mulai; steer diperlakukan sebagai antre.

**Selesai bila:** skenario 6 dan 8 lolos.

## T10 — Resume + catch-up

**Kerjakan:** `sessionResume.ts`, `contextCatchUp.ts`; simpan `fungu:opencode-session-id`; `session/load` dengan replay dibuang (cek hasil T0); fallback sesi baru + `<conversation_catch_up>`; catch-up dua arah dengan Claude/runtime ZCode.

**Selesai bila:** skenario 7 lolos; tidak ada pesan ganda setelah buka ulang sesi.

## T11 — UI composer

**Kerjakan:**
- Baca `DESIGN.md` dulu. Pulihkan `packages/ui/src/opencode-engine/*`, perubahan di `v4/composer/V4ComposerToolbar.tsx`, `composerSubmissionConfig.ts`, `useDraftConfigControl.ts`, `v4/SessionPane.tsx`, `v4/ConversationQueuePanel.tsx`, i18n `en-US`/`zh-CN` (dan `id-ID` bila ada). Entri `opencode-engine` di `architecture-policy.yaml`.
- Grup "opencode (gratis)" setelah grup Claude; label tanpa awalan `provider/`; disembunyikan bila tidak terpasang / tanpa model gratis.

**Selesai bila:** lint (termasuk `react/exhaustive-deps`) bersih untuk file yang diubah; di Fungu Dev (`pnpm dev:desktop:queue`) grup muncul, model bisa dipilih dan dipakai mengobrol; dicek di tema terang dan gelap.

## T12 — Gerbang kesiapan opencode-only

**Tujuan:** user tanpa provider ZCode dan tanpa Claude tetap bisa memakai opencode (keterbatasan di spec lama).

**Kerjakan:** perluas `claudeSubscriptionReadinessSource` / `useDraftModelReadinessGate` (atau jalur setara) secara generik untuk mesin luar, bukan cabang khusus opencode. Perbarui spec dulu.

**Selesai bila:** dengan semua provider ZCode dan Claude dimatikan, composer tidak menampilkan onboarding "tambah provider" saat opencode punya model gratis.

## T13 — Uji penerimaan penuh + rilis

**Kerjakan:** jalankan skenario 1–11 dari spec di Fungu Dev nyata; catat hasil per skenario di Log. Perbarui bagian "Keterbatasan" di spec. Sarankan ke user cek lengkap pre-push (`FUNGU_FULL_PRE_PUSH=1`) karena menyentuh protokol dan arsitektur.

**Selesai bila:** semua skenario lolos atau kegagalannya dicatat jujur sebagai keterbatasan yang disetujui user.

---

## Catatan terbuka

- (T13, di luar cakupan opencode) `tool` part mesin luar gagal disimpan ke session store dengan `FOREIGN KEY constraint failed`; terjadi juga pada Claude sejak sebelum T13. Baris tool hilang saat sesi dibuka ulang/dingin. Perbaikan menyentuh `external-engine` bersama Claude → perlu task tersendiri + uji ulang Claude.
- (T13, UI bersama) Prompt antrean yang sudah di-drain tampil dua kali di transkrip (baris event antrean + baris pesan user). Hanya satu pesan tersimpan; duplikat bersifat tampilan dan juga berlaku untuk Claude.

## Log

| Tanggal | Task | Commit | Catatan |
| --- | --- | --- | --- |
| 2026-12-02 | - | - | Rencana dibuat. |
| 2026-12-02 | T0 | 2dae332e | Probe `opencode acp` v2.4.3 selesai; temuan lengkap di "Temuan T0". Ringkas: `configOptions` kini punya `effort` dan provider baru `opencode-go`/`kenari`; model gratis 15 (pola lama masih berlaku) + 5 model `*-contributor` ambigu; `session/load` masih replay; `session/set_config_option` mengembalikan `configOptions`; `session/set_model` tetap tidak ada; format izin v1 `permission` juga berlaku; shim Windows tidak berubah. Tidak ada penyimpangan cakupan. |
| 2026-12-02 | T1 | 119beebd | Spec `docs/fungu/opencode-subscription.md` dipulihkan dari `a92c4367` lalu disesuaikan ke v2.4.3: versi acuan, `effort` ada tapi diabaikan, `set_config_option` mengembalikan `configOptions`, varian `session/update` baru diabaikan, `rawInput` memakai `path` relatif, izin v2 `permissions` dipakai tanpa menimpa v1 `permission` user, `session/load` replay dibuang + `-32602 session not found` → sesi baru, daftar model gratis 15 (provider `opencode`/`opencode-go`/`kenari`), dan keputusan tidak menawarkan `*-contributor` tanpa penanda gratis. Bagian "Status implementasi" ditambahkan; baris fitur di README, README.en, dan docs/fungu/README. Penyimpangan: commit in-progress pertama sempat menyertakan berkas T2 yang sudah ter-stage sesi lain; diperbaiki dengan force-with-lease sehingga staging sesi lain utuh. |
| 2026-12-02 | T2 | 1498b0d4 | Helper generik dipulihkan ke `external-engine` (`promptQueue`, `streamSegments`, `transcript`, `catchUp`, `sessionEntry`, `permissionAnswer`); `claudeChatStream`/`contextCatchUp`/`transcriptPersistence` didelegasikan tanpa ubah perilaku (berkas Claude tidak berubah sejak `b4b3ddc9`, hanya revert `02c030a5`). Verifikasi: typecheck, lint (0 error), `architecture:check --changed` 0 pelanggaran, 47 tes bootstrap Claude lolos; uji jendela Fungu Dev (kirim, antre, stop, buka ulang sesi) lolos. Untuk T6/T9/T10: `createExternalPromptQueue`, `saveExternal*` (agentName bebas), `readEngineSessionEntry`/`writeEngineSessionEntry`, `isAllowAnswer`/`isRememberAnswer` siap dipakai. |
| 2026-12-02 | T3 | e6b1958f | `packages/shared/src/opencode/` dipulihkan dari `a92c4367` dan disesuaikan v2.4.3: filter gratis tetap `-free`/`:free`/label "Free"/`opencode/big-pickle` (provider `opencode`, `opencode-go`, `kenari`; `opencode/*` dulu), `*-contributor` tanpa penanda gratis sengaja tidak ditawarkan (termasuk default `opencode-go/beam-contributor`), `parseAcpConfigOptions` toleran terhadap opsi `effort`/`thought_level`, dan `buildOpencodeEnv` hanya menimpa `permissions` v2 sehingga kunci v1 `permission` milik user utuh. `contract.ts` menambah tipe `AcpSessionUpdateNotification` + `AcpIgnoredSessionUpdate` (`session_info_update`, `usage_update`, `available_commands_update`, `user_message_chunk`) dan mendokumentasikan `rawInput.path` relatif. Ekspor `./opencode` + entri policy `opencode` ditambahkan; `node.ts` sengaja belum ada (T4) walau sudah terdaftar sebagai public entrypoint. Verifikasi nyata: `pnpm typecheck` lolos (sempat gagal TS6305 karena `packages/desktop/tsconfig.app-navigation.tsbuildinfo` basi di mesin ini; artefak ignored itu dihapus lalu lolos, bukan karena perubahan source), `pnpm lint` 0 error (535 warning lama), `pnpm architecture:check --changed` 0 pelanggaran, 13 tes `tests/opencode-acp-pure.test.ts` lolos. Penyimpangan: tes lama juga memuat bagian `node.ts`, normalisasi tool, dan engine; ketiganya belum ada di T3 jadi tidak dipulihkan dan diserahkan ke T4/T6/T7. Untuk T4/T5/T6: `OPENCODE_ASK_CONFIG`, `buildOpencodeEnv`, `parseAcpConfigOptions`/`selectOpencodeFreeModels`/`toOpencodeModelList`, `classifyOpencodeError`/`isOpencodeErrorRetryable`, `AcpClient` siap dipakai; `noFreeModel` belum punya helper murni (runtime T6 yang menolak model non-gratis), dan `effort` harus dibaca-lalu-diabaikan dari `configOptions`. |
| 2026-12-02 | T4 | 80801b0c | `packages/shared/src/opencode/node.ts` dipulihkan dari `a92c4367`: `resolveOpencodeCommand` (`FUNGU_OPENCODE_BIN` → PATH; Windows: `opencode.exe` dulu, lalu parse shim `opencode.cmd` `%dp0%\node_modules\@opencode\cli\bin\opencode.exe`, fallback lokasi konvensional; macOS/Linux `opencode`), `startOpencodeAcp` (`shell:false`, env user apa adanya + `OPENCODE_CONFIG_CONTENT` gabungan lewat `buildOpencodeEnv`, `AcpClient` di atas stdio), bunuh pohon proses (`taskkill /T /F` di Windows, SIGTERM di lain; `exit` hook), `OpencodeNotInstalledError`, `readOpencodeStatus`, `fetchOpencodeFreeModels` (pakai `parseAcpConfigOptions`/`selectOpencodeFreeModels` dari T3, hapus sesi scratch best-effort). Ekspor `"./opencode/node"` ditambahkan di `packages/shared/package.json`. Tes baru `apps/zcode-cli/packages/bootstrap/tests/opencode-node.test.ts`: 5 kasus resolusi/notInstalled (selalu jalan) + probe binary nyata di balik `FUNGU_REAL_OPENCODE_PROBE=1`. Verifikasi nyata di laptop ini: binary ditemukan di `C:\Users\LENOVO\AppData\Roaming\npm\node_modules\@opencode\cli\bin\opencode.exe`, `readOpencodeStatus` = `{installed:true,version:"2.4.3"}`, `initialize` dijawab `protocolVersion:1`, `agentInfo:{name:"OpenCode",version:"2.4.3"}`, `loadSession:true`, 15 model gratis; `FUNGU_OPENCODE_BIN` ke file tidak ada → `{installed:false,reason:"not-found"}` dan `OpencodeNotInstalledError: opencode is not installed (command not found)`. `pnpm typecheck` lolos, `pnpm lint` 0 error (535 warning lama), `pnpm architecture:check --changed` 0 pelanggaran, 6 tes node lolos (5 biasa + 1 probe). Penyimpangan: `startOpencodeAcp` tetap mengikuti bentuk lama (ENOENT saat spawn dilaporkan lewat `exited`, bukan throw) — resolusi yang gagal sudah melempar `OpencodeNotInstalledError`. Untuk T5: pakai `readOpencodeStatus`/`fetchOpencodeFreeModels` sebagai sumber status+daftar model; `startOpencodeAcp` hanya untuk satu proses singkat. Untuk T6: `kill()` aman dipanggil berulang dan menutup pending request lewat `exited`/`client.close`; pemetaan error gunakan `classifyOpencodeError` (`fungu.opencode.notInstalled` untuk ENOENT). |
| 2026-12-02 | T5 | 7ba95bfc | `packages/services/src/opencode/` dipulihkan dari `a92c4367` (CONTRACT.md, contract+example, index, module, node, `opencodeService.ts`) tanpa mengubah bentuk kontrak: `getStatus()` (`opencode --version` via resolusi binary T4) dan `getModels(refresh?)` (satu sesi `opencode acp` singkat lewat `fetchOpencodeFreeModels`, hasil `toOpencodeModelList`, sesi scratch dihapus best-effort, cache hanya untuk jawaban nyata opencode per versi binary, kegagalan tidak di-cache). Satu penyesuaian kecil: `getModels` memastikan versi binary diketahui (`getStatus` sekali) sebelum menyimpan cache, supaya entri versi `null` tidak langsung dianggap basi. Registrasi mengikuti pola `claude-cli-service` sekarang: `services/src/accessor.ts`, `index.ts`, `node.ts`, `shared/src/channels.ts` (`Opencode: "opencode-service"`), `client/src/remoteServiceAccess.ts` (switch `deviceSyncStateService`), `desktop/src/host/index.ts` (**Host lokal saja**, di samping `IClaudeCliService`; tidak ada pendaftaran remote/Web/HP), dan entri modul `opencode-service` di `architecture-policy.yaml` (`requires: opencode, services, shared`, layer adapters). Verifikasi nyata: `pnpm typecheck` lolos, `pnpm lint` 0 error (535 warning lama), `pnpm architecture:check --changed` 0 pelanggaran. Di Fungu Dev (`pnpm dev:desktop:queue`) layanan dipanggil dari renderer lewat CDP 9229 (React context `useBaseWorkspaceServices`) — hasil: `getStatus()` = `{installed:true,version:"2.4.3"}`, `getModels(true)` = `source:"opencode"`, **15 model** provider `opencode`/`opencode-go`/`kenari`, sama dengan daftar T0; tidak ada kredensial yang dicetak. Dev dimatikan rapi (pohon proses tsup/vite/electron dibunuh via `taskkill /T /F`, port 5174/9229 bebas, lock `~/.fungu-dev/dev-instance.lock` dihapus). Penyimpangan: tidak ada. Catatan untuk T11: `opencodeService` sudah tersedia di `IServiceAccessor`/`RemoteServiceAccess` (desktop base), tetapi belum ada pemanggil UI; grup composer belum ada sampai T11. Untuk T6: layanan ini hanya membaca status+model; runtime sesi memakai `startOpencodeAcp` langsung, bukan layanan ini. |
| 2026-12-02 | T6 | 690377aa | Runtime inti dipulihkan ke `apps/zcode-cli/packages/bootstrap/src/opencode-acp-runtime/`: `opencodeSession` (spawn malas, `initialize` + `session/new`, `set_config_option` model memakai `configOptions` dari respons, prompt, stream teks/reasoning, `ModelComplete`/`TurnComplete`, galat `fungu.opencode.*`, model non-gratis ditolak sebelum prompt), `opencodeStream` (teks/thought; tool diabaikan), `opencodeTurn`, `controller`, `engine`, `index`, `module`, `contract`, `contract.example`, `CONTRACT.md`. Registrasi `opencodeExternalEngine` di `app/create-app.ts` + entri `opencode-acp-runtime` di `architecture-policy.yaml`. Tes `tests/opencode-acp-fake-peer.ts` (configOptions v2.4.3 bertiga + respons `set_config_option`) dan `tests/opencode-acp-runtime.test.ts` (8 tes: pong/urutan event, default model gratis, tolak berbayar, lewati switch bila sama, modelUnavailable, notInstalled, processExited) lolos; probe nyata `FUNGU_REAL_OPENCODE_PROBE=1` (`tests/opencode-real-probe.test.ts`) menjawab `pong` dengan `opencode/mimo-v2.6-flash-free`, `streamChunks=1`, id `ses_dc96c96b9ffec2KXPseVc7jQ0m`. Verifikasi: `pnpm typecheck` + `pnpm --filter @zcode/bootstrap typecheck`, `pnpm lint` 0 error (535 warning lama), `pnpm architecture:check --changed` 0 pelanggaran. Penyimpangan/cakupan: tool (T7) diabaikan, permintaan izin dijawab `cancelled` (T8), antrean/tombol stop penuh (T9) belum — prompt kedua saat sibuk ditolak, resume/catch-up (T10) belum — setiap proses `session/new`, id dilaporkan lewat `onOpencodeSessionId` tapi belum disimpan/`session/load`; semua ditandai TODO di kode. Untuk T7/T8: `opencodeStream.handleAcpUpdate` satu titik sisip pemetaan tool; `opencodeSession.onRequest` jawaban izin; `opencodeTools` belum ada. T9: `controller` belum memakai `createExternalPromptQueue`; `ownsPendingInput`/`discardPendingInput` selalu false. T10: `OpencodeSessionOptions.resumeSessionId` belum ada; `sessionResume`/`contextCatchUp` belum dipulihkan. |
| 2026-12-02 | T7 | 3380cee0 | `opencodeTools.ts` baru: `read`→`Read` (`file_path`), `write`→`Write`, `edit`→`Edit`/`Write`, `execute`/`bash`→`Bash`, `search`/`grep`/`glob`/`list`→`Grep`/`Glob`/`LS`, `fetch`/`webfetch`→`WebFetch`, fallback judul; `rawInput.path` relatif → absolut terhadap `cwd`; `ToolCallScheduled/Started` ditunda sampai input ada (via `handlePermissionToolCall`/update pertama/hasil); segmen teks/reasoning ditutup sebelum tool; `ToolCallResult` dari `completed`/`failed`. Lampiran gambar sudah dikirim sebagai blok `image` lewat `acpPromptBlocks` (T3). Verifikasi: typecheck, lint 0 error, architecture 0 pelanggaran; 10/10 tes runtime + 28 tes suite opencode lolos; probe nyata tool baca menampilkan baris `Read` path absolut + hasil `success` dan jawaban memuat isi berkas. Catatan: konten `ToolCallResult` opencode v2.4.3 untuk `read` adalah ringkasan `"Read file <path>"`, bukan isi berkas (perilaku opencode). |
| 2026-12-02 | T11 | a3ff7571 | Modul baru `packages/ui/src/opencode-engine/` (`useOpencodeComposerModels` lewat `useBaseWorkspaceServices` → `opencodeService`, tanpa `window.zcode`) + perubahan `V4ComposerToolbar` (grup "opencode (free)" setelah Claude, label tanpa awalan `provider/`, tanpa thought/effort), `composerSubmissionConfig`/`useDraftConfigControl` (`isExternalEngineProvider`), `SessionPane` (pemilihan + `switchCollaborationMode` + predicate auto-retry mesin luar), `ConversationQueuePanel`, i18n `en-US`/`zh-CN` (`chat.toolbar.model.opencodeGroup`; `id-ID` tidak ada di repo). Entri `opencode-engine` di policy. Verifikasi: typecheck, lint 0 error (tidak ada diagnosa baru di berkas yang diubah), architecture 0 pelanggaran; Fungu Dev: grup muncul setelah "Claude (subscription)", 15 model gratis, pilih `MiMo-V2.6-Flash Free` → `provider="opencode-acp"`, obrolan pong mengalir, tema terang + gelap dicek, dev dimatikan rapi. |
| 2026-12-02 | T8 | 150841ab | `opencodePermission.ts` baru (dipulihkan dari `a92c4367`) + `interactionBridge.ts`: Ask (dialog v4 `opencode:<toolCallId>`), Guarded (edit auto-allow, shell bertanya), Full access (semua auto-allow + `PermissionResolved`, dialog terbuka ikut disetujui saat `setPolicy`), Plan (mode agen `plan`); jawaban allow/allow-always/deny dipetakan ke opsi ACP; `switchCollaborationMode` disambungkan lewat `registerOpencodeModeSync` di controller dan berlaku seketika; deny → giliran `cancelled` tanpa `TurnError`; `fullAccessSupported` tetap tidak di-set. `handlePermissionToolCall` T7 dihapus (tanpa pemanggil; logika gabung tool pindah ke `opencodePermission.ts`). Verifikasi: typecheck, lint 0 error, architecture 0 pelanggaran; 36 tes lolos + 1 skip; probe nyata allow → berkas `"hi from opencode"` + `success`, reject → berkas `null` + `cancelled` + 0 `TurnError`. Catatan T9: dialog izin sudah ditutup saat stop/finish, set pending dikosongkan per giliran; deny tidak mematikan proses. |
| 2026-12-02 | T9 | 906a0c99 | `controller.ts` kini memakai `createExternalPromptQueue` (T2): idle → mulai; sibuk + antre/`guide` → `TurnSteerQueued` dan drain FIFO setelah giliran (baris user → `TurnSteerDrained` → giliran baru); sibuk + send-now → `stopTurn()` lalu mulai; `ownsPendingInput`/`discardPendingInput` aktif (`TurnSteerDiscarded`); item antrean ikut membawa `selection`+`mode` terbaru. Jalur stop inti (tutup dialog izin + `session/cancel` + kill 5 detik + restart) sudah ada sejak T6/T8; T9 menambah tes pembuktian kill-fake-timer + restart. Verifikasi: typecheck, lint 0 error, architecture 0 pelanggaran; 23/23 tes runtime + 13 pure + 6 node lolos; probe nyata `stop: elapsedMs=31 resultType=cancelled`, `after-stop: success "pong"`. Catatan T10: `runtimeCatchUp` masih `undefined`, `ensureSession` belum memakai resume id. |
| 2026-12-02 | T10 | 055df006 | `sessionResume.ts` (id `fungu:opencode-session-id` lewat helper generik T2) + `contextCatchUp.ts` (`buildOpencodeCatchUp` giliran mesin lain sejak giliran opencode terakhir / seluruh riwayat saat fallback; `buildOpencodeRuntimeCatchUp` giliran opencode yang belum dilihat runtime). `opencodeSession` kini punya `resumeSessionId`, `resumeFailed`, flag `replaying`: boot memakai `session/load` (cwd absolut sama) dan membuang semua `session/update` + permintaan izin selama load; gagal → `session/new` + simpan id baru + `<conversation_catch_up>` pada prompt berikutnya. `controller.ensureSession` async membaca id tersimpan, `contextPrefix` di `startTurn`, `runtimeCatchUp` aktif. Verifikasi: typecheck, lint 0 error, architecture 0 pelanggaran; 32/32 tes runtime + 13 pure lolos; probe nyata: fakta `BLUEBERRY-42` diingat setelah proses dibunuh + resume, `replayedFirstAnswerInStream=false`. Catatan: giliran yang memicu fallback belum membawa catch-up (spec §7), prompt berikutnya yang membawa. |
| 2026-12-02 | T12 | fd03fa8d | Gerbang kesiapan dibuat generik: `ClaudeSubscriptionReadinessSource` → `ExternalEngineReadinessSource[]` (`isReady`) di `zcodeAgentService`/`services/node` + `useDraftModelReadinessGate` menerima `externalEngineReadiness`; `useOpencodeComposerModels` mendapat store per instance service (`useSyncExternalStore`) + `useOpencodeModelReadiness()` (`checking`/`ready`/`missing`, opsi `enabled`), satu instance `opencodeService` dipakai UI dan Host. Cakupan melebar ke `Root.tsx`/`useProviderAvailabilityLoginEntryGuard` agar user opencode-only bisa melewati dinding login (tanpa itu tujuan T12 tak tercapai). Spec: §9 Gerbang kesiapan + skenario 12; butir keterbatasan lama dihapus. Verifikasi: typecheck, lint 0 error, architecture 0 pelanggaran; Fungu Dev opencode-only (semua provider ZCode + Claude off) → Welcome tidak muncul, composer tampil dengan grup opencode 10 model, tanpa banner; tanpa opencode → onboarding lama muncul; setting dev dipulihkan, dev dimatikan rapi. |
| 2026-12-03 | T13 | (lihat commit) | Uji penerimaan penuh 1–12 di Fungu Dev nyata (`pnpm dev:desktop:queue`, model `opencode/mimo-v2.6-flash-free`). Hasil rinci di "Hasil T13 per skenario". Tidak ada perubahan kode: semua skenario yang bisa dipicu lolos; dua cacat yang ditemukan (tool part gagal disimpan karena FK, prompt antrean tampil dua kali) sudah ada pada jalur `external-engine`/UI bersama Claude sebelum T13, jadi dicatat di Keterbatasan spec, bukan diubah tanpa uji ulang Claude. Skenario 11 tidak terpicu alami (dibuktikan tes peer). Tema terang + gelap dicek untuk pemilih model, panel antrean, dan dialog izin. Setting uji (semua provider ZCode + Claude off, `FUNGU_OPENCODE_BIN` tidak ada, `zcodeInteractionBehavior` queue) dipulihkan dari backup setelah uji; dev dimatikan dan lock dibersihkan. Saran user: jalankan cek lengkap pre-push karena fitur menyentuh protokol/arsitektur (walau commit ini dokumen saja). |
| 2026-12-03 | T14 | (lihat commit) | Perbaikan daftar model: grup opencode menampilkan puluhan model `kenari`/`deepseek` milik opencode user, bukan daftar gratis zen; banyak yang sudah tidak valid di sisi opencode. Akar masalah: filter lama hanya melihat pola `-free`/`:free`/label "Free" untuk semua provider, sehingga 18 `kenari/*:free` ikut lolos. Bukti probe `opencode acp` v2.4.4 di laptop ini: `configOptions` berisi 3 provider — `deepseek` (3), `kenari` (93), `opencode` (10); hanya 10 model `opencode/*` yang sama dengan tab Free dashboard opencode.ai. Perbaikan: `isOpencodeFreeModel`/`selectOpencodeFreeModels` mensyaratkan prefiks `opencode/` sebelum penanda gratis, sehingga provider lain diabaikan walau id-nya `:free`; runtime sudah menolak id di luar daftar (`fungu.opencode.noFreeModel`). Spec `opencode-subscription.md` + `packages/shared/src/opencode/CONTRACT.md` diperbarui; tes `opencode-acp-pure.test.ts` diperbarui dan menambah kasus provider asing. Verifikasi: tes pure/bootstrap, `pnpm typecheck`, `pnpm lint`. |

| 2026-12-03 | T15 | (lihat commit) | Settings → Model mendapat entri **Opencode (Free)** (setelah Langganan Claude) berbentuk kartu: sakelar default mati, status binary + Periksa ulang, dan daftar model gratis dengan kotak centang. Kunci baru `opencodeFreeEnabled`/`opencodeVisibleModels` disimpan sebagai kunci milik Fungu (`setting.fungu.json`) dan ditumpuk saat dibaca, sama seperti kunci Claude. Composer hanya menampilkan grup bila sakelar hidup dan memfilter model tercentang (`filterVisibleOpencodeModels`); gerbang kesiapan UI dan Host hanya menghitung opencode saat sakelar hidup. Label grup + judul kartu menjadi "Opencode (Free)". Kesiapan Host membaca sakelar dari AppSettings pada setiap pemeriksaan (saat klien model dimulai) sehingga toggle langsung berlaku untuk pengiriman berikutnya, sedangkan gate UI membaca sakelar yang sama secara reaktif. Verifikasi (setelah rebase di atas `origin/main` d909b6a8, termasuk filter zen 10 model dan persistensi pilihan model): `pnpm typecheck` lolos (setelah menghapus artefak `tsbuildinfo` basi); `pnpm lint` 0 error (535 warning lama, tidak ada diagnosa baru di berkas yang diubah); `pnpm architecture:check --changed` gagal hanya karena satu pelanggaran lama `CanvasView.tsx` (823 > 800 baris, berkas tidak disentuh). Uji jendela Fungu Dev (`pnpm dev:desktop:queue`, opencode 2.4.4): kartu Settings → Model menampilkan "Opencode (Free)", toggle mati default lalu hidup, status "Version 2.4.4", dan 10 model zen; composer menampilkan grup "Opencode (Free)" 10 model, memilih `MiMo-V2.6-Flash Free` + kirim → "pong"; reload dingin mempertahankan pilihan itu (commit d909b6a8); meng-uncheck satu model menghapusnya dari composer (9 model), dan mematikan toggle menghapus seluruh grup dari pemilih provider. |

### Hasil T13 per skenario (2026-12-03)

Sesi uji: `opencode-uji-T13` (`sess_d7c672fa-ae42-4c2a-9a44-25aa579184f8`) di proyek Fungu, model `MiMo-V2.6-Flash Free` (`opencode/mimo-v2.6-flash-free`), opencode v2.4.3. Tempat uji berkas: `%TEMP%\fungu-t13\ws` (di luar repo).

| # | Hasil | Bukti singkat |
| --- | --- | --- |
| 1 | lolos | Jawaban "pong" mengalir, giliran "Worked for 7s"; entri `fungu:opencode-session-id` tersimpan (`ses_dc7231c9effeAEj0v7bAnYLunJ`) di session store CLI. |
| 2 | lolos (dengan catatan) | Tool `Read` jalan, detail menampilkan `D:\Dev\Claude\Projects\Fungu\README.md`, jawaban mengutip isi asli (`# Fungu 🍄`, `<p align="center">`). Ringkasan baris memakai basename `README.md`, bukan path absolut. |
| 3 | lolos | Mode "Ask before changes": dialog izin `Write` + path absolut muncul; Allow → `s3.txt` berisi `halo dari S3.`, giliran selesai sukses. |
| 4 | lolos | Dialog `Write` → Deny → berkas `s4.txt` tidak dibuat, event `permission_denied` tercatat di log, giliran "Stopped" (cancelled), bukan error. |
| 5 | lolos | Full access: tulis + `echo SHELL-OK` tanpa dialog. Guarded: edit otomatis, shell bertanya lalu jalan. Plan: penanda Plan aktif, hanya rencana, `s5p.txt` tidak dibuat. |
| 6 | lolos | Stop saat esai panjang: turn berhenti ~1,4 dtk setelah klik (3,4 dtk termasuk jeda ukur), label "Stopped"; dialog izin tertutup. |
| 7 | lolos (resume proses) | Proses `opencode acp` dibunuh (tree kill), kirim lagi → log `opened: resumed:true`; angka rahasia `7391` diingat; transkrip tidak menggandakan pesan. Catch-up lintas mesin tidak diuji ulang di jendela. |
| 8 | lolos (dengan catatan) | Dua prompt saat sibuk: item tampil di `v4-queue`, drain FIFO (`QUEUE-OK`). Hapus membuang (prompt tidak pernah jalan). Kirim sekarang lewat Ctrl+Enter saat setting interaction=queue: turn lama "Stopped", turn baru langsung jalan (`SENDNOW-OK`). Catatan: prompt antrean tampil dua kali setelah drain; tombol send-now per-item disembunyikan untuk mesin luar. |
| 9 | lolos | Model dipaksa `opencode/deepseek-v4.1-flash` → galat "Fungu only uses free opencode models…", giliran 1 dtk, tidak ada prompt ke opencode. |
| 10 | lolos | `FUNGU_OPENCODE_BIN` ke berkas tidak ada: grup opencode tidak muncul; kirim dari sesi opencode → "opencode is not installed. Install opencode, then retry." Tanpa provider/Claude/openCode, Welcome/login lama muncul. |
| 11 | tidak terpicu | Model gratis yang dicoba tetap menjawab; `fungu.opencode.modelUnavailable` tidak muncul alami. Pemetaan galat dibuktikan tes peer `opencode-acp-runtime.test.ts`. |
| 12 | lolos | Semua provider ZCode + Claude off, opencode ada: tidak ada Welcome, composer tampil, grup "opencode (free)" 15 model, kirim pesan → "pong". Tanpa opencode (negatif) → Welcome/login lama muncul. |

Tema: pemilih model, panel antrean, dan dialog izin dicek di tema gelap dan terang (screenshot `21-light-modelmenu.png`, `22-light-queue.png`, `23-light-permission.png` di `%TEMP%\fungu-t13`).
