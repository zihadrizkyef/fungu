import { useEffect, useMemo, useState } from "react";
import type { ZCodeConfigOption } from "@zcode/shared";
import type { ClaudeCliModelList } from "@zcode/shared/claude-cli";
import type { ModelSelectGroup } from "@/ModelConfigSelect.js";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { buildClaudeModelSelectGroup, buildClaudeThoughtOption } from "./claudeComposerOptions.js";

type ClaudeCliServiceRef = object;

/**
 * 原因：每次切换会话 Composer 重新挂载，列表从 null 开始等 RPC 返回，菜单明显延迟出现。
 * 按 service 实例缓存最近一次列表，挂载时先同步显示，再后台刷新（stale-while-revalidate）。
 */
const lastModelLists = new WeakMap<ClaudeCliServiceRef, ClaudeCliModelList>();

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
  const [list, setList] = useState<ClaudeCliModelList | null>(() =>
    claudeCliService ? (lastModelLists.get(claudeCliService) ?? null) : null,
  );

  useEffect(() => {
    if (!enabled || !claudeCliService) {
      setList(null);
      return;
    }
    let active = true;
    const cached = lastModelLists.get(claudeCliService);
    if (cached) setList(cached);
    claudeCliService
      .getModels()
      .then((next) => {
        lastModelLists.set(claudeCliService, next);
        if (active) setList(next);
      })
      .catch(() => {
        if (active && !lastModelLists.has(claudeCliService)) setList(null);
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
