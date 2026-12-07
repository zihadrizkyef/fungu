# Rencana kerja: mesin luar agnostik

> Papan progres lintas sesi untuk [mesin-luar-agnostik.md](mesin-luar-agnostik.md). File ini **satu-satunya sumber status**. Setiap agen membaca file ini dan spec-nya dulu, mengerjakan **satu task**, lalu memperbarui status dan Log di sini sebelum selesai.
>
> Task ditulis agar bisa dikerjakan model kecil (Haiku, DeepSeek Flash). Ikuti langkahnya apa adanya. Bila langkah tidak cocok dengan kode (nama file/fungsi berbeda), **berhenti dan tandai `blocked`**, jangan menebak.

## Aturan untuk agen

1. Pilih task teratas berstatus `todo` yang semua dependensinya `done`. Ubah statusnya jadi `in-progress (tgl, nama sesi/laptop)`, commit kecil, dan `git push` supaya sesi lain tidak mengambil task yang sama.
2. Kerjakan **hanya** cakupan task itu. Temuan lain: tulis di **Catatan terbuka**.
3. **Fase A–C tidak boleh mengubah perilaku.** Jangan mengubah ekspektasi tes yang sudah ada. Bila tes lama gagal setelah perubahanmu, perubahanmulah yang salah.
4. Persiapan sekali per worktree: bila `node_modules` belum ada, jalankan `pnpm install`. Lalu `node scripts/check-workspace-freshness.mjs`.
5. Sebelum commit kode: `pnpm typecheck`, `pnpm lint`, `pnpm architecture:check --changed`, ditambah tes yang disebut di task. Laporkan hasil sebenarnya di Log.
6. Tes bootstrap dijalankan dari root repo: `pnpm --filter @zcode/bootstrap exec vitest run tests/<file>`. Jangan menjalankan tes `*-real-*` (`claude-cli-real-quota.test.ts`, `opencode-real-probe.test.ts`): tes itu butuh binary dan akun asli.
7. Ikuti AGENTS.md: tanpa unit test App baru (tes bootstrap/CLI boleh), logger yang benar, bila menambah komentar pakai Bahasa Indonesia atau Mandarin. Jangan mengganti nama `@zcode/*`/`ZCODE_*`.
8. Selesai: status `done`, isi baris Log (tanggal, commit, penyimpangan, catatan untuk task berikutnya), commit, lalu `git push` ke `main` (push cepat; cek lengkap pre-push hanya bila user memintanya).
9. Buntu: status `blocked`, tulis alasannya di Log, commit + push, berhenti. Jangan menambal dengan bypass atau `--no-verify`.
10. Uji jendela nyata (hanya task yang memintanya) lewat `pnpm dev:desktop:queue`, cek tema terang dan gelap.

## Ringkasan status

| ID | Task | Status | Bergantung | Risiko |
| --- | --- | --- | --- | --- |
| A1 | Modul UI `external-engine`: registry descriptor + predicate | done | - | rendah |
| A2 | Toolbar composer memakai registry (effort, pilih grup) | done | A1 | sedang |
| A3 | Gerbang kesiapan draft tanpa cabang Claude | done | A1 | sedang |
| B1 | Interaction bridge generik | done | - | rendah |
| B2 | Entry resume + model-selection generik | done | - | rendah |
| B3 | Catch-up generik + label agen dari registry | done | B1 | sedang |
| B4 | Tipe giliran dasar bersama | done | - | rendah |
| C1 | Helper siklus hidup tool (`toolLifecycle.ts`) + tes | done | B4 | sedang |
| C2 | opencode memakai helper tool | done | C1 | sedang |
| C3 | Claude memakai helper tool | done | C1 | tinggi |
| D1 | (fitur) Penutup proses idle generik, aktif juga untuk opencode | done | C2, C3 | sedang |
| D2 | (fitur) Judul sesi opencode dari `session_info_update` | done | B3 | sedang |
| Z | Uji penerimaan di Fungu Dev + rapikan dokumen | done (2026-12-07; sisa opencode ACP, idle reap, dan A3(b) sudah diuji) | A2, A3, C3 | rendah |

Paralel: fase A (UI) boleh jalan bersamaan dengan fase B/C (runtime) di worktree berbeda. Di dalam fase B/C kerjakan **berurutan** (file yang disentuh tumpang tindih). Fase D mengubah perilaku: mulai **hanya bila user memintanya**.

---

## A1 — Modul UI `external-engine`

**Status:** done (2026-12-04, subagen)

**Tujuan:** satu tempat di UI yang tahu daftar mesin luar dan capability-nya. Belum ada perubahan perilaku.

**File baru** di `packages/ui/src/external-engine/` (ikuti pola `packages/ui/src/opencode-engine/`):

- `contract.ts`:
  ```ts
  import { CLAUDE_CLI_PROVIDER_ID } from "@zcode/shared/claude-cli";
  import { OPENCODE_PROVIDER_ID } from "@zcode/shared/opencode";

  export type ExternalEngineCapability = "effort" | "steer" | "quota" | "login" | "autoTitle" | "idleReap" | "retry";
  /** Kesiapan model dari mesin luar; `checking` berarti daftar model masih dibaca. */
  export type ExternalEngineModelReadiness = "checking" | "ready" | "missing";
  export interface ExternalEngineUiDescriptor {
    providerId: string;
    capabilities: ReadonlySet<ExternalEngineCapability>;
  }
  ```
  Cek dulu nama konstanta providerId yang benar di `packages/shared/src/claude-cli/contract.ts` dan `packages/shared/src/opencode/contract.ts` (grep `PROVIDER_ID`).
- `registry.ts`: array konstan `EXTERNAL_ENGINE_UI_DESCRIPTORS` berisi dua descriptor dengan capability persis seperti tabel Capability di spec (claude: `effort`, `steer`, `quota`, `login`, `autoTitle`, `idleReap`; opencode: kosong). Fungsi:
  - `getExternalEngineDescriptor(providerId: string | null | undefined): ExternalEngineUiDescriptor | undefined`
  - `isExternalEngineProvider(providerId: string | null | undefined): boolean`
  - `externalEngineHas(providerId: string | null | undefined, capability: ExternalEngineCapability): boolean` (`false` untuk provider bukan mesin luar)
  - `isExternalEngineModelValue(value: string): boolean`: `isExternalEngineProvider(decodeCustomModelValue(value)?.providerId)`. Impor `decodeCustomModelValue` dari `@/lib/zcodeCustomModelValue.js` (lihat cara impornya di `opencodeComposerOptions.ts`).
- `index.ts`: ekspor semua yang di atas.
- `module.ts`, `contract.example.ts`, `CONTRACT.md`: tiru bentuk di `opencode-engine/`. Id modul `external-engine-ui`, `requires: ["claude-cli", "opencode", "shared", "ui"]`.

**Ubah:**

- `architecture-policy.yaml`: tambah entri `external-engine-ui` (root `packages/ui/src/external-engine`, `requires` sama dengan `module.ts`, publicEntrypoints `index.ts` dan `contract.ts`, `layers: ui: .`, `owner: conversation`) tepat sebelum entri `opencode-engine`. Tambahkan `external-engine-ui` ke `requires` milik modul `opencode-engine` (dan juga di `opencode-engine/module.ts`).
- `packages/ui/src/opencode-engine/opencodeComposerOptions.ts`: hapus fungsi `isExternalEngineProvider` beserta impor yang jadi tak terpakai. Hapus ekspornya dari `opencode-engine/index.ts`. Ganti definisi tipe `ExternalEngineModelReadiness` di `useOpencodeComposerModels.ts` dengan `import type { ExternalEngineModelReadiness } from "@/external-engine/index.js"` lalu re-export tipe itu dari `opencode-engine/index.ts` seperti sekarang (supaya importir lama tetap jalan).
- Semua importir `isExternalEngineProvider` dari `@/opencode-engine/index.js` diganti ke `@/external-engine/index.js`: `v4/ConversationQueuePanel.tsx`, `v4/SessionPane.tsx`, `v4/composer/composerSubmissionConfig.ts`, `v4/composer/useDraftConfigControl.ts`, `v4/composer/V4ComposerToolbar.tsx`. Cek dengan `grep -rn "isExternalEngineProvider" packages/ui/src`.
- `packages/ui/src/v4/composer/useDraftModelReadinessGate.ts`: hapus definisi lokal `ExternalEngineModelReadiness`, impor dari `@/external-engine/index.js`, lalu re-export (`export type { ExternalEngineModelReadiness }`) bila ada file lain yang mengimpornya dari gerbang (cek dengan grep).
- Perbarui `packages/ui/src/opencode-engine/CONTRACT.md`: hapus poin `isExternalEngineProvider`, tambahkan rujukan ke `external-engine`.

