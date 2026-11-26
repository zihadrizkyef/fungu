import { useEffect, useMemo, useState } from "react";
import type { ZCodeConfigOption } from "@zcode/shared";
import type { ClaudeCliModelList } from "@zcode/shared/claude-cli";
import type { ModelSelectGroup } from "@/ModelConfigSelect.js";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { buildClaudeModelSelectGroup, buildClaudeThoughtOption } from "./claudeComposerOptions.js";

/**
 * Composer side of the Claude subscription: the "Claude" model group (checked models only)
 * and the effort option of the selected Claude model. Both are `null` when the switch is off
 * or the local Host has no `claude-cli-service` (Web, phone, remote).
 */
export function useClaudeComposerModels(params: {
  groupLabel: string;
  providerId?: string;
  modelId?: string;
  currentEffort?: string;
  formatLevelName?: (level: string) => string;
}): { group: ModelSelectGroup | null; thoughtOption: ZCodeConfigOption | null } {
  const { groupLabel, providerId, modelId, currentEffort, formatLevelName } = params;
  const services = useBaseWorkspaceServices();
  const { settings } = useSettings({ services });
  const claudeCliService = services.claudeCliService;
  const enabled = settings?.claudeSubscriptionEnabled === true;
  const visibleModels = settings?.claudeVisibleModels;
  const [list, setList] = useState<ClaudeCliModelList | null>(null);

  useEffect(() => {
    if (!enabled || !claudeCliService) {
      setList(null);
      return;
    }
    let active = true;
    claudeCliService
      .getModels()
      .then((next) => {
        if (active) setList(next);
      })
      .catch(() => {
        if (active) setList(null);
      });
    return () => {
      active = false;
    };
  }, [enabled, claudeCliService]);

  const group = useMemo(
    () => (enabled && list ? buildClaudeModelSelectGroup(list, visibleModels, groupLabel) : null),
    [enabled, list, visibleModels, groupLabel],
  );
  const thoughtOption = useMemo(
    () =>
      enabled
        ? buildClaudeThoughtOption({
            list,
            providerId,
            modelId,
            currentValue: currentEffort,
            formatLevelName,
          })
        : null,
    [enabled, list, providerId, modelId, currentEffort, formatLevelName],
  );
  return { group, thoughtOption };
}
