/**
 * Pure policy helpers of the opencode engine: Fungu mode -> opencode policy, the permission
 * config injected through the environment, and error classification. No process or file access.
 */
import { claudePermissionModeFromSessionMode } from "../claude-cli/index.js";
import type { OpencodeErrorCode, OpencodePolicy } from "./contract.js";

/**
 * opencode v2 config that makes it ask for every edit and shell command. Delivered through
 * `OPENCODE_CONFIG_CONTENT`, so nothing is written to the user's workspace or home. Fungu then
 * answers (or auto-allows) the resulting `session/request_permission` according to the mode, so
 * a mode switch never needs a respawn.
 *
 * v1 vs v2 (probe 2026-12-02, opencode 2.4.3): both the v2 `permissions` array and the v1
 * `permission` object are honored. Fungu only sets `permissions`; a user's own `permission`
 * key is left untouched (see `buildOpencodeEnv`), because overriding personal config is out of
 * scope. The session mode is still enforced from the incoming permission request.
 */
export const OPENCODE_ASK_CONFIG = {
  $schema: "https://opencode.ai/config.json",
  permissions: [
    { action: "edit", resource: "*", effect: "ask" },
    { action: "shell", resource: "*", effect: "ask" },
  ],
} as const;

/**
 * Composer mode -> opencode policy. Unknown/absent mode = ask (never silently full access).
 * Mode vocabulary and aliases are shared with the Claude engine (`claudePermissionModeFromSessionMode`).
 */
export function opencodePolicyFromSessionMode(mode: string | null | undefined): OpencodePolicy {
  switch (claudePermissionModeFromSessionMode(mode)) {
    case "plan":
      return { agentMode: "plan", autoAllow: "none" };
    case "acceptEdits":
      return { agentMode: "build", autoAllow: "edits" };
    case "auto":
    case "dontAsk":
    case "bypassPermissions":
      return { agentMode: "build", autoAllow: "all" };
    default:
      return { agentMode: "build", autoAllow: "none" };
  }
}

/** `true` when the policy answers a permission request of this ACP tool kind without asking. */
export function opencodeAutoAllows(policy: OpencodePolicy, kind: string | undefined): boolean {
  if (policy.autoAllow === "all") return true;
  return policy.autoAllow === "edits" && kind === "edit";
}

/**
 * Child env: the user's own environment plus the ask-permission config. An existing
 * `OPENCODE_CONFIG_CONTENT` is kept and merged (Fungu wins only for `permissions`); other keys,
 * including the user's v1 `permission` object, credentials and unrelated variables, are left
 * exactly as the user set them.
 */
export function buildOpencodeEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  let base: Record<string, unknown> = {};
  const existing = env.OPENCODE_CONFIG_CONTENT;
  if (existing) {
    try {
      const parsed: unknown = JSON.parse(existing);
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        base = parsed as Record<string, unknown>;
      }
    } catch {
      // Unparsable user value: replaced by the Fungu config rather than passed on broken.
    }
  }
  return {
    ...env,
    OPENCODE_CONFIG_CONTENT: JSON.stringify({ ...base, ...OPENCODE_ASK_CONFIG }),
  };
}

/** `opencode --version` prints `opencode v2.4.3` (or `2.4.3`); `null` when no version is found. */
export function parseOpencodeVersion(stdout: string): string | null {
  const match = /(\d+\.\d+\.\d+(?:[-+.\w]*)?)/.exec(stdout);
  return match?.[1] ?? null;
}

/** Maps a JSON-RPC error (or a spawn/exit failure text) onto a stable Fungu error. */
export function classifyOpencodeError(
  message: string,
  rpcCode?: number,
): { code: OpencodeErrorCode; message: string } {
  const text = message.trim();
  if (/enoent|not installed|command not found|is not recognized/i.test(text)) {
    return {
      code: "fungu.opencode.notInstalled",
      message: "opencode is not installed. Install opencode, then retry.",
    };
  }
  if (/auth_required|authentication required|not authenticated|unauthorized/i.test(text)) {
    return {
      code: "fungu.opencode.authRequired",
      message:
        "opencode needs you to sign in. Run `opencode auth login` in a terminal, then retry.",
    };
  }
  if (/model is unavailable/i.test(text)) {
    return {
      code: "fungu.opencode.modelUnavailable",
      message: "This opencode model is unavailable right now. Pick another free model and retry.",
    };
  }
  if (rpcCode === -32602 && /model/i.test(text)) {
    return {
      code: "fungu.opencode.modelNotFound",
      message: "opencode does not know this model. Pick another free model and retry.",
    };
  }
  if (/exit code|exited with code|sigterm|sigkill|process stopped/i.test(text)) {
    return {
      code: "fungu.opencode.processExited",
      message: `opencode stopped: ${text.slice(0, 300)}`,
    };
  }
  return {
    code: "fungu.opencode.error",
    message: text === "" ? "opencode could not answer. Try again." : text.slice(0, 500),
  };
}

/** Errors a retry cannot fix: the user must install/sign in first. */
export function isOpencodeErrorRetryable(code: OpencodeErrorCode): boolean {
  return code !== "fungu.opencode.notInstalled" && code !== "fungu.opencode.authRequired";
}
