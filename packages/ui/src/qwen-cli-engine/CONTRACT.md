# qwen-cli-engine (UI)

Fungu: UI Qwen Code CLI ([spec](../../../../docs/fungu/qwen-cli.md), papan [Q12/Q13](../../../../docs/fungu/qwen-cli-tasks.md)). Grup "Qwen CLI" di pemilih model composer dan kartu Settings → Model "Qwen CLI".

- `useQwenComposerModels`: grup model composer dari `qwen-cli-service.getModels()` (satu store per instance service Host, stale-while-revalidate), difilter `qwenVisibleModels` (absen = semua tampil). Kosong bila sakelar `qwenCliEnabled` mati, Host tidak punya `qwen-cli-service` (Web, ponsel, remote), qwen tidak terpasang, atau belum login. `thoughtOption` (Q15, capability `effort` = ya): effort model Qwen terpilih dari `buildQwenThoughtOption` — level dari `QwenModelList.effortLevels` (dilaporkan `session/new`, tidak pernah hardcode), nilai bawaan `medium`; `null` kecuali provider draft = `qwen-cli` dan engine melaporkan level.
- `useQwenModelReadiness`: kesiapan Qwen untuk gate composer (`combineExternalEngineReadiness`); sakelar mati = `missing`, tidak pernah dihitung sebagai sumber model.
- `useQwenModelListState` / `refreshQwenModelList`: akses store bersama (baca dan refresh paksa) — dipakai composer dan kartu pengaturan supaya daftar model punya satu pemilik.
- `useQwenCliSettings`: state kartu Settings → Model "Qwen CLI" (Q13). Sakelar dan model tercentang hidup di AppSettings (`qwenCliEnabled`, `qwenVisibleModels`, berkas milik Fungu); status binary dari `qwen-cli-service.getStatus()`; daftar model dari store yang sama dengan composer. `recheck()` memaksa refresh status + daftar model.
- `QwenCliCard`: panel detail entri Settings → Model (pola `OpencodeFreeCard`); model satu grup datar (Qwen tidak melaporkan provider). Untuk `source: "needs-login"` menampilkan petunjuk login di terminal: jalankan `qwen`, lalu `/auth`, dan pilih model/provider di dalamnya (kredensial saja tidak cukup; Temuan Q0).
- `buildQwenModelSelectGroups` / `buildQwenThoughtOption` / `isQwenProvider` / `isQwenModelValue`: builder murni ke bentuk `ModelSelectGroup`/`ZCodeConfigOption` yang ada; satu grup (Qwen tidak melaporkan provider).
- Predikat mesin luar dan capability ada di [`external-engine`](../external-engine/CONTRACT.md), bukan di modul ini.

Invariant:

- Daftar model dibaca hanya dari base (lokal) services, tidak pernah dari workspace remote — binary `qwen` selalu lokal, sama seperti claude/opencode.
- `QwenModelList.source` (`qwen` | `needs-login` | `unavailable`) disimpan utuh di store; composer tidak membedakannya (keduanya tanpa grup), kartu Q13 yang menampilkan petunjuk login (`qwen` → `/auth`, pilih model/provider) untuk `needs-login`.
- Model dilaporkan apa adanya dari akun user (tidak ada hardcode daftar model); modelId opaque `<base>(<authType>)`.
- `qwenVisibleModels` absen = semua tampil; daftar kosong sah = semua tidak dicentang. Perubahan pertama di kartu menulis daftar eksplisit.
- Fungu tidak pernah membaca `~/.qwen/*` (kredensial/settings milik CLI user) dan tidak pernah menjalankan login — kartu hanya menampilkan petunjuk terminal.