**Selesai bila:** typecheck, lint, architecture check lolos; `grep -rn "isExternalEngineProvider" packages/ui/src/opencode-engine` kosong; tidak ada perubahan perilaku (tidak perlu uji jendela).

## A2 — Toolbar composer memakai registry

**Status:** done (2026-12-04; uji jendela belum dilakukan, masuk ke task Z)

**Tujuan:** `V4ComposerToolbar.tsx` tidak lagi bercabang per provider untuk effort dan pemilihan grup.

**Ubah `packages/ui/src/v4/composer/V4ComposerToolbar.tsx`:**

1. Blok `thoughtOption` (cari `if (isClaudeCliProvider(effectiveConfig.provider)) return claudeThoughtOption;`). Ganti dua cabang provider dengan:
   ```ts
   if (isExternalEngineProvider(effectiveConfig.provider)) {
     // Fungu: effort mesin luar hanya untuk mesin dengan capability `effort` (docs/fungu/mesin-luar-agnostik.md).
     return externalEngineHas(effectiveConfig.provider, "effort") ? claudeThoughtOption : null;
   }
   ```
   (Saat ini hanya Claude yang punya `effort`, jadi hasilnya sama.)
2. Di `onSelect` grup (cari `isClaudeCliModelValue(group.items[0]?.value ?? "") ||`): ganti kedua pemanggilan dengan satu `isExternalEngineModelValue(group.items[0]?.value ?? "")`.
3. Prop `claudeQuota` (cari `isClaudeCliProvider(effectiveConfig?.provider)`): ganti dengan `externalEngineHas(effectiveConfig?.provider, "quota")`.
4. Hapus impor yang jadi tidak terpakai (`isClaudeCliModelValue`, `isOpencodeModelValue`, `isOpencodeProvider`, mungkin `isClaudeCliProvider`). `useClaudeComposerModels` dan `useOpencodeComposerModels` **tetap** (keduanya membangun grup model, itu memang per mesin).

**Selesai bila:** typecheck, lint lolos (cek tidak ada diagnosa `react/exhaustive-deps` baru di file ini); uji jendela di Fungu Dev: pilih model Claude → kontrol effort muncul dan bisa diganti; pilih model opencode → effort hilang; pindah grup Claude ↔ opencode ↔ provider ZCode memilih model dengan benar; popover kuota hanya tampil di sesi Claude.

## A3 — Gerbang kesiapan draft tanpa cabang Claude

**Status:** done (2026-12-04; uji jendela belum dilakukan, skenario (a)–(c) masuk ke task Z)

**Tujuan:** `useDraftModelReadinessGate.ts` hanya menerima satu `externalEngineReadiness` generik; Claude menyuplai kesiapannya lewat hook seperti opencode.

**Langkah:**

1. Baru: `packages/ui/src/claude-subscription/useClaudeModelReadiness.ts`:
   ```ts
   /** Kesiapan Claude sebagai sumber model mesin luar: sakelar langganan hidup dan workspace lokal. */
   export function useClaudeModelReadiness(params: { workspaceIdentity?: string }): ExternalEngineModelReadiness
   ```
   Isinya pindahan logika `claudeSubscriptionReady` dari gerbang: `useSettings({ services: useBaseWorkspaceServices() })`, lalu `"ready"` bila `settings?.claudeSubscriptionEnabled === true && !isRemoteWorkspaceIdentity(workspaceIdentity ?? "")`, selain itu `"missing"`. Salin impor yang sama dengan yang dipakai gerbang. Ekspor dari `claude-subscription/index.ts`. Tambah `external-engine-ui` ke `requires` modul `claude-subscription` (YAML + `module.ts`).
2. Baru: `packages/ui/src/external-engine/combineReadiness.ts` (ekspor dari index): `combineExternalEngineReadiness(values: readonly ExternalEngineModelReadiness[]): ExternalEngineModelReadiness` → `"ready"` bila ada yang ready, else `"checking"` bila ada yang checking, else `"missing"`.
3. `packages/ui/src/v4/SessionPane.tsx` (sekitar `const opencodeModelReadiness = useOpencodeModelReadiness();`): tambah `const claudeModelReadiness = useClaudeModelReadiness({ workspaceIdentity });`, lalu `const externalEngineReadiness = useMemo(() => combineExternalEngineReadiness([claudeModelReadiness, opencodeModelReadiness]), [claudeModelReadiness, opencodeModelReadiness]);` dan kirim `externalEngineReadiness` ke `useDraftModelReadinessGate`. Periksa variabel `workspaceIdentity` memang tersedia di scope itu (dipakai di argumen gerbang yang sama).
4. `useDraftModelReadinessGate.ts`: hapus `useSettings`/`claudeSubscriptionReady` dan impor yang jadi tak terpakai; `enabled` menjadi `sessionId === null && isZCodeAgentProvider(displayProvider) && !externalEngineReady`. Perbarui komentar JSDoc parameter (`saat ini Claude dan opencode`).
5. **Jangan ubah `Root.tsx`** (dinding login hanya memakai opencode hari ini; menambah Claude = perubahan perilaku). Tulis di Catatan terbuka bahwa Root belum memakai gabungan.
6. Perbarui `docs/fungu/opencode-subscription.md` §9 kalimat "Saat ini sumber mesin luar terdiri dari..." agar menyebut bahwa Claude kini masuk lewat `useClaudeModelReadiness` dan gerbang tidak lagi membaca `claudeSubscriptionEnabled`.

**Selesai bila:** typecheck, lint (tanpa diagnosa hooks baru), architecture check lolos; uji jendela: (a) registry kosong + Claude aktif → draft baru bisa langsung kirim, tanpa banner "tambah provider"; (b) registry kosong + hanya opencode aktif → sama; (c) registry kosong, Claude dan opencode mati → banner onboarding muncul. Bila menyiapkan (a)–(c) tidak mungkin di laptop ini, tulis di Log bagian mana yang tidak diuji.

## B1 — Interaction bridge generik

**Status:** done (2026-12-04; `ClaudeInteractionAnswer` = `ExternalEngineInteractionAnswer`, jadi tidak ada blokir)

**Tujuan:** `claude-cli-runtime/interactionBridge.ts` dan `opencode-acp-runtime/interactionBridge.ts` hampir identik; pindahkan ke satu factory.

**Langkah:**

1. Baca kedua file sampai habis dan catat perbedaannya (prefix interaksi, tipe jawaban, nama fungsi). Bila ada perilaku yang hanya ada di satu file (selain nama), **tetap pertahankan** lewat parameter atau biarkan di file engine.
2. Baru: `apps/zcode-cli/packages/bootstrap/src/external-engine/interactionBridge.ts`:
   ```ts
   export interface EngineInteractionBridge {
     registerInteraction(interactionId: string, responder: (answer: ExternalEngineInteractionAnswer) => void): () => void;
     resolveInteraction(interactionId: string, answer: ExternalEngineInteractionAnswer): boolean;
     registerStop(sessionId: SessionId, stop: () => void): () => void;
     stopTurn(sessionId: SessionId): boolean;
     registerModeSync(sessionId: SessionId, sync: (mode: string) => void): () => void;
     syncLivePermissionMode(sessionId: SessionId, mode: string): boolean;
   }
   export function createEngineInteractionBridge(interactionPrefix: string): EngineInteractionBridge
   ```
   Isi fungsinya disalin dari implementasi sekarang (Map per instance, bukan global modul). Ekspor dari `external-engine/index.ts`.
3. Kedua file `interactionBridge.ts` engine menjadi tipis: `const bridge = createEngineInteractionBridge(CLAUDE_INTERACTION_PREFIX);` lalu ekspor nama lama sebagai alias (`export const registerClaudeInteraction = bridge.registerInteraction;` dst.), supaya pemanggil lain tidak perlu diubah. Untuk Claude: `ClaudeInteractionAnswer` harus kompatibel dengan `ExternalEngineInteractionAnswer`; bila tidak, berhenti dan tandai `blocked`.
4. Perbarui `external-engine/CONTRACT.md` (daftar helper).

