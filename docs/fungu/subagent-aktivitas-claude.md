# Aktivitas subagent pada provider Claude

## Masalah

Provider API-key (runtime ZCode) menjalankan subagent sebagai **sesi anak** yang nyata: klik baris
`Agent`/`Task` membuka tab kanan berisi transkrip anak, dan baris chat berputar selama subagent
bekerja.

Provider Claude (langganan, lewat binary `claude`) menjalankan subagent **di dalam proses CLI**.
Stream-json CLI menandai setiap baris milik subagent dengan `parent_tool_use_id`, tetapi runtime
membuang semuanya:

```ts
// claudeChatSession.ts (sebelum perubahan)
// Subagent output is not mapped yet; the parent tool row carries the final result.
if (event.parentToolId) return;
```

Akibatnya pengguna hanya melihat kartu `Agent` yang diam: tidak ada teks anak, tidak ada aktivitas
tool anak, dan indikator loading sidebar (`SessionSummary.hasRunningSubagent`) tidak menyala.

## Aturan

- **Tidak ada sesi anak baru.** Subagent Claude hidup di proses CLI yang sama; runtime tidak punya
  jalur membuat record sesi anak (kontrak `ExternalEngine` hanya menerima deps milik satu sesi).
  Karena itu visualisasi memakai baris subagent di sesi induk, bukan tab transkrip anak.
- Runtime Claude memetakan stream bertanda `parent_tool_use_id` menjadi event sesi induk:
  - `Task`/`Agent` tool_use (top-level) → `SubagentSpawned` dengan
    `agentId = parentToolCallId = <id tool Task>`, `agentType` dari input (`subagent_type`,
    default `general-purpose`), `description`/`prompt`, `background` dari `run_in_background`.
  - Baris anak (assistant teks, tool_use, Task bersarang) → `SubagentMessage` yang menambah
    `summaryText` baris subagent. Teks asisten masuk apa adanya (markdown); tool_use masuk sebagai
    satu baris ringkas `▸ <Tool> · <ringkasan input>`; tool result anak yang gagal ditandai
    `✗ tool failed` (hasil sukses cukup diwakili baris tool_use-nya, hasil akhir tetap ada di tool
    row induk).
  - `tool_result` untuk tool `Task`/`Agent` → `SubagentStopped` dengan status `success`/`failed`,
    `summaryText` ringkas, dan `result`.
  - Bila giliran dihentikan pengguna, setiap subagent yang masih `running` ditutup dengan
    `SubagentStopped` status `cancelled` (tidak ada baris yang berputar selamanya).
- Satu subagent = satu `agentId` = tool call id `Task`/`Agent` yang memicunya. Subagent bersarang
  memakai tool call `Task` bersarangnya sendiri, jadi rekursi tetap benar tanpa tabel tambahan.
- Event tidak ditandai `background` kecuali input meminta `run_in_background`, sehingga
  `SubagentRow.backgrounded`/`workId` tetap konsisten dengan semantik provider lain.
- Pesan anak memakai `summaryText` yang ada (append lewat `row.delta`) dan **tidak** menambah field
  protokol baru. Batas panjang per pesan: teks 1200 karakter, baris tool 240 karakter, dan
  ringkasan akhir 600 karakter; total baris tetap dibatasi di klien saat dirender.

## Tampilan

> Bagian ini menggambarkan perilaku sebelum panel kanan untuk mesin luar. Rancangan pengganti
> (kartu `Agent` membuka panel kanan berisi transkrip anak, indikator berjalan di sidebar) ada di
> [subagent-panel-claude.md](subagent-panel-claude.md). Bagian ini dipertahankan sebagai catatan
> perilaku lama dan sumber kartu ringkasan `summaryText`.

- Kartu `Agent`/`Task` di sesi induk memakai baris subagent yang dipasangkan lewat
  `parentToolCallId` (mekanisme yang sudah ada: `conversationAssistantWorkItems.ts`).
- Tanpa `childSessionId` (kasus Claude), kartu menjadi **bisa dibuka** dan menampilkan bagian
  "Aktivitas subagent" berisi `summaryText` (markdown). Selama berjalan, baris ringkas kartu
  menampilkan aktivitas terbaru; setelah selesai label berubah menjadi ringkasan hasil.
- Kartu dengan `childSessionId` (provider lain) tidak berubah: tetap satu baris, transkrip lengkap
  di tab kanan.
- Indikator loading sidebar **belum** menyala: `ConversationSnapshot.subagents.running` hanya
  memuat subagent yang punya `childSessionId` (schema `runningSubagentSummarySchema` mewajibkannya),
  sedangkan subagent Claude tidak punya child session. Itu batasan proyeksi yang sudah ada, bukan
  efek samping perubahan ini; yang baru terlihat adalah aktivitas langsung di kartu Agent.

## Urutan event

```text
tool_use Task ─→ SubagentSpawned(parentToolCallId)
                    ├─ assistant teks anak ─→ SubagentMessage(summaryText += …)
                    ├─ tool_use anak ───────→ SubagentMessage(summaryText += "▸ Tool: …")
                    │    └─ tool_result anak ─→ (tidak dipetakan)
                    └─ tool_result Task ────→ ToolCallResult (induk)
                                              └─→ SubagentStopped(status, summaryText)
stopTurn ───────────────────────────────────→ SubagentStopped(cancelled) untuk yang running
```

Semua event masuk lewat `appendEvent` sesi induk, jadi v4 projection, event log (cold recovery),
dan `sessions-index` memakai jalur yang sama seperti provider lain.

## Verifikasi

- Tes engineering `apps/zcode-cli/packages/bootstrap/tests/claude-chat-subagent.test.ts`:
  Task top-level → `SubagentSpawned`; teks/tool anak → `SubagentMessage`; tool result Task →
  `SubagentStopped(success)`; giliran dihentikan → `SubagentStopped(cancelled)`.
- Pemeriksaan manual di Fungu Dev: jalankan prompt yang memakai subagent (mis. eksplorasi
  beberapa berkas) dengan provider Claude, buka kartu `Agent`, pastikan aktivitas bertambah dan
  baris sidebar berputar sampai selesai.
