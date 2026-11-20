/**
 * Contoh pemakaian: composer memanggil hook dengan label yang sudah diterjemahkan.
 */
import type { ClaudeModelGroupLabels } from "./contract.js";
import { useClaudeCliModelGroup } from "./useClaudeCliModelGroup.js";

export function useExampleClaudeModelGroup(labels: ClaudeModelGroupLabels) {
  return useClaudeCliModelGroup(labels);
}
