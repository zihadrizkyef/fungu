# Mesin luar agnostik (Claude CLI dan opencode lewat satu jembatan)

> Fitur Fungu (refaktor arsitektur). Melanjutkan abstraksi `external-engine` yang sudah dipakai [Langganan Claude](claude-subscription.md) dan [opencode](opencode-subscription.md). Papan kerja: [mesin-luar-agnostik-tasks.md](mesin-luar-agnostik-tasks.md).

## Tujuan

Fitur mesin luar cukup ditulis **sekali** lalu berlaku untuk semua provider mesin luar (sekarang `claude-cli` dan `opencode-acp`). Mesin berikutnya cukup menulis adapter protokol dan mendaftarkannya. Selama refaktor ini perilaku yang terlihat user **tidak berubah**, kecuali di fase D yang memang menambah fitur dan punya spec sendiri.

## Kondisi awal (2026-12-04)

Yang sudah agnostik:

- Runtime: interface `ExternalEngine` / `ExternalEngineController` + registry (`apps/zcode-cli/packages/bootstrap/src/external-engine/contract.ts`). Join point (`input-facade`, stop, `resolveInteraction`, `switchCollaborationMode`) bertanya ke registry.
- Helper bersama: `createExternalPromptQueue`, `appendSegmentDelta`/`closeSegments`, `saveExternal*`, `selectMessagesAfterOwn`/`formatCatchUpEntries`, `read/writeEngineSessionEntry`, `isAllowAnswer`/`isRememberAnswer`.
- Host: gerbang kesiapan menerima `ExternalEngineReadinessSource[]` (`packages/services/src/zcode-agent/zcodeAgentService.ts`).

Yang belum agnostik (alasan refaktor):

1. **UI tanpa registry.** `isExternalEngineProvider` di UI adalah daftar tetap (`claude-cli || opencode`) dan tinggal di modul `opencode-engine` (`packages/ui/src/opencode-engine/opencodeComposerOptions.ts`). `V4ComposerToolbar.tsx` dan `SessionPane.tsx` mengimpor kedua modul provider dan bercabang per provider (effort, pemilihan grup). `useDraftModelReadinessGate.ts` punya cabang khusus Claude (`claudeSubscriptionEnabled`), sedangkan opencode lewat `externalEngineReadiness`. Tipe `ExternalEngineModelReadiness` didefinisikan dua kali (gerbang dan `useOpencodeComposerModels.ts`).
2. **File kembar di runtime.** `interactionBridge.ts`, `sessionResume.ts`, `contextCatchUp.ts`, dan tipe giliran (`claudeChatTurn.ts` / `opencodeTurn.ts`) ada di kedua engine dengan isi hampir sama. Catch-up opencode menulis literal `"claude-cli"`; catch-up Claude melabeli giliran opencode sebagai `Assistant (<model>)`, bukan `Assistant (opencode)`.
3. **Pemetaan stream ganda.** Setiap engine memetakan protokolnya langsung ke `SessionEvent` (`claudeChatStream.ts`, `opencodeStream.ts`), jadi aturan tool row, hasil tool, dan segmen teks diulang.
4. **Fitur hanya di Claude:** judul AI, proses idle 10 menit, kuota, subagent, konektor MCP, effort.

## Kondisi setelah refaktor (2026-12-04)

Fase A–D sudah dikerjakan di kode (papan: [mesin-luar-agnostik-tasks.md](mesin-luar-agnostik-tasks.md)). Yang sekarang generik:

| Area | Lokasi | Isi |
| --- | --- | --- |
| Registry UI | `packages/ui/src/external-engine/` | descriptor per mesin (providerId, capability), `isExternalEngineProvider`, `externalEngineHas`, `isExternalEngineModelValue`, tipe `ExternalEngineModelReadiness`, `combineExternalEngineReadiness` |
| Kesiapan model | `claude-subscription/useClaudeModelReadiness.ts`, `opencode-engine/` | `SessionPane` menggabung kesiapan semua sumber mesin luar; gerbang draft hanya menerima satu nilai |
| Interaction bridge | `external-engine/interactionBridge.ts` | `createEngineInteractionBridge(prefix)`; kedua engine memakai wrapper tipis |
| Session entry | `external-engine/sessionEntry.ts` | `readEngineSessionEntry`, `writeEngineSessionEntry`, `writeEngineModelSelection` |
| Catch-up | `external-engine/catchUp.ts` | `catchUpLabel` memakai `agentLabel` dari registry; tidak ada literal `"claude-cli"` di runtime opencode |
| Tipe giliran dasar | `external-engine/turn.ts` | `ExternalActiveTurn` |
| Siklus hidup tool | `external-engine/toolLifecycle.ts` | `startExternalTool`, `finishExternalTool`; dipakai Claude dan opencode |
| Penutup proses idle | `external-engine/idleReaper.ts` | `createIdleReaper`; aktif untuk Claude dan opencode (capability `idleReap`) |
| Judul sesi otomatis | `opencode-acp-runtime/opencodeStream.ts` | `session_info_update` opencode diteruskan ke `persistGeneratedTitle`, sekali per sesi Fungu (capability `autoTitle`) |

Yang sengaja tetap per mesin:

- Adapter protokol: proses, handshake, kirim prompt, batal, jawab izin, dan terjemahan stream.
- Fitur khusus Claude: kuota dan lanjut otomatis, login, subagent, konektor MCP.
- Sumber daftar level effort (Claude: daftar model CLI; ACP: `configOptions`) dan grup model (`useClaudeComposerModels`, `useOpencodeComposerModels`).

Yang belum selesai:

- Union `EngineEvent` belum ada; dari pemetaan stream hanya siklus hidup tool yang diangkat.
- Uji jendela jalur opencode ACP (tool + dialog izin, judul sesi, idle reap) belum selesai; kuota gratis opencode habis saat uji 2026-12-04. Status lengkap ada di Log papan (task Z).

## Model subagent dari prompt

