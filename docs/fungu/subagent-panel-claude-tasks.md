# Rencana kerja: panel kanan subagent Claude

> Papan progres untuk [subagent-panel-claude.md](subagent-panel-claude.md). File ini **satu-satunya sumber status**. Setiap agen membaca spec dan file ini dulu, mengerjakan **satu task**, lalu memperbarui status dan Log di sini sebelum selesai.
>
> Task berlabel **Haiku** ditulis agar bisa dikerjakan Haiku 5.5: ikuti langkahnya apa adanya. Bila nama file/fungsi tidak cocok dengan kode, **berhenti dan tandai `blocked`**, jangan menebak. Task berlabel **Sonnet/Opus** menyentuh jalur penyimpanan/v4 yang berisiko dan butuh model lebih kuat.

## Aturan untuk agen

1. Pilih task teratas berstatus `todo` yang semua dependensinya `done`. Ubah statusnya jadi `in-progress (tgl, sesi/laptop)`, commit kecil, lalu `git push`.
2. Kerjakan **hanya** cakupan task itu. Temuan lain dicatat di **Catatan terbuka**.
3. Persiapan sekali per worktree: `pnpm install` bila `node_modules` belum ada, lalu `node scripts/check-workspace-freshness.mjs`.
4. Sebelum commit kode, jalankan `pnpm typecheck`, `pnpm lint`, `pnpm architecture:check --changed`, ditambah tes yang disebut task. Laporkan hasil sebenarnya di Log.
5. Tes bootstrap dijalankan dari root repo: `pnpm --filter @zcode/bootstrap exec vitest run tests/<file>`. Jangan menjalankan tes `*-real-*`.
6. Ikuti AGENTS.md: tanpa unit test App baru (tes bootstrap boleh), pakai logger yang benar, komentar dalam Bahasa Indonesia atau Mandarin, jangan mengganti nama `@zcode/*`/`ZCODE_*`, dan jangan menambah `if (provider === "claude-cli")` di `external-engine/`.
7. Selesai: ubah status jadi `done`, isi baris Log (tanggal, commit, penyimpangan, catatan untuk task berikutnya), commit, lalu `git push` ke `main`.
8. Buntu: ubah status jadi `blocked`, tulis alasannya di Log, commit, push, lalu berhenti. Jangan memakai `--no-verify`.

## Ringkasan status

| ID | Task | Model | Status | Bergantung |
| --- | --- | --- | --- | --- |
| P0 | Spike: rekam stream asli + kunci API penyimpanan event anak | Sonnet/Opus | todo | - |
| H1 | Kontrak port `openChildSession` | Haiku | todo | P0 |
| H2 | Buang bingkai `[Subagent hand-back]` dari ringkasan | Haiku | todo | - |
| P3 | Implementasi port di host (`create-app.ts`) | Sonnet/Opus | todo | H1 |
| H4 | Helper generik `childTranscript.ts` + tes | Haiku | todo | H1 |
| H5 | Tracker Claude menulis ke sesi anak | Haiku | todo | H4 |
| H6 | Tes replay fixture stream asli | Haiku | todo | H5, P0 |
| Z | Uji jendela + rapikan dokumen | Haiku | todo | P3, H5, H2 |

H2 tidak bergantung apa pun, jadi boleh dikerjakan kapan saja. Sisanya **berurutan**.

---

## P0 — Spike (Sonnet/Opus)

**Tujuan:** menjawab tiga pertanyaan supaya task Haiku tidak perlu menebak. Task ini tidak mengubah perilaku.

1. **Rekam stream asli.** Jalankan `claude -p --output-format stream-json --verbose --include-partial-messages` dengan prompt yang memakai subagent (misalnya "pakai Task tool untuk membaca README.md lalu ringkas"). Simpan output ke `apps/zcode-cli/packages/bootstrap/tests/fixtures/claude-subagent-stream.jsonl`. Sebelum commit, **ganti** session_id, uuid, path rumah pengguna, dan isi berkas pribadi dengan nilai sintetis.
2. **Jawab di Log:**
   - Apakah ada `stream_event` (delta per token) yang membawa `parent_tool_use_id`? Kalau tidak ada, teks anak datang per pesan utuh.
   - Apakah blok `thinking` muncul pada baris anak?
   - Bagaimana bentuk `tool_result` milik `Task` (string atau array blok) dan teks persis bingkai `[Subagent hand-back]`? Bahan ini untuk H2.
