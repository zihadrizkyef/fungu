# opencode (model gratis) lewat ACP

> Fitur Fungu. Mesin luar kedua setelah [Langganan Claude](claude-subscription.md); memakai abstraksi `external-engine` (`apps/zcode-cli/packages/bootstrap/src/external-engine/CONTRACT.md`). Fakta protokol di bawah berasal dari uji langsung dengan opencode v2.0.18 (`opencode acp`).

## Tujuan

User yang sudah memasang `opencode` bisa memilih model gratis opencode di composer Fungu dan mengobrol dengannya, termasuk tool (baca/tulis berkas, shell) dengan dialog izin yang sama seperti chat lain. Fungu tidak memanggil API model sendiri: setiap giliran dijalankan oleh proses `opencode acp` milik user. Fungu hanya tampilan depan.

## Aturan yang tidak boleh dilanggar

- Hanya binary `opencode` resmi milik user, tidak dimodifikasi. Fungu tidak membundel, tidak memasang, dan tidak memperbarui opencode. Bila tidak ditemukan: galat yang jelas ("opencode is not installed"), tidak ada pemasangan otomatis.
- **Hanya model gratis.** Daftar model diambil dari `configOptions` milik opencode user (bukan `opencode models`, bukan daftar di kode). Yang lolos: id berakhiran `-free` atau `:free`, label berakhiran "Free", dan `opencode/big-pickle`. Model berbayar tidak pernah ditawarkan; id non-gratis yang sampai ke engine ditolak sebelum prompt (`fungu.opencode.noFreeModel`).
- Fungu tidak membaca, menyimpan, atau menulis kredensial opencode (berkas auth, token, API key). Login/pengaturan akun sepenuhnya urusan opencode. Env proses anak = env user apa adanya + satu variabel konfigurasi izin (lihat di bawah).
- Fungu **tidak menulis `opencode.json`** ke workspace user atau home.
- Tidak ada tabel/kolom baru di skema upstream. `sessionId` opencode disimpan sebagai entri generik session store: `fungu:opencode-session-id`.
- Hanya desktop lokal: `opencode-service` didaftarkan di Host lokal (bukan remote workspace, Web, atau HP), sama seperti `claude-cli-service`.

## Id dan pemilik status

| Hal | Nilai / pemilik |
| --- | --- |
| Provider semu di `modelSelection.providerId` | `opencode-acp` |
| `modelId` | nilai `provider/model` dari opencode, mis. `opencode/mimo-v2.6-flash-free` |
| Prefiks interaksi izin | `opencode:` + id tool call |
| Entri resume | `fungu:opencode-session-id` (`{opencodeSessionId}`) |
| Nama agen pada pesan tersimpan | `opencode-acp` (dipakai catch-up dan label) |
| Kode galat | `fungu.opencode.*` (lihat Galat) |
| Variabel override binary | `FUNGU_OPENCODE_BIN` |

Pemilik status (satu pemilik per hal, tidak ada salinan kedua):

- **`OpencodeAcpSession`** (per sesi Fungu): proses `opencode acp`, id sesi ACP, giliran yang berjalan, tool call yang sedang terlacak, dialog izin yang menggantung, kebijakan izin sesi.
- **Controller + `createExternalPromptQueue`** (per sesi): antrean prompt yang ditahan (`TurnSteerQueued/Drained/Discarded`).
- **Core (`appendEvent`)**: event dan proyeksi; engine hanya menambah event berurutan, tidak menyimpan status tampilan.
- **Session store**: transkrip (pesan user/asisten/tool) dan entri id sesi opencode.
- **opencode**: riwayat modelnya sendiri dan izin yang "diingat" (`allow_always`).
- **`opencode-service`** (Host): status binary dan daftar model gratis (cache per versi), hanya untuk UI.

## Perilaku produk

### 1. Memilih opencode di composer

