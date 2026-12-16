# Langganan Claude lewat Claude CLI

> Fitur Fungu. Acuan keputusan lama: branch `arsip/fungu-2026-11-24` (`docs/CLAUDE-CLI.md`, K-81/K-83). Dokumen ini adalah spec untuk basis ZCode v4.0.0.

## Tujuan

User yang punya langganan Claude (Pro/Max) bisa memakai Claude di Fungu tanpa API key. Fungu tidak memanggil API Anthropic sendiri: setiap chat Claude dijalankan oleh binary `claude` resmi milik user yang sudah login, lewat mode `-p` dengan stdin/stdout `stream-json`. Fungu hanya tampilan depan.

## Aturan yang tidak boleh dilanggar

- Hanya lewat binary `claude` yang tidak dimodifikasi. Fungu tidak membaca token, berkas login, atau data akun, dan tidak membuat alur login sendiri. Tombol login hanya menjalankan `claude auth login --claudeai` (proses resmi yang membuka browser), lalu status dicek lewat `claude auth status`. Login tanpa terminal: user tidak perlu membuka terminal.
- Jangan pakai `--bare` (melewati login langganan).
- Env proses anak dibersihkan dari `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `CLAUDECODE`, dan `CLAUDE_CODE_*`, supaya penagihan tetap lewat langganan dan CLI tidak mengira berjalan di dalam sesi Claude lain.
- Fungu tidak membundel `claude`. Bila binary tidak ada, Pengaturan menampilkan petunjuk pemasangan.
- Tidak ada tabel/kolom baru di skema upstream. `session_id` Claude disimpan sebagai entri generik session store CLI.
- Hanya desktop lokal: layanan `claude-cli-service` didaftarkan di Host lokal, tidak di remote workspace, Web, atau HP.

## Perilaku produk

### 1. Pengaturan → Model → "Langganan Claude"

- Entri nav baru di daftar provider (paling atas) dengan titik status: hijau = `claude` ada dan sudah login, kuning = perlu login, merah = `claude` tidak ditemukan, abu = mati/belum diperiksa.
- Panel detail berisi:
  - Sakelar **Aktifkan Claude** (`AppSettings.claudeSubscriptionEnabled`, default mati).
  - Baris status: versi Claude CLI dan status login (`claude --version`, `claude auth status`), tombol **Periksa ulang**. Bila belum login: petunjuk menjalankan `claude auth login` di terminal.
  - Daftar model dari CLI dengan kotak centang. Model yang dicentang tampil di pemilih model composer (`AppSettings.claudeVisibleModels`). Belum pernah diubah = semua tampil. Perubahan pertama menulis daftar eksplisit.
- Daftar model diambil dari balasan `control_request initialize` CLI (`models[]`), bukan ditulis di kode, supaya versi seperti Opus 4.8, Opus 5, Opus 5.5 ikut muncul persis seperti di CLI. Entri `default` dibuang (jalan pintas ke model lain). Label = `displayName`, keterangan = `description`. Bila CLI tidak menjawab dalam 30 detik, dipakai alias cadangan `opus`, `sonnet`, `haiku`.
- Daftar di-cache di layanan selama versi binary sama; **Periksa ulang** memaksa ambil ulang.
- Bila belum login, baris status menampilkan tombol **Login**. Tombol menjalankan `claude auth login --claudeai` lewat `claude-cli-service` (`login()`). Browser terbuka, lalu Fungu mengecek `claude auth status` tiap 3 detik sampai login atau 5 menit. Selama menunggu tombol menampilkan spinner + **"Menunggu login…"** dengan **✕ tipis** di ujung (menebal saat hover); satu klik membatalkan. Satu proses login per Host; klik lagi memakai proses yang sama.
- Login yang sedang menunggu bisa dibatalkan: klik tombol **"Menunggu login… ✕"**, tekan **Esc**, atau **Ctrl+C** (Ctrl+C tidak dirampas saat fokus di input, supaya menyalin teks tetap jalan). Pembatalan memanggil `cancelLogin()` — proses `claude auth login` dibunuh, timer 5 menit dimatikan, dan polling berhenti; tombol kembali ke **Login** dan bisa dimulai ulang tanpa menunggu timeout.
- Membuka halaman login (perbaikan 2026-12-04): opener default CLI (di Windows `rundll32 url,OpenURL`) terbukti gagal diam-diam bila dipanggil dari Host Fungu yang berjalan di latar belakang — log menunjukkan `claude login started` lalu timeout 5 menit tanpa tab browser. Karena itu di Windows, bila user **tidak** mengatur `BROWSER` sendiri, `login()` memberi CLI `BROWSER` berupa skrip `.cmd` sementara yang hanya menulis URL OAuth ke berkas. Host membaca URL itu (maks. 15 detik) dan mengembalikannya sebagai `url` di hasil `login()`; UI membukanya lewat `IPlatformService.openExternal` (Electron `shell.openExternal`, proses depan). Klik Login lagi saat masih menunggu mengembalikan URL yang sama sehingga tab dibuka ulang. Alur OAuth tetap milik CLI (listener `localhost`, kredensial ditulis oleh CLI); Fungu tidak membaca token. `BROWSER=explorer.exe` (2026-12-01) tidak dipakai: `explorer.exe <url>` membuka File Explorer, bukan browser. Bila user mengatur `BROWSER` sendiri, nilainya tetap dipakai dan CLI membuka browser sendiri.

#### Penyimpanan sakelar (jangan diubah tanpa membaca ini)

`setting.json` tinggal di HOME, jadi dipakai bersama Fungu dan aplikasi ZCode asli (`identitas-dan-isolasi.md`). Schema ZCode asli tidak mengenal kunci Fungu dan zod membuang kunci yang tidak dikenal, sehingga setiap penyimpanan ZCode (tab aktif, ukuran jendela, dan seterusnya) menghapus `claudeSubscriptionEnabled` / `claudeVisibleModels` — sakelar mati sendiri beberapa saat setelah dinyalakan.

Karena itu setting service menyimpan kunci Fungu (`FUNGU_OWNED_SETTING_KEYS` di `packages/services/src/setting/settingService.ts`) di berkas data Fungu sendiri: `{dataBaseDir}/.zcode/v2/setting.fungu.json` (`~/.fungu/.zcode/v2/setting.fungu.json` untuk Fungu terpasang). Aturannya:

- `get()` menumpuk berkas Fungu di atas `setting.json`; nilai di berkas Fungu menang.
- `update()` menuliskan kunci Fungu ke berkas Fungu dan **tidak** menuliskannya ke `setting.json`; kunci upstream tetap seperti biasa.
- Nilai lama yang masih ada di `setting.json` (dari build sebelum isolasi ini) disalin ke berkas Fungu pada pembacaan pertama, lalu dibuang dari `setting.json`.
- Kunci Fungu baru di `AppSettings` wajib ditambahkan ke daftar itu; tanpa itu kunci akan hilang saat ZCode menyimpan setting.

### 2. Pemilih model di composer

- Saat sakelar nyala dan minimal satu model dicentang, pemilih model menampilkan grup **Claude** berisi model yang dicentang.
- Nilai pilihan memakai provider semu `claude-cli` dan `modelId` = nilai `--model` dari CLI (mis. `haiku`, `claude-opus-4-8`).
- Memilih model Claude tidak lewat Provider Registry ZCode: preflight giliran di zcode-cli melewati pemeriksaan registry untuk provider `claude-cli`.
- Pintasan login di composer: bila model Claude dipilih dan status `logged-out` atau `expired`, toolbar menampilkan tombol **Login Claude** di sebelah pemilih model. Status hanya dibaca saat model Claude dipilih, jadi chat lain tidak menjalankan `claude`. Tombol hilang sendiri setelah login berhasil. Status dibaca ulang saat jendela kembali fokus, supaya login yang kedaluwarsa di tengah sesi juga memunculkan tombol.
- Banner error chat dengan kode `fungu.claude.loginRequired` (mis. CLI menjawab "Not logged in") menampilkan tombol **Login Claude** yang sama. Setelah login berhasil, banner ditutup dan Fungu langsung mengirim ulang input user terakhir yang gagal (teks, lampiran, dan kutipan yang sama) supaya chat lanjut tanpa user menekan Kirim lagi. Engine `claude-cli` belum punya rewind/retry kanonik, jadi giliran diulang sebagai pesan baru: pesan user yang gagal tetap terlihat di transkrip dan muncul sekali lagi diikuti jawaban.
- Banner error karena batas langganan memakai kode `fungu.claude.quotaExhausted` (waktu reset dibaca dari `rate_limit_event` CLI atau teks error). Banner-nya menawarkan **lanjut otomatis saat kuota kembali**; perilaku lengkap di [claude-quota-continue.md](claude-quota-continue.md).
- Daftar model Claude di-cache di UI per service: saat composer dibuka lagi (mis. pindah sesi) grup langsung tampil dari cache, lalu disegarkan di latar.

### 3. Pilihan effort

- Untuk model Claude yang mendukung effort, kontrol tingkat berpikir composer menampilkan level dari `supportedEffortLevels` model tersebut (mis. `low`, `medium`, `high`, `xhigh`, `max`).
- Default `medium` (sama dengan default Claude CLI) bila belum ada pilihan eksplisit.
- Model tanpa effort (mis. Haiku 4.5) tidak menampilkan kontrol effort.
- Pilihan dikirim sebagai `modelSelection.options.reasoningLevel` dan diteruskan ke CLI sebagai `--effort` saat proses dibuat, atau `apply_flag_settings.effortLevel` bila berubah di tengah chat.

### 4. Eksekusi chat

- Satu sesi Fungu dengan model Claude = satu proses `claude` yang tetap hidup antar giliran:

```
claude -p --output-format stream-json --input-format stream-json --verbose
       --include-partial-messages --permission-prompt-tool stdio
       [--resume <session_id>] [--model <m>] [--effort <e>] [--permission-mode <mode>]
