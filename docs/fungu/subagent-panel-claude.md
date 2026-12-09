# Panel kanan untuk subagent mesin luar (Claude dan opencode)

> Papan kerja: [subagent-panel-claude-tasks.md](subagent-panel-claude-tasks.md). Menggantikan bagian "Tampilan" di [subagent-aktivitas-claude.md](subagent-aktivitas-claude.md) setelah selesai.

## Masalah

Dengan provider Claude, subagent (`Task`/`Agent`) sekarang hanya muncul sebagai baris tool. Isinya cuma teks ringkasan yang dipotong (`▸ Read · …`). Ringkasan akhirnya bahkan memuat bingkai harness mentah: `[Subagent hand-back] The text below is the final report…`.

Provider ZCode (API key) sudah lebih baik: klik kartu `Agent` membuka **panel kanan**. Panel itu berisi transkrip lengkap sesi anak (teks, thinking, tool, hasil) dan hanya bisa dibaca. Fungu harus memberi pengalaman yang sama untuk mesin luar.

## Kenapa sekarang tidak bisa dibuka

Panel kanan (`openSubagentSessionFromSummary` di `packages/ui/src/v4/ConversationAgentToolCallRow.tsx`) hanya aktif bila baris subagent punya `childSessionId`. Runtime Claude tidak pernah mengisi `childSessionId` karena dua hal:

1. Kontrak `ExternalEngineControllerDeps` hanya memberi `appendEvent` milik sesi induk, jadi tidak ada cara membuat sesi anak.
2. Tracker `claudeChatSubagent.ts` meringkas baris anak menjadi `summaryText`, tidak menulisnya ke sesi tersendiri.

## Aturan produk

- Klik kartu `Agent`/`Task` dari giliran Claude membuka panel kanan dengan transkrip subagent, sama seperti provider ZCode. Panel itu hanya bisa dibaca, tanpa composer.
- Isi panel: teks jawaban, thinking (bila CLI mengirimnya), setiap tool call beserta input dan hasilnya, serta status akhir.
- Isi panel bertambah selama subagent berjalan, **per pesan utuh**: Claude Code 2.1.335 tidak mengirim `stream_event` (delta per token) untuk subagent.
- Laporan akhir subagent datang lewat tool `SubagentHandback` (`input.message`). Laporan itu tampil sebagai jawaban terakhir di panel, bukan sebagai baris tool, dan juga menjadi ringkasan di kartu.
- Sumber laporan berurutan: (1) baris anak `tool_use SubagentHandback`; (2) `system/task_notification.handback_report.text` dengan `tool_use_id` induk (cadangan bila baris anak tidak ada/terlambat); (3) baris induk berbingkai `[Subagent hand-back]` (CLI lama). Teks yang sudah masuk tidak ditulis dua kali, dan baris induk itu tidak ditampilkan sebagai pesan user.
- Bila `tool_result` induk (hanya pointer) tiba sebelum laporan, transkrip anak tidak ditutup dulu (`pendingFinish`); begitu juga bila `tool_result` Agent tidak pernah datang (subagent latar). Penutupan menunggu laporan/status terminal, hentikan pengguna, atau proses CLI mati.
- Subagent latar bisa membuat giliran induk selesai (`TurnComplete`/`result`) lebih dulu. Baris anak, handback, dan `task_notification` yang datang sesudahnya tetap ditulis ke transkrip anak memakai giliran saat spawn; `SubagentStopped` boleh terbit setelah `TurnComplete` induk. Transkrip anak hanya ditutup oleh laporan/status terminal, hentikan pengguna, atau proses CLI mati — bukan oleh akhir giliran induk.
- Indikator loading di sidebar menyala selama ada subagent yang berjalan, karena kini ada `childSessionId`.
- Panel tetap bisa dibuka setelah aplikasi dimulai ulang (cold resume dari session store).
- Ringkasan hasil di kartu tidak memuat bingkai harness `[Subagent hand-back]`.
- Subagent bersarang (`Task` di dalam subagent) tampil sebagai baris tool di transkrip anak. Belum ada sesi cucu pada versi ini.
- Mesin yang tidak memakai port baru (opencode, host tanpa session store) tetap memakai perilaku lama: ringkasan di kartu.

## Desain

### Pemilik dan arah dependensi

| Bagian | Pemilik | Lokasi |
| --- | --- | --- |
| Membuat record sesi anak, menyimpan event anak, meneruskan event ke v4 | Host (composition root) | `app/externalChildSession.ts` (baru), dipasang di `app/create-app.ts`. `appendEvent` memakai `appendEvent` runtime induk: event store berkunci per `sessionId`, dan sink bootstrap merutekan event anak ke `ingestDetachedLiveSession`, sama seperti subagent ZCode |
| Kontrak port `openChildSession` | Modul `external-engine` | `apps/zcode-cli/packages/bootstrap/src/external-engine/contract.ts` |
| Siklus giliran anak generik (TurnStarted, segmen teks/thinking, tool, TurnComplete) | Modul `external-engine` | `external-engine/childTranscript.ts` (baru) |
| Memetakan baris stream Claude bertanda `parent_tool_use_id` | Mesin Claude | `claude-cli-runtime/claudeChatSubagent.ts` |
| Membuka panel kanan | UI (sudah ada, tanpa perubahan) | `ConversationAgentToolCallRow.tsx` |

