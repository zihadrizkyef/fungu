# qwen-cli-engine (UI)

Fungu: UI Qwen Code CLI ([spec](../../../../docs/fungu/qwen-cli.md), papan [Q12](../../../../docs/fungu/qwen-cli-tasks.md)). Grup "Qwen CLI" di pemilih model composer; kartu pengaturan (Q13) akan menyusul di modul ini.

- `useQwenComposerModels`: grup model composer dari `qwen-cli-service.getModels()` (satu store per instance service Host, stale-while-revalidate), difilter `qwenVisibleModels` (absen = semua tampil). Kosong bila sakelar `qwenCliEnabled` mati, Host tidak punya `qwen-cli-service` (Web, ponsel, remote), qwen tidak terpasang, atau belum login. Tanpa kontrol effort (capability `effort` = tidak, keputusan Q1).
- `useQwenModelReadiness`: kesiapan Qwen untuk gate composer (`combineExternalEngineReadiness`); sakelar mati = `missing`, tidak pernah dihitung sebagai sumber model.
- `buildQwenModelSelectGroups` / `isQwenProvider` / `isQwenModelValue`: builder murni ke bentuk `ModelSelectGroup` yang ada; satu grup (Qwen tidak melaporkan provider).
- Predikat mesin luar dan capability ada di [`external-engine`](../external-engine/CONTRACT.md), bukan di modul ini.

Invariant:

- Daftar model dibaca hanya dari base (lokal) services, tidak pernah dari workspace remote — binary `qwen` selalu lokal, sama seperti claude/opencode.
- `QwenModelList.source` (`qwen` | `needs-login` | `unavailable`) disimpan utuh di store; composer tidak membedakannya (keduanya tanpa grup), kartu Q13 yang menampilkan petunjuk login (`qwen` → `/auth`, pilih model/provider) untuk `needs-login`.
- Model dilaporkan apa adanya dari akun user (tidak ada hardcode daftar model); modelId opaque `<base>(<authType>)`.