```

- Pesan user = satu baris JSON `{"type":"user",...}` di stdin.
- Ganti model di tengah chat: `control_request set_model`. Ganti effort: `control_request apply_flag_settings`.
- Pemetaan mode composer → mode permission CLI (`claudePermissionModeFromSessionMode` di `packages/shared/src/claude-cli`): `build`→`default`, `plan`→`plan`, `guarded`→`auto`, `yolo`→`bypassPermissions`, alias `full-access`/`agent-full-access`/`bypassPermissions`→`bypassPermissions`, `acceptEdits`/`accept_edits`/`accept-edits`/`autoEdit`/`auto_edit`/`auto-edit`/`edit`→`acceptEdits`, `dontAsk`→`dontAsk`, `auto`→`auto`, `read-only`→`plan`, `default`→`default`. Mode absen atau tak dikenal tidak dikirim: CLI `-p` tanpa mode mulai di Manual (setara Ask before changes), bukan full access.
  - `guarded` (Autonomous mode, "Ask when there's risk") memakai `auto`, bukan `acceptEdits`: `auto` berjalan tanpa izin rutin dan classifier Claude menahan aksi yang tidak selaras dengan permintaan user; `acceptEdits` hanya membebaskan edit file sehingga perintah shell sepele (`node`, `npm`, `git`, …) tetap memunculkan kartu izin. `set_permission_mode auto` sah di tengah sesi (diuji 2026-12, CLI 2.1.331). opencode memakai peta yang sama; karena tidak punya classifier risiko, `auto` di sana berarti auto-allow semua (setara Full access).
- Mode diterapkan saat proses dibuat. Ganti mode antar giliran (sebelum pesan user ditulis): `control_request set_permission_mode`. Pengecualian: **masuk `bypassPermissions` hanya sah saat spawn** — CLI menolak mid-session dengan `bypass_not_launched` ("session was not launched with --dangerously-skip-permissions") — jadi proses dihentikan dan dibuat ulang dengan flag plus `--resume`. Turun dari `bypassPermissions` ke mode lain boleh mid-session. Bila `set_permission_mode` ditolak/gagal (CLI versi lama), fallback yang sama: spawn ulang dengan mode target.
- `createSession.config` untuk sesi Claude hanya menerapkan mode: blok model di `applyRequestedSessionConfig` dilewati karena `claude-cli` tidak ada di Registry ZCode (model dipilih per giliran lewat input-facade). Tanpa pengecualian ini pemeriksaan Registry menggagalkan seluruh config dan sesi baru tersimpan sebagai `build`, sehingga membuka ulang chat menampilkan "Ask before changes" walau dikirim dengan Full access.
- Ganti mode **di tengah run** lewat chip composer pada sesi Claude yang sudah ada: UI mengirim `switchCollaborationMode` seketika (bukan menunggu submission berikutnya). Controller menerapkannya ke proses hidup — mode selain bypass lewat `set_permission_mode`; masuk bypass TIDAK men-respawn giliran yang berjalan: mode target disimpan, `can_use_tool` berikutnya dijawab allow otomatis (setara bypass), dan proses di-spawn ulang dengan `--permission-mode bypassPermissions` saat giliran berikutnya dimulai. Item antrean yang belum jalan ikut mode baru. Provider non-Claude tetap memakai perilaku lama (mode berlaku di submission berikutnya).
- Stop dari composer: `control_request interrupt`; bila CLI tidak menutup giliran dalam 5 detik, pohon proses dibunuh.
- Pertanyaan user (`AskUserQuestion`): CLI mengirim `can_use_tool` dengan `requires_user_interaction: true`; adapter memetakannya menjadi kartu pertanyaan (`userInput`), tidak pernah auto-allow (termasuk Full access), dan mengembalikan `answers` lewat `updatedInput`. Detail dan skenario uji di [kartu-pertanyaan-claude.md](kartu-pertanyaan-claude.md).
- Izin alat: `control_request can_use_tool` menjadi `PermissionRequested` (dialog izin Fungu yang sama); jawaban UI dikirim balik sebagai `control_response` `allow`/`deny`. Permintaan Claude memakai `fullAccessSupported: true`, jadi card menampilkan baris **Allow and switch to Guarded/Full access** yang sama dengan ZCode Agent. Opsi `fullAccess`/`allowAndSwitchGuarded` berarti izin + ganti mode sesi: bridge menjawab allow lalu memancarkan `SessionModeChanged` dengan `permissionGrant`, sehingga config sesi, chip composer, dan `permissionMode` card berikutnya ikut berubah. Bila target Full access dan proses belum bypass, izin-izin berikutnya di giliran yang sama dijawab allow otomatis dan izin yang masih menggantung ikut dibereskan.
- Izin menggantung saat giliran berakhir: `can_use_tool` bisa tiba **sebelum** blok `tool_use` di-stream (CLI menahan pesan asisten sampai izin lolos), jadi interaksi izin bisa ada tanpa tool row. Pembersihan turn-end di projection (`closeOpenToolRows`) hanya menghapus interaksi yang `toolCallId`-nya cocok dengan tool row tertutup — tanpa row, dialog izin akan macet selamanya. Maka setiap izin yang belum dijawab wajib di-settle oleh runtime saat giliran berakhir (`finishTurn`, termasuk jalur kill/exit): handle cancel di `claudeChatControl.ts` mengirim `PermissionDenied` (sebelum `TurnComplete`) plus `control_response` `deny` ke CLI, lalu projector `settlePermission` menghapus interaksinya dan menutup tool row bila ada. Izin yang sudah dijawab tidak di-denied ulang.
- Resume: `session_id` dari `system/init` disimpan sebagai entri `fungu:claude-session-id` di session store CLI; proses baru (mis. setelah aplikasi dibuka ulang) memakai `--resume`.
- Mode izin saat membuka ulang chat: `runtime/execution_state` adalah pemilik mode sesi (ditulis setiap ganti mode, termasuk saat chat ditutup tanpa giliran baru). Cold resume hanya memakai `info.mode` pesan asisten sebagai hint untuk sesi lama yang belum punya entri tersebut. Hint itu dulu selalu dipasang sebagai override eksplisit dan mengalahkan execution state; karena pesan asisten mesin luar selalu ditulis `mode: "build"` di bentuk pesan bersama, chat yang ditutup dalam Full access terbuka kembali sebagai "Ask before changes".
- Proses idle: setelah giliran selesai dan tidak ada antrean/steer, proses `claude` yang menganggur 10 menit (`CLAUDE_IDLE_PROCESS_TIMEOUT_MS`) ditutup supaya memori tidak menumpuk seiring jumlah chat. Penutupan berjalan di gate admission yang sama, jadi tidak pernah memotong giliran; bila giliran (mis. steer yang dimulai CLI) masih jalan, hitungan diulang setelah tenang. Pesan berikutnya men-spawn proses baru dengan `--resume`, konteks tetap. Tandai Selesai di sidebar hanya mengubah tampilan dan tidak menutup proses.
- Judul sesi: giliran Claude tidak lewat sidecar judul core, jadi judul diminta ke generator judul milik CLI sendiri lewat `control_request generate_session_title` (`persist: true`) pada proses chat yang hidup — teksnya sama dengan judul sesi yang ditampilkan Claude CLI ([session-title-ai.md](session-title-ai.md)).
- Tampilan baris tool mengikuti nama tool Claude apa adanya (`tool_use.name`). Setiap nama yang dikenal tabel tool ZCode (`packages/shared/src/tool-identity.ts`) memakai renderer dan ringkasan aktivitas yang sama dengan provider ZCode. Di Windows Claude CLI menjalankan perintah shell lewat tool **`PowerShell`** (bukan `Bash` dari CLI `/bin/sh`); nama itu wajib terdaftar sebagai family `shell`, supaya barisnya tampil "Ran <description>" dan ikut grup "Ran N commands" alih-alih kartu fallback "… Tool call". Ringkasan intent diambil dari `input.description`, sama seperti `Bash`.

#### Pekerjaan background menahan penutupan

- Claude CLI melaporkan daftar pekerjaan background lewat pesan `system` subtype `background_tasks_changed` berisi daftar **lengkap** yang sedang berjalan: `tasks: [{task_id, task_type, description, subagent_type?}]`. Daftar kosong berarti tidak ada yang berjalan. `task_type` bernilai `local_agent` (subagent Agent tool `run_in_background: true`) atau `local_bash` (Bash `run_in_background: true`).
- Adapter Claude menjadikan pesan itu sumber kebenaran: setiap pesan mengganti himpunan task background proses dengan daftar tersebut. Task yang hilang dari daftar dianggap selesai. Pesan `task_started` / `task_notification` tidak dipakai untuk melacak.
- Proses dianggap tenang hanya bila tidak ada giliran berjalan, antrean kosong, DAN himpunan task background kosong. Selama masih ada task, hitung mundur 10 menit diulang (proses tidak ditutup).
- Setelah pekerjaan background selesai, CLI memulai giliran baru sendiri untuk melaporkan hasilnya. Giliran itu diperlakukan seperti giliran biasa (ditampilkan di chat, lalu hitungan idle dimulai lagi setelah selesai).
- Batas aman: task yang masih tercatat lebih dari 3 jam tanpa hilang dari daftar tidak lagi menahan penutupan. Ini mencegah proses hidup selamanya bila sinyal hilang. Kejadian ini dicatat di log `warn`.
- Setiap perubahan himpunan dilaporkan sebagai event sesi `BackgroundTaskStarted` (task baru) dan `BackgroundTaskCompleted` (task hilang), event yang sama dengan runtime ZCode. Dengan begitu `backgroundWorks` dan `hasBackgroundWork` di sessions index ikut benar, dan kartu kanvas serta sidebar tetap berkilau selama pekerjaan background berjalan. Tidak ada perubahan di kode UI.
- Saat proses ditutup atau keluar, semua task background yang masih tercatat dilaporkan selesai dengan status dibatalkan, supaya UI tidak berkilau selamanya.
- Jalur `opencode-acp` tidak berubah. Deteksi background adalah bagian adapter Claude (penerjemahan protokol); aturan tenang tetap di `external-engine/idleReaper.ts` lewat `isQuiet`.
- Fixture referensi: `apps/zcode-cli/packages/bootstrap/tests/fixtures/claude-background-bash-stream.jsonl` dan `claude-background-agent-stream.jsonl`.
- Acceptance:
  - (a) Prompt yang menjalankan Bash background lebih dari 10 menit tidak membuat proses ditutup sampai Bash selesai.
  - (b) Subagent background tetap hidup setelah giliran induk selesai, dan kartu kanvas tetap berkilau.
  - (c) Setelah semua selesai, proses ditutup 10 menit kemudian seperti biasa.

### 5. Pakai Claude saja (tanpa provider ZCode)

- Bila sakelar nyala, Host menganggap model siap walau Provider Registry ZCode kosong (`claudeSubscriptionReadinessSource` di `zcodeAgentService`), jadi agent zcode-cli tetap dinyalakan.
- Gerbang kesiapan draft di composer tidak menolak pesan pertama pada workspace lokal saat sakelar nyala.
- Layar login ZCode masih muncul saat aplikasi dibuka tanpa akun ZCode; lewati dengan **Use API key** → **Skip for now**.

### 6. Pindah antara Claude dan provider lain dalam satu chat

Satu chat bisa berganti antara model Claude (proses `claude`) dan model provider ZCode (runtime zcode-cli). Kedua mesin punya riwayat model sendiri, jadi tanpa jembatan konteks terbelah: Claude tidak tahu giliran DeepSeek dan sebaliknya. Aturan:

- Pindah antar model Claude (Haiku ↔ Sonnet) tetap lewat `set_model` di proses yang sama, tanpa susulan.
- Saat giliran masuk ke satu mesin, giliran dari mesin lain yang belum pernah dilihatnya disisipkan di depan prompt sebagai blok **susulan konteks** (`<conversation_catch_up>`). Isinya teks pesan user dan teks jawaban asisten (tanpa reasoning dan hasil alat), berurutan, berlabel modelnya. Giliran mesin luar memakai label dari registry: `Assistant (Claude)` dan, sejak B3 (mesin-luar-agnostik), `Assistant (opencode)` untuk giliran opencode (sebelumnya nama modelnya).
- Sumber susulan adalah session store CLI (pesan yang terlihat di UI). Tidak ada state baru yang disimpan.
- Yang belum dilihat Claude: pesan non-Claude yang dibuat setelah pesan Claude terakhir. Belum ada pesan Claude sama sekali = seluruh riwayat.
- Yang belum dilihat runtime: pesan Claude yang dibuat setelah pesan non-Claude terakhir **dan** setelah proses zcode-cli sesi ini dibuat. Pesan Claude yang lebih lama sudah dimuat runtime saat cold resume (hydration).
- Blok susulan hanya masuk ke model. Pesan user yang tersimpan dan yang tampil tetap teks asli (runtime: lewat `displayInput`).
- Lampiran giliran Claude (mis. gambar, PDF) ikut tampil dan tersimpan: `TurnStarted` membawa `attachments` (meta: `fileName`, `mime`, `bytes`, `ref?`, bentuk sama dengan runtime), dan pesan user disimpan dengan file part per lampiran. Tanpa ini bubble pesan user kehilangan chip lampiran saat giliran Claude berjalan, dan hilang lagi setelah dibuka ulang. Pemilik meta: `claudeAttachmentMetas` di `transcriptPersistence.ts`.
- Isi lampiran ke Claude: gambar dikirim sebagai blok `image` base64 dan PDF sebagai blok `document` base64. Gambar/PDF yang sudah disimpan sebagai artifact (`zcode-artifact://`) dikembalikan ke data URL sebelum dikirim (`materializeArtifactAttachmentsForClaude`), karena sebelumnya URI itu terkirim sebagai base64 dan Claude tidak bisa melihat gambar. File lain dikirim sebagai teks `[Attachment: nama — path]` supaya Claude bisa membukanya dengan Read.
- Susulan dibatasi 40 pesan / 24.000 karakter terakhir; bagian tertua dibuang dengan penanda "(riwayat lebih lama dipotong)".

