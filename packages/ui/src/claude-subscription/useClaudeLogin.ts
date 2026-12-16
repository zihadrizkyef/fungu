import { useCallback, useEffect, useRef, useState } from "react";
import { usePlatform } from "@/hooks/usePlatform.js";
import { logger } from "@/logger.js";

// Bug 根因：UI 层直接 import "@zcode/services" 违反 ui-implementation-import/module-dependency
// 两条架构规则；改为用结构类型描述登录所需的最小服务面。Langganan Claude（claudeCliService）
// dan Claude Agent（claudeAgentService）都是同一个 `claude auth login`，共用本 hook，
// 状态类型由调用方决定（只要求 installed 与 login）。
interface ClaudeLoginStatus {
  installed: boolean;
  login?: string | null;
}
interface ClaudeLoginService<TStatus extends ClaudeLoginStatus> {
  login(): Promise<{ started: boolean; url?: string }>;
  cancelLogin(): Promise<void>;
  getStatus(): Promise<TStatus>;
}

/** Polling after the login starts: every 3 s for at most 5 min (same limit as the service). */
const LOGIN_POLL_INTERVAL_MS = 3_000;
const LOGIN_POLL_ATTEMPTS = 100;

export interface ClaudeLogin {
  /** The login browser flow is running and status is being polled. */
  pending: boolean;
  /** Starts `claude auth login` through the local Host and waits until the CLI reports logged in. */
  start: () => void;
  /** Stops the running `claude auth login` process and the polling (Esc / Ctrl+C / Cancel). */
  cancel: () => void;
}

/**
 * 原因：登录由官方 `claude auth login` 在浏览器完成，Fungu 收不到完成事件。
 * 所以启动后轮询 `claude auth status`，登录成功或超时就停止。每个调用方（Composer、设置）
 * 自己持有 status，通过 onStatus 把结果写回，不共享第二份状态。
 *
 * 取消：用户可能不想继续登录（关掉浏览器、改主意）。`cancel()` 停掉 CLI 进程并让轮询立即
 * 退出；`runRef` 是这一轮登录的令牌，取消后旧轮询不会再写回 status 或改 pending。
 */
export function useClaudeLogin<TStatus extends ClaudeLoginStatus>(params: {
  service: ClaudeLoginService<TStatus> | undefined;
  onStatus: (status: TStatus) => void;
}): ClaudeLogin {
  const { service, onStatus } = params;
  const [pending, setPending] = useState(false);
  const mounted = useRef(true);
  const runRef = useRef(0);
  const onStatusRef = useRef(onStatus);
  onStatusRef.current = onStatus;
  const platform = usePlatform();
  const platformRef = useRef(platform);
  platformRef.current = platform;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const cancel = useCallback(() => {
    // 令牌推进后，正在等待的 login()/getStatus() 回来也会看到旧令牌并退出。
    runRef.current += 1;
    setPending(false);
    void Promise.resolve(service?.cancelLogin()).catch((cause: unknown) => {
      logger.warn("[claude-subscription] cancel login failed", { error: String(cause) });
    });
  }, [service]);

  const start = useCallback(() => {
    if (!service || pending) return;
    const run = ++runRef.current;
    setPending(true);
    void (async () => {
      try {
        const begun = await service.login();
        if (!mounted.current || runRef.current !== run) {
          // 取消发生在 login() 返回之前：进程可能已经起来了，顺手停掉，别留下孤儿。
          if (begun.started) await service.cancelLogin().catch(() => undefined);
          return;
        }
        if (!begun.started) {
          logger.warn("[claude-subscription] login could not start");
          return;
        }
        // 原因：CLI 自带的 opener 在 Host 后台进程里会静默失败（"Waiting for login" 但浏览器不弹）。
        // Host 截到 OAuth URL 时由前台平台层打开；没有 URL 表示 CLI 已自己打开（用户设置了 BROWSER）。
        if (begun.url) platformRef.current.openExternal(begun.url);
        for (
          let attempt = 0;
          attempt < LOGIN_POLL_ATTEMPTS && mounted.current && runRef.current === run;
          attempt++
        ) {
          await new Promise((resolve) => setTimeout(resolve, LOGIN_POLL_INTERVAL_MS));
          if (!mounted.current || runRef.current !== run) return;
          const next = await service.getStatus();
          if (!mounted.current || runRef.current !== run) return;
          onStatusRef.current(next);
          if (next.installed && next.login === "logged-in") return;
        }
      } catch (cause) {
        logger.warn("[claude-subscription] login failed", { error: String(cause) });
      } finally {
        if (mounted.current && runRef.current === run) setPending(false);
      }
    })();
  }, [service, pending]);

  // Esc / Ctrl+C membatalkan login yang sedang menunggu (permintaan user 2026-12-02).
  // Ctrl+C di input tetap dipakai untuk menyalin teks, jadi di sana tidak dirampas.
  useEffect(() => {
    if (!pending || !service) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.repeat) return;
      if (event.key === "Escape") {
        event.preventDefault();
        cancel();
        return;
      }
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== "c") return;
      const target = event.target as HTMLElement | null;
      const editable =
        target !== null &&
        (target.isContentEditable || target.tagName === "INPUT" || target.tagName === "TEXTAREA");
      if (editable) return;
      event.preventDefault();
      cancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pending, service, cancel]);

  return { pending, start, cancel };
}
