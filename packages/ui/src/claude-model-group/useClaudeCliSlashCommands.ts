import { useEffect } from "react";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { aturPerintahClaude } from "./claudeCliSlashRegistry.js";
import { perintahClaudeKeSlashCommand } from "@/lib/claudeCliSlashCommands.js";
import { CLAUDE_CLI_PROVIDER_ID } from "@/lib/modelSelectionGroups.js";

/**
 * T-215: isi menu `/` dari `initialize.commands` sesuai folder kerja chat. Hanya aktif bila
 * sesi memakai model Claude langganan; provider lain memakai perintah ZCode seperti biasa.
 */
export function useClaudeCliSlashCommands(workspacePath: string | undefined, providerId?: string) {
  const services = useBaseWorkspaceServices();
  useEffect(() => {
    if (providerId !== CLAUDE_CLI_PROVIDER_ID || !workspacePath || !services.claudeCliService) {
      aturPerintahClaude([]);
      return;
    }
    let aktif = true;
    services.claudeCliService
      .getDaftarPerintah(workspacePath)
      .then((perintah) => {
        if (aktif) aturPerintahClaude((perintah ?? []).map(perintahClaudeKeSlashCommand));
      })
      .catch(() => {
        if (aktif) aturPerintahClaude([]);
      });
    return () => {
      aktif = false;
      aturPerintahClaude([]);
    };
  }, [providerId, services.claudeCliService, workspacePath]);
}
