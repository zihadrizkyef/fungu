/**
 * Public contract of the Claude CLI chat runtime inside zcode-cli (docs/claude-subscription.md).
 * A session whose model selection uses provider `claude-cli` is executed by one long-lived
 * `claude -p` stream-json process instead of the ZCode agent loop; its stream is mapped to
 * the same SessionEvents so the v4 projection, store, and permission dialog are reused.
 */
import type {
  Logger,
  SessionEvent,
  SessionId,
  SessionProjection,
  SessionStorePort,
  TraceContext,
  TurnId,
} from "@zcode/contracts";
import type { PromptAdmissionReceipt } from "@zcode/core";
import type {
  ExternalEngineAdmitOptions,
  ExternalEngineControllerDeps,
  ExternalEngineInteractionAnswer,
  ExternalEngineSelection,
} from "../external-engine/index.js";

/** Claude's view of the generic external-engine shapes (see ../external-engine/contract.ts). */
export type ClaudeInteractionAnswer = ExternalEngineInteractionAnswer;
export type ClaudeModelSelection = ExternalEngineSelection;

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
  /** Konektor claude.ai `needs-auth` yang diblokir (`--settings deniedMcpServers`). */
  deniedMcpServers?: readonly string[];
  /** Claude `session_id` from a previous process (`--resume`). */
  resumeSessionId?: string | null;
  env?: NodeJS.ProcessEnv;
  /** Diteruskan ke proses sebagai `CLAUDE_CODE_AUTO_COMPACT_WINDOW`. */
  autoCompactTokens?: number;
  traceContext: TraceContext;
  appendEvent: (event: SessionEvent, traceContext: TraceContext) => Promise<void>;
  /** Projection returned in `TurnResult` after the turn's events are appended. */
  readProjection: () => Promise<SessionProjection>;
  sessionStore?: SessionStorePort;
  /** Diteruskan dari ExternalEngineControllerDeps; lihat docs/fungu/subagent-panel-claude.md. */
  openChildSession?: ExternalEngineControllerDeps["openChildSession"];
  logger?: Logger;
  /** Called when a new Claude `session_id` is seen, so it can be stored for `--resume`. */
  onClaudeSessionId?: (claudeSessionId: string) => void;
}

export type ClaudeAdmitOptions = ExternalEngineAdmitOptions;

/** Surface used by `input-facade`; implemented by `ClaudeChatSession`. */
export interface ClaudeChatRuntime {
  readonly busy: boolean;
  /** Settles when the running turn (if any) ends. */
  readonly idle: Promise<void>;
  /** Task background Claude masih berjalan sehingga proses tidak boleh ditutup idle reaper. */
  readonly holdsBackgroundWork: boolean;
  /** Turn id of the running turn, for `TurnSteer*` payloads; `undefined` when idle. */
  readonly activeTurnId: TurnId | undefined;
  admitPrompt(input: string, options: ClaudeAdmitOptions): PromptAdmissionReceipt;
  /**
   * Steer the running turn (docs/claude-subscription.md §7 guide): persist + emit the user
   * message row now and write it to stdin; the CLI merges it at the next tool-call boundary
   * or starts a new turn after the current one ends. Throws when no turn is running.
   */
  steerPrompt(input: string, options: ClaudeAdmitOptions): void;
  stopTurn(): void;
  close(): Promise<void>;
}
