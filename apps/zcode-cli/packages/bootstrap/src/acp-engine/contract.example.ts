/**
 * acp-engine usage example: wire the per-engine hooks into a stream port, then feed the raw
 * `session/update` notifications of one turn to the generic adapter.
 */
import {
  handleAcpUpdate,
  handleSessionInfoUpdate,
  type AcpStreamPort,
  type AcpToolInfo,
  type AcpToolMapping,
} from "./index.js";

/** Hook identitas tool: mesin ini menaruh nama tool di field top-level `name`. */
function toolInfo(update: Record<string, unknown>): AcpToolInfo {
  return {
    ...(typeof update.name === "string" ? { name: update.name } : {}),
    ...(typeof update.kind === "string" ? { kind: update.kind } : {}),
    rawInput: typeof update.rawInput === "object" && update.rawInput !== null
      ? (update.rawInput as Record<string, unknown>)
      : {},
  };
}

/** Hook pemetaan tool: nama engine → baris tool Fungu + tingkat akses. */
function mapTool(info: AcpToolInfo): AcpToolMapping {
  return { tool: info.name ?? "tool", input: info.rawInput ?? {}, readOnly: info.kind === "read" };
}

export function exampleStreamOneUpdate(
  base: Omit<AcpStreamPort, "toolInfo" | "mapTool">,
  turn: Parameters<typeof handleAcpUpdate>[1],
  update: Record<string, unknown>,
): void {
  const port: AcpStreamPort = { ...base, toolInfo, mapTool };
  // Judul diproses walau tidak ada giliran aktif; update tool/teks butuh giliran.
  handleSessionInfoUpdate(port, update);
  handleAcpUpdate(port, turn, update);
}