3. **Kunci API host** untuk P3, lalu tulis nama fungsi yang tepat di Log:
   - Bagaimana subagent ZCode (`core/src/runtime/methods/subagent.ts` sekitar baris 300–370) membuat record `subagent_child`, dan event store mana yang menyimpan event anak?
   - Apakah event anak yang dikirim lewat sink induk (`notifyEventSinks`) sudah otomatis dirutekan ke `v4Gateway.ingestDetachedLiveSession` (lihat `zcode-protocol/server-operations.ts` sekitar baris 3486)?
   - Fungsi apa yang dipakai untuk menyimpan event ke event store milik sesi **lain** tanpa runtime anak? Kalau belum ada, usulkan bentuknya.
4. Bila jawaban (1)–(3) mengubah desain, perbarui spec dan langkah H1/P3/H4/H5 di file ini.

**Selesai bila:** fixture sudah di-commit (bersih dari data pribadi), Log berisi jawaban, dan langkah task berikutnya sudah cocok dengan kode.

---

## H1 — Kontrak port `openChildSession` (Haiku)

**Tujuan:** menambah tipe saja. Belum ada perilaku baru.

**Ubah `apps/zcode-cli/packages/bootstrap/src/external-engine/contract.ts`:**

1. Tambahkan `SessionEvent` ke daftar impor dari `@zcode/contracts` bila belum ada.
2. Tambahkan dua interface tepat sebelum `ExternalEngineControllerDeps`:
   ```ts
   /** Masukan pembuatan sesi anak read-only untuk subagent mesin luar (docs/fungu/subagent-panel-claude.md). */
   export interface ExternalChildSessionInput {
     childSessionId: SessionId;
     parentToolCallId: string;
     agentType: string;
     title: string;
     traceContext: TraceContext;
   }

   /** Sesi anak yang sudah dibuat host; event dengan sessionId anak disimpan lalu diteruskan ke v4. */
   export interface ExternalChildSessionHandle {
     readonly sessionId: SessionId;
     appendEvent(event: SessionEvent, traceContext: TraceContext): Promise<void>;
   }
   ```
3. Di `ExternalEngineControllerDeps`, tambahkan field opsional setelah `persistGeneratedTitle`:
   ```ts
   /**
    * Membuat sesi anak `subagent_child` untuk satu subagent. Tidak ada = host tidak mendukung;
    * mesin memakai ringkasan di kartu seperti sebelumnya.
    */
   openChildSession?: (input: ExternalChildSessionInput) => Promise<ExternalChildSessionHandle>;
   ```
4. Ekspor kedua tipe baru dari `external-engine/index.ts`, di blok `export type { … } from "./contract.js"`.
5. Di `external-engine/CONTRACT.md`, tambahkan satu poin yang menjelaskan `openChildSession` dan merujuk ke spec.
6. Bila P0 menulis bentuk lain di Log, ikuti Log.

**Selesai bila:** `pnpm typecheck`, `pnpm lint`, dan `pnpm architecture:check --changed` lolos. Tidak ada file lain yang berubah.

---

## H2 — Buang bingkai hand-back (Haiku)

**Masalah:** ringkasan kartu sekarang menampilkan `general-purpose · success — [Subagent hand-back] The text below is the final report …`.

1. Di `apps/zcode-cli/packages/bootstrap/src/claude-cli-runtime/claudeChatSubagent.ts`, buat fungsi murni yang diekspor:
   ```ts
   /** Membuang bingkai harness Claude Code di depan laporan subagent; teks lain dikembalikan apa adanya. */
   export function stripSubagentHandBack(text: string): string
   ```
   Aturannya: bila teks diawali `[Subagent hand-back]`, buang semua teks sampai dan termasuk kalimat `The report follows:`, lalu `trim()` sisanya. Bila penanda akhir tidak ditemukan, kembalikan teks asli. Ambil teks persis dari fixture P0 bila sudah ada. Tanpa P0, pakai contoh di screenshot spec. Simpan kedua penanda sebagai konstanta bernama.
2. Di `onToolResult`, ganti `truncate(text, RESULT_LIMIT)` menjadi `truncate(stripSubagentHandBack(text), RESULT_LIMIT)`.
3. Tambahkan tes di `apps/zcode-cli/packages/bootstrap/tests/claude-chat-subagent.test.ts`, minimal untuk: teks berbingkai → hanya laporan; teks tanpa bingkai → sama persis; bingkai tanpa `The report follows:` → sama persis.

**Selesai bila:** tes itu lolos, ditambah typecheck dan lint.

---

## P3 — Implementasi port di host (Sonnet/Opus)

**Tujuan:** `create-app.ts` mengisi `openChildSession` pada `createExternalEngineHub({...})` (sekitar baris 1114).

