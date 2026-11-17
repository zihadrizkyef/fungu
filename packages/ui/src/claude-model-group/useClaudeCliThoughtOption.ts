import { useEffect, useMemo, useState } from "react";
import type { ZCodeConfigOption } from "@zcode/shared";
import type { DaftarModelClaudeView } from "@zcode/shared/claude-cli";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { bangunOpsiEffortClaude } from "@/lib/claudeCliThoughtOption.js";

/** Ambil level effort dari CLI untuk model Claude yang sedang dipilih (T-214). */
export function useClaudeCliThoughtOption(
  providerId?: string,
  modelId?: string,
  currentValue?: string,
  formatLevelName?: (level: string) => string,
): ZCodeConfigOption | null {
  const services = useBaseWorkspaceServices();
  const { settings } = useSettings({ services });
  const [view, setView] = useState<DaftarModelClaudeView | null>(null);
  const nyala = settings?.claudeSubscriptionEnabled === true;

  useEffect(() => {
    if (!nyala || !services.claudeCliService) {
      setView(null);
      return;
    }
    let aktif = true;
    services.claudeCliService
      .getDaftarModel()
      .then((hasil) => {
        if (aktif) setView(hasil);
      })
      .catch(() => {
        if (aktif) setView(null);
      });
    return () => {
      aktif = false;
    };
  }, [nyala, services.claudeCliService]);

  return useMemo(
    () => bangunOpsiEffortClaude({ view, providerId, modelId, currentValue, formatLevelName }),
    [view, providerId, modelId, currentValue, formatLevelName],
  );
}
