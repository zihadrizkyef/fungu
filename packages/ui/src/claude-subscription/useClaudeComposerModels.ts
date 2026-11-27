import { useEffect, useMemo, useState } from "react";
import type { ZCodeConfigOption } from "@zcode/shared";
import type { ClaudeCliModelList, ClaudeCliStatus } from "@zcode/shared/claude-cli";
import type { ModelSelectGroup } from "@/ModelConfigSelect.js";
import { useSettings } from "@/hooks/useSettingService.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import {
  buildClaudeModelSelectGroup,
  buildClaudeThoughtOption,
  isClaudeCliProvider,
} from "./claudeComposerOptions.js";
import { useClaudeLogin, type ClaudeLogin } from "./useClaudeLogin.js";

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
 *
 * `login` is set only while a Claude model is selected and the CLI is installed but not logged
 * in (`logged-out` / `expired`): the composer then shows a Login shortcut.
 */
export function useClaudeComposerModels(params: {
  groupLabel: string;
  providerId?: string;
  modelId?: string;
  currentEffort?: string;
  formatLevelName?: (level: string) => string;
}): {
  group: ModelSelectGroup | null;
  thoughtOption: ZCodeConfigOption | null;
  login: ClaudeLogin | null;
} {
  const { groupLabel, providerId, modelId, currentEffort, formatLevelName } = params;
  const services = useBaseWorkspaceServices();
  const { settings } = useSettings({ services });
  const claudeCliService = services.claudeCliService;
  const enabled = settings?.claudeSubscriptionEnabled === true;
  const visibleModels = settings?.claudeVisibleModels;
  const claudeSelected = enabled && isClaudeCliProvider(providerId);
  const [loginStatus, setLoginStatus] = useState<ClaudeCliStatus | null>(null);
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

  // Login state is read only while a Claude model is selected; other chats skip the CLI call.
  useEffect(() => {
    if (!claudeSelected || !claudeCliService) {
      setLoginStatus(null);
      return;
    }
    let active = true;
    const read = () => {
      claudeCliService
        .getStatus()
        .then((next) => {
          if (active) setLoginStatus(next);
        })
        .catch(() => {
          if (active) setLoginStatus(null);
        });
    };
    read();
    // 原因：登录可能在会话中途过期（发送后才报 "Not logged in"），或用户在终端里登录/登出。
    // 窗口重新获得焦点时再读一次，让 Login 按钮随错误出现、随登录消失。
    window.addEventListener("focus", read);
    return () => {
      active = false;
      window.removeEventListener("focus", read);
    };
  }, [claudeSelected, claudeCliService]);
  const login = useClaudeLogin({ service: claudeCliService, onStatus: setLoginStatus });
  const loginRequired =
    loginStatus?.installed === true &&
    (loginStatus.login === "logged-out" || loginStatus.login === "expired");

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
  return { group, thoughtOption, login: claudeSelected && loginRequired ? login : null };
}
