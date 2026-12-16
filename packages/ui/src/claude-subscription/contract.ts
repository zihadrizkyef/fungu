/**
 * Public contract of the Fungu Claude subscription UI (docs/claude-subscription.md):
 * the Settings → Model card and the composer model group / effort option.
 */
import type { ClaudeAgentStatus } from "@zcode/shared/claude-agent";
import type { ClaudeCliModelList, ClaudeCliStatus } from "@zcode/shared/claude-cli";

/** Status dot of the settings card. */
export type ClaudeSubscriptionTone = "ready" | "attention" | "error" | "neutral";

export interface ClaudeSubscriptionState {
  /** `claude-cli-service` exists only on the desktop local Host. */
  available: boolean;
  enabled: boolean;
  saving: boolean;
  checking: boolean;
  /** null = not checked yet (or the switch is off). */
  status: ClaudeCliStatus | null;
  /** null = not loaded yet or the binary cannot run. */
  models: ClaudeCliModelList | null;
  tone: ClaudeSubscriptionTone;
  isModelVisible: (value: string) => boolean;
  setEnabled: (next: boolean) => Promise<void>;
  setModelVisible: (value: string, visible: boolean) => Promise<void>;
  recheck: () => Promise<void>;
  /** Login browser flow (official `claude auth login`) is running. */
  loginPending: boolean;
  startLogin: () => void;
  /** Stops the pending login process (Esc / Ctrl+C / Cancel). */
  cancelLogin: () => void;
}

/**
 * State of the Settings → Model → "Claude Agent" panel (docs/fungu/claude-sebagai-model.md): Claude
 * as a plain model of the ZCode agent. Same shape as the subscription card, with the Claude Agent
 * status (`ready` / `needs-login` / `needs-update` / `not-found` ...). `available` is false where
 * `claude-agent-service` does not exist (Web, remote, phone).
 */
export interface ClaudeAgentUiState {
  available: boolean;
  enabled: boolean;
  saving: boolean;
  checking: boolean;
  /** null = not checked yet (or the switch is off). */
  status: ClaudeAgentStatus | null;
  models: ClaudeCliModelList | null;
  tone: ClaudeSubscriptionTone;
  isModelVisible: (value: string) => boolean;
  setEnabled: (next: boolean) => Promise<void>;
  setModelVisible: (value: string, visible: boolean) => Promise<void>;
  recheck: () => Promise<void>;
  loginPending: boolean;
  startLogin: () => void;
  cancelLogin: () => void;
}

/** Group key of the Claude models in the composer model menu. */
export const CLAUDE_MODEL_GROUP_KEY = "claude-cli-subscription";

/** Warna titik status Claude (dipakai di kartu dan item nav Model). */
export const CLAUDE_SUBSCRIPTION_TONE_CLASS: Record<ClaudeSubscriptionTone, string> = {
  ready: "text-success",
  attention: "text-warning",
  error: "text-destructive",
  neutral: "text-foreground-subtlest",
};
