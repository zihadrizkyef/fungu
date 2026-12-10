/**
 * Hook stream Qwen untuk adapter ACP generik (`../acp-engine/`, docs/fungu/qwen-cli.md).
 * Bagian generik (chunk → segmen, siklus hidup tool, judul sesi, update tanpa `status`) hidup
 * di acp-engine; file ini hanya mengisi bagian khusus Qwen:
 *
 * - sumber nama tool: **`_meta.toolName`** (`read_file`, `run_shell_command`, ...; probe Q0 —
 *   bukan field `name` top-level seperti opencode); fallback `kind` ditangani pemetaan;
 * - pemetaan tool ke baris Fungu (`Read`/`Bash`/...) = tabel Q8 di `qwenTools.ts`; tool tak
 *   dikenal (termasuk MCP) jatuh ke baris generik dengan nama dari `title` ACP;
 * - progres subagent anak (`_meta.subagentProgress`) bukan tool baru: update semacam itu
 *   menumpang `toolCallId` induk milik tool `agent` dan disaring di `qwenToolInfo` agar tidak
 *   menimpa identitas kartu induk (panel subagent penuh = Catatan terbuka di papan kerja);
 * - tanpa hook `isPlaceholderTitle`: bentuk placeholder judul Qwen belum teramati (Q0);
 *   `session_info_update` juga belum teramati, jadi judul biasanya jatuh ke jalur fallback
 *   judul-dari-prompt-pertama milik core (titleSource `first_input`).
 */
import {
  readDiff,
  readLocations,
  readRawInput,
  type AcpEngineStreamHooks,
  type AcpToolInfo,
  type AcpToolMapping,
} from "../acp-engine/index.js";
import { normalizeQwenTool } from "./qwenTools.js";

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

/** qwen 0.29.8: identitas tool ada di `_meta.toolName`; `kind`/`title` field top-level biasa. */
export function qwenToolInfo(update: Record<string, unknown>): AcpToolInfo {
  const meta = asRecord(update._meta);
  // Invariant (Q0/Q8): progres anak subagent tiba sebagai `tool_call_update` pada `toolCallId`
  // induk dengan `_meta.subagentProgress:true`. Info kosong membuat merge generik mempertahankan
  // record induk apa adanya (nama/input kartu `Agent` tidak tertimpa tool anak), dan karena id-nya
  // milik induk, update ini tidak pernah membuat baris tool kedua.
  if (meta.subagentProgress === true) return {};
  const name = typeof meta.toolName === "string" && meta.toolName !== "" ? meta.toolName : undefined;
  return {
    // Fallback nama: `kind` (KIND_MAP read/execute/...) bila `_meta.toolName` absen.
    ...(name ? { name } : {}),
    ...(typeof update.kind === "string" ? { kind: update.kind } : {}),
    ...(typeof update.title === "string" ? { title: update.title } : {}),
    rawInput: readRawInput(update.rawInput),
    locations: readLocations(update.locations),
    diff: readDiff(update.content),
  };
}

/** Pemetaan final (Q8): tabel `_meta.toolName` → tool Fungu di `qwenTools.ts`. */
export function qwenMapTool(info: AcpToolInfo): AcpToolMapping {
  return normalizeQwenTool(info);
}

/** Hook yang di-spread ke setiap stream port Qwen (hari ini hanya sesi induk; Qwen tanpa kanal anak). */
export const qwenStreamHooks = {
  toolInfo: qwenToolInfo,
  mapTool: qwenMapTool,
} satisfies AcpEngineStreamHooks;
