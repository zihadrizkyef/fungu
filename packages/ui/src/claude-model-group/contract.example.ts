/**
 * Contoh pemakaian: composer memanggil hook dengan label yang sudah diterjemahkan.
 */
import type { ClaudeModelGroupLabels } from "./contract.js";
import { useClaudeCliModelGroup } from "./useClaudeCliModelGroup.js";

export function exampleClaudeModelGroup(labels: ClaudeModelGroupLabels) {
  return useClaudeCliModelGroup(labels);
}