### 7. Antrean dan steer saat giliran berjalan

Saat satu giliran Claude berjalan, pesan berikutnya tidak lagi menunggu diam-diam. Perilakunya mengikuti setting **Perilaku interaksi** (Pengaturan → Perilaku & alat → "Interaction behavior", `followupMode`: `queue`/`guide`) yang sama dengan runtime ZCode; Ctrl/Cmd+Enter membalik delivery (aturan UI yang sama, `resolveOppositeFollowupDelivery`).

- **Antre (mode queue; juga guide + lampiran, sama dengan fallback `guide.attachmentsUnsupported` di ZCode)**: input diterima segera (ACK tidak menunggu giliran berjalan). Event `TurnSteerQueued` (`admittedDelivery: "queue"`, `targetTurnId` = giliran aktif, `pendingInputId` = `intent.queueItemId`) dipancarkan dari jalur Claude, jadi pesan tampil di panel antrean yang sama dengan runtime ZCode dan bisa dihapus (`TurnSteerDiscarded`). Controller Claude menahan item di memori; saat giliran selesai, item dikeluarkan berurutan (FIFO): `TurnSteerDrained` (delivery `queue`, `drainedInputs` memuat `messageId`) → giliran baru lewat `admitPrompt` dengan `userMessageId` yang sama → stdin. Tiap item antrean menjadi satu giliran baru; ganti model/effort item antrean diterapkan saat drain (`set_model`/`apply_flag_settings`).
- **Steer (mode guide, tanpa lampiran)**: pesan ditulis ke stdin CLI segera. Event `TurnSteerDrained` (delivery `guide`) + persistensi pesan user dipancarkan saat pengiriman, jadi baris pesan tampil di transcript dalam giliran berjalan. CLI menyalurkannya di boundary tool call berikutnya (respons lanjutan dalam giliran sama) atau memulai giliran baru bila giliran berakhir lebih dulu. Tidak ada item antrean yang tampil.
- **Kirim sekarang (`startNow`, Ctrl/Cmd+Enter di mode queue)**: giliran Claude berjalan diinterupsi (`control_request interrupt` + grace 5 detik, sama dengan tombol stop), lalu pesan ini dimulai sebagai giliran baru. Sisa antrean tetap dan mengalir setelah giliran baru selesai.
- **Sintesis giliran auto-start**: steer yang ditulis tepat saat giliran berakhir membuat CLI memulai giliran baru sendiri. Setelah `result` diterima (tidak ada giliran aktif) dan muncul stream/assistant event baru, `ClaudeChatSession` membuat giliran sintetis (`TurnStarted`) yang mengikat pesan steer terlama yang belum terikat giliran. Steer yang tergabung ke giliran berjalan ditutup oleh `TurnComplete` giliran itu.
- Pemilik antrean: `ClaudeChatController` (memori proses CLI, per sesi). Hilang saat proses CLI dimulai ulang, sama seperti antrean runtime ZCode.
- Panel antrean untuk item Claude: tampil + hapus. Edit isi, ubah urutan, dan kirim item sekarang disembunyikan (tombol runtime saja).
- Antrean Claude selalu auto-drain; toggle autoDrain panel belum berlaku untuk antrean Claude.

