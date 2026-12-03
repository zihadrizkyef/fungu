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

| Capability | Arti | claude-cli | opencode-acp |
| --- | --- | --- | --- |
| `effort` | composer menampilkan kontrol effort/tingkat berpikir | ya | tidak |
| `steer` | input "arahkan" bisa masuk ke giliran yang berjalan | ya | tidak (diperlakukan antre) |
| `quota` | kuota langganan + lanjut otomatis saat kuota kembali | ya | tidak |
| `login` | Fungu menyediakan tombol login | ya | tidak |
| `autoTitle` | mesin membuat judul sesi | ya | tidak (fase D: ya) |
| `idleReap` | proses idle ditutup setelah 10 menit | ya | tidak (fase D: ya) |
| `retry` | giliran gagal bisa di-retry kanonik | tidak | tidak |

Mengubah nilai di tabel = perubahan perilaku; wajib memperbarui spec mesin terkait.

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

## Aturan untuk fitur baru (setelah refaktor)

1. Fitur yang tidak bergantung protokol ditulis di `external-engine/` (runtime) atau `packages/ui/src/external-engine/` (UI), dengan capability bila tidak semua mesin mendukung.
2. Join point UI/runtime tidak boleh membandingkan dengan providerId konkret; pakai registry/capability.
3. Adapter hanya menerjemahkan protokol. Bila adapter butuh cabang perilaku, itu tanda logikanya belum diangkat ke lapisan bersama.

## Pemilik status (tidak berubah)

Refaktor ini tidak memindahkan pemilik status: proses dan giliran tetap milik sesi engine per sesi Fungu; antrean milik controller + `createExternalPromptQueue`; event milik core (`appendEvent`); transkrip dan entry milik session store; sakelar milik AppSettings. Registry UI hanya berisi data statis, bukan status.

## Verifikasi

- Fase A–C: `pnpm typecheck`, `pnpm lint`, `pnpm architecture:check --changed`, dan tes bootstrap mesin (`pnpm --filter @zcode/bootstrap exec vitest run tests/<file>`) lolos tanpa mengubah ekspektasi tes. Perubahan UI: uji di Fungu Dev (`pnpm dev:desktop:queue`) bahwa grup Claude/opencode, effort, antrean, dan banner kuota tetap sama.
- Fase D: skenario penerimaan ditulis di spec mesin terkait sebelum kode.

## Status implementasi

Lihat [mesin-luar-agnostik-tasks.md](mesin-luar-agnostik-tasks.md).
