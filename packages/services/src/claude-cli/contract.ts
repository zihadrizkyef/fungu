/**
 * Public contract of claude-cli-service (docs/claude-subscription.md): status of the user's
 * `claude` binary and the model list from the CLI. Registered only on the desktop local Host.
 */
import { ServiceChannels } from "@zcode/shared";
import type { ClaudeCliModelList, ClaudeCliStatus } from "@zcode/shared/claude-cli";
import { createServiceDescriptor } from "#src/descriptors.js";

export type { ClaudeCliModelList, ClaudeCliStatus } from "@zcode/shared/claude-cli";

/** Result of starting the login: `started` = the official `claude auth login` process is running. */
export interface ClaudeCliLoginStart {
  started: boolean;
}

export interface IClaudeCliService {
  /** Runs `claude --version` and `claude auth status`. Never reads tokens. */
  getStatus(): Promise<ClaudeCliStatus>;
  /**
   * Starts the official `claude auth login --claudeai` in the background (it opens the browser).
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
}

export const IClaudeCliService = createServiceDescriptor<IClaudeCliService>(
  ServiceChannels.ClaudeCli,
);