**Tes:** `claude-chat-permission-grant.test.ts`, `claude-chat-permission-cancel.test.ts`, `claude-cli-permission-mode.test.ts`, `claude-chat-admission.test.ts`, `opencode-acp-runtime.test.ts`.

**Selesai bila:** typecheck, lint, architecture check, dan tes di atas lolos.

## B2 — Entry resume + model-selection generik

**Status:** done (2026-12-04; `claude-chat-admission` 3 timeout pre-existing, sama seperti B1)

**Tujuan:** `sessionResume.ts` kedua engine memakai helper yang sama.

**Langkah:**

1. `claude-cli-runtime/sessionResume.ts`: `readStoredClaudeSession` diganti agar memanggil `readEngineSessionEntry(store, sessionId, CLAUDE_SESSION_ENTRY_TYPE, isStored)` (contoh persis ada di `opencode-acp-runtime/sessionResume.ts`). `readEngineSessionEntry` mensyaratkan tipe ber-index signature, jadi tambahkan `[key: string]: unknown;` ke `StoredClaudeSession` (sama seperti `StoredOpencodeSession`). Pastikan perilaku saat galat tetap `null` (cek implementasi `external-engine/sessionEntry.ts`; bila `readEngineSessionEntry` tidak menelan galat seperti kode Claude sekarang, berhenti dan tandai `blocked`). Cari penulis entry Claude (`grep -rn "CLAUDE_SESSION_ENTRY_TYPE" apps/zcode-cli/packages/bootstrap/src`) dan pakai `writeEngineSessionEntry` bila bentuknya sama.
2. Baru di `external-engine/sessionEntry.ts`: `writeEngineModelSelection(store, sessionId, providerId, selection: { modelId: string; effort?: string | null })`, isinya disalin dari `writeClaudeModelSelection` dengan `CLAUDE_CLI_PROVIDER_ID` diganti parameter `providerId`. Bandingkan dulu dengan `writeOpencodeModelSelection`; bila keduanya berbeda selain providerId/effort, pertahankan perbedaannya lewat parameter opsional.
3. `writeClaudeModelSelection` dan `writeOpencodeModelSelection` menjadi pembungkus satu baris yang memanggil helper baru (nama lama tetap ada). Komentar bug lama (`Bug 根因`) dipindah ke helper, di file engine cukup rujukan.
4. Perbarui `external-engine/CONTRACT.md`.

**Tes:** `claude-chat-model-persistence.test.ts`, `opencode-model-persistence.test.ts`, `opencode-acp-runtime.test.ts`, `claude-chat-admission.test.ts`.

**Selesai bila:** typecheck, lint, architecture check, tes di atas lolos.

## B3 — Catch-up generik + label agen dari registry

**Status:** done (2026-12-04; `claude-chat-admission` 3 timeout pre-existing, sama seperti B1 dan B2)

**Tujuan:** tidak ada literal `"claude-cli"` di runtime opencode; label "Assistant (Claude)" / "Assistant (opencode)" diambil dari registry; kedua `contextCatchUp.ts` memakai satu helper.

**Langkah:**

1. `external-engine/contract.ts`: tambah ke `ExternalEngine` dua field wajib: `readonly agentName: string;` (nilai `info.agent` di pesan tersimpan) dan `readonly agentLabel: string;` (mis. `"Claude"`, `"opencode"`). Isi di `claude-cli-runtime/engine.ts` (`CLAUDE_CLI_AGENT_NAME`, `"Claude"`) dan `opencode-acp-runtime/engine.ts` (`OPENCODE_AGENT_NAME`, `"opencode"`). Perbarui `contract.example.ts` bila ada objek `ExternalEngine` di sana, dan semua objek `ExternalEngine` di `tests/` (grep `ExternalEngine =` atau `inlineArtifactAttachments:`).
2. `external-engine/registry.ts`: tambah `externalEngineLabelForAgent(agentName: string | undefined): string | undefined` yang mencari engine terdaftar dengan `agentName` itu.
3. `external-engine/catchUp.ts`: tambah `catchUpLabel(message: MessageWithParts): string` dengan urutan: user → label user yang sama dengan sekarang; assistant dengan engine terdaftar → `Assistant (<agentLabel>)`; selain itu `Assistant (<model>)` atau `Assistant` (salin logika dari kedua `contextCatchUp.ts`; lihat label user yang dipakai di sana).
4. Kedua `contextCatchUp.ts` memakai `catchUpLabel` dan menghapus fungsi label lokal + literal `"claude-cli"`. Logika "pesan mana yang milik engine" tetap per engine (memakai `agentName` masing-masing).
5. **Perubahan kecil yang disengaja:** catch-up Claude kini melabeli giliran opencode `Assistant (opencode)` (sebelumnya `Assistant (<model>)`). Catat di `docs/fungu/claude-subscription.md` §6 satu kalimat. Bila tes `claude-cli-context-catch-up.test.ts` memeriksa label pesan dari mesin lain dan gagal karena ini saja, perbarui ekspektasi **hanya untuk label itu** dan sebutkan di Log.

**Tes:** `claude-cli-context-catch-up.test.ts`, `opencode-acp-runtime.test.ts`, `claude-chat-admission.test.ts`.

**Selesai bila:** typecheck, lint, architecture check, tes lolos; `grep -rn '"claude-cli"' apps/zcode-cli/packages/bootstrap/src/opencode-acp-runtime` kosong.

## B4 — Tipe giliran dasar bersama

**Status:** done (2026-12-04; `ExternalActiveTurn` di `external-engine/turn.ts`, `ActiveTurn` dan `OpencodeActiveTurn` memakainya; tes claude-chat-title dan claude-chat-transcript-anchor juga gagal di HEAD, lihat Log)

**Tujuan:** `ActiveTurn` (Claude) dan `OpencodeActiveTurn` berbagi tipe dasar.

**Langkah:**

1. Baru `external-engine/turn.ts` (ekspor dari index):
   ```ts
   export interface ExternalActiveTurn {
     turnId: TurnId; inputId?: string; queryId: QueryId;
     userMessageId: MessageId; assistantMessageId: MessageId; traceContext: TraceContext;
     text: string; segments: TranscriptSegment[];
     openText: TranscriptSegment | null; openThinking: TranscriptSegment | null;
     toolCallCount: number; startedAt: number;
     resolve: (result: TurnResult) => void; reject: (error: unknown) => void;
   }
   ```
   Salin komentar field dari `claude-cli-runtime/claudeChatTurn.ts`.
2. `claudeChatTurn.ts`: `export interface ActiveTurn extends ExternalActiveTurn { lastCallUsage?: ...; userMessagePersisted: boolean; }` (hapus field yang sudah ada di dasar). `opencodeTurn.ts`: `export type OpencodeActiveTurn = ExternalActiveTurn;` (atau `interface ... extends` tanpa tambahan).
3. Bila `streamSegments.ts` punya tipe turn sendiri yang setara, biarkan; jangan refaktor di luar dua file di atas.

**Tes:** semua `tests/claude-chat-*.test.ts` dan `tests/opencode-acp-runtime.test.ts`.

**Selesai bila:** typecheck, lint, architecture check, tes lolos.

## C1 — Helper siklus hidup tool + tes

**Status:** done (2026-12-04; architecture check masih gagal di CanvasView.tsx max-file-lines, bukan dari task ini)

**Tujuan:** buat `external-engine/toolLifecycle.ts` sesuai spec § "Siklus hidup tool bersama". Belum dipakai engine.

**Langkah:**

1. Buat file dengan `ExternalToolRecord`, `ExternalToolPort<T>`, `startExternalTool`, `finishExternalTool` persis seperti tanda tangan di spec. Isi:
   - `startExternalTool`: bila `record.emitted` → return. Set `record.emitted = true`, `turn.toolCallCount += 1`, pancarkan `ToolCallScheduled` lalu `ToolCallStarted`, lalu `port.persist(() => port.saveToolPart(turn, key, "pending"), "tool part")`. Payload salin dari `ensureToolStarted` di `opencode-acp-runtime/opencodeStream.ts` (`toolCallId = createToolCallId(key)`, `readOnly` dari parameter).
   - `finishExternalTool`: bila `record.finished` → return. Set `record.finished = true`; pancarkan `ToolCallResult` dan persist, salin dari `finishTool` di file yang sama **tanpa** default `"Tool failed"` (body = `content` apa adanya).