- Tidak ada kartu Pengaturan dan tidak ada sakelar. Bila Host lokal melaporkan model gratis, pemilih model composer menampilkan grup **opencode (gratis)** (`opencode (free)`) setelah grup Claude, isinya model gratis dari opencode user. Label disingkat (awalan `provider/` dibuang karena nama grup sudah menyebut opencode).
- Nilai pilihan memakai provider semu `opencode-acp`. Memilih model ini tidak lewat Provider Registry ZCode: preflight giliran, config model, kunci pengiriman composer, dan antrean melewati pemeriksaan registry untuk setiap provider mesin luar (`isExternalEngineProvider`).
- Tanpa kontrol effort/tingkat berpikir (opsi `effort` opencode belum dipetakan). Tanpa kuota, tanpa tombol login, tanpa retry otomatis (mesin luar belum punya jalur rewind/retry kanonik).
- Bila opencode tidak terpasang atau tidak menawarkan model gratis, grup tidak muncul. Daftar di-cache di UI per layanan (tampil langsung saat composer dibuka lagi, lalu disegarkan di latar).
- Model awal: bila `modelId` kosong, dipakai model gratis pertama dari opencode (urutan: `opencode/*` dulu).

### 2. Proses dan siklus hidup

- Satu proses `opencode acp` per sesi Fungu, dimulai malas saat prompt pertama dan dihentikan saat sesi ditutup (pohon proses dibunuh; juga saat zcode-cli keluar). Bila proses mati di antara giliran, giliran berikutnya memulainya lagi dan memanggil `session/load` (resume).
- Handshake: `initialize` (protocolVersion 1; kapabilitas `fs` dan `terminal` dimatikan, opencode memakai tool-nya sendiri) lalu `session/load {sessionId, cwd, mcpServers: []}` bila ada id tersimpan, atau `session/new {cwd, mcpServers: []}`. `cwd` selalu path absolut workspace dan harus sama saat resume.
- `configOptions` dari `session/new`/`load` dibaca untuk: daftar model gratis, model aktif, dan mode (`build`/`plan`). Sebelum tiap prompt Fungu memanggil `session/set_config_option` (`configId: "model"` / `"mode"`) hanya bila nilainya berbeda dengan yang aktif. (`session/set_model` tidak ada di opencode: -32601.)
- Satu prompt pada satu waktu per sesi. Prompt berikutnya mengantre (lihat Antrean).

#### Spawn di Windows

`opencode.cmd` (shim npm) tidak bisa di-spawn tanpa shell (EINVAL) dan `opencode` polos memberi ENOENT. Karena itu Fungu mencari `opencode.exe` di PATH; bila yang ada hanya `opencode.cmd`, shim dibaca (`"%dp0%\node_modules\@opencode\cli\bin\opencode.exe"`) dan `.exe` itulah yang di-spawn langsung (`shell: false`); bila shim tak terbaca dipakai lokasi konvensional di sebelahnya. Di macOS/Linux dipakai `opencode` dari PATH. `FUNGU_OPENCODE_BIN` mengganti semuanya. Tidak ketemu: galat "tidak terpasang".

### 3. Pemetaan event ACP ke event Fungu

Urutan event sama dengan jalur runtime ZCode dan Claude (`ModelSelected` sebelum `TurnStarted`; proyeksi dan store tidak perlu tahu mesinnya).

| ACP | Event Fungu |
| --- | --- |
| (mulai giliran) | `ModelSelected`, `TurnStarted` (pesan user disimpan lebih dulu) |
| `session/update` `agent_message_chunk` | `ModelStreaming` `text_start` / `text_delta` |
| `agent_thought_chunk` | `ModelStreaming` `reasoning_start` / `reasoning_delta` |
| `tool_call` (status `pending`, `rawInput` kosong) | hanya dicatat; segmen teks/reasoning yang terbuka ditutup (`*_end`) |
| `tool_call_update` pertama (input sudah ada) | `ToolCallScheduled` + `ToolCallStarted` |
| `tool_call_update` `completed` / `failed` | `ToolCallResult` (`success` true/false, teks dari `content`) |
| `usage_update`, `available_commands_update`, `plan`, ... | diabaikan |
| hasil `session/prompt` `{stopReason, usage}` | `ModelComplete` + `TurnComplete` (`resultType`: `success` / `cancelled`) |
| error JSON-RPC / proses mati | `TurnError` + `ModelComplete` + `TurnComplete` (`error_during_execution`) |