## Pemilik state dan urutan event

| State                                   | Pemilik tunggal                                                                                     | Pembaca                           |
| --------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------- |
| Sakelar dan daftar model tercentang     | `AppSettings` (setting service; kuncinya dipersist di `{dataBaseDir}/.zcode/v2/setting.fungu.json`) | UI pengaturan, composer           |
| Status binary/login, daftar model CLI   | `claude-cli-service` (Host lokal, cache per versi binary)                                           | UI lewat RPC                      |
| Proses `claude` per sesi, giliran aktif | `ClaudeChatSession` di zcode-cli (dibuat oleh `input-facade` per sesi)                              | runtime lewat `appendEvent`       |
| Antrean item giliran Claude             | `ClaudeChatController` di zcode-cli (memori, per sesi)                                              | proyeksi lewat event `TurnSteer*` |
| Transcript, proyeksi v4, antrean        | runtime zcode-cli yang sudah ada                                                                    | UI v4                             |
| `session_id` Claude                     | entri session store CLI                                                                             | `ClaudeChatSession` saat spawn    |

Urutan satu giliran:

```
UI sendText(modelSelection.providerId = "claude-cli")
  → preflight: lewati registry → input-facade.sendInput
  → ClaudeChatSession.admitPrompt
      → appendEvent TurnStarted (anchor proyeksi), simpan pesan user
      → stdin: user message
  ← stdout stream_event delta → ModelStreaming text/reasoning delta
  ← assistant tool_use      → ToolCallScheduled/Started
  ← control_request can_use_tool → PermissionRequested ⇄ resolveInteraction → control_response
  ← user tool_result        → ToolCallResult
  ← result                  → ModelComplete → TurnComplete (atau TurnError) → completion resolve
```