2. Ekspor dari `external-engine/index.ts`; perbarui `CONTRACT.md`.
3. Tes baru `apps/zcode-cli/packages/bootstrap/tests/external-engine-tool-lifecycle.test.ts` (tiru gaya impor tes bootstrap lain): port palsu yang mencatat panggilan `emit`/`saveToolPart`. Kasus: (a) start dua kali → Scheduled+Started sekali, `toolCallCount` 1, satu save `pending`; (b) finish sukses → `ToolCallResult` `success: true`, save `completed`; (c) finish gagal dengan teks 600 karakter → `error.message` panjang 500, save `error`; (d) finish dua kali → satu result.

**Tes:** file baru di atas.

**Selesai bila:** typecheck, lint, architecture check, tes baru lolos.

## C2 — opencode memakai helper tool

**Status:** done (2026-12-04; `ensureToolStarted` dan `finishTool` di `opencodeStream.ts` memanggil `startExternalTool` / `finishExternalTool`; tes 50/50 lolos)

**Langkah (`opencode-acp-runtime/opencodeStream.ts`):**

1. Pastikan `OpencodeToolRecord` kompatibel dengan `ExternalToolRecord` (field `partId`, `startedAt`, `tool`, `input`, `emitted`, `finished` sudah ada). Pastikan `OpencodeStreamPort` memenuhi `ExternalToolPort<OpencodeActiveTurn>`.
2. Badan `ensureToolStarted` diganti `startExternalTool(port, turn, key, record, isReadOnlyOpencodeTool(record.tool))`. Nama dan tanda tangan `ensureToolStarted` tetap (dipakai `opencodePermission.ts`).
3. Badan `finishTool` diganti: `const body = success ? text : text || "Tool failed"; finishExternalTool(port, turn, key, record, success, body);`.
4. Hapus impor yang jadi tidak terpakai.

**Tes:** `opencode-acp-runtime.test.ts`, `opencode-acp-pure.test.ts`, `external-engine-tool-lifecycle.test.ts`.

**Selesai bila:** typecheck, lint, architecture check, tes lolos tanpa mengubah ekspektasi.

## C3 — Claude memakai helper tool

**Status:** done (2026-12-04; uji jendela belum dilakukan, masuk ke task Z)

**Risiko tinggi:** jalur subagent Claude ikut lewat sini. Kerjakan pelan; bila ragu, `blocked`.

**Langkah (`claude-cli-runtime/claudeChatStream.ts`):**

1. `ClaudeToolRecord` (= `TranscriptTool`) belum punya `emitted`/`finished`. Karena field itu opsional di `ExternalToolRecord`, cukup pastikan tipenya kompatibel (jangan mengubah `TranscriptTool` bila tidak perlu).
2. `handleClaudeToolUse`: setelah `port.subagents.onToolUse(port, turn, block);`, ganti dua `port.emit(...)` + `port.persist(...)` dan `turn.toolCallCount += 1` dengan `startExternalTool(port, turn, key, record, READ_ONLY_TOOLS.has(tool))`. Perhatikan urutan sekarang: `toolCallCount += 1` terjadi **sebelum** `onToolUse`. Periksa apakah `ClaudeSubagentTracker.onToolUse` membaca `turn.toolCallCount`; bila ya, berhenti dan tandai `blocked` dengan catatan (urutan tidak boleh berubah).
3. `handleClaudeToolResult`: ganti `port.emit(ToolCallResult ...)` + `port.persist(...)` dengan `finishExternalTool(port, turn, key, record, success, text)`; `port.subagents.onToolResult(...)` tetap sesudahnya. Catatan: helper menolak hasil kedua untuk tool yang sama (`finished`); kode sekarang tidak. Cari di tes apakah ada kasus `tool_result` ganda; bila ada dan perilakunya berbeda, `blocked`.

**Tes:** semua `tests/claude-chat-*.test.ts`, `claude-cli-context-catch-up.test.ts`, `external-engine-tool-lifecycle.test.ts`.

**Selesai bila:** typecheck, lint, architecture check, tes lolos tanpa mengubah ekspektasi; uji jendela: satu chat Claude dengan tool Read + Bash + subagent (minta "pakai agent untuk mencari X") menampilkan baris tool dan kartu subagent seperti sebelumnya.

## D1 — (fitur) Penutup proses idle generik

**Status:** done (2026-12-04; uji jendela belum dilakukan, masuk ke task Z)

**Mulai hanya bila user meminta fase D.** Perubahan perilaku: proses `opencode acp` yang idle 10 menit juga ditutup.

**Langkah:**

1. Spec dulu: tambah poin di `docs/fungu/opencode-subscription.md` §2 (proses idle 10 menit ditutup, prompt berikutnya `session/load`), ubah tabel capability di `mesin-luar-agnostik.md` (`idleReap` opencode: ya) dan descriptor UI A1.
2. Baru `external-engine/idleReaper.ts`: `createIdleReaper({ timeoutMs, serialize, isQuiet, waitQuiesced, close, onReap })` dengan `arm()`, `clear()`. Logika disalin dari blok `armIdleReap`/`reapIfIdle` di `claude-cli-runtime/controller.ts`.
3. Claude controller memakai helper (perilaku sama; `claude-chat-idle-process.test.ts` harus lolos tanpa diubah).
4. opencode controller: arm setelah setiap giliran selesai (`receipt.completion`), clear saat admission dan `close()`; isQuiet = `!session.busy` dan antrean kosong. Tambah tes di `opencode-acp-runtime.test.ts` (tiru `claude-chat-idle-process.test.ts`).

**Selesai bila:** typecheck, lint, architecture check, tes Claude idle + opencode lolos; uji jendela: chat opencode, tunggu (timeout diperkecil lewat seam tes saja, jangan di produksi), kirim lagi → konteks tetap.

## D2 — (fitur) Judul sesi opencode dari `session_info_update`

**Mulai hanya bila user meminta fase D.** Status: **done** (2026-12-04).

**Langkah:**

1. Spec dulu: `docs/fungu/opencode-subscription.md` §3 baris `session_info_update` diubah dari "diabaikan" menjadi "judul pertama diteruskan ke `persistGeneratedTitle` (sekali per sesi Fungu, hanya bila deps menyediakannya)"; `docs/fungu/session-title-ai.md` ditambah catatan opencode; capability `autoTitle` opencode: ya.
2. `opencode-acp-runtime/engine.ts` meneruskan `deps.persistGeneratedTitle` ke controller → sesi. Di `opencodeStream.ts` cabang `session_info_update` dengan `title` string tidak kosong memanggil callback sekali (abaikan selama replay `session/load`; replay sudah dibuang di sesi, pastikan).
3. Tes di `opencode-acp-runtime.test.ts` dengan `opencode-acp-fake-peer.ts`: peer mengirim `session_info_update {title}` → `persistGeneratedTitle` dipanggil sekali.

**Selesai bila:** typecheck, lint, architecture check, tes lolos; uji jendela: chat opencode baru mendapat judul dari opencode.

## Z — Uji penerimaan + rapikan dokumen

**Status:** done (2026-12-07). Langkah 2 dan 3 selesai. Sisa uji jendela dari 2026-12-04 (jalur opencode ACP dan skenario A3(b)) sudah dijalankan ulang setelah kuota gratis opencode pulih; hasil per skenario ada di baris Log 2026-12-07.

1. Fungu Dev (`pnpm dev:desktop:queue`), tema terang + gelap: chat Claude (kirim, effort, tool, antre, stop, buka ulang sesi), chat opencode (kirim, tool + dialog izin, antre, stop, buka ulang), satu chat berganti Claude → opencode → Claude (catch-up: model tahu giliran sebelumnya).
2. `grep -rnE "isClaudeCliProvider|isOpencodeProvider" packages/ui/src/v4`: sisanya hanya untuk fitur yang memang khusus satu mesin (kuota/login Claude). Catat sisa yang bisa diganti capability di Catatan terbuka.
3. Perbarui spec bagian "Kondisi awal" → tambah bagian "Kondisi setelah refaktor"; perbarui baris README (`README.md`, `README.en.md`) bila status berubah.

**Selesai bila:** semua skenario lolos atau kegagalannya tercatat di Log dengan langkah reproduksi.

---

## Catatan terbuka

