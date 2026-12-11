/**
 * Hook stream opencode untuk adapter ACP generik (`../acp-engine/`, docs/fungu/qwen-cli.md Q3a).
 * Bagian generik (pemetaan chunk → segmen, siklus hidup tool, judul sesi) hidup di acp-engine;
 * file ini hanya mengisi bagian khusus opencode:
 *
 * - sumber nama tool: field **`name` top-level** huruf kecil (v2.4.3: `read`, `write`, `edit`,
 *   `execute`, ...); `rawInput.path` relatif → pemetaan menormalkannya ke cwd sesi
 *   (`opencodeTools.ts`);
 * - filter judul placeholder sesi baru (`New session - <ISO>`), supaya judul asli tidak
 *   terkunci placeholder (docs/fungu/session-title-ai.md).
 *
 * Fungsi generik diekspor ulang dengan nama yang sudah dipakai pemanggil opencode lama.
 */
import {
  closeAcpSegments,
  type AcpStreamPort,
  type AcpToolInfo,
  type AcpToolMapping,
} from "../acp-engine/index.js";
import {
  isReadOnlyOpencodeTool,
  normalizeOpencodeTool,
  readDiff,
  readLocations,
  readRawInput,
} from "./opencodeTools.js";

export type OpencodeStreamPort = AcpStreamPort;

/** opencode v2.4.3: identitas tool di field top-level (`name`/`kind`/`title`). */
export function opencodeToolInfo(update: Record<string, unknown>): AcpToolInfo {
  return {
    ...(typeof update.name === "string" ? { name: update.name } : {}),
    ...(typeof update.kind === "string" ? { kind: update.kind } : {}),
    ...(typeof update.title === "string" ? { title: update.title } : {}),
    rawInput: readRawInput(update.rawInput),
    locations: readLocations(update.locations),
    diff: readDiff(update.content),
  };
}

/** Nama + input baris Fungu dari info terakumulasi; readOnly dari daftar tool opencode. */
export function opencodeMapTool(info: AcpToolInfo, workingDirectory: string): AcpToolMapping {
  const { tool, input } = normalizeOpencodeTool(info, workingDirectory);
  return { tool, input, readOnly: isReadOnlyOpencodeTool(tool) };
}

/**
 * Judul placeholder yang dibuat opencode saat sesi baru (`New session - <ISO>`); bukan judul
 * yang ditampilkan sebagai nama sesi yang bermakna. Controller hanya meneruskan judul pertama
 * sekali per sesi, jadi placeholder harus dilewati supaya judul asli tidak terkunci.
 */
export function isOpencodePlaceholderTitle(title: string): boolean {
  return /^new session\s*[-–]\s*\d{4}-\d{2}-\d{2}T/i.test(title.trim());
}

/** Hook yang di-spread ke setiap stream port opencode (sesi induk dan anak subagent). */
export const opencodeStreamHooks = {
  toolInfo: opencodeToolInfo,
  mapTool: opencodeMapTool,
  isPlaceholderTitle: isOpencodePlaceholderTitle,
} satisfies Partial<AcpStreamPort>;

export {
  ensureToolStarted,
  handleAcpUpdate,
  handleSessionInfoUpdate,
  mergeToolInfo,
} from "../acp-engine/index.js";
export const closeOpencodeSegments = closeAcpSegments;