Catatan pemetaan tool: opencode mengumumkan tool sebelum inputnya diketahui, jadi `ToolCallScheduled/Started` ditunda sampai update pertama (atau permintaan izin, atau hasil) supaya baris tool langsung menampilkan perintah/path sebenarnya. Nama dan bentuk input dipetakan ke tool yang sudah dikenal UI: `read`→`Read` (`file_path`), `edit`→`Edit` (`file_path`, `old_string`, `new_string`) atau `Write` (`file_path`, `content`; tanpa teks lama), `execute`→`Bash` (`command`), `search`→`Grep`/`Glob`/`LS`, `fetch`→`WebFetch`, lainnya memakai judul tool. Path relatif di `rawInput` diubah menjadi absolut terhadap `cwd`. Gambar di lampiran dikirim sebagai blok `image` ACP; lampiran lain sebagai referensi teks `[Attachment: nama - path]`.

Token: `usage.inputTokens`, `outputTokens`, `cachedReadTokens` mengisi `ModelComplete.usage`. Tidak ada biaya (model gratis).

### 4. Izin

- Fungu menjalankan opencode dengan konfigurasi izin v2 lewat variabel lingkungan `OPENCODE_CONFIG_CONTENT` (tanpa berkas): `{"permissions":[{"action":"edit","resource":"*","effect":"ask"},{"action":"shell","resource":"*","effect":"ask"}]}`. Kunci v1 `permission` tidak berlaku di v2. Bila user sudah punya `OPENCODE_CONFIG_CONTENT`, JSON-nya digabung dan `permissions` milik Fungu menang. Uji 2026-12-02: `OPENCODE_CONFIG` (berkas di luar workspace) dan `OPENCODE_CONFIG_CONTENT` sama-sama membuat opencode meminta izin; tanpa keduanya opencode tidak meminta apa pun.
- opencode lalu mengirim *request* JSON-RPC `session/request_permission {sessionId, toolCall{toolCallId,title,kind,rawInput,content?}, options[{optionId,kind}]}` (opsi `once`/`allow_once`, `always`/`allow_always`, `reject`/`reject_once`; `content` bisa berisi `diff`). Fungu yang memutuskan menurut mode sesi, sehingga ganti mode tidak perlu memulai ulang proses:
  - **Ask before changes** (`build`/default, mode tak dikenal): dialog izin v4 (`PermissionRequested`, id `opencode:<toolCallId>`).
  - **Guarded** (`acceptEdits`): izin `kind=edit` dijawab otomatis allow; shell tetap bertanya.
  - **Full access** (`bypassPermissions`/`auto`/`dontAsk`): semua dijawab otomatis allow (`PermissionResolved`).
  - **Plan**: mode agen opencode `plan` (hanya baca) lewat `set_config_option mode=plan`.
- Jawaban user dipetakan: allow → `{outcome:{outcome:"selected", optionId: <allow_once>}}`; "allow always/session" → opsi `allow_always`; deny → opsi `reject_once` + `PermissionDenied`. Menolak membuat tool gagal dan opencode mengakhiri giliran dengan `stopReason: "cancelled"` (Fungu menampilkannya sebagai giliran dibatalkan, bukan error).
- `switchCollaborationMode` (ganti mode di tengah sesi) menerapkan kebijakan ke permintaan izin berikutnya seketika; pindah ke Full access juga menyetujui dialog yang sedang terbuka. Mode agen `build`/`plan` diterapkan saat giliran berikutnya mulai.
- Kartu "Allow and switch to ..." belum ditawarkan untuk opencode (`fullAccessSupported` tidak di-set).

### 5. Batal (stop)

Tombol stop: dialog izin yang terbuka dijawab `{outcome:{outcome:"cancelled"}}` (+ `PermissionDenied`), lalu notifikasi `session/cancel {sessionId}` dikirim; prompt yang tertunda selesai dengan `stopReason: "cancelled"` dan giliran ditutup `cancelled`. Bila opencode tidak mengakhiri prompt dalam 5 detik, pohon proses dibunuh; giliran tetap ditutup `cancelled` dan prompt berikutnya memulai proses lagi lewat `session/load`.

### 6. Antrean dan "kirim sekarang"

ACP tidak bisa menyisipkan input ke giliran yang berjalan. Aturannya memakai helper generik `createExternalPromptQueue` (urutan event sama dengan Claude, [claude-subscription.md §7](claude-subscription.md)):