- Diagnosa lint yang sudah ada sebelum A3 (bukan dari A3): `useDraftModelReadinessGate.ts` baris `useMemo` untuk `scope` melaporkan dependensi `enabled` dan `modelSelectionService` tidak perlu. Baris itu tidak berubah. Menghapus `enabled` mengubah reset lifecycle draft, jadi belum diubah; perlu keputusan terpisah.
- Sisa `isClaudeCliProvider` di `packages/ui/src/v4` sudah dihapus pada 2026-12-04 (gerbang kuota `SessionPane.tsx` memakai `externalEngineHas(provider, "quota")`). `isOpencodeProvider` juga tidak dipakai. Sisa impor khusus Claude (`CLAUDE_LOGIN_REQUIRED_ERROR_CODE`, `ClaudeQuotaContinueBanner`, `useClaudeModelReadiness`) memang milik fitur Claude, bukan kandidat capability.
- `Root.tsx` sejak 2026-12-04 memakai `combineExternalEngineReadiness([claudeModelReadiness, opencodeModelReadiness])`, jadi dinding login tidak terbuka bila salah satu mesin siap. Skenario A3(b) sudah diuji 2026-12-07: registry kosong + Claude dimatikan + opencode aktif → tanpa Welcome/onboarding, hanya grup Opencode (Free), kirim pesan jalan. Kondisi "registry kosong + hanya Claude aktif" tetap belum diuji terpisah (Claude pernah aktif dengan registry kosong pada uji 2026-12-04 dan banner hilang; bukan isolasi ketat).
- Uji jendela 2026-12-04 (jalur opencode ACP terhalang kuota gratis) sudah dituntaskan 2026-12-07 setelah kuota pulih: tool + dialog izin, judul sesi opencode, idle reap, antre, stop, dan buka ulang lolos. Satu catatan: baris tool tidak muncul lagi setelah sesi dibuka ulang (cacat penyimpanan tool part `FOREIGN KEY constraint failed` yang sudah tercatat di `opencode-tasks.md`, juga kena Claude).
- Temuan uji jendela: OpenCode Go (`deepseek-v4.1-flash`, provider registry, bukan mesin ACP) tidak melihat giliran Claude sebelumnya di chat yang sama, sedangkan engine Claude melihat semua giliran. Perlu investigasi terpisah di jalur riwayat provider API, bukan di refaktor ini.
- Temuan kecil yang perlu diverifikasi: effort Max yang dipilih di draft tidak terbawa ke sesi baru (chip sesi baru menampilkan level lain). Belum dipastikan apakah bug atau nilai default model; tidak diubah di refaktor ini.
- `pnpm architecture:check --changed` pada 2026-12-04 (hanya dua berkas UI yang berubah) melaporkan 0 violation. Pemeriksaan penuh sebelumnya masih menandai `max-file-lines` di `packages/ui/src/project-sidebar/canvas/CanvasView.tsx` (823 baris > 800) dari commit kanvas; belum diperbaiki karena di luar refaktor ini.

## Log

