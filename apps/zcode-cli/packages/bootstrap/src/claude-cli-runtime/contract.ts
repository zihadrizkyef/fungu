/**
 * Public contract of the Claude CLI chat runtime inside zcode-cli (docs/claude-subscription.md).
 * A session whose model selection uses provider `claude-cli` is executed by one long-lived
 * `claude -p` stream-json process instead of the ZCode agent loop; its stream is mapped to
 * the same SessionEvents so the v4 projection, store, and permission dialog are reused.
 */
import type {
  Logger,
  QueryId,
  SessionEvent,
  SessionId,
  SessionProjection,
  SessionStorePort,
  TraceContext,
} from "@zcode/contracts";
import type { PromptAdmissionReceipt, TurnAttachment } from "@zcode/core";

/** Answer from the v4 `resolveInteraction` command, as much as the Claude bridge needs. */
export interface ClaudeInteractionAnswer {
  optionId?: string;
  freeText?: string;
  action?: "accept" | "decline" | "cancel";
}

/** Model selection as sent by the composer (`intent.modelSelection`). */
export interface ClaudeModelSelection {
  providerId: string;
  modelId: string;
  options?: { reasoningLevel?: string };
}

export interface ClaudeChatSessionOptions {
  sessionId: SessionId;
  workingDirectory: string;
  command?: string;
  model?: string | null;
  effort?: string | null;
  /**
   * Claude permission mode of the process (`default`, `acceptEdits`, `plan`, `auto`,
   * `dontAsk`, `bypassPermissions`) — already mapped from the composer mode via
   * `claudePermissionModeFromSessionMode`. `null` = no flag; `claude -p` starts in Manual.
   */
  permissionMode?: string | null;
  /** Claude `session_id` from a previous process (`--resume`). */
  resumeSessionId?: string | null;
  env?: NodeJS.ProcessEnv;
  traceContext: TraceContext;
  appendEvent: (event: SessionEvent, traceContext: TraceContext) => Promise<void>;
  /** Projection returned in `TurnResult` after the turn's events are appended. */
  readProjection: () => Promise<SessionProjection>;
  sessionStore?: SessionStorePort;
  logger?: Logger;
  /** Called when a new Claude `session_id` is seen, so it can be stored for `--resume`. */
  onClaudeSessionId?: (claudeSessionId: string) => void;
}

export interface ClaudeAdmitOptions {
  inputId?: string;
  queryId?: QueryId;
  traceContext: TraceContext;
  /** Original text before slash-command resolution. */
  displayInput?: string;
  model?: string;
  effort?: string;
  attachments?: readonly TurnAttachment[];
  /**
   * Cross-engine catch-up block (docs/claude-subscription.md §6). Sent to the CLI in front of
   * the prompt only; the stored and displayed user message keep the original text.
   */
  contextPrefix?: string;
}

/** Surface used by `input-facade`; implemented by `ClaudeChatSession`. */
export interface ClaudeChatRuntime {
  readonly busy: boolean;
  /** Settles when the running turn (if any) ends. */
  readonly idle: Promise<void>;
  admitPrompt(input: string, options: ClaudeAdmitOptions): PromptAdmissionReceipt;
  stopTurn(): void;
  close(): Promise<void>;
}