- Idle → mulai giliran.
- Sibuk + antre (default) → ditahan, `TurnSteerQueued`; saat giliran berakhir: baris user disimpan dulu, lalu `TurnSteerDrained`, lalu giliran dimulai (FIFO).
- Sibuk + "kirim sekarang" → giliran berjalan dihentikan (seperti stop), lalu prompt baru dimulai.
- Sibuk + "arahkan/steer" (guide) → **tidak didukung**, diperlakukan sebagai antre.
- Item antrean hanya bisa ditampilkan dan dihapus (`TurnSteerDiscarded`); edit/urutkan disembunyikan seperti pada Claude.

### 7. Resume

- Id sesi opencode (`ses_...`) ditulis ke `fungu:opencode-session-id` begitu `session/new` berhasil. Proses baru (sesi dibuka ulang, atau proses mati) memakai `session/load {sessionId, cwd, mcpServers: []}`: opencode memutar ulang riwayat sebagai `user_message_chunk`/`tool_call`/`agent_message_chunk` sebelum hasil. **Fungu membuang semua update selama `session/load`** karena transkrip sudah ada di session store (tidak ada pesan ganda).
- Bila `session/load` gagal (mis. data opencode hilang), dibuat sesi baru, id baru disimpan, dan prompt berikutnya membawa seluruh riwayat Fungu sebagai blok catch-up (`<conversation_catch_up>`).
- Catch-up lintas mesin: giliran yang dijawab mesin lain (Claude/runtime ZCode) sejak giliran opencode terakhir ditempel di depan prompt (hanya ke opencode; pesan tersimpan dan tampil tetap teks asli). Sebaliknya `runtimeCatchUp` menyuplai giliran opencode yang belum dilihat runtime ZCode.

### 8. Galat

Semua galat menjadi `TurnError` dengan `error.code` stabil (pesan berbahasa Inggris, seperti galat Claude) lalu giliran ditutup:

| Kode | Pemicu | Retryable |
| --- | --- | --- |
| `fungu.opencode.notInstalled` | binary tidak ditemukan / ENOENT | tidak |
| `fungu.opencode.authRequired` | opencode meminta login (`auth_required`) | tidak (jalankan `opencode auth login` di terminal; Fungu tidak menangani login) |
| `fungu.opencode.modelUnavailable` | `-32603 "Upstream request failed: Model is unavailable."` | ya (pilih model gratis lain) |
| `fungu.opencode.modelNotFound` | `-32602` model tidak dikenal | ya |
| `fungu.opencode.noFreeModel` | model yang dipilih bukan model gratis yang ditawarkan, atau opencode tidak menawarkan model gratis | ya |
| `fungu.opencode.processExited` | proses mati di tengah giliran | ya |
| `fungu.opencode.error` | galat lain (teks dipotong 500 karakter) | ya |

## Urutan dan pemilik (diagram)

```mermaid
sequenceDiagram
  autonumber
  participant UI as UI (composer)
  participant IF as input-facade
  participant C as Controller + antrean
  participant S as OpencodeAcpSession
  participant O as opencode acp (proses user)
  participant CORE as Core appendEvent / store

  UI->>IF: sendText(modelSelection = opencode-acp/model)
  IF->>C: admit(input, selection, mode)
  alt idle
    C->>S: admitPrompt (kebijakan dari mode)
    S->>CORE: ModelSelected, TurnStarted (+ simpan pesan user)
    S->>O: spawn (OPENCODE_CONFIG_CONTENT), initialize
    S->>O: session/new atau session/load (replay dibuang)
    S->>O: session/set_config_option (model, mode) bila berbeda
    S->>O: session/prompt
    loop stream
      O-->>S: session/update (message/thought/tool_call/_update)
      S->>CORE: ModelStreaming, ToolCall* (berurutan)
    end
    opt tool edit/shell
      O-->>S: request session/request_permission
      alt mode meminta
        S->>CORE: PermissionRequested
        UI->>IF: resolveInteraction(opencode:id)
        IF->>S: jawaban
      else otomatis
        S->>CORE: PermissionResolved
      end
      S-->>O: outcome selected(optionId) / cancelled
    end
    O-->>S: result {stopReason, usage}
    S->>CORE: ModelComplete, TurnComplete (+ simpan pesan asisten)
    S-->>C: giliran selesai, antrean di-drain
  else sibuk
    C->>CORE: TurnSteerQueued (atau stop lalu mulai bila kirim-sekarang)
  end
  UI->>IF: stop
  IF->>S: stopTurn
  S-->>O: notifikasi session/cancel
  O-->>S: result stopReason=cancelled
```