| Tanggal | Task | Commit | Catatan |
| --- | --- | --- | --- |
| 2026-12-04 | - | (commit ini) | Spec dan papan kerja dibuat dari audit kode `5d4559bd`. |
| 2026-12-04 | A1 | (commit ini) | Modul `packages/ui/src/external-engine/` (contract, registry, index, module, contract.example, CONTRACT.md). `isExternalEngineProvider` pindah dari opencode-engine; 6 importir diganti; `ExternalEngineModelReadiness` diambil dari external-engine dan diteruskan lagi dari opencode-engine dan gerbang draft. Manifest `external-engine-ui` ditambah di YAML; `opencode-engine` kini `requires` external-engine-ui. Penyimpangan kecil: `contract.ts` hanya berisi tipe (impor konstanta providerId dipindah ke `registry.ts` agar tidak ada impor tak terpakai). `combineReadiness.ts` tidak dibuat (milik A3). Verifikasi: `pnpm typecheck` EXIT 0; `pnpm lint` exit 0, 0 error, 535 warning (warning di V4ComposerToolbar.tsx dan sekitarnya sudah ada; diff file itu hanya impor); `pnpm architecture:check --changed` OK, 0 violation, 0 new; `grep isExternalEngineProvider packages/ui/src/opencode-engine` kosong. Tidak ada perubahan perilaku; uji jendela tidak diperlukan. `pnpm install` di worktree menulis ulang hash `pnpm-lock.yaml`; perubahan itu dibuang dan tidak ikut commit. |
| 2026-12-04 | A2 | (commit ini) | `V4ComposerToolbar.tsx`: cabang effort memakai `isExternalEngineProvider` + `externalEngineHas(provider, "effort")`; pemilihan grup memakai `isExternalEngineModelValue`; prop kuota memakai `externalEngineHas(provider, "quota")`; impor `isClaudeCliProvider`, `isClaudeCliModelValue`, `isOpencodeProvider`, `isOpencodeModelValue` dihapus. Penyimpangan kecil: langkah 1 menggabungkan dua cabang menjadi satu blok `isExternalEngineProvider`, dan nilai `null` untuk opencode kini datang dari `externalEngineHas` (hasil sama). Tidak ada perubahan perilaku yang disengaja. Verifikasi: `pnpm typecheck` EXIT 0; `pnpm lint` EXIT 0, 0 error, 535 warning (tidak ada warning di baris yang diubah); `pnpm architecture:check --changed` OK, 0 violation, 0 new; `pnpm install` dijalankan di worktree (lockfile churn dibuang). Uji jendela BELUM dilakukan (tidak menjalankan dev:desktop); skenario pilih model Claude/opencode/ZCode, effort, dan kuota masuk ke task Z. |
| 2026-12-04 | A3 | (commit ini) | Baru: `claude-subscription/useClaudeModelReadiness.ts` (pindahan logika `claudeSubscriptionReady`) dan `external-engine/combineReadiness.ts` (`combineExternalEngineReadiness`, keduanya diekspor). `SessionPane.tsx` menggabung kesiapan Claude dan opencode lalu mengirim satu nilai ke gerbang. `useDraftModelReadinessGate.ts` tidak lagi memanggil `useSettings` atau membaca `claudeSubscriptionEnabled`; `enabled` = sesi kosong, provider agen ZCode, dan belum ada sumber mesin luar `ready`. Manifest `claude-subscription` kini `requires` `external-engine-ui` (YAML dan `module.ts`). `opencode-subscription.md` §9 diperbarui. Penyimpangan: `Root.tsx` tidak diubah (sesuai langkah 5); commit `in-progress` dan push dilewati atas permintaan user; `useClaudeModelReadiness` hanya mengembalikan `ready` atau `missing` (tidak ada `checking`, sama seperti logika lama). Verifikasi: `pnpm typecheck` EXIT 0 (sempat gagal karena ekspor ganda di `claude-subscription/index.ts`, sudah diperbaiki); `pnpm lint` EXIT 0, 0 error, 535 warning (jumlah sama seperti A2); tidak ada diagnosa `react/exhaustive-deps` atau `rules-of-hooks` baru di baris yang diubah (diagnosa `useDraftModelReadinessGate.ts:78` sudah ada sebelumnya, lihat Catatan terbuka); `pnpm architecture:check --changed` EXIT 1: 1 violation `max-file-lines` di `CanvasView.tsx` (bukan dari A3, lihat Catatan terbuka). Uji jendela TIDAK dilakukan; skenario (a) registry kosong + Claude aktif, (b) registry kosong + hanya opencode aktif, dan (c) keduanya mati masuk ke task Z. |
| 2026-12-04 | B2 | (commit ini) | `claude-cli-runtime/sessionResume.ts`: `readStoredClaudeSession` dan `writeStoredClaudeSession` memakai `readEngineSessionEntry` / `writeEngineSessionEntry` (`StoredClaudeSession` diberi index signature). Baru di `external-engine/sessionEntry.ts`: `writeEngineModelSelection(store, sessionId, providerId, {modelId, effort?})`, diekspor dari index; `writeClaudeModelSelection` dan `writeOpencodeModelSelection` jadi pembungkus satu baris (nama dan tanda tangan tetap). Pemeriksaan blokir: `readEngineSessionEntry` menelan galat dan mengembalikan `null`, sama seperti kode Claude lama, jadi tidak blokir. Penyimpangan kecil: tidak ada. Lock `CONTRACT.md` diperbarui. Verifikasi: `pnpm typecheck` EXIT 0; `pnpm lint` EXIT 0, 0 error, 535 warning (sama seperti sebelumnya); `pnpm architecture:check --changed` EXIT 1, hanya 1 violation `max-file-lines` di `CanvasView.tsx` (sudah ada, bukan dari B2). Tes: `claude-chat-model-persistence` 3/3, `opencode-model-persistence` 2/2, `opencode-acp-runtime` 32/32 lolos. `claude-chat-admission.test.ts` 3 gagal (timeout 5 detik, nama sama dengan catatan B1); dianggap pre-existing dan tidak diperbaiki. |
| 2026-12-04 | B1 | (commit ini) | Baru: `external-engine/interactionBridge.ts` (`createEngineInteractionBridge(prefix)` dengan Map per instance) dan diekspor dari `external-engine/index.ts`. `claude-cli-runtime/interactionBridge.ts` dan `opencode-acp-runtime/interactionBridge.ts` jadi wrapper tipis dengan nama ekspor lama. `CONTRACT.md` diperbarui. Penyimpangan kecil: impor dari `../external-engine/index.js`, bukan `interactionBridge.js` (aturan deep-import arsitektur). Verifikasi: `pnpm typecheck` EXIT 0; `pnpm lint` EXIT 0, 0 error, 535 warning (jumlah sama seperti sebelumnya); `pnpm architecture:check --changed` 1 violation `max-file-lines` di `CanvasView.tsx` (sudah ada, bukan dari B1). Tes: `claude-chat-permission-grant`, `claude-chat-permission-cancel`, `claude-cli-permission-mode`, `opencode-acp-runtime` lolos (47/47). `claude-chat-admission.test.ts` 3 gagal (timeout 5 detik: "holds a follow-up...", "steers a running turn...", "interrupts the running turn..."); kegagalan yang sama terjadi di HEAD tanpa perubahan B1, jadi pre-existing dan tidak diubah. Lingkungan: `@zcode/contracts` belum punya `dist/` di worktree ini; dibangun dengan `pnpm --filter @zcode/contracts build` (artefak, tidak di-commit). |
| 2026-12-04 | B3 | (commit ini) | `ExternalEngine` punya `agentName` (`info.agent` pesan tersimpan) dan `agentLabel`; diisi di `claude-cli-runtime/engine.ts` dan `opencode-acp-runtime/engine.ts`. `external-engine/registry.ts`: `externalEngineForAgent` dan `externalEngineLabelForAgent`. `external-engine/catchUp.ts`: `catchUpLabel(message)`, diekspor dari index. Kedua `contextCatchUp.ts` memakai `catchUpLabel`; `entryLabel` lokal dan literal `"claude-cli"` di opencode dihapus. Perubahan label yang disengaja (langkah 5): catch-up Claude melabeli giliran opencode `Assistant (opencode)`, dicatat di `claude-subscription.md` §6. Penyimpangan: nilai `agentName` adalah konstanta yang ada, `"claude-cli"` dan `"opencode-acp"` (bukan `"Claude"`/`"opencode"` seperti tertulis di langkah 1, yang dipakai sebagai `agentLabel`); konstanta diimpor dari `transcriptPersistence.ts` dan `opencodeSession.ts`. Label mesin luar bergantung pada registry: engine yang belum terdaftar (mis. tes yang tidak memanggil `registerExternalEngine`) jatuh ke label model. Tes `claude-cli-context-catch-up.test.ts` tidak perlu diubah: runtime-message di tes memakai agent `build`, jadi asersi label model tetap berlaku. Verifikasi: `pnpm typecheck` EXIT 0; `pnpm lint` EXIT 0, 0 error, 535 warning (sama seperti sebelumnya); `pnpm architecture:check --changed` EXIT 1, hanya 1 violation `max-file-lines` di `CanvasView.tsx` (sudah ada); grep `"claude-cli"` di `opencode-acp-runtime/src` kosong. Tes: `claude-cli-context-catch-up` + `opencode-acp-runtime` 38/38 lolos; `claude-chat-admission.test.ts` 3 gagal (timeout 5 detik, sama seperti B1 dan B2; pre-existing, tidak diubah). |
| 2026-12-04 | B4 | (commit ini) | Baru: `external-engine/turn.ts` (`ExternalActiveTurn`, diekspor dari index; salinan komentar field dari `claudeChatTurn.ts`). `ActiveTurn` kini `extends ExternalActiveTurn` dengan `lastCallUsage` dan `userMessagePersisted`; `OpencodeActiveTurn` = alias `ExternalActiveTurn`. Field yang kini diwarisi dihapus dari kedua file. `CONTRACT.md` diperbarui. Penyimpangan: tidak ada perubahan perilaku. Verifikasi: `pnpm typecheck` EXIT 0; `pnpm lint` EXIT 0, 0 error, 535 warning (sama seperti sebelumnya); `pnpm architecture:check --changed` EXIT 1, hanya 1 violation `max-file-lines` di `CanvasView.tsx` (sudah ada, bukan dari B4). Tes: `claude-chat-idle-process` 1/1, `claude-chat-model-persistence` 3/3, `claude-chat-permission-cancel` 2/2, `claude-chat-permission-grant` 4/4, `claude-chat-quota` 4/4, `claude-chat-subagent` 4/4, `claude-chat-usage` 3/3, `opencode-acp-runtime` 32/32 lolos. `claude-chat-admission` 3 gagal (timeout 5 detik, nama sama dengan B1; pre-existing). `claude-chat-title` 3 gagal (timeout 5 detik, 7/10 lolos): tidak ada di daftar tes B4, tetapi gagal dengan jumlah dan pesan yang sama di HEAD tanpa perubahan B4 (dicek dengan stash), jadi pre-existing. `claude-chat-transcript-anchor` tidak bisa dimuat (`Failed to resolve entry for package "@zcode/core"`, artefak `dist` belum dibangun di worktree ini); gagal sama di HEAD, jadi lingkungan, bukan B4. |
| 2026-12-04 | C1 | (commit ini) | Baru: `external-engine/toolLifecycle.ts` (`startExternalTool`, `finishExternalTool`, `ExternalToolRecord`, `ExternalToolPort`), diekspor dari `external-engine/index.ts`; belum dipakai engine. Tes baru `tests/external-engine-tool-lifecycle.test.ts` 4/4 lolos. `pnpm typecheck` exit 0; `pnpm lint` 0 error (535 warning, tidak ada di file yang diubah); `pnpm architecture:check --changed` gagal hanya di max-file-lines `packages/ui/src/project-sidebar/canvas/CanvasView.tsx` (823 > 800, bukan dari perubahan ini). Tidak ada penyimpangan dari langkah C1. Untuk C2: `OpencodeToolRecord` sudah memenuhi `ExternalToolRecord`; `finishTool` tetap menambal `"Tool failed"` sebelum memanggil helper. |
| 2026-12-04 | C2 | (commit ini) | `opencodeStream.ts`: badan `ensureToolStarted` diganti `startExternalTool(..., isReadOnlyOpencodeTool(record.tool))`; badan `finishTool` menambal `"Tool failed"` lalu memanggil `finishExternalTool`. Nama dan tanda tangan kedua fungsi tetap; impor helper dari `../external-engine/index.js`. Impor tidak terpakai tidak ada (`SessionEventType` dan `createToolCallId` masih dipakai di `emitter` dan `mergeToolInfo`). `CONTRACT.md` baris toolLifecycle diperbarui. Penyimpangan kecil: generic `startExternalTool` di helper memakai `assistantMessageId: unknown`, bukan `MessageId` seperti di spec; spec tidak diubah karena helper lebih longgar dan kompatibel. Verifikasi: `pnpm typecheck` EXIT 0; `pnpm lint` EXIT 0, 0 error, 535 warning (sama seperti sebelumnya); `pnpm architecture:check --changed` EXIT 1, hanya 1 violation `max-file-lines` di `CanvasView.tsx` (sudah ada). Tes `opencode-acp-runtime`, `opencode-acp-pure`, `external-engine-tool-lifecycle`: 3 file, 50/50 lolos, tanpa mengubah ekspektasi. `pnpm install` tidak dijalankan ulang; `pnpm-lock.yaml` tidak berubah. |
| 2026-12-04 | C3 | (commit ini) | `claudeChatStream.ts`: `handleClaudeToolUse` memakai `startExternalTool` (record dibuat dulu; `onToolUse` subagent tetap sebelum helper). `handleClaudeToolResult` memakai `finishExternalTool`; `onToolResult` tetap sesudahnya. Pemeriksaan blokir, dilakukan sebelum mengubah kode: (1) `ClaudeSubagentTracker.onToolUse` → `spawn` → `port.emit` tidak membaca `turn.toolCallCount` (dicek di `claudeChatSubagent.ts` dan `emit` di `claudeChatSession.ts`), jadi tidak blokir. Kenaikan `toolCallCount` kini terjadi di dalam helper, setelah `onToolUse`; urutan emit tidak berubah. (2) Tidak ada tes dengan `tool_result` ganda untuk tool yang sama (`claude-chat-subagent.test.ts` hanya punya satu hasil per `tool_use_id`), jadi tidak blokir. Penyimpangan: (a) `ExternalToolRecord.input` diubah dari `Record<string, unknown>` ke `unknown` di `toolLifecycle.ts`, karena `TranscriptTool.input` adalah `unknown` dan nilainya hanya diteruskan ke payload. (b) Perubahan perilaku yang terbawa dari helper: `tool_result` kedua untuk tool yang sama tidak lagi memancarkan `ToolCallResult` dan tidak menyimpan baris lagi (sebelumnya terpancar ulang). Tidak ada tes yang mengunci perilaku itu, dan CLI normal tidak mengirim hasil ganda. `onToolResult` tetap dipanggil dan idempoten. `emitted`/`finished` ditulis ke objek record, tetapi `saveExternalToolPart` memilih field secara eksplisit, jadi tidak bocor ke baris tersimpan. `CONTRACT.md` external-engine diperbarui. Verifikasi: `pnpm typecheck` EXIT 0; `pnpm lint` EXIT 0, 0 error, 535 warning (sama seperti sebelumnya); `pnpm architecture:check --changed` EXIT 1, hanya 1 violation `max-file-lines` di `CanvasView.tsx` (sudah ada, bukan dari C3). Tes (12 file, sama dengan baseline sebelum perubahan): 41 lolos dan 6 gagal, sama persis dengan baseline. Gagal: `claude-chat-admission` 3 timeout dan `claude-chat-title` 3 timeout (pre-existing); `claude-chat-transcript-anchor` gagal load karena `@zcode/core` belum terbangun (pre-existing). `claude-chat-subagent` 4/4, `external-engine-tool-lifecycle` 4/4, dan `claude-cli-context-catch-up` lolos tanpa mengubah ekspektasi. Uji jendela TIDAK dilakukan dan menunggu task Z: satu chat Claude dengan Read + Bash + subagent. |
| 2026-12-04 | D1 | (commit ini) | Spec: `mesin-luar-agnostik.md` (capability `idleReap` opencode = ya; bagian "Penutup proses idle bersama"), `opencode-subscription.md` §2 (poin proses idle 10 menit). Baru: `external-engine/idleReaper.ts` (`createIdleReaper` → `{arm, clear}`), diekspor dari index. Claude controller memakai helper; perilaku sama. Penyimpangan: (a) helper tidak punya `onReap`; log "closing to free memory" tetap di callback `close` controller, supaya tidak tercatat bila tidak ada proses hidup. (b) Tidak ada `serialize` di opencode: `serialize` diisi identitas, karena penutupan hanya terjadi saat tenang dan `ensureSession` menunggu `closing` sebelum spawn baru. (c) Tambahan kecil: `ExternalPromptQueue.pendingCount()` untuk cek antrean kosong. Opencode: `OPENCODE_IDLE_PROCESS_TIMEOUT_MS` = 10 menit; seam `idleProcessTimeoutMs` di `OpencodeControllerSeams`. UI registry: opencode `idleReap` = ya. Tes: `claude-chat-idle-process` 1/1 tanpa diubah; `opencode-acp-runtime` 35/35 (3 tes baru: tutup-lalu-`session/load`, tidak memotong giliran berjalan, `close()` membatalkan penutupan); `opencode-acp-pure`, `external-engine-tool-lifecycle`, `claude-chat-subagent`, `claude-cli-context-catch-up` lolos (28/28). Verifikasi: `pnpm typecheck` EXIT 0; `pnpm lint` EXIT 0, 0 error, 535 warning (sama seperti sebelumnya, tidak ada di file yang diubah); `pnpm architecture:check --changed` EXIT 1, hanya 1 violation `max-file-lines` di `CanvasView.tsx` (864 baris, pre-existing, tidak diperbaiki). Uji jendela TIDAK dilakukan; skenario (chat opencode, tunggu, kirim lagi, konteks tetap) masuk ke task Z. |
| 2026-12-04 | Z | (commit ini) | Langkah 2: `grep -rnE "isClaudeCliProvider|isOpencodeProvider" packages/ui/src/v4` menemukan 3 baris di `SessionPane.tsx` (kuota), tidak ada di `V4ComposerToolbar.tsx`; `isOpencodeProvider` tidak dipakai lagi. Klasifikasi dan kandidat penggantian ada di Catatan terbuka. Langkah 3: bagian "Kondisi setelah refaktor" ditambahkan ke `mesin-luar-agnostik.md`; baris README.md dan README.en.md diperbarui. **Uji jendela TIDAK dilakukan (blocked):** (1) agen ini tidak punya alat untuk mengendalikan atau mengambil screenshot jendela Electron (alat remora hanya untuk Chrome), jadi tidak bisa memverifikasi skenario UI; (2) skenario kirim chat, effort, tool, antre, stop, buka ulang, catch-up lintas mesin, kartu subagent, judul opencode, dan idle reap butuh akun Claude/opencode, belum diuji; (3) profil terisolasi tidak dijalankan, jadi tidak ada `pnpm dev:desktop:queue` dan tidak ada lock yang diambil. Skenario A3(c) (registry kosong, Claude dan opencode mati, banner onboarding) dan tema terang/gelap belum diuji. **Langkah manual untuk pengguna** (di Fungu Dev dari worktree ini, `pnpm dev:desktop:queue`, tema terang dan gelap): (a) pilih model Claude, effort muncul dan bisa diganti; pilih model opencode, effort hilang; pindah grup Claude/opencode/ZCode memilih model dengan benar; popover kuota hanya di sesi Claude. (b) Kirim chat Claude dengan Read + Bash + subagent; baris tool dan kartu subagent tampil. (c) Chat Claude: stop, antre, buka ulang sesi. (d) Chat opencode: kirim, tool dan dialog izin, antre, stop, buka ulang; judul sesi dari opencode. (e) Satu chat Claude → opencode → Claude; model ingat giliran sebelumnya. (f) Chat opencode, tunggu 10 menit (atau seam tes), kirim lagi; konteks tetap. (g) Registry kosong (A3): Claude aktif saja, opencode aktif saja, dan keduanya mati (banner onboarding). Bila ada yang gagal, catat langkah reproduksinya di baris Log ini. Verifikasi: tidak ada perubahan kode di Z, jadi `pnpm typecheck` dan `pnpm lint` tidak dijalankan ulang. |
| 2026-12-04 | D2 | (commit ini) | Spec: `opencode-subscription.md` §3 (baris `session_info_update` diganti: judul pertama ke `persistGeneratedTitle`, sekali per sesi Fungu), `mesin-luar-agnostik.md` (capability `autoTitle` opencode = ya), `session-title-ai.md` (bagian Cakupan opencode). Registry UI: opencode `autoTitle` ditambahkan. Runtime: `handleSessionInfoUpdate` di `opencodeStream.ts` (dipanggil dari `onNotification`), `OpencodeStreamPort.onSessionTitle` / `OpencodeSessionOptions.onSessionTitle`, flag `sessionTitleForwarded` di controller (bertahan saat penutup idle). `engine.ts` tidak perlu diubah selain komentar: `createOpencodeController(deps)` sudah meneruskan `persistGeneratedTitle`. Penyimpangan: (a) `session_info_update` diteruskan walau tidak ada giliran aktif, karena spec tidak mengatur kasus judul tiba setelah prompt selesai; alasan dan batasnya ditulis di spec dan CONTRACT. Belum diverifikasi terhadap opencode v2.4.3 nyata. (b) Cabang tidak ditaruh di `handleAcpUpdate`, tetapi di fungsi terpisah yang dipanggil sebelum cek giliran (akibat a). Tes: `opencode-acp-runtime` 39/39 (4 tes baru: judul pertama sekali, judul setelah giliran selesai, judul kosong/null dan tanpa dep, replay `session/load` dibuang); `opencode-acp-pure` + `claude-chat-idle-process` 15/15. Verifikasi: `pnpm typecheck` EXIT 0; `pnpm lint` EXIT 0, 0 error, 535 warning (sama seperti sebelumnya); `pnpm architecture:check --changed` EXIT 1, hanya 1 violation `max-file-lines` di `CanvasView.tsx` (864 baris, pre-existing, tidak diperbaiki). Uji jendela TIDAK dilakukan; skenario chat opencode baru mendapat judul dari opencode masuk ke task Z. |
| 2026-12-04 | Z (uji jendela sebagian) | (commit ini) | Fungu Dev dijalankan dari worktree `mesin-luar-lanjut` dengan profil terisolasi (`~/.fungu-isolated-home`), dikendalikan lewat CDP 9229 (tema gelap saja). **Lolos:** (c) Claude dan opencode mati → banner "No model available" muncul; (a) Claude subscription aktif (CLI 2.1.331 logged in) → banner hilang, composer siap; pemilih model menampilkan grup "Claude (subscription)" dan kontrol Effort muncul untuk Sonnet 5.5 (A2). **Belum diuji:** kirim chat nyata (memakai kuota langganan Claude, tidak dilakukan tanpa izin), tool/subagent, antre/stop/buka ulang, opencode (dialog izin, judul, idle reap), catch-up lintas mesin, effort hilang pada model opencode, (b) hanya opencode aktif, tema terang. |
| 2026-12-04 | Z (uji jendela lanjutan) | (commit ini) | Profil terisolasi + CDP, tema gelap. Dengan izin pengguna: Claude Haiku 5.5 dan opencode `deepseek-v4.1-flash-free`. **Lolos:** (1) chat Claude: kirim, tool Bash tampil sebagai baris "Ran", jawaban benar, judul otomatis terbentuk (C3 untuk tool biasa); (2) pindah grup ke Opencode (Free): kontrol effort hilang, DeepSeek dipilih (A2); (3) catch-up Claude→opencode: DeepSeek tahu perintah dan output giliran Claude; (4) catch-up opencode→Claude: Claude menyebut giliran sebelumnya berlabel `Assistant (opencode)` (B3); pembatas "Model switched" tampil di kedua arah. **Belum diuji:** tool Read + subagent Claude, antre, stop, buka ulang sesi, tool + dialog izin opencode (echo tidak memicu dialog), judul sesi dari opencode (D2), idle reap 10 menit (D1), skenario (b) hanya opencode aktif, tema terang. |
| 2026-12-04 | (kode) gerbang kuota + dinding login | 8abdd492 | `SessionPane.tsx`: `runClaudeQuotaContinue` dan `useClaudeQuotaContinue({ isClaudeSession })` memakai `externalEngineHas(provider, "quota")`; impor `isClaudeCliProvider` dihapus. `Root.tsx`: `useClaudeModelReadiness({ workspaceIdentity: workspaceShellIdentity })` + `combineExternalEngineReadiness([claude, opencode])` dikirim ke `useProviderAvailabilityLoginEntryGuard`, jadi dinding login tidak terbuka bila Claude subscription siap walau registry kosong. Verifikasi: `pnpm typecheck` EXIT 0; `pnpm lint` EXIT 0 (0 error, 535 warning sama seperti sebelumnya); `pnpm architecture:check --changed` 0 violation. |
| 2026-12-04 | Z (uji jendela CDP: Claude, tema) | (commit ini) | Fungu Dev dijalankan dari worktree ini lewat `pnpm dev:desktop:queue` (profil dev bersama, CDP 9229, dikendalikan skrip `drive.mjs`). Catatan lingkungan: lock dev dipegang instance dari checkout utama yang tidak punya proses Electron (Vite hidup, jendela tidak ada) sejak pagi; instance itu dihentikan dengan `taskkill /T` lalu dev dari worktree ini mengambil lock. **Lolos:** (A2) memilih Haiku 5.5 memunculkan Effort; slider di draft Medium→Max dan di chat Medium→Max (chip `claude-cli/Haiku 5.5 Max`); grup Opencode (Free) tidak menampilkan Effort; pindah grup Claude/Opencode/OpenCode Go memilih model dengan benar. (C3) chat Claude Haiku 5.5 Max: prompt Read + Bash + subagent menampilkan ringkasan "Explored 1 item, Ran 1 command" dan kartu Agent "General Purpose / Cari dan baca file tasks"; jawaban menyebut isi file dan output `echo`. (c) antre: pesan kedua saat giliran berjalan menampilkan "Keep typing to queue follow-up changes" dan dijalankan otomatis setelah giliran pertama dengan konteks. (c) stop: klik Stop memotong jawaban di tengah kalimat dan tombol kembali Send. (c) buka ulang: pindah chat lalu "Go back" memulihkan transkrip lengkap. (e) Claude melihat seluruh giliran sebelumnya setelah pindah mesin. Tema terang: kanvas + transkrip + composer tampil benar; tema kembali ke gelap. (A3/Root) mematikan Claude subscription menghilangkan grup Claude dari picker dan draft baru tetap bisa dipakai tanpa banner; menyalakan lagi mengembalikan grup Claude. **Belum/terhalang:** semua model opencode free menjawab `Internal error: Free usage limit reached`, jadi tool + dialog izin opencode, judul sesi opencode (D2), dan idle reap (D1) tidak diuji; popover kuota Claude tidak diuji (tidak ada error kuota); A3(b) registry kosong tidak diuji (provider registry tidak dikosongkan). **Temuan:** OpenCode Go `deepseek-v4.1-flash` tidak melihat giliran Claude sebelumnya (menjawab "tidak ada esai di sesi ini" padahal ada; Claude melihatnya), dicatat di Catatan terbuka; effort Max di draft menjadi nilai lain di sesi baru (perlu verifikasi). |
| 2026-12-07 | Z (uji jendela sisa) | (commit ini) | Fungu Dev dari worktree `uji-mesin-luar-z-sisa` (`pnpm dev:desktop:queue`, CDP 9229, model `MiMo-V2.6-Flash Free`; kuota gratis opencode sudah pulih — probe `opencode run` menjawab pong). **Lolos:** (1) kirim pesan mengalir, giliran sukses; (2) tool `Read` jalan tanpa dialog ("Explored 1 item", jawaban mengutip baris pertama README `# Fungu 🍄`); (3) mode Ask: dialog izin `Write` dengan path absolut muncul, Allow → berkas `%TEMP%\fungu-z\z-ask.txt` berisi persis `halo dari opencode Z`; (4) judul sesi dari opencode (D2) langsung muncul ("Uji tool Read dan buat z-ask.txt") dan bertahan setelah buka ulang; (5) antre: item masuk `v4-queue` lalu dijalankan FIFO setelah giliran pertama; (6) stop: label "Stopped", jawaban terpotong di tengah (uji hitung 1–500 berhenti di 114 pada 6 dtk); (7) buka ulang sesi: transkrip pulih tanpa duplikat (baris tool hilang — cacat FK lama, lihat Catatan terbuka); (8) idle reap (D1): proses `opencode.exe` yang lahir 10:13:05 tertutup sendiri ±10:23:45 (~10 menit setelah giliran selesai), lalu prompt berikutnya "4242?" dijawab `4242` → resume `session/load` bekerja; (9) A3(b): provider registry dikosongkan (semua provider `enabled:false`) + `claudeSubscriptionEnabled:false` + opencode aktif → tanpa layar Welcome dan tanpa onboarding, picker hanya berisi grup Opencode (12 model), kirim "pong" sukses (judul "Pong reply"); (10) tema terang: kanvas, transkrip, composer, dialog izin, dan Settings tampil benar. **Penyimpangan alat uji:** klik fisik pada tombol Stop di koordinat terkena badge FPS dev (overlay diagnostik) sehingga stop dipicu lewat `element.click()` DOM; bukan masalah produk. Setelan dev dipulihkan dari backup (`provider_config.json`, `setting.fungu.json`, tema kembali gelap) dan dev ditutup rapi (lock bersih). Langkah 2 (`grep` predicate) ulang: `isClaudeCliProvider`/`isOpencodeProvider` hanya tersisa di modul khusus mesin (`claude-subscription/`, `opencode-engine/`), tidak di `v4/`. |
