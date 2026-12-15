/**
 * Turns the generic `claude` binary status into the Claude Agent traffic light. Pure.
 */
import type { ClaudeCliStatus } from "../claude-cli/index.js";
import {
  CLAUDE_AGENT_MIN_CLAUDE_VERSION,
  type ClaudeAgentState,
  type ClaudeAgentStatus,
  type ClaudeAgentTone,
} from "./contract.js";

/**
 * Compares two `x.y.z` versions: negative when `a < b`, 0 when equal, positive when `a > b`.
 * `null` when either side is not a plain dotted number (the caller decides what that means).
 */
export function compareClaudeVersions(a: string, b: string): number | null {
  const parse = (value: string): number[] | null => {
    const numbers = value
      .trim()
      .split(".")
      .map((part) => (/^\d+$/.test(part) ? Number(part) : Number.NaN));
    return numbers.every((n) => Number.isFinite(n)) ? numbers : null;
  };
  const left = parse(a);
  const right = parse(b);
  if (!left || !right) return null;
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * `true` when `version` is at least the minimum. A missing/unreadable version counts as supported:
 * the check must not block a binary whose `--version` output we merely cannot read.
 */
export function isClaudeAgentVersionSupported(
  version: string | null,
  minVersion: string = CLAUDE_AGENT_MIN_CLAUDE_VERSION,
): boolean {
  if (version === null) return true;
  const result = compareClaudeVersions(version, minVersion);
  return result === null || result >= 0;
}

const TONE_BY_STATE: Record<ClaudeAgentState, ClaudeAgentTone> = {
  ready: "ready",
  "needs-login": "attention",
  "needs-update": "attention",
  "not-found": "error",
  failed: "error",
  unknown: "neutral",
};

/**
 * Order matters: a missing binary beats everything; an old binary is reported before login
 * (it cannot run the provider even when logged in); login `unknown` (unparseable `auth status`)
 * stays neutral instead of nagging the user to log in.
 */
export function toClaudeAgentStatus(
  status: ClaudeCliStatus,
  minVersion: string = CLAUDE_AGENT_MIN_CLAUDE_VERSION,
): ClaudeAgentStatus {
  const build = (
    state: ClaudeAgentState,
    rest: Partial<ClaudeAgentStatus> = {},
  ): ClaudeAgentStatus => ({
    state,
    tone: TONE_BY_STATE[state],
    installed: false,
    version: null,
    login: null,
    minVersion,
    ...rest,
  });
  if (!status.installed) return build(status.reason === "not-found" ? "not-found" : "failed");
  const base = { installed: true, version: status.version, login: status.login };
  if (!isClaudeAgentVersionSupported(status.version, minVersion)) {
    return build("needs-update", base);
  }
  if (status.login === "logged-in") return build("ready", base);
  if (status.login === "unknown") return build("unknown", base);
  return build("needs-login", base);
}
