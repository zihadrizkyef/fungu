/**
 * claude-model-group (T-208): grup "Claude (langganan)" untuk pemilih model composer.
 * Hook ada di `useClaudeCliModelGroup.ts`; modul ini hanya mengekspor bentuk labelnya.
 */
export interface ClaudeModelGroupLabels {
  /** Judul grup, mis. "Claude (langganan)". */
  label: string;
  /** Lencana kecil di samping judul; kosong = tanpa lencana. */
  badge?: string;
}

export { useClaudeCliModelGroup } from "./useClaudeCliModelGroup.js";