Kode bersama tidak boleh bercabang per provider. Mesin memakai port bila ada (`deps.openChildSession`), tanpa memeriksa id provider.

### Identitas

- `agentId` = id tool call `Task`/`Agent` yang sudah dinormalisasi (seperti sekarang).
- `childSessionId` = `createSessionId(\`subagent_${agentId}\`)`. Ini aturan yang sama dengan fallback di `subagent-session-query.ts` (`candidateFromToolPart`), jadi kueri subagent cold otomatis menemukan sesi anak.
- Record sesi anak: `taskType: "subagent_child"`, `parentID` = sesi induk, workspace sama dengan induk.

### Port baru (ringkas; bentuk akhir dikunci di task H1)

```ts
export interface ExternalChildSessionInput {
  childSessionId: SessionId;
  parentToolCallId: string;
  agentType: string;
  title: string;
  traceContext: TraceContext;
}
export interface ExternalChildSessionHandle {
  readonly sessionId: SessionId;
  /** Event milik sesi anak (sessionId = childSessionId); disimpan lalu diteruskan ke v4. */
  appendEvent(event: SessionEvent, traceContext: TraceContext): Promise<void>;
}
// ExternalEngineControllerDeps:
openChildSession?: (input: ExternalChildSessionInput) => Promise<ExternalChildSessionHandle>;
```

Transkrip anak disimpan lewat helper yang sudah ada (`saveExternalAssistantMessage`, `saveExternalToolPart` di `external-engine/transcript.ts`) dengan `sessionId` anak.

### Urutan event

```text
Claude CLI stream             Tracker (mesin)              Host / v4
─────────────────             ───────────────              ─────────
tool_use Task (top-level) ──→ openChildSession() ────────→ createSession(subagent_child)
                              SubagentSpawned{childSessionId} → sesi induk
                              child: TurnStarted ─────────→ event store anak → ingestDetachedLiveSession
line parent_tool_use_id:
  text / thinking ──────────→ child: delta segmen ────────→ (sama)
  tool_use ─────────────────→ child: ToolCallScheduled ───→ (sama)
  tool_result ──────────────→ child: ToolCallResult ──────→ (sama)
tool_result Task (top-level)→ child: TurnComplete/TurnError
                              SubagentStopped{childSessionId,status} → sesi induk
stopTurn ───────────────────→ child: TurnError(cancelled) + SubagentStopped(cancelled)
```

- `openChildSession` bersifat async dan dijalankan **di antrean event induk**: `SubagentSpawned{childSessionId}` baru di-append setelah record anak ada (syarat `seedSubagents` di `product-projection.ts`). Event anak diserialkan dalam satu rantai promise per subagent yang menunggu handle. Jangan memakai timer.
- Gagal membuat sesi anak: log `warn`, lalu subagent itu kembali ke perilaku lama (ringkasan di kartu). Giliran induk tidak boleh gagal.

## opencode

Kontrak `openChildSession`, host, dan `ExternalChildTranscript` sama persis dengan Claude. Yang berbeda hanya pemeta stream di `opencode-acp-runtime/opencodeSubagent.ts`:

- Fungu mengirim opt-in `clientCapabilities._meta["opencode/child-session-updates"] = true` saat `initialize`. Isi anak lalu datang live, **per token**, lewat notifikasi `opencode/session/child_update` (`type: status` atau `update`).
- Subagent opencode (tool `subagent`) selalu berjalan di latar. Tool call induk langsung selesai dengan `rawOutput.metadata.sessionID` = id sesi anak opencode, yang menjadi penghubung ke kartu. Update anak yang datang sebelum penghubung ditahan dulu.
- Update anak dipetakan dengan `handleAcpUpdate` yang sama dengan sesi induk, lewat port yang menulis ke sesi anak. Tidak ada pemetaan kedua.
- `SubagentStopped` biasanya datang setelah giliran induk selesai (status `completed` dari kanal anak).

Fakta mentah dan langkah kerja: [papan kerja, bagian P0b dan O1–O4](subagent-panel-claude-tasks.md).

## Verifikasi

- Tes engineering bootstrap (tanpa binary asli): `claude-chat-subagent.test.ts` (diperluas), `external-child-transcript.test.ts` (baru), dan tes replay fixture stream asli (P0).
- Uji jendela di Fungu Dev (`pnpm dev:desktop:queue`), tema terang dan gelap: prompt yang memakai subagent, klik kartu, lalu pastikan panel kanan terisi, sidebar berputar, dan panel tetap terbuka setelah restart.