Event ditulis berurutan lewat satu antrean promise per sesi, jadi nomor urut event mengikuti urutan stream CLI. Baris `system` yang datang setelah `result` tidak menutup giliran.

Input yang masuk saat giliran berjalan (§7):

```
UI sendText (busy) → admit controller
  queue : TurnSteerQueued → ACK queued (segera)
          …giliran selesai → TurnSteerDrained(queue) → ModelSelected → user message → TurnStarted → …
  guide : TurnSteerDrained(guide) + user message tersimpan → stdin segera (giliran berjalan tetap sama)
  now   : interrupt → TurnComplete(cancelled) → user message → TurnStarted (giliran baru) → sisa antrean mengalir
```

## Batasan versi ini

- Belum ada: menu `/` dari CLI, ExitPlanMode khusus, elicitation MCP, lampiran selain gambar, judul otomatis, fork sesi.
- Lanjutan antrean/steer Claude (belum dikerjakan): edit isi item antrean, ubah urutan item, kirim item sekarang (promotion), toggle autoDrain khusus antrean Claude.
- Antrean/steer hanya untuk giliran engine Claude. Pesan bermodel non-Claude yang dikirim saat giliran Claude berjalan tetap mengikuti jalur runtime ZCode yang ada (perilaku lama: runtime Core tidak melihat giliran Claude, jadi pesan itu langsung berjalan); menyatukan antrean dua engine adalah lanjutan tersendiri.
- Tidak mendukung remote workspace.
- Pilihan model Claude untuk sesi yang sudah ada hanya disimpan di draft composer (dikirim bersama setiap pesan), tidak lewat `switchModelConfig`, karena registry ZCode tidak mengenal provider `claude-cli`. Setiap giliran Claude menulis `ModelSelected` (provider `claude-cli`) ke event sesi, sehingga config sesi menunjuk model Claude yang terakhir dipakai. Event itu hanya hidup di sesi yang sedang berjalan; untuk buka ulang dingin (app/laptop restart, chat dibuka lagi) sumbernya entry session store `runtime/model_selection` (id `{sessionId}:runtime-model-selection`). Karena giliran Claude melewati runtime ZCode, entry itu dulu tetap berisi model default saat sesi dibuat (mis. DeepSeek) sehingga chat Claude terbuka dengan model itu. Sekarang tiap giliran Claude menulis pilihan Claude ke entry yang sama (`writeClaudeModelSelection`). Resume menyimpannya sebagai niat (`restoredModelSelection`) tanpa mengikatnya ke runtime, karena registry ZCode tidak mengenal `claude-cli` (log `session.model_selection.restore_unbound` itu wajar). Sesi lama yang entry-nya masih DeepSeek baru terkoreksi setelah satu giliran Claude lagi.
- Binary dijalankan tanpa shell, jadi di Windows harus berupa `claude.exe` (installer resmi). Shim npm `claude.cmd` belum didukung.
- **Diperbaiki: prompt pertama tampil dua kali (worktree + Claude).** Sesi worktree baru dibuka UI setelah giliran Claude sudah jalan, jadi UI memuat ulang riwayat di tengah giliran. Penggabungan riwayat (`cold-event-merge.ts`) membuang pesan milik giliran yang masih berjalan hanya lewat `anchor.turnId`, padahal pesan transkrip mesin luar (Claude CLI, opencode) tidak menyimpannya. Akibatnya pesan user ikut disintesis menjadi giliran kedua → dua bubble. Perbaikan: `saveExternalUserMessage`/`saveExternalAssistantMessage` menulis `anchor {turnId, origin, sourceCommandId}` seperti runtime ZCode; prompt antrean memakai turnId yang sudah ditetapkan sebelum baris disimpan (`ExternalEngineAdmitOptions.turnId`). Regresi: `apps/zcode-cli/packages/bootstrap/tests/claude-chat-transcript-anchor.test.ts`.

