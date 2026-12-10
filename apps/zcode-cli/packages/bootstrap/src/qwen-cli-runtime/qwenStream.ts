/**
 * Hook stream Qwen untuk adapter ACP generik (`../acp-engine/`, docs/fungu/qwen-cli.md).
 * Bagian generik (chunk → segmen, siklus hidup tool, judul sesi, update tanpa `status`) hidup
 * di acp-engine; file ini hanya mengisi bagian khusus Qwen:
 *
 * - sumber nama tool: **`_meta.toolName`** (`read_file`, `run_shell_command`, ...; probe Q0 —
 *   bukan field `name` top-level seperti opencode); fallback `kind`/`title` sudah ditangani
 *   pemetaan;
 * - pemetaan tool **sementara** (Q7): semua tool menjadi baris tool generik dengan nama apa
 *   adanya dan `rawInput` diteruskan apa adanya (path Qwen sudah absolut, tidak dinormalkan
 *   ulang). Pemetaan penuh ke tool Fungu (`Read`/`Bash`/...) = tugas Q8 (`qwenTools.ts`);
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

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

/** qwen 0.29.8: identitas tool ada di `_meta.toolName`; `kind`/`title` field top-level biasa. */
export function qwenToolInfo(update: Record<string, unknown>): AcpToolInfo {
  const meta = asRecord(update._meta);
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

/**
 * Pemetaan sementara (Q7): baris tool generik — nama = `_meta.toolName` (fallback `kind`,
 * `title`), input = `rawInput` apa adanya. `readOnly` diturunkan dari `kind === "read"` hanya
 * untuk indikator UI; pemetaan per tool yang sesungguhnya (termasuk readOnly per nama tool)
 * dikerjakan Q8.
 */
export function qwenMapTool(info: AcpToolInfo): AcpToolMapping {
  const tool = info.name || info.kind || info.title || "tool";
  return {
    tool,
    input: { ...(info.rawInput ?? {}) },
    readOnly: info.kind === "read",
  };
}

/** Hook yang di-spread ke setiap stream port Qwen (hari ini hanya sesi induk; Qwen tanpa kanal anak). */
export const qwenStreamHooks = {
  toolInfo: qwenToolInfo,
  mapTool: qwenMapTool,
} satisfies AcpEngineStreamHooks;
