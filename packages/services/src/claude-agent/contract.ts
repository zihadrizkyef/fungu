/**
 * Public contract of claude-agent-service (docs/fungu/claude-sebagai-model.md): status, login and
 * model list of the user's `claude` binary for the `claude-agent` model provider (Claude as a plain
 * model of the ZCode agent). Registered only on the desktop local Host.
 */
import { ServiceChannels } from "@zcode/shared";
import type { ClaudeAgentStatus } from "@zcode/shared/claude-agent";
import type { ClaudeCliModelList } from "@zcode/shared/claude-cli";
import { createServiceDescriptor } from "#src/descriptors.js";
import type { ClaudeCliLoginStart } from "../claude-cli/contract.js";

export type { ClaudeAgentStatus } from "@zcode/shared/claude-agent";
export type { ClaudeCliLoginStart, ClaudeCliModelList } from "../claude-cli/contract.js";

export interface IClaudeAgentService {
  /**
   * Finds `claude` (`FUNGU_CLAUDE_BIN`, else `PATH`), runs `claude --version` and
   * `claude auth status`, and returns the traffic light (green/yellow/red/grey) including the
   * minimum-version check. Never reads tokens or login files; never throws.
   */
  getStatus(): Promise<ClaudeAgentStatus>;
  /**
   * Starts the official `claude auth login --claudeai` in the background (same behaviour as the
   * Claude subscription login). Fungu runs no login flow of its own; the caller polls `getStatus`.
   * `started: false` when the binary is missing. A login already in progress is reused.
   */
  login(): Promise<ClaudeCliLoginStart>;
  /** Stops the login process started by `login()`. Does nothing when none is running. */
  cancelLogin(): Promise<void>;
  /**
   * Models the user's `claude` offers (the same `initialize` answer the Agent SDK reads for
   * `supportedModels` / `supportedEffortLevels`), cached per binary version. Fallback aliases
   * (`source: "fallback"`) when the binary is missing or silent. `refresh` ignores the cache.
   */
  getModels(refresh?: boolean): Promise<ClaudeCliModelList>;
}

export const IClaudeAgentService = createServiceDescriptor<IClaudeAgentService>(
  ServiceChannels.ClaudeAgent,
);