Pengiriman: hanya jalur `desktop-continuous` (Host lokal). Remote/HP tidak memakai mesin luar. Urutan event dijaga satu antrean `eventQueue` per sesi; `TurnSteerDrained` selalu setelah baris user tersimpan.

## Skenario penerimaan

1. **Pong**: pilih model gratis, kirim "balas dengan kata pong" → jawaban mengalir, giliran `success`, id sesi opencode tersimpan.
2. **Tool baca**: minta membaca berkas di workspace → baris `Read` menampilkan path absolut, hasil `success`, jawaban memuat isi berkas. Tanpa dialog izin.
3. **Izin allow**: minta membuat berkas → dialog izin `Write` muncul; Allow → berkas ada, giliran `success`.
4. **Izin reject**: sama, Deny → berkas tidak dibuat, `PermissionDenied`, giliran `cancelled` (bukan error).
5. **Full access**: mode Full access → tidak ada dialog; edit dan shell langsung jalan. Mode Guarded → edit otomatis, shell bertanya. Mode Plan → agen `plan` (tidak mengubah berkas).
6. **Batal**: stop saat esai panjang → giliran `cancelled` dalam hitungan detik; dialog izin yang terbuka ikut ditutup.
7. **Resume**: tutup sesi (proses dibunuh), kirim pesan lagi → `session/load`, opencode mengingat percakapan, tidak ada pesan ganda di transkrip.
8. **Antrean**: kirim dua prompt berturut-turut saat sibuk → yang kedua tampil di panel antrean, jalan setelah yang pertama; hapus dari antrean membuangnya.
9. **Model berbayar**: id non-gratis yang dipaksa masuk → `fungu.opencode.noFreeModel`, tidak ada prompt ke opencode.
10. **Tidak terpasang**: `FUNGU_OPENCODE_BIN` menunjuk file tidak ada (atau PATH tanpa opencode) → grup tidak muncul; bila giliran tetap dikirim, `fungu.opencode.notInstalled`.
11. **Model tidak tersedia**: model gratis yang sedang gangguan → `fungu.opencode.modelUnavailable` dengan pesan yang bisa dibaca, user bisa memilih model lain.

Bukti: regresi `apps/zcode-cli/packages/bootstrap/tests/opencode-acp-*.test.ts` (peer ACP tiruan) dan probe nyata manual `tests/opencode-real-probe.test.ts` (`FUNGU_REAL_OPENCODE_PROBE=1`) terhadap `opencode acp` asli dengan `opencode/mimo-v2.6-flash-free`.

## Keterbatasan (jujur)

- Tidak ada kontrol effort, kuota, login, judul sesi dari AI, retry/rewind otomatis, steer di tengah giliran, dan kartu "Allow and switch to ...".
- Tidak ada sakelar/kartu Pengaturan: grup muncul otomatis bila opencode terpasang dan menawarkan model gratis. Gerbang kesiapan model (`claudeSubscriptionReadinessSource` dan `useDraftModelReadinessGate`) belum diperluas; user yang **hanya** punya opencode (tanpa provider ZCode dan tanpa Claude aktif) tetap bisa dihalangi onboarding "tambah provider".
- Daftar model di-cache per proses Host; versi binary baru butuh restart (belum ada tombol Periksa ulang).
- `session/new` pembuatan daftar model membuat sesi sementara di opencode (dihapus lewat `session/delete`, best-effort).
- Konfigurasi `permissions` milik user sendiri ditimpa oleh versi Fungu (edit/shell = ask) selama proses opencode dijalankan Fungu; konfigurasi lain user tetap berlaku.
- Catch-up lintas mesin mengasumsikan dua mesin bergantian; pergantian tiga mesin (Claude → opencode → runtime ZCode) bisa melewatkan satu giliran Claude bagi runtime.
- Model gratis opencode bisa berubah/gangguan sewaktu-waktu di sisi opencode; Fungu hanya menampilkan galatnya.
- Pesan galat ditulis bahasa Inggris (konsisten dengan galat Claude), belum dilokalkan.
