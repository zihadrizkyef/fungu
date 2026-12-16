/**
 * Contoh pemakaian claude-agent: ubah status `claude` jadi lampu Claude Agent dan putuskan
 * apakah provider boleh dipakai.
 */
import type { ClaudeCliStatus } from "../claude-cli/index.js";
import { toClaudeAgentStatus } from "./index.js";

export function exampleClaudeAgentUsable(cliStatus: ClaudeCliStatus): boolean {
  return toClaudeAgentStatus(cliStatus).state === "ready";
}