Implementasinya mengikuti temuan P0. Syarat yang harus dipenuhi:

- Membuat record lewat `sessionStore.createSession` dengan `id = input.childSessionId`, `taskType: "subagent_child"`, `parentID` = sesi induk, dan workspace path/identity sama dengan induk. Pemanggilan kedua dengan id yang sama harus idempoten (memakai record yang sudah ada).
- `appendEvent` menyimpan event ke event store milik sesi **anak**, bukan event store induk, lalu meneruskannya lewat sink yang sama dengan child runtime ZCode, sehingga `ingestDetachedLiveSession` menerimanya dengan `parentSessionId` induk.
- `traceId` anak diturunkan dari trace induk (`createChildTraceContext`).
- Tanpa `sessionStore`, field ini tidak diisi.
- Tambahkan tes engineering (`apps/zcode-cli/packages/bootstrap/tests/external-child-session-port.test.ts`) yang membuktikan: record anak tercipta dengan `taskType`/`parentID` yang benar; event anak tidak muncul di event log induk; panggilan kedua idempoten.

**Selesai bila:** tes lolos, `pnpm typecheck`, `pnpm lint`, `pnpm --dir apps/zcode-cli typecheck`, dan `architecture:check` lolos. Sarankan ke user untuk menjalankan cek lengkap pre-push (task ini menyentuh jalur persistensi).

---

## H4 — Helper generik `childTranscript.ts` (Haiku)

**Tujuan:** satu kelas di `external-engine/` yang menjalankan "giliran" sesi anak. Kelas ini tidak tahu apa pun tentang Claude.

**File baru `apps/zcode-cli/packages/bootstrap/src/external-engine/childTranscript.ts`:**

```ts
export class ExternalChildTranscript {
  constructor(handle: ExternalChildSessionHandle, opts: { traceContext: TraceContext; prompt: string; logger?: Logger; sessionStore?: SessionStorePort });
  start(): void;                                            // TurnStarted (+ simpan pesan user berisi prompt)
  delta(kind: "text" | "thinking", text: string): void;     // appendSegmentDelta
  toolStart(key: string, tool: string, input: unknown): void;   // closeSegments + startExternalTool
  toolFinish(key: string, success: boolean, content: string): void; // finishExternalTool
  finish(status: "success" | "failed" | "cancelled", response?: string): void; // closeSegments + TurnComplete / TurnError
}
```

Langkah:

1. Contoh membuat event: lihat `claudeChatSession.ts` method `emit` (sekitar baris 625). Pakai `createSessionEvent(type, handle.sessionId, payload, { turnId, traceId })`, lalu serialkan semua append dalam **satu rantai promise** (`this.queue = this.queue.then(() => handle.appendEvent(...)).catch(log warn)`). Jangan memakai `setTimeout`.
2. Objek giliran: buat objek yang memenuhi `ExternalActiveTurn` (`external-engine/turn.ts`), dengan id baru dari `createTurnId`, `createMessageId`, dan `createQueryId` (cari pembuatnya di `@zcode/contracts` dengan grep). `resolve`/`reject` cukup no-op.
3. Payload `TurnStarted`/`TurnComplete`/`TurnError`: salin bentuknya dari tempat Claude memancarkannya (grep `SessionEventType.TurnStarted` dan `TurnComplete` di `claude-cli-runtime/`). Untuk `cancelled`, tiru payload stop yang dipakai Claude.
4. Persistensi: bila `sessionStore` ada, pakai `saveExternalUserMessage`, `saveExternalAssistantMessage`, dan `saveExternalToolPart` dari `./transcript.js` dengan `sessionId` anak. Lihat cara `claudeChatTranscript.ts` memanggilnya, lalu tiru polanya.
5. Ekspor kelas dari `external-engine/index.ts`.
6. Tes baru `apps/zcode-cli/packages/bootstrap/tests/external-child-transcript.test.ts` memakai handle palsu yang mencatat event. Cek: urutan `TurnStarted → delta → ToolCallScheduled → ToolCallStarted → ToolCallResult → TurnComplete`, semua event memakai sessionId anak, dan `finish("cancelled")` menghasilkan event stop.

**Selesai bila:** tes lolos, typecheck, lint, dan architecture check lolos. File ini tidak boleh mengimpor apa pun dari `claude-cli-runtime/`.

---

## H5 — Tracker Claude menulis ke sesi anak (Haiku)

**Tujuan:** bila `deps.openChildSession` ada, subagent Claude mendapat sesi anak dan kartunya bisa diklik ke panel kanan.