## Skenario uji

1. Sakelar mati → grup Claude tidak muncul di composer.
2. Sakelar nyala, `claude` sudah login → status hijau, daftar model dari CLI muncul lengkap dengan versi (mis. Opus 4.8, Opus 5, Opus 5.5).
3. Hapus centang satu model → model itu hilang dari composer.
4. Pilih Haiku di composer → kontrol effort tampil dengan nilai `medium`.
5. Kirim beberapa pesan teks dengan Haiku → balasan mengalir bertahap, giliran selesai, pesan berikutnya meneruskan konteks yang sama.
6. Tutup dan buka ulang chat → riwayat tampil, pesan berikutnya tetap ingat konteks (`--resume`).
7. Satu chat: Haiku (ingat kode A) → DeepSeek (ingat warna B) → Haiku → Sonnet → DeepSeek. Setiap giliran menyebut A dan B dengan benar, dan pemilih model tetap menampilkan model yang dipakai.
8. Lanjutan skenario 7 setelah aplikasi dibuka ulang: DeepSeek lalu Haiku tetap menyebut A dan B, tanpa blok susulan ganda.
9. Sakelar nyala, belum login → tombol **Login** muncul di Pengaturan dan **Login Claude** muncul di composer saat Haiku dipilih. Klik → browser terbuka. Setelah login di browser, status berubah hijau dan kedua tombol hilang tanpa muat ulang.
10. Tombol login ditekan dua kali → hanya satu proses `claude auth login`.
11. Belum login, kirim pesan ke Haiku → banner error menampilkan **Login Claude**; setelah login banner hilang dan input yang gagal terkirim ulang otomatis sehingga jawaban muncul tanpa menekan Kirim.
12. Lampirkan gambar, kirim ke Haiku dan tanya isinya → Claude menjelaskan isi gambar, bukan hanya nama file.
13. Giliran Haiku berjalan, mode queue, kirim dua pesan → keduanya tampil di panel antrean (ACK kirim cepat), jalan berurutan setelah giliran selesai, masing-masing sebagai giliran baru.
14. Hapus salah satu item antrean → hilang dari panel dan tidak dijalankan.
15. Mode guide, kirim pesan saat tool call berjalan → pesan tampil di transcript dan Claude menyebutnya di respons lanjutan giliran yang sama (steer).
16. "Kirim sekarang" (Ctrl/Cmd+Enter di mode queue) saat giliran berjalan → giliran berjalan terinterupsi (TurnComplete cancelled), pesan jalan sebagai giliran baru, sisa antrean mengalir setelahnya.
17. Steer ditulis tepat saat giliran berakhir → CLI memulai giliran baru; transcript tetap benar (giliran sintetis TurnStarted untuk pesan steer).
18. Mode guide + lampiran gambar saat giliran berjalan → pesan jatuh ke antrean (fallback sama seperti ZCode), jalan setelah giliran selesai dengan lampiran terkirim ke Claude.
19. Mode "Ask before changes", Claude meminta izin edit → card menampilkan baris **Allow and switch to** dengan pilihan Guarded/Full access (tampilan sama seperti ZCode). Pilih Full access → tool dijalankan, chip composer berubah ke Full access, dan tidak ada card baru sampai giliran selesai; pesan berikutnya dijalankan dengan `--permission-mode bypassPermissions` (proses di-spawn ulang).
20. Saat card izin masih tampil, ganti chip ke Full access → card yang menggantung ikut dijawab allow dan izin berikutnya di giliran yang sama tidak lagi menampilkan card.
21. Mode Full access, lalu ganti chip ke "Ask before changes" di tengah giliran yang sedang memakai tool → izin baru langsung memakai mode baru (turun dari bypass boleh mid-session), chip dan card berikutnya konsisten.
