/**
 * Public contract of claude-cli-service (docs/claude-subscription.md): status of the user's
 * `claude` binary and the model list from the CLI. Registered only on the desktop local Host.
 */
import { ServiceChannels } from "@zcode/shared";
import type {
  ClaudeCliModelList,
  ClaudeCliStatus,
  ClaudeQuotaSnapshot,
} from "@zcode/shared/claude-cli";
import { createServiceDescriptor } from "#src/descriptors.js";

export type { ClaudeCliModelList, ClaudeCliStatus } from "@zcode/shared/claude-cli";

/** Result of starting the login: `started` = the official `claude auth login` process is running. */
export interface ClaudeCliLoginStart {
  started: boolean;
  /**
   * OAuth URL the CLI wants opened, when Fungu captured it (Windows, user has no own `BROWSER`).
   * The UI opens it with the platform's openExternal; without it the CLI opened the browser itself.
   */
  url?: string;
}

/** Account-level quota from `claude -p /usage` (docs/fungu/kuota-claude-akun.md). */
export interface ClaudeCliUsage {
  /** Last successful parse; `null` when it has never succeeded. */
  quota: ClaudeQuotaSnapshot | null;
  /** `true` when the last attempt failed and `quota` is the previous value (or null). */
  stale: boolean;
}

export interface IClaudeCliService {
  /** Runs `claude --version` and `claude auth status`. Never reads tokens. */
  getStatus(): Promise<ClaudeCliStatus>;
  /**
   * Starts the official `claude auth login --claudeai` in the background. Returns the OAuth URL
   * when it was captured, so the UI opens the browser; otherwise the CLI opens it itself.
   * Fungu does not handle the login itself; the caller polls `getStatus` until it is logged in.
   * A login already in progress is reused.
   */
  login(): Promise<ClaudeCliLoginStart>;
  /**
   * Stops the `claude auth login` process started by `login()` (Esc / Ctrl+C / Cancel button in
   * the UI). Does nothing when no login is running, so it is safe to call repeatedly.
   */
  cancelLogin(): Promise<void>;
  /**
   * Model list from the CLI `initialize` response, cached per binary version. Falls back to
   * built-in aliases when the CLI does not answer. `refresh` ignores the cache.
   */
  getModels(refresh?: boolean): Promise<ClaudeCliModelList>;
  /**
   * Account quota from `claude -p /usage` (one short-lived process, no model turn, no token read).
   * Single-flight; a success younger than 30 s is served from cache unless `refresh` is set.
   * Never throws: a failed attempt returns the previous value with `stale: true`.
   */
  getUsage(options?: { refresh?: boolean }): Promise<ClaudeCliUsage>;
  /**
   * Marks the account quota cache stale (e.g. after a Claude turn spent quota).
   * The next `getUsage()` skips the 30 s success throttle and the 60 s failure backoff;
   * this method never spawns `claude` itself. Single-flight still applies.
   */
  invalidateUsage(): Promise<void>;
}

export const IClaudeCliService = createServiceDescriptor<IClaudeCliService>(
  ServiceChannels.ClaudeCli,
);