1. Teruskan `openChildSession` dari `ExternalEngineControllerDeps` ke `ClaudeSubagentTracker`. Cari jalur deps dari `claude-cli-runtime/controller.ts` ke `claudeChatSession.ts` (baris `new ClaudeSubagentTracker()`), lalu tambahkan parameter konstruktor opsional `openChildSession?`.
2. Di `spawn()`:
   - `childSessionId = createSessionId(\`subagent_${agentId}\`)` (impor dari `@zcode/contracts`).
   - Bila `openChildSession` ada: sertakan `childSessionId` di payload `SubagentSpawned`. Buat `ExternalChildTranscript` yang menunggu handle. Simpan janji handle di map per `agentId`; event yang datang sebelum handle siap dirantai ke janji itu, bukan dibuang. Panggil `start()` dengan prompt dari `input.prompt`.
   - Bila `openChildSession` gagal: log `warn`, hapus entri map, dan subagent itu kembali ke jalur lama (`append` ringkasan).
3. Di `onChildEvent`, bila ada transkrip anak untuk `agentId`:
   - blok `text` → `delta("text", …)` (pertahankan dedup suffix yang sudah ada lewat `emittedTextLength`);
   - blok `thinking` → `delta("thinking", block.thinking)` dengan dedup yang sama;
   - blok `tool_use` → `toolStart(id, name, input)`;
   - blok `tool_result` → `toolFinish(tool_use_id, !is_error, teks hasil)`;
   - jangan memancarkan `SubagentMessage` (kartu sekarang memakai panel kanan).
   Tanpa transkrip anak, perilaku lama dipertahankan persis.
4. Di `onToolResult`: panggil `finish(success ? "success" : "failed", teks)` lalu `SubagentStopped` (sertakan `childSessionId`). Di `closeRunning`: `finish("cancelled")` atau `finish("failed")` sesuai status.
5. Tes di `claude-chat-subagent.test.ts`: tambahkan blok `describe` baru dengan `openChildSession` palsu. Cek: `SubagentSpawned` membawa `childSessionId`; teks/tool anak masuk ke handle anak, bukan ke `SubagentMessage`; `SubagentStopped` membawa `childSessionId`; port yang gagal kembali ke perilaku lama. **Tes lama tidak boleh diubah.**

**Selesai bila:** semua tes `claude-chat-subagent.test.ts` lolos, ditambah typecheck, lint, dan architecture check.

---

## H6 — Tes replay fixture (Haiku)

1. Buat `apps/zcode-cli/packages/bootstrap/tests/claude-subagent-replay.test.ts`. Baca `tests/fixtures/claude-subagent-stream.jsonl` (async `readFile`), parse tiap baris dengan parser dari `@zcode/shared/claude-cli` (lihat cara tes lain di folder ini mem-parse baris Claude), lalu alirkan ke `ClaudeSubagentTracker` yang memakai `openChildSession` palsu.
2. Cek: satu `SubagentSpawned` dengan `childSessionId`; sesi anak menerima minimal satu teks dan satu tool call; `SubagentStopped` berstatus `success`; ringkasan tidak memuat `[Subagent hand-back]`.

**Selesai bila:** tes lolos.

---

## Z — Uji jendela + dokumen (Haiku)

1. `pnpm dev:desktop:queue`. Pilih model Claude, lalu kirim prompt yang memakai subagent.
2. Pastikan di **tema terang dan gelap**: kartu `Agent` bisa diklik; panel kanan menampilkan teks, tool, dan hasil yang bertambah selama berjalan; tidak ada composer di panel; sidebar menampilkan indikator berjalan; ringkasan kartu tanpa `[Subagent hand-back]`.
3. Tutup aplikasi, jalankan lagi, lalu buka sesi yang sama dan klik kartu. Panel harus tetap berisi.
4. `pnpm dev:desktop:stop`.
5. Perbarui bagian "Tampilan" di `docs/fungu/subagent-aktivitas-claude.md` dengan rujukan ke spec ini. Ubah status baris README.md dan README.en.md untuk fitur ini.

**Selesai bila:** semua cek lulus dan tercatat di Log (sertakan screenshot bila memungkinkan).

---

## Catatan terbuka

- Sesi cucu (subagent di dalam subagent) belum didukung; ditampilkan sebagai baris tool di transkrip anak.
- opencode belum memakai port ini; nanti cukup memanggil `deps.openChildSession` + `ExternalChildTranscript`.

## Log

| Tanggal | Task | Commit | Catatan |
| --- | --- | --- | --- |
