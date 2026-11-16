# Langganan Claude lewat Claude CLI (fork)

> Dokumen proyek lintas sesi untuk milestone **MC** di [TASKS.md](TASKS.md#mc--langganan-claude-lewat-claude-cli-sejak-k-81-2026-11-16).
> Dibuat 2026-11-16 oleh `S-2026-11-16-claude-rencanacli`. Keputusan arah: [K-81](KEPUTUSAN.md#k-81--langganan-claude-di-fork--runtime-claude-cli-yang-dipetakan-ke-protokol-v4).
> **Wajib dibaca** sebelum mengambil task T-204–T-225. Perbarui dokumen ini setiap kali task MC selesai: tabel pemetaan, status fitur, dan temuan baru.

## Tujuan

1. **Pengaturan → Model** punya sakelar **"Langganan Claude"** (nyala/mati).
2. Saat nyala, **pemilih model di composer** menampilkan grup "Claude (langganan)" yang **diambil dari CLI**, bukan ditulis di kode, karena model bisa bertambah kapan saja (K-38).
3. Chat yang memakai model itu dijalankan oleh **binary `claude` resmi milik user** sebagai backend. Fungu hanya menjadi tampilan depan.
4. Fitur Claude CLI **tersambung ke UI fork yang sudah ada**, bukan sekadar teks masuk dan keluar. Contohnya: kartu tool, dialog izin, todo/rencana, subagent, menu `/`, pemakaian, dan resume.

Konsep ini sudah jalan di Fungu legacy (`app/src/main/agent/claude/`, M3 di TASKS.md). Di fork, logikanya **di-port**, bukan disalin, dan UI-nya memakai komponen ZCode.

## Aturan yang tidak boleh dilanggar

- **K-03 / K-59:** hanya lewat binary `claude` yang tidak dimodifikasi dan sudah login oleh user sendiri.
  - Jangan ambil token, jangan membuat alur login sendiri, dan jangan memanggil API dengan kredensial langganan.
  - **Agent SDK dan ACP tidak dipakai saat runtime.** Tipe `sdk.d.ts` boleh dipakai sebagai acuan pengembangan saja.
- **Jangan pakai `--bare`**, karena opsi itu melewati login langganan.
- Login dilakukan oleh `claude auth login` milik user (pola legacy `login.ts`). Fungu hanya membaca tautan sign-in untuk tombol "Salin tautan".
- Fungu tidak membundel binary `claude`. Kalau binary tidak ada, tampilkan petunjuk pemasangan.
- Skema tabel upstream tidak diubah. Data milik Fungu masuk ke `meta_json` atau sidecar Fungu. Setiap berkas fork yang disentuh dicatat di [FORK.md](FORK.md).
- Uji selalu dengan `scripts/dev-desktop-isolated.ps1`, jangan pakai profil ZCode asli (T-201).

## Opsi arsitektur

Diputuskan final di **T-204** (spike). Usulan saat ini adalah **opsi B**.

| Opsi | Cara | Untung | Rugi |
|---|---|---|---|
| **A. Runtime di Host** | Layanan baru di `packages/services` men-spawn `claude` per chat, lalu memancarkan snapshot/delta v4 sendiri. `zcodeAgentService` memilih jalur ini kalau runtime sesi = `claude-cli`. | Tidak menyentuh `apps/zcode-cli`. | Proyeksi baris, penyimpanan pesan, antrean, broker interaksi, dan sinkron task harus ditulis ulang. Host berasumsi satu proses per `workspaceKey`. |
| **B. Backend sesi di zcode-cli** *(usulan)* | Di `apps/zcode-cli`, sesi ber-runtime `claude-cli` tidak menjalankan agent loop ZCode. Sebagai gantinya, `claude` di-spawn dan stream-json-nya diubah menjadi `SessionEvent` yang sama dengan runtime ZCode. | Proyeksi v4, session store SQLite, riwayat, broker izin, antrean, todo, dan sinkron task **dipakai ulang**. Patch-nya terkumpul di satu titik. | Perlu memahami kontrak `session-execution/contract.ts` dan `SessionEvent`. Jumlah berkas patch di CLI lebih banyak. |
| C. Terminal `claude` di chat | PTY interaktif. | Paling lengkap. | **Ditolak K-59**, karena UI sendiri adalah ciri Fungu. |
| D. Agent SDK / ACP (`claude-code-acp`) | Memakai SDK resmi. | Protokol rapi. | **Ditolak K-59**, karena aturan Anthropic melarang menyalurkan langganan lewat SDK. |

Jawaban T-204 (2026-11-16, dari kode; keputusan di [K-83](KEPUTUSAN.md#k-83--titik-sambung-claude-cli--backend-sesi-di-zcode-cli-opsi-b-dikonfirmasi-lewat-kode-t-204)):
- **Titik potong:** `apps/zcode-cli/packages/bootstrap/src/app/input-facade.ts` `sendInput` → `deps.runtime.admitPrompt` (baris 195–207). Satu sesi = satu `AgentRuntime` (`create-app.ts:857`), jadi cabang per sesi tidak membelah `agent-runtime.ts`. Belum ada cabang `claude-cli` di kode.
- **Proses:** satu `claude` per chat. Satu `zcode-cli` per workspace memegang banyak anak.
- **`session_id` Claude:** `tasks.meta_json` di Host. Dikirim ke CLI saat giliran dimulai. Dipastikan di T-209.
- **Riwayat:** dari session store SQLite CLI (`resumeFromStore`, `create-app.ts:583`). Impor `~/.claude` (`packages/services/src/session/claude-native/`) hanya baca-saja, cadangan.

**Bukti CLI berhasil** (2026-11-16, setelah user login ulang). Stream-json dengan prompt "halo" dibalas `claude-haiku-5-5` dengan teks dan `result` tanpa error. Tampilan di UI v4 belum diuji, karena runner dibuat di T-209.

## Peta titik sambung di fork

Hasil pemetaan 2026-11-16. Path relatif ke root repo.

**Pengaturan → Model**
- UI: `packages/ui/src/settings/ModelProviderSection.tsx` dan `packages/ui/src/settings/model-provider-section/*` (`Navigation`, `Detail`, `ApiKeyInput`, `ProviderStatusIndicator`, …).
- Hook: `packages/ui/src/hooks/useModelProviders.ts` dan `useProviderSettingsView.ts`.
- Layanan RPC: `packages/services/src/model-provider/providerFacadeServices.ts`, yang berisi `IProviderSettingsService` dan `IModelSelectionService`.
- Domain: `packages/provider/src/` (`config-service.ts`, `registry.ts`, `config/schema.ts`, `effective-model-selection.ts`).
- Disk: `packages/provider-node/src/`. Isinya `provider_config.json`, yang diteruskan ke CLI lewat `ZCODE_PERSONAL_PROVIDER_CONFIG_FILE`.

**Pemilih model di composer**
- `packages/ui/src/chat-input-toolbar/ComposerModelMenu.tsx`, `ComposerProviderMenu.tsx`, `modelSelection.ts`, dan `ThoughtLevelCycleControl.tsx`.
- `packages/ui/src/v4/composer/V4ComposerToolbar.tsx` memanggil `buildRegistryModelSelectGroups` dari `packages/ui/src/lib/modelSelectionGroups.ts`.
- Sumber datanya `useModelSelectionView.ts`, yang membaca `IModelSelectionService`.
- Pilihan per sesi disimpan di `sessionConfigStateSchema` (`packages/shared/src/zcode-protocol-v4/session-config.ts`).

**Eksekusi giliran**
- Di Host, `packages/services/src/zcode-agent/` (`zcodeAgentProcessManager.ts`, `zcodeAgentService.ts`) menjalankan satu `zcode-cli` per `workspaceKey` lewat stdio.
- Di CLI:
  - Protokol: `apps/zcode-cli/packages/bootstrap/src/zcode-protocol*/` (`v4-bridge.ts`, `interaction-broker.ts`, `product-projection.ts`, `event-normalizer.ts`, `session-execution/contract.ts`).
  - Loop agent: `apps/zcode-cli/packages/core/src/runtime/agent-runtime.ts` dan `agent/turn-machine.ts`.
  - Event internal: `apps/zcode-cli/packages/contracts/src/events/session.events.ts`.

**Skema yang dirender UI** (`packages/shared/src/zcode-protocol-v4/`)
- `rows.ts`: `UserInputRow`, `AssistantTextRow`, `ReasoningRow`, `ToolCallRow`, `SubagentRow`, `HookInvocationRow`, `TimelineMarkerRow`, dan lainnya.
- `snapshot.ts`: `PendingInteraction` (izin, input user, elicitation), `PlanState` (todo), `SubagentProjectionState`, `SessionUsageState`, `QueueState`.
- `command.ts`: `resolveInteraction` dan perintah antrean.

**Izin**
- Alurnya: `core/src/tool/executor/permission-flow.ts` → `interaction-broker.ts` → `PendingInteraction` jenis `permission` (opsi `allowOnce`/`allowAlways`/`deny`/`custom`).
- UI menampilkannya lewat `packages/ui/src/v4/V4InteractionDialogs.tsx` dan `PermissionDialog.tsx`.
- Jawaban user dikirim lewat `resolveInteraction`, yang ditangani `commands/handlers/interaction-background.ts`.

**Penyimpanan**
- Indeks task di Host: `packages/services/src/session/tasksDatabase/schema-v1.ts`, tabel `tasks` (sudah punya kolom `provider` dan `meta_json`).
- Pesan: session store CLI `apps/zcode-cli/packages/adapters/src/storage/session-store/sqlite-session-store.ts`.

**Yang tidak bisa dipakai ulang:** ACP sudah dipensiunkan upstream. Impor `~/.claude` hanya berupa riwayat baca-saja, dan kompatibilitas plugin marketplace hanya memproyeksikan berkas, tidak menjalankan `claude`.

## Cara memanggil CLI (acuan legacy, diverifikasi di 2.1.314–2.1.322)

```
claude -p --output-format stream-json --input-format stream-json --verbose
       --include-partial-messages --forward-subagent-text
       --permission-prompt-tool stdio
       [--resume <session_id>] [--model <nilai>] [--effort <level>] [--permission-mode <mode>]
```

- Satu pesan user = satu baris JSON di stdin. Prosesnya tetap hidup per chat, sehingga pesan bisa disisipkan (steer) dan server MCP sempat tersambung.
- **Daftar model dan perintah** didapat dengan mengirim `control_request` `initialize`. Balasannya berisi `models` (nilai `--model`, nama tampil, level effort) dan `commands` (perintah, skill, plugin). Lihat legacy `daftar-model.ts` dan `daftar-perintah.ts`. Hasilnya di-cache, dengan fallback ke alias `opus`/`sonnet`/`haiku`.
- **Izin:** `control_request` `can_use_tool` dijawab dengan `control_response` (`allow` + `updatedInput`/`updatedPermissions`, atau `deny`). Lihat legacy `izin-claude.ts` (K-48).
- **Login:** `claude auth status` untuk mengecek, `claude auth login` untuk login. Lihat legacy `login.ts`.
- **Hentikan:** bunuh pohon proses (`taskkill /T /F`), atau kirim `control_request` `interrupt` supaya proses tetap hidup.

## Pemetaan stream-json → protokol v4

Tabel ini dilengkapi di T-205. Kolom "Task" menunjukkan siapa yang mewujudkannya.

| Pesan CLI | Tujuan di fork | Task |
|---|---|---|
| `system/init` | `session_id` (untuk resume), model aktif, daftar tool | T-209, T-212 |
| `stream_event` text/thinking delta | `AssistantTextRow` / `ReasoningRow` bertahap | T-209 |
| `assistant` blok `text` / `thinking` | baris final | T-209 |
| `assistant` blok `tool_use` + `user` blok `tool_result` | `ToolCallRow` (tampilan dari `toolDisplay.ts`) | T-210 |
| `control_request` `can_use_tool` | `PendingInteraction` `permission` ↔ `resolveInteraction` | T-211 |
| `tool_use` `AskUserQuestion` | `PendingInteraction` user input | T-217 |
| `tool_use` `TodoWrite` | `PlanState` / `TodoPanel` | T-216 |
| `tool_use` `ExitPlanMode` | dialog persetujuan rencana | T-216 |
| `tool_use` `Task`/`Agent` + `parent_tool_use_id` | `SubagentRow` + drilldown | T-218 |
| `system/hook_started`, `hook_response` | `HookInvocationRow` | T-223 |
| `system/compact_boundary`, `api_retry` | `TimelineMarkerRow` | T-223 |
| `rate_limit_event` | kuota di `SessionUsageState` / popover kuota peta | T-219 |
| `result` | akhir giliran: status, biaya, token, `stop_reason` | T-209, T-219 |
| pesan yang belum dikenal | kartu cadangan yang rapi, bukan hilang | T-213 |

## Katalog fitur CLI → Fungu

Label: **MVP** (fase 1), **F2** (fase 2), **nanti**, **tidak** (bertentangan dengan aturan, atau sudah ditangani CLI sendiri).

| Fitur Claude CLI | Wujud di Fungu | Label | Task |
|---|---|---|---|
| Login langganan | status + tombol Login di pengaturan, kartu galat login di chat | MVP | T-206, T-213 |
| Daftar model | grup composer dari `initialize` | MVP | T-208 |
| Chat teks + thinking bertahap | baris v4 | MVP | T-209 |
| Tool (Read/Edit/Write/Bash/Grep/…) | kartu tool + diff | MVP | T-210 |
| Izin + mode izin (`default`/`acceptEdits`/`plan`/`bypassPermissions`/`auto`) | dialog izin + pemilih mode composer | MVP | T-211 |
| Resume sesi | `--resume`, riwayat bertahan | MVP | T-212 |
| Effort / thinking | `ThoughtLevelCycleControl` per model | F2 | T-214 |
| Perintah `/`, skill, plugin | menu `/` composer dari `initialize.commands` | F2 | T-215 |
| Todo + plan mode | `TodoPanel`, dialog rencana | F2 | T-216 |
| AskUserQuestion | dialog input user | F2 | T-217 |
| Subagent & tugas latar | `SubagentRow`, drilldown | F2 | T-218 |
| Biaya, token, konteks, kuota | indikator konteks + kuota | F2 | T-219 |
| Antrean, sisipkan (steer), interrupt | antrean composer upstream | F2 | T-220 |
| Lampiran gambar/berkas | lampiran composer upstream | F2 | T-221 |
| MCP (server user + elicitation) | status server, dialog elicitation | F2 | T-222 |
| Hook, compact, retry | baris hook / penanda timeline | F2 | T-223 |
| Judul chat otomatis | judul task dari Claude | F2 | T-224 |
| Checkpoint/rewind, fork sesi | aksi pesan upstream | nanti | T-225 |
| `/login`, `/model`, `/config`, `/clear` interaktif | diganti kendali Fungu | tidak | – |
| Pengaturan `~/.claude` (memori, settings.json) | dibaca CLI sendiri; editor terpisah bila diminta | nanti | – |

## Fase dan urutan

1. **Fase 0, fondasi:** T-204 (spike + keputusan titik sambung) dan T-205 (parser + tabel pemetaan + fixture).
2. **Fase 1, MVP** (chat Claude bisa dipakai sehari-hari): T-206 → T-207 → T-208 → T-209 → T-210 → T-211 → T-212 → T-213.
3. **Fase 2, fitur CLI:** T-214 sampai T-224. Urutannya bebas asal kolom "Butuh" terpenuhi. Kerjakan yang paling sering dipakai lebih dulu: effort, `/`, todo, subagent, pemakaian.
4. **Nanti:** T-225.

Perubahan UI (T-207, T-208, T-213, dan task F2 yang menambah tampilan) **wajib membuat mockup di `design/acuan/` lebih dulu**. Uji di tema terang dan gelap.

## Acuan port dari legacy

| Legacy (`app/src/main/agent/`) | Isi | Dipakai di |
|---|---|---|
| `claude/parser.ts` | parse baris NDJSON → event | T-205 |
| `claude/adapter.ts`, `pengelola-sesi.ts` | spawn, stdin/stdout, satu proses per chat, hentikan | T-209 |
| `claude/izin-claude.ts`, `izin.ts`, `mode-izin.ts` | jembatan izin stdio + saran "jangan tanya lagi" | T-211 |
| `claude/daftar-model.ts` | `initialize` → model + effort | T-208 |
| `claude/daftar-perintah.ts` | `initialize` → perintah/skill | T-215 |
| `claude/login.ts` | `claude auth status/login` | T-206 |
| `claude/judul.ts`, `judul-otomatis.ts` | judul otomatis | T-224 |
| `claude/env-custom.ts` | provider custom lewat Claude CLI (T-075) | di luar MC |

Dokumen legacy yang relevan: [ARSITEKTUR.md § Claude lewat CLI resmi](ARSITEKTUR.md#claude-lewat-cli-resmi), K-38, K-48, K-59.

## Catatan temuan

Tulis temuan baru di bawah ini dengan format `tanggal · sesi · temuan`.

- 2026-11-16 · S-2026-11-16-claude-titiksambung · spike "halo" lewat `claude -p` stream-json gagal dua kali dengan "Failed to authenticate: OAuth session expired and could not be refreshed" (exit 1, `is_error`). `claude auth status` sebelum spike `loggedIn: true` (sampai 2026-12-07), sesudahnya `loggedIn: false`, dengan atau tanpa variabel `CLAUDE_CODE_*` dihapus. Kemungkinan percobaan spike ikut memicu gagal refresh. Tidak ada token yang dibaca. **Perlu login ulang oleh user** (`claude auth login` di terminal sendiri). Untuk T-206: deteksi login harus menangani kasus "tadinya login, lalu kedaluwarsa". Untuk T-209: proses anak mewarisi variabel `CLAUDE_CODE_*` dari host desktop; bersihkan saat spawn.
- 2026-11-16 · S-2026-11-16-claude-titiksambung · setelah user login ulang, spike "halo" berhasil. `loginExpiresAt` kini 2026-12-14. Balasan datang sebagai `stream_event` (text delta), `assistant`, lalu `result` dengan `is_error: false`. Di baris pertama ada `system/hook_started` dan `hook_response` untuk `SessionStart`. Pemetaan ke v4 di tabel di atas.
- 2026-11-16 · S-2026-11-16-claude-rencanacli · `claude` di mesin dev = 2.1.322. Host fork berasumsi satu `zcode-cli` per `workspaceKey`. Tabel `session` di session store CLI tidak punya kolom provider/runtime, sehingga runtime harus dibawa lewat config sesi.
