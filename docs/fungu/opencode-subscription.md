# opencode (model gratis) lewat ACP

> Fitur Fungu. Mesin luar kedua setelah [Langganan Claude](claude-subscription.md); memakai abstraksi `external-engine` (`apps/zcode-cli/packages/bootstrap/src/external-engine/CONTRACT.md`). Fakta protokol di bawah berasal dari uji langsung dengan **opencode v2.4.3** (`opencode acp`) pada 2026-12-02; rincian "sama / berubah" per poin ada di [opencode-tasks.md § Temuan T0](opencode-tasks.md#temuan-t0-2026-12-02).

## Tujuan

User yang sudah memasang `opencode` bisa memilih model gratis opencode di composer Fungu dan mengobrol dengannya, termasuk tool (baca/tulis berkas, shell) dengan dialog izin yang sama seperti chat lain. Fungu tidak memanggil API model sendiri: setiap giliran dijalankan oleh proses `opencode acp` milik user. Fungu hanya tampilan depan.

## Aturan yang tidak boleh dilanggar

- Hanya binary `opencode` resmi milik user, tidak dimodifikasi. Fungu tidak membundel, tidak memasang, dan tidak memperbarui opencode. Bila tidak ditemukan: galat yang jelas ("opencode is not installed"), tidak ada pemasangan otomatis.
- **Hanya model gratis opencode zen.** Daftar model diambil dari `configOptions` milik opencode user (bukan `opencode models`, bukan daftar di kode). Yang lolos: id berawalan `opencode/` **dan** berakhiran `-free` atau `:free`, label berakhiran "Free", atau `opencode/big-pickle`. Daftar ini sama dengan tab **Free** di dashboard opencode (Models → Free), mis. `opencode/big-pickle`, `opencode/deepseek-v4.1-flash-free`, `opencode/flint-40b-free`, `opencode/hy4-flash-free`, `opencode/iceman-free`, `opencode/mimo-v2.6-flash-free`, `opencode/nemotron-3.5-lightning-free`, `opencode/nemotron-3.5-super-vl-free`, `opencode/seaglass-alpha-free`, `opencode/tidepool-alpha-free`. Provider lain yang kebetulan dikonfigurasi user di opencode (`kenari`, `deepseek`, `opencode-go`, …) **tidak** ditawarkan: modelnya bukan daftar gratis zen, bisa basi setelah opencode menghapusnya, dan membuat grup berisi pilihan yang gagal saat dipakai (v2.4.4: 18 model `kenari/*:free` seperti ini). Model `*-contributor` yang tidak membawa penanda `-free`/`:free` dan bukan `opencode/big-pickle` **tidak ditawarkan** sampai terbukti gratis di protokol (keputusan ini dicatat di Keterbatasan). Model berbayar tidak pernah ditawarkan; id non-gratis yang sampai ke engine ditolak sebelum prompt (`fungu.opencode.noFreeModel`).
- Fungu tidak membaca, menyimpan, atau menulis kredensial opencode (berkas auth, token, API key). Login/pengaturan akun sepenuhnya urusan opencode. Env proses anak = env user apa adanya + satu variabel konfigurasi izin (lihat di bawah).
- Fungu **tidak menulis `opencode.json`** ke workspace user atau home.
- Tidak ada tabel/kolom baru di skema upstream. `sessionId` opencode disimpan sebagai entri generik session store: `fungu:opencode-session-id`.
- Hanya desktop lokal: `opencode-service` didaftarkan di Host lokal (bukan remote workspace, Web, atau HP), sama seperti `claude-cli-service`.

## Id dan pemilik status

| Hal | Nilai / pemilik |
| --- | --- |
| Provider semu di `modelSelection.providerId` | `opencode-acp` |
| `modelId` | nilai `provider/model` dari opencode, mis. `opencode/mimo-v2.6-flash-free` |
| Sakelar kartu Pengaturan | `opencodeFreeEnabled` (AppSettings, milik Fungu) |
| Daftar model dicentang | `opencodeVisibleModels` (AppSettings, milik Fungu; absen = semua) |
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
- **AppSettings** (`opencodeFreeEnabled`, `opencodeVisibleModels`): sakelar dan centang model, satu pemilik. Disimpan di berkas Fungu (`setting.fungu.json`), bukan `setting.json` upstream, sehingga tidak dibuang aplikasi ZCode asli.

## Perilaku produk

### 1. Memilih opencode di composer

- **Kartu Pengaturan.** Settings → Model punya entri **Opencode (Free)** di grup *Providers*, setelah Langganan Claude. Bentuknya mengikuti kartu Langganan Claude: satu sakelar (default **mati**), baris status binary (`opencode --version`), tombol **Periksa ulang**, dan daftar model gratis dengan kotak centang. Sakelar mati = tidak ada baris model dan grup opencode tidak pernah muncul di composer. Sakelar hidup = model yang dicentang ditampilkan; belum pernah mengubah centang berarti semua model gratis terlihat. Tanpa tombol login (login urusan opencode sendiri).
- Bila Host lokal melaporkan model gratis **dan** sakelar hidup, pemilih model composer menampilkan grup **Opencode (Free)** setelah grup Claude, isinya model tercentang dari opencode user. Label disingkat (awalan `provider/` dibuang karena nama grup sudah menyebut opencode). Status kartu: hijau bila binary ada dan daftar model terbaca, merah bila binary tidak ditemukan/gagal, netral saat mati atau sedang diperiksa.
- Nilai pilihan memakai provider semu `opencode-acp`. Memilih model ini tidak lewat Provider Registry ZCode: preflight giliran, config model, kunci pengiriman composer, dan antrean melewati pemeriksaan registry untuk setiap provider mesin luar (`isExternalEngineProvider`).
- Tanpa kontrol effort/tingkat berpikir. Di v2.4.3 `configOptions` juga memuat opsi `effort` (kategori `thought_level`), tetapi Fungu belum memetakannya dan tidak menampilkan kontrolnya; opsi itu dibaca lalu diabaikan, tidak boleh membuat runtime gagal. Tanpa kuota, tanpa tombol login, tanpa retry otomatis (mesin luar belum punya jalur rewind/retry kanonik).
- Bila opencode tidak terpasang atau tidak menawarkan model gratis, grup tidak muncul. Daftar di-cache di UI per layanan (tampil langsung saat composer dibuka lagi, lalu disegarkan di latar).
- Model awal: bila `modelId` kosong, dipakai model gratis zen pertama dari opencode (urutan `configOptions`, `opencode/*`; `big-pickle` lebih dulu). Default `currentValue` opencode sendiri (mis. `opencode-go/beam-contributor` atau `deepseek/deepseek-v4-flash`) bukan model yang ditawarkan Fungu.

### 2. Proses dan siklus hidup

- Satu proses `opencode acp` per sesi Fungu, dimulai malas saat prompt pertama dan dihentikan saat sesi ditutup (pohon proses dibunuh; juga saat zcode-cli keluar). Bila proses mati di antara giliran, giliran berikutnya memulainya lagi dan memanggil `session/load` (resume).
- Handshake: `initialize` (protocolVersion 1; kapabilitas `fs` dan `terminal` dimatikan, opencode memakai tool-nya sendiri) lalu `session/load {sessionId, cwd, mcpServers: []}` bila ada id tersimpan, atau `session/new {cwd, mcpServers: []}`. `cwd` selalu path absolut workspace dan harus sama saat resume.
- `configOptions` dari `session/new`/`load` dibaca untuk: daftar model gratis, model aktif, dan mode (`build`/`plan`). Di v2.4.3 `configOptions` berisi tiga opsi: `model`, `effort`, dan `mode` (respons `session/load` hanya memuat `model` dan `mode`; `effort` boleh tidak ada). Fungu memakai `model` dan `mode`, mengabaikan `effort`. Sebelum tiap prompt Fungu memanggil `session/set_config_option` (`configId: "model"` / `"mode"`) hanya bila nilainya berbeda dengan yang aktif; responsnya berisi seluruh `configOptions` terbaru dan itulah sumber `currentValue` (jangan sekadar menganggap sukses). (`session/set_model` tidak ada di opencode: -32601.)
- Satu prompt pada satu waktu per sesi. Prompt berikutnya mengantre (lihat Antrean).
- **Proses idle (fase D1):** setelah giliran selesai dan antrean kosong, proses `opencode acp` yang menganggur **10 menit** ditutup untuk membebaskan memori (sama seperti Claude; capability `idleReap`). Penutupan tidak pernah memotong giliran: bila giliran masih jalan atau antrean belum kosong, hitungan diulang setelah tenang. Prompt berikutnya men-spawn proses baru dan `session/load` dengan id tersimpan, konteks tetap. Tanda Selesai di sidebar hanya mengubah tampilan. Mekanisme bersama: `external-engine/idleReaper.ts` ([mesin-luar-agnostik.md § Penutup proses idle](mesin-luar-agnostik.md)).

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
| `session_info_update` dengan `title` string tidak kosong (di luar replay `session/load`) | judul pertama diteruskan ke `persistGeneratedTitle` **sekali per sesi Fungu** (lihat [session-title-ai.md](session-title-ai.md#cakupan)). Tidak bergantung giliran aktif, karena judul bisa tiba setelah `session/prompt` selesai. Hanya bila deps menyediakan `persistGeneratedTitle`; tanpa itu diabaikan. Tulisan tetap lewat core (CAS: judul `custom`/`generated` tidak ditimpa). |
| `usage_update` (`used`/`size`/`cost`), `available_commands_update`, `plan`, `user_message_chunk` (hanya saat replay `session/load`), `session_info_update` saat replay atau `title` kosong | diabaikan |
| hasil `session/prompt` `{stopReason, usage}` | `ModelComplete` + `TurnComplete` (`resultType`: `success` / `cancelled`) |
| error JSON-RPC / proses mati | `TurnError` + `ModelComplete` + `TurnComplete` (`error_during_execution`) |

Catatan pemetaan tool: opencode mengumumkan tool sebelum inputnya diketahui, jadi `ToolCallScheduled/Started` ditunda sampai update pertama (atau permintaan izin, atau hasil) supaya baris tool langsung menampilkan perintah/path sebenarnya. Di v2.4.3 nama tool huruf kecil (`read`, `write`, `edit`, `execute`, …) dan `rawInput` memakai `path` **relatif**, bukan `file_path`: `read` → `{path}`, `write` → `{path, content}`; `old_string`/`file_path` dari asumsi versi lama tidak dipakai dan pemetaan `edit` harus menyesuaikan bentuk `path` + perubahan teks. Pemetaan ke tool yang sudah dikenal UI: `read`→`Read`, `edit`→`Edit`, `write`→`Edit`/`Write` (`content`, tanpa teks lama), `execute`→`Bash` (`command`), `search`→`Grep`/`Glob`/`LS`, `fetch`→`WebFetch`, lainnya memakai judul tool. `path` relatif di `rawInput` diubah menjadi absolut terhadap `cwd`; `locations[].path` dari opencode sudah absolut. Gambar di lampiran dikirim sebagai blok `image` ACP; lampiran lain sebagai referensi teks `[Attachment: nama - path]`.

Token: `usage.inputTokens`, `outputTokens`, `cachedReadTokens` mengisi `ModelComplete.usage`. `usage_update` (termasuk `cost`) diabaikan; model gratis tidak menampilkan biaya.

### 4. Izin

- Fungu menjalankan opencode dengan konfigurasi izin v2 lewat variabel lingkungan `OPENCODE_CONFIG_CONTENT` (tanpa berkas): `{"permissions":[{"action":"edit","resource":"*","effect":"ask"},{"action":"shell","resource":"*","effect":"ask"}]}`. Bila user sudah punya `OPENCODE_CONFIG_CONTENT`, JSON-nya digabung: Fungu hanya menetapkan `permissions` (v2), sedangkan kunci lain milik user dibiarkan apa adanya. Uji 2026-12-02 (v2.4.3): `OPENCODE_CONFIG` (berkas di luar workspace) dan `OPENCODE_CONFIG_CONTENT` sama-sama membuat opencode meminta izin; tanpa keduanya opencode tidak meminta apa pun.
- **Catatan v1 vs v2:** di v2.4.3 kunci v1 `permission` (`{"permission":{"edit":"ask","bash":"ask"}}`) **juga** masih berlaku dan memicu permintaan izin (spec lama menyebut v1 diabaikan). Keputusan Fungu: tetap memakai format v2 `permissions` dan **tidak menimpa** kunci `permission` milik user, karena menimpanya akan mengubah konfigurasi pribadi user di luar tujuan Fungu. Konsekuensinya kedua bentuk dapat berlaku bersamaan; kebijakan mode Fungu tetap dijalankan dari permintaan izin yang masuk, bukan dari memaksa konfigurasi user.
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

- Id sesi opencode (`ses_...`) ditulis ke `fungu:opencode-session-id` begitu `session/new` berhasil. Proses baru (sesi dibuka ulang, atau proses mati) memakai `session/load {sessionId, cwd, mcpServers: []}`: opencode memutar ulang riwayat sebagai `user_message_chunk`/`tool_call`/`agent_message_chunk` (plus `available_commands_update`) sebelum hasil. **Fungu membuang semua update selama `session/load`** karena transkrip sudah ada di session store (tidak ada pesan ganda). Di v2.4.3 respons `session/load` mempertahankan model aktif dan hanya memuat `configOptions` untuk `model` dan `mode` (tanpa `effort`); konteks percakapan tetap pulih.
- Pilihan model opencode ditulis ke entry `runtime/model_selection` (`id: "<sessionId>:runtime-model-selection"`, `providerId: "opencode-acp"`, `modelId` = nilai `provider/model` opencode) pada setiap giliran, sama seperti jalur Claude. Tanpa ini, sesi yang dibuka ulang dingin membaca entry lama dari saat sesi dibuat (model default, mis. DeepSeek) sehingga composer menampilkan model itu. Registry ZCode tidak mengenal `opencode-acp`, jadi restore hanya menyimpannya sebagai niat dan tidak mengikatnya ke runtime.
- Bila sesi tidak ada, opencode menjawab `-32602 "Invalid params: session not found: <id>"`; Fungu membuat sesi baru, menyimpan id baru, dan prompt berikutnya membawa seluruh riwayat Fungu sebagai blok catch-up (`<conversation_catch_up>`). `session/delete` untuk id tak dikenal mengembalikan `{}`, jadi pembersihan sesi sementara aman dijalankan best-effort.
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

### 9. Gerbang kesiapan

Gerbang kesiapan model menjawab satu pertanyaan: **apakah user punya sumber model yang bisa dijalankan?** Sumbernya digeneralisasi, bukan cabang khusus opencode:

- Sumber pertama: Provider Registry ZCode yang berisi minimal satu model.
- Sumber kedua: mesin luar (external engine) yang aktif. Gerbang tidak menyebut nama mesin; ia menerima status kesiapan generik dari lapisan UI (`useDraftModelReadinessGate` → `externalEngineReadiness`) dan dari Host (`zcodeAgentService` → `externalEngineReadinessSources`). Saat ini sumber mesin luar terdiri dari: langganan Claude yang aktif (`useClaudeModelReadiness`: `claudeSubscriptionEnabled` dan workspace lokal; gerbang tidak lagi membaca `claudeSubscriptionEnabled` sendiri) dan opencode yang aktif (`opencodeFreeEnabled === true`) **dan** menawarkan model gratis dari `opencode-service.getModels()`. Sakelar opencode mati tidak dihitung sebagai sumber, jadi tidak membuka gerbang. Mesin luar berikutnya cukup menambah satu sumber, tanpa mengubah gerbang.
- Composer hanya menampilkan onboarding "tambah provider" (`model_config_missing`) bila **ketiga** hal ini benar: registry kosong, tidak ada mesin luar yang siap, dan pemeriksaan tidak gagal. Selama daftar model opencode masih dibaca, gerbang tetap berstatus `checking` (tidak menampilkan onboarding), jadi tidak ada kedipan banner saat daftar belum kembali.
- Gerbang yang sama dipakai untuk dinding login awal (`useProviderAvailabilityLoginEntryGuard` di Root): user tanpa akun dan tanpa provider tidak dibawa ke layar "Welcome" selama mesin luar masih `checking` atau sudah `ready`. Tanpa ini user opencode-only tidak pernah sampai ke composer. Daftar model opencode hanya dibaca di jalur ini bila memang belum ada akun dan registry kosong, jadi user biasa tidak membayar biaya pemanggilan opencode saat start.
- Onboarding juga tidak muncul untuk sesi yang sudah berjalan (`sessionId !== null`) dan untuk provider yang bukan provider agen ZCode, sama seperti sebelumnya.
- Perilaku untuk provider ZCode dan Claude yang sudah benar tidak berubah: registry siap tetap menang, dan Claude aktif tetap membuat gerbang siap tanpa memanggil `opencode-service`.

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
10. **Tidak terpasang**: `FUNGU_OPENCODE_BIN` menunjuk file tidak ada (atau PATH tanpa opencode) → grup tidak muncul; bila giliran tetap dikirim, `fungu.opencode.notInstalled`. Gerbang kesiapan kembali ke perilaku lama: tanpa registry, tanpa Claude, dan tanpa mesin luar, onboarding "tambah provider" tetap muncul.
11. **Model tidak tersedia**: model gratis yang sedang gangguan → `fungu.opencode.modelUnavailable` dengan pesan yang bisa dibaca, user bisa memilih model lain.
12. **Hanya opencode**: semua provider ZCode dimatikan dan `claudeSubscriptionEnabled` false, tetapi opencode menawarkan model gratis → layar "Welcome" tidak muncul saat start dan composer **tidak** menampilkan onboarding "tambah provider"; grup opencode bisa dipakai. (Kebalikannya, bila opencode tidak menawarkan model gratis, onboarding muncul seperti skenario 10.)

Bukti: regresi `apps/zcode-cli/packages/bootstrap/tests/opencode-acp-*.test.ts` (peer ACP tiruan) dan probe nyata manual `tests/opencode-real-probe.test.ts` (`FUNGU_REAL_OPENCODE_PROBE=1`) terhadap `opencode acp` asli v2.4.3 dengan `opencode/mimo-v2.6-flash-free`. Putaran penerimaan penuh T13 (2026-12-03) menjalankan skenario 1–12 di Fungu Dev nyata; hasil per skenario dan temuan dicatat di [opencode-tasks.md § Log T13](opencode-tasks.md#log).

## Keterbatasan (jujur)

- Tidak ada kontrol effort: `configOptions` v2.4.3 menyediakan `effort` (`thought_level`), tetapi Fungu belum memetakannya dan tidak menampilkan kontrolnya.
- Model `*-contributor` yang tidak membawa penanda `-free`/`:free` dan bukan `opencode/big-pickle` tidak ditawarkan. Nama "contributor" kemungkinan gratis, tetapi tidak ada bukti harga di protokol, jadi Fungu memilih tidak menanggung risiko tagihan. Keputusan ini bisa dibuka bila kelak terbukti gratis (mis. ada penanda di `configOptions` atau dokumentasi resmi).
- Tidak ada kuota, login, judul sesi dari AI (`session_info_update` diabaikan), tampilan biaya (`usage_update.cost` diabaikan), retry/rewind otomatis, steer di tengah giliran, dan kartu "Allow and switch to ...".
- Kartu Pengaturan hanya ada di Host lokal (desktop), sama seperti Langganan Claude; Web/HP/remote tidak menampilkannya.
- Daftar model di-cache per proses Host; tombol **Periksa ulang** membaca ulang (`getModels(true)`) tanpa restart.
- `session/new` pembuatan daftar model membuat sesi sementara di opencode (dihapus lewat `session/delete`, best-effort).
- Konfigurasi `permissions` (v2) milik user ditimpa oleh versi Fungu (edit/shell = ask) selama proses opencode dijalankan Fungu; kunci v1 `permission` milik user **tidak** ditimpa dan tetap berlaku di v2.4.3, sehingga keduanya bisa aktif bersamaan. Konfigurasi lain user tetap berlaku.
- Catch-up lintas mesin mengasumsikan dua mesin bergantian; pergantian tiga mesin (Claude → opencode → runtime ZCode) bisa melewatkan satu giliran Claude bagi runtime.
- Model gratis opencode bisa berubah/gangguan sewaktu-waktu di sisi opencode; Fungu hanya menampilkan galatnya. Pada putaran penerimaan T13 (2026-12-03) `fungu.opencode.modelUnavailable` tidak berhasil dipicu alami (model gratis yang dicoba tetap menjawab); pemetaan galat itu dibuktikan tes peer `opencode-acp-runtime.test.ts`.
- **Baris tool tidak bertahan setelah sesi dibuka ulang.** Penulisan `tool` part mesin luar gagal dengan `FOREIGN KEY constraint failed` karena baris pesan asisten baru disimpan saat giliran selesai. Ini terjadi juga pada Claude sejak sebelum T13 (ratusan peringatan di log), jadi bukan regresi opencode; teks jawaban tetap tersimpan dan tampil, hanya baris tool yang hilang pada resume dingin. Perbaikannya menyentuh jalur `external-engine` bersama Claude sehingga dicatat sebagai keterbatasan, bukan diubah di T13.
- **Baris tool menampilkan nama berkas, bukan path absolut.** Ringkasan baris memakai basename (mis. `README.md`); path absolut ada di detail tool yang diperluas. Skenario 2 lolos secara isi (berkas benar-benar dibaca dan isinya dikutip), tetapi kalimat "baris Read menampilkan path absolut" perlu dibaca sebagai "detail tool menampilkan path absolut".
- **Prompt antrean tampil dua kali setelah drain.** Setelah `TurnSteerDrained`, panel antrean hilang tetapi baris prompt yang sama muncul sekali lagi di transkrip (satu baris dari event antrean, satu dari pesan user). Hanya satu pesan yang tersimpan di session store dan tidak bertambah saat giliran diulang; ini duplikat tampilan, bukan pesan ganda di data. Duplikat juga terlihat pada sesi Claude yang memakai antrean.
- **"Kirim sekarang" tidak punya tombol di panel antrean opencode.** Tombol per-item disembunyikan untuk semua mesin luar (sama seperti edit/urutkan). Jalur yang bekerja: Ctrl/Cmd+Enter di composer saat **Perilaku interaksi = queue** (giliran berjalan dihentikan lalu prompt baru mulai; diuji nyata). Saat Perilaku interaksi = guide (default mesin uji ini), Ctrl/Cmd+Enter justru mengantre karena guide diperlakukan sebagai antrean.
- **Catch-up dua arah lintas mesin belum diuji ulang di jendela pada T13.** Resume proses (`session/load` setelah proses opencode dibunuh) sudah diuji nyata dan konteks diingat; perpindahan Claude/ZCode → opencode hanya dibuktikan tes T10, bukan putaran penerimaan ini.
- **Plan mode berupa opsi terpisah.** "Plan" bukan mode keempat di grup radio; ia checkbox yang menyalakan agen `plan` opencode sambil mempertahankan mode izin (Ask/Guarded/Full access). Pada uji T13 berkas tidak berubah dan agen hanya menulis rencana, tetapi UI menampilkannya sebagai penanda "Plan" di samping mode, bukan pilihan mode tersendiri.
- Pesan galat ditulis bahasa Inggris (konsisten dengan galat Claude), belum dilokalkan.

## Status implementasi

Status pengerjaan fitur ini **hanya** dicatat di [opencode-tasks.md](opencode-tasks.md) — papan rencana lintas sesi berisi task T0–T13 (T0 probe protokol v2.4.3, T1 spec ini, T2 helper `external-engine`, T3 klien ACP murni, T4 binary/spawn, T5 `opencode-service`, T6 runtime inti, T7 pemetaan tool, T8 izin/mode, T9 batal/antrean, T10 resume/catch-up, T11 UI composer, T12 gerbang kesiapan, T13 uji penerimaan). Spec ini adalah acuan perilaku; jangan menyalin status ke sini agar tidak ada dua sumber yang bisa berbeda.
