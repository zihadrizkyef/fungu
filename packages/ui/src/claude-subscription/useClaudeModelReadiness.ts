import { isRemoteWorkspaceIdentity } from "@zcode/shared";
import type { ExternalEngineModelReadiness } from "@/external-engine/index.js";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";

/**
 * Kesiapan Claude sebagai sumber model mesin luar: sakelar langganan hidup dan workspace lokal.
 * Pindahan dari gerbang draft (`useDraftModelReadinessGate`) agar gerbang tidak lagi membaca
 * `claudeSubscriptionEnabled`. Pemilik sakelar tetap AppSettings.
 */
export function useClaudeModelReadiness(params: {
  workspaceIdentity?: string;
}): ExternalEngineModelReadiness {
  const { settings } = useSettings({ services: useBaseWorkspaceServices() });
  const ready =
    settings?.claudeSubscriptionEnabled === true &&
    !isRemoteWorkspaceIdentity(params.workspaceIdentity ?? "");
  return ready ? "ready" : "missing";
}
