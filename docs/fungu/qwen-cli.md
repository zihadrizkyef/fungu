# Qwen Code CLI lewat ACP

> Fitur Fungu (rencana). Mesin luar ketiga setelah [Claude CLI](claude-subscription.md) dan [opencode](opencode-subscription.md), lewat jembatan yang sama ([mesin-luar-agnostik.md](mesin-luar-agnostik.md)). Papan kerja: [qwen-cli-tasks.md](qwen-cli-tasks.md).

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

## Capability (dari source Qwen Code, dipastikan probe Q0)

| Capability | qwen-cli | Alasan |
| --- | --- | --- |
| `effort` | tidak | ACP tidak menyediakan effort |
| `steer` | tidak | sama dengan opencode, input diantre |
| `quota` | tidak | kuota Qwen OAuth tidak terbaca lewat ACP |
| `login` | tidak | login di terminal |
| `autoTitle` | ya | Qwen memancarkan `session_info_update` dengan `title` |
| `idleReap` | ya | helper bersama |
| `retry` | tidak | |

Baris ini ditambahkan ke tabel Capability di [mesin-luar-agnostik.md](mesin-luar-agnostik.md) saat Q6.

## Perilaku produk

1. **Composer.** Grup "Qwen" muncul bila `qwen` ditemukan dan sakelar aktif. Model diambil dari `models.availableModels` di hasil `session/new`; ganti model lewat `session/set_config_option` (`configId: "model"`).
2. **Proses.** Satu proses `qwen --acp` per sesi Fungu, cwd = `workspacePath`. Spawn Windows memakai resolver shim npm yang sama dengan opencode. Idle 10 menit → ditutup (`idleReap`).
3. **Stream.** `session/update` → segmen teks, thinking, tool, lewat adapter ACP generik + `toolLifecycle`. Nama tool Qwen ada di `_meta.toolName` (`read_file`, `run_shell_command`, `edit`, `write_file`, `glob`, `grep_search`, `list_directory`, `web_fetch`, `web_search`, `todo_write`, `agent`, `skill`, `exit_plan_mode`) dipetakan ke tool Fungu di `qwenTools.ts`.
4. **Izin.** `session/request_permission` → kartu izin Fungu; jawab lewat interaction bridge bersama. Mode Fungu dipetakan ke mode Qwen (`plan`, `default`, `auto-edit`, `auto`, `yolo`) lewat `session/set_config_option` (`configId: "mode"`).
5. **Batal.** `session/cancel`.
6. **Resume.** `session/load` (Qwen mengiklankan `loadSession: true` dan me-replay riwayat sebagai `session/update`); sesi hilang (`-32002`) → sesi baru + catch-up bersama.
7. **Galat.** Belum login (`-32000` "Use /auth to sign in…") / binary hilang / kuota habis → pesan galat jelas di giliran, bukan crash. Teks galat dari Qwen diteruskan.
8. **Gerbang kesiapan.** Qwen menjadi `ExternalEngineReadinessSource` yang sah.

## Skenario penerimaan

1. Qwen terpasang + login → grup Qwen muncul, kirim prompt, jawaban stream.
2. Prompt yang membaca file dan menjalankan perintah → baris tool tampil, kartu izin muncul, izinkan/tolak bekerja.
3. Stop di tengah giliran → giliran berhenti, prompt berikutnya jalan.
4. Dua prompt saat sibuk → masuk antrean, dijalankan berurutan.
5. Tutup app, buka lagi, lanjut sesi → konteks tersambung (resume atau catch-up).
6. Ganti model Claude → Qwen di sesi yang sama → catch-up berlabel `Assistant (Qwen)`.
7. `qwen` tidak terpasang → grup tidak muncul, tidak ada galat di log selain `info`.
8. Claude dan opencode tetap berfungsi seperti sebelumnya.

## Status implementasi

Lihat [qwen-cli-tasks.md](qwen-cli-tasks.md).
