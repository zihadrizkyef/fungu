/**
 * Public contract of the Fungu claude-agent domain module (docs/fungu/claude-sebagai-model.md):
 * status of the user's own `claude` binary seen as the backend of the `claude-agent` model provider
 * (Claude as a plain model of the ZCode agent). Pure types and constants. No token, email, or
 * account data ever enters these types. UI and docs call it "Claude Agent" (CLAUDE_AGENT_DISPLAY_NAME).
 */
import type { ClaudeCliLoginStatus } from "../claude-cli/index.js";

/**
 * Env var that overrides where the `claude` binary is. Without it the binary is searched in `PATH`.
 * Only the Claude Agent path reads it; the `claude-cli` engine keeps resolving `claude` itself.
 */
export const CLAUDE_AGENT_BINARY_ENV = "FUNGU_CLAUDE_BIN";

/**
 * Oldest `claude` that supports `settingsDelivery: "initialize"` (Agent SDK 0.3.x). Older binaries
 * cannot receive the isolated settings, so the provider refuses to run on them
 * (`verbatimPrompts` alone needs >= 2.1.248, which this also covers).
 */
export const CLAUDE_AGENT_MIN_CLAUDE_VERSION = "2.1.327";

/** What the user must do next (or `ready`). */
export type ClaudeAgentState =
  | "ready"
  | "needs-login"
  | "needs-update"
  | "not-found"
  | "failed"
  | "unknown";

/** Status dot: green = ready, yellow = the user can fix it, red = binary missing, grey = not known. */
export type ClaudeAgentTone = "ready" | "attention" | "error" | "neutral";

/** Status of the `claude` binary for the Claude Agent provider. */
export interface ClaudeAgentStatus {
  state: ClaudeAgentState;
  tone: ClaudeAgentTone;
  /** `claude` was found and answered `--version`. */
  installed: boolean;
  /** Version number, `null` when the binary is missing or printed none. */
  version: string | null;
  /** Login state from `claude auth status`; `null` when the binary is missing. */
  login: ClaudeCliLoginStatus | null;
  /** Minimum `claude` version the provider needs (`CLAUDE_AGENT_MIN_CLAUDE_VERSION`). */
  minVersion: string;
}