Diperiksa 2026-12-22. Tool subagent di mesin luar milik CLI masing-masing, bukan tool `Agent` ZCode. Parameter `model` dari [C9](claude-sebagai-model.md#model-subagent-dari-prompt-c9) hanya berlaku untuk runtime ZCode (semua provider model, termasuk Claude Agent). Jembatan `external-engine/` **tidak** menambah routing model sendiri: CLI sudah menerimanya, dan lapisan kedua akan menjadi jalur ganda.

| Mesin | Cara memilih model | Bukti |
| --- | --- | --- |
| Claude CLI 2.1.354 | tool `Agent`, `model` (mis. `sonnet`) | uji `claude -p`: induk Haiku, subagent jalan di `claude-sonnet-5-6` |
| opencode v2.4.3 | tool `subagent`, `model` `providerID/modelID[#variant]` | uji `opencode run`: induk `deepseek-v4.1-flash-free`, sesi anak tercatat `big-pickle` |
| Qwen Code | tool agent, `model` berisi "grade" buatan user; hanya ada bila grade dikonfigurasi | sumber upstream `tools/agent/agent.ts` (tidak diuji, `qwen` tidak terpasang) |

Uji di atas memakai CLI langsung, bukan jendela Fungu. Profil `~/.zcode/agents` tidak dibaca mesin luar.

## Arsitektur sasaran

```
protokol claude (stream-json) ─► adapter Claude ───┐
                                                    ├─► helper bersama (segmen, tool, transkrip, ─► SessionEvent ─► core/projection
protokol opencode (ACP) ──────► adapter opencode ───┘   antrean, catch-up, resume, izin)
```

- **Adapter per mesin** (`claude-cli-runtime/`, `opencode-acp-runtime/`): proses, handshake, kirim prompt, batal, jawab izin, id resume, dan terjemahan protokol. Memakai helper bersama untuk menyusun `SessionEvent` segmen dan tool, tidak menyusunnya sendiri.
- **Lapisan bersama** (`external-engine/`): antrean, transkrip, catch-up, resume entry, interaction bridge, model-selection entry, siklus hidup tool, dan (fase D) helper fitur seperti idle reaper.
- **Capability**: setiap mesin menyatakan kemampuan statis. Fitur bersama menyala hanya untuk mesin yang menyatakannya.
- **UI registry** (`packages/ui/src/external-engine/`): descriptor statis per mesin (providerId, prefix nilai model, capability). Komponen bertanya ke registry, bukan ke `isClaudeCliProvider` / `isOpencodeProvider`.

### Capability (nama tetap, dipakai UI dan runtime)

| Capability | Arti | claude-cli | opencode-acp | qwen-cli |
| --- | --- | --- | --- | --- |
| `effort` | composer menampilkan kontrol effort/tingkat berpikir | ya | ya (per model: `effort` configOptions; lihat § Effort) | ya (Q15: `reasoning_effort` configOptions dipetakan lewat `set_config_option`; membatalkan keputusan Q1) |
| `steer` | input "arahkan" bisa masuk ke giliran yang berjalan | ya | tidak (diperlakukan antre) | tidak (diperlakukan antre) |
| `quota` | kuota langganan proaktif (polling akun) + lanjut otomatis saat kuota kembali | ya | tidak | tidak |
| `quotaReactive` | engine melaporkan kuota langganan hanya saat giliran ditolak karena kredit habis (`data.subscriptionQuota`); panel popover menampilkan status habis + waktu reset, tanpa persen/polling/lanjut-otomatis | tidak (memakai `quota`) | tidak | ya (Q16) |
| `login` | Fungu menyediakan tombol login | ya | tidak | tidak (login di terminal: `qwen` → `/auth` → pilih model/provider) |
| `autoTitle` | mesin membuat judul sesi | ya | ya (fase D2: judul dari `session_info_update`, lihat [session-title-ai.md](session-title-ai.md)) | ya dengan catatan: emitter `session_info_update` tidak teramati di 0.29.8 (probe Q0/Q7), jalur nyata = fallback judul dari prompt pertama |
| `idleReap` | proses idle ditutup setelah 10 menit | ya | ya (fase D1) | ya |
| `retry` | giliran gagal bisa di-retry kanonik | tidak | tidak | tidak |

Mengubah nilai di tabel = perubahan perilaku; wajib memperbarui spec mesin terkait.

### Effort (capability `effort`)

Satu aturan untuk semua mesin; yang berbeda hanya sumber daftar levelnya.

- **Level selalu dari engine**, tidak pernah ditulis di kode. Model tanpa level tidak menampilkan kontrol.
- **UI**: `buildEngineThoughtOption` (`external-engine/thoughtOption.ts`). Pilihan yang tidak ada di daftar model aktif tampil sebagai default mesin (Claude `medium`, Qwen `medium`, opencode `default`), atau level pertama.
- **Runtime ACP** (opencode, Qwen): `acp-engine` membaca opsi berkategori `thought_level` (`readAcpThoughtLevel`, `shared/acp`) dan mengirim `session/set_config_option` setelah model dan mode, hanya bila pilihan user ditawarkan model aktif dan berbeda dari nilai sekarang. Descriptor tidak perlu hook apa pun.
- **Claude CLI**: protokol sendiri (`--effort`, `apply_flag_settings.effortLevel`).
- **Mesin ACP baru**: cukup deklarasikan capability `effort` di registry dan isi daftar level model di UI.

Skenario penerimaan:

1. Pilih model opencode yang punya effort → composer menampilkan level dari opencode, bawaan `default` di ujung paling rendah slider.
2. Pilih level lalu kirim → sesi opencode memakai level itu.
3. Ganti ke model opencode tanpa effort → kontrol hilang; giliran tetap jalan.
4. Level lama tidak ditawarkan model baru → dilewati, giliran tidak gagal.

### Siklus hidup tool bersama (fase C)

Iterasi ini **tidak** membuat union event baru. Yang diangkat ke `external-engine/toolLifecycle.ts` adalah bagian yang hari ini identik di `claudeChatStream.ts` dan `opencodeStream.ts`: memancarkan `SessionEvent` untuk satu tool.

```ts
/** Bagian record tool yang dibutuhkan helper; record milik engine boleh menambah field. */
interface ExternalToolRecord {
  partId: PartId;
  startedAt: number;
  tool: string;                    // nama tool Fungu (Read, Bash, Edit, ...)
  input: Record<string, unknown>;
  emitted?: boolean;               // Scheduled/Started sudah dipancarkan
  finished?: boolean;              // ToolCallResult sudah dipancarkan
}

interface ExternalToolPort<T> {
  emit(turn: T, type: SessionEventType, payload: unknown): void;
  persist(task: () => Promise<void>, what: string): void;
  saveToolPart(turn: T, key: string, status: "pending" | "completed" | "error", output?: string): Promise<void>;
}

/** Scheduled + Started sekali per tool, lalu baris pending disimpan. No-op bila `emitted`. */
function startExternalTool<T extends { assistantMessageId: MessageId; toolCallCount: number }>(
  port: ExternalToolPort<T>, turn: T, key: string, record: ExternalToolRecord, readOnly: boolean): void;

/** ToolCallResult sekali per tool (error.message = 500 karakter pertama bila gagal), lalu baris disimpan. No-op bila `finished`. */
function finishExternalTool<T>(
  port: ExternalToolPort<T>, turn: T, key: string, record: ExternalToolRecord, success: boolean, content: string): void;
```

Aturan:

- Urutan dan isi payload sama persis dengan kode hari ini (lihat `ensureToolStarted`/`finishTool` di `opencodeStream.ts` dan `handleClaudeToolUse`/`handleClaudeToolResult` di `claudeChatStream.ts`).
- Teks default kegagalan tetap milik adapter: opencode mengirim `"Tool failed"` bila teks kosong, Claude tidak. Helper tidak menambah default.
- Hook khusus mesin (subagent Claude, normalisasi nama tool opencode, kapan tool dianggap siap) tetap di adapter, dipanggil sebelum/sesudah helper.
- Usage, `ModelComplete`, `TurnComplete`, dan galat tetap milik sesi engine.

Union `EngineEvent` penuh (adapter hanya menghasilkan event, satu mapper menyusun semua `SessionEvent`) dicatat sebagai langkah lanjutan di papan kerja, dikerjakan hanya setelah fase C selesai dan bila masih ada duplikasi berarti.

### Penutup proses idle bersama (fase D1)

Fitur `idleReap`. Claude dan opencode sama-sama menutup proses yang menganggur 10 menit; logikanya hidup di `external-engine/idleReaper.ts` dan tidak menyebut providerId. Perilaku produk per mesin ada di [Langganan Claude § Proses idle](claude-subscription.md) dan [opencode § 2](opencode-subscription.md). Adapter boleh menambahkan pekerjaan background ke `isQuiet` (Claude: task background dari stream `background_tasks_changed`, lihat [claude-subscription.md](claude-subscription.md#pekerjaan-background-menahan-penutupan)).

```ts
interface IdleReaperDeps {
  /** Produksi 10 menit (`CLAUDE_IDLE_PROCESS_TIMEOUT_MS`, `OPENCODE_IDLE_PROCESS_TIMEOUT_MS`). Seam tes saja. */
  timeoutMs: number;
  /** Gate admission milik controller; tugas reap berjalan di dalamnya. */
  serialize: <T>(task: () => Promise<T>) => Promise<T>;
  /** `true` = tidak ada giliran berjalan maupun antrean; boleh ditutup. */
  isQuiet(): boolean;
  /** Selesai saat proses tenang; dipakai untuk menghitung ulang bila belum boleh ditutup. */
  waitQuiesced(): Promise<unknown>;
  /** Menutup proses. No-op bila tidak ada proses hidup (tidak menghitung ulang). */
  close(): Promise<void>;
}
interface IdleReaper {
  /** Mengulang hitungan dari nol (setelah giliran selesai). */
  arm(): void;
  /** Membatalkan hitungan (saat admission dan `close()` controller). */
  clear(): void;
}
```

Aturan:

- `arm()` membatalkan timer lama, lalu memasang timer `unref` yang memanggil `serialize(reap)`.
- `reap`: bila `!isQuiet()`, tunda dengan `waitQuiesced().then(arm, arm)` (proses tidak dibunuh di tengah giliran). Bila tenang, panggil `close()`.
- Controller menjaga: `arm()` dipanggil setelah setiap giliran yang dimulai selesai; `clear()` sebelum setiap giliran dimulai (admission maupun drain) dan di `close()`.
- Helper tidak mencatat log dan tidak tahu cara menutup proses; keduanya milik controller (`close` callback), sehingga log hanya muncul bila proses benar-benar ditutup.
- Setelah ditutup, admission berikutnya membuka sesi baru lewat jalur resume yang sudah ada (`--resume` / `session/load`); helper tidak menyimpan status konteks.

Skenario penerimaan:

1. Giliran berjalan melewati batas idle → proses tetap hidup.
2. Giliran selesai dan diam sampai batas → proses ditutup; prompt berikutnya memakai id resume tersimpan.
3. Prompt baru tiba saat timer hampir habis → timer dibatalkan, proses tidak ditutup di tengah giliran.
4. `close()` controller membatalkan timer; tidak ada penutupan tertunda setelah sesi ditutup.

## Aturan untuk fitur baru (setelah refaktor)

1. **Satu jembatan, dua mesin.** Claude dan opencode dipanggil lewat satu jembatan yang sama; jangan membuat jalur kedua untuk salah satu mesin. Setiap fitur mesin luar baru ditulis sekali di lapisan bersama dan diperiksa untuk kedua CLI.
2. Fitur yang tidak bergantung protokol ditulis di `external-engine/` (runtime) atau `packages/ui/src/external-engine/` (UI), dengan capability bila tidak semua mesin mendukung.
3. Bila fitur memang hanya untuk satu mesin, nyatakan lewat capability di tabel Capability beserta alasannya di spec mesin terkait — bukan cabang providerId di kode bersama.
4. Join point UI/runtime tidak boleh membandingkan dengan providerId konkret; pakai registry/capability.
5. Adapter hanya menerjemahkan protokol. Bila adapter butuh cabang perilaku, itu tanda logikanya belum diangkat ke lapisan bersama.

## Pemilik status (tidak berubah)

Refaktor ini tidak memindahkan pemilik status: proses dan giliran tetap milik sesi engine per sesi Fungu; antrean milik controller + `createExternalPromptQueue`; event milik core (`appendEvent`); transkrip dan entry milik session store; sakelar milik AppSettings. Registry UI hanya berisi data statis, bukan status.

## Verifikasi

- Fase A–C: `pnpm typecheck`, `pnpm lint`, `pnpm architecture:check --changed`, dan tes bootstrap mesin (`pnpm --filter @zcode/bootstrap exec vitest run tests/<file>`) lolos tanpa mengubah ekspektasi tes. Perubahan UI: uji di Fungu Dev (`pnpm dev:desktop:queue`) bahwa grup Claude/opencode, effort, antrean, dan banner kuota tetap sama.
- Fase D: skenario penerimaan ditulis di spec mesin terkait sebelum kode.

## Status implementasi

Lihat [mesin-luar-agnostik-tasks.md](mesin-luar-agnostik-tasks.md).
