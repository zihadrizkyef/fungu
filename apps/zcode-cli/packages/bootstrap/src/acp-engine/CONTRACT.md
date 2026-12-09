# acp-engine

Lapisan ACP generik untuk semua mesin luar yang bicara Agent Client Protocol (docs/fungu/mesin-luar-agnostik.md, docs/fungu/qwen-cli.md). Q3a memuat stream adapter; sesi + controller + `AcpEngineDescriptor` penuh menyusul di Q3b. Perbedaan antar mesin hanya lewat hook/descriptor — modul ini dilarang menyebut nama mesin atau bercabang per provider.

Isi saat ini (Q3a):

- `AcpStreamPort` (`acpStream.ts`): port pemetaan stream. Field generik: `workingDirectory`, `tools` (toolCallId → `AcpToolRecord`, dibersihkan sesi di akhir giliran), `emit`/`persist` (antrean event milik sesi), `onSessionTitle?`, `saveToolPart`. Hook per engine: `toolInfo(update)` (sumber nama tool: field top-level vs `_meta`), `mapTool(info, cwd) → {tool, input, readOnly}`, `isPlaceholderTitle?(title)`.
- `handleAcpUpdate`: `agent_message_chunk`/`agent_thought_chunk` → segmen text/thinking; `tool_call`/`tool_call_update` → siklus hidup tool bersama (`startExternalTool`/`finishExternalTool` di external-engine). Update jenis lain diabaikan aman.
- `mergeToolInfo` / `ensureToolStarted`: announcement tool (`ToolCallScheduled`/`Started`) **ditunda** sampai input asli diketahui (banyak agen mengirim `tool_call` dengan `rawInput` kosong lalu mengisinya di update berikutnya); request izin atau update final memaksa announcement supaya hasilnya selalu punya baris. `tool_call_update` **tanpa `status`** hanya menggabung info — tidak boleh menggerakkan siklus hidup lewat asumsi.
- `handleSessionInfoUpdate`: judul non-kosong dan bukan placeholder (hook engine) diteruskan ke `onSessionTitle` walau giliran sudah selesai; replay `session/load` tidak pernah sampai ke sini (sesi menelannya).
- `AcpActiveTurn`/`AcpToolRecord` (`acpTurn.ts`), `AcpToolInfo`/`readToolResultText` (`toolInfo.ts`): bentuk generik; runtime per engine meng-alias, tidak menyalin.

Invariant:

- Tanpa nama mesin, tanpa cabang providerId, tanpa IO di modul ini — proses dan antrean event milik sesi per engine.
- Satu tool: Scheduled/Started sekali, Result sekali; teks kegagalan default `"Tool failed"` bila agen tidak mengirim teks.
- `readOnly` baris tool berasal dari `mapTool`, bukan dari daftar nama tool di lapisan generik.
