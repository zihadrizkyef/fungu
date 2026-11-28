import { useCallback, useEffect, useRef, useState } from "react";
import type { ClaudeCliStatus } from "@zcode/shared/claude-cli";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { logger } from "@/logger.js";

// Bug 根因：UI 层直接 import "@zcode/services" 违反 ui-implementation-import/module-dependency
// 两条架构规则；改为从 workspace services hook 的返回类型派生服务类型，与 useClaudeSubscription
// /useClaudeComposerModels 的访问方式一致（结构类型不变，运行时零改动）。
type ClaudeCliService = ReturnType<typeof useBaseWorkspaceServices>["claudeCliService"];

/** Polling after the login starts: every 3 s for at most 5 min (same limit as the service). */
const LOGIN_POLL_INTERVAL_MS = 3_000;
const LOGIN_POLL_ATTEMPTS = 100;

export interface ClaudeLogin {
  /** The login browser flow is running and status is being polled. */
  pending: boolean;
  /** Starts `claude auth login` through the local Host and waits until the CLI reports logged in. */
  start: () => void;
}

/**
 * 原因：登录由官方 `claude auth login` 在浏览器完成，Fungu 收不到完成事件。
 * 所以启动后轮询 `claude auth status`，登录成功或超时就停止。每个调用方（Composer、设置）
 * 自己持有 status，通过 onStatus 把结果写回，不共享第二份状态。
 */
export function useClaudeLogin(params: {
  service: ClaudeCliService;
  onStatus: (status: ClaudeCliStatus) => void;
}): ClaudeLogin {
  const { service, onStatus } = params;
  const [pending, setPending] = useState(false);
  const mounted = useRef(true);
  const onStatusRef = useRef(onStatus);
  onStatusRef.current = onStatus;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const start = useCallback(() => {
    if (!service || pending) return;
    setPending(true);
    void (async () => {
      try {
        const begun = await service.login();
        if (!begun.started) {
          logger.warn("[claude-subscription] login could not start");
          return;
        }
        for (let attempt = 0; attempt < LOGIN_POLL_ATTEMPTS && mounted.current; attempt++) {
          await new Promise((resolve) => setTimeout(resolve, LOGIN_POLL_INTERVAL_MS));
          if (!mounted.current) return;
          const next = await service.getStatus();
          if (!mounted.current) return;
          onStatusRef.current(next);
          if (next.installed && next.login === "logged-in") return;
        }
      } catch (cause) {
        logger.warn("[claude-subscription] login failed", { error: String(cause) });
      } finally {
        if (mounted.current) setPending(false);
      }
    })();
  }, [service, pending]);

  return { pending, start };
}
