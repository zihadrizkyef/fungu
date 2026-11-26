/**
 * Reads `claude --version` and `claude auth status` output. Pure. Only `loggedIn` and
 * `loginExpiresAt` are read; tokens and account data never enter the result.
 */
import type { ClaudeCliLoginStatus } from "./contract.js";

/** Version number from `claude --version` (e.g. "2.1.331 (Claude Code)"). */
export function parseClaudeVersion(output: string): string | null {
  return /\b(\d+\.\d+\.\d+)\b/.exec(output)?.[1] ?? null;
}

/** Login status from the JSON output of `claude auth status`. */
export function parseClaudeLoginStatus(
  output: string,
  now: number = Date.now(),
): ClaudeCliLoginStatus {
  let raw: unknown;
  try {
    raw = JSON.parse(output);
  } catch {
    return "unknown";
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return "unknown";
  const obj = raw as Record<string, unknown>;
  if (obj.loggedIn === false) return "logged-out";
  if (obj.loggedIn !== true) return "unknown";
  const expires = typeof obj.loginExpiresAt === "string" ? Date.parse(obj.loginExpiresAt) : NaN;
  if (!Number.isNaN(expires) && expires <= now) return "expired";
  return "logged-in";
}
