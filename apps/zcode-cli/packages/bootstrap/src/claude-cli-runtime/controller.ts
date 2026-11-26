/**
 * Per-session owner of the Claude chat process. `input-facade` calls `admit` for prompts whose
 * model selection uses provider `claude-cli`; everything else keeps the ZCode runtime path.
 *
 * Order per prompt: wait for the running Claude turn (simple FIFO, no steer yet) → create the
 * process lazily (with `--resume` from the store) or reuse it → admit the prompt.
 */
import { CLAUDE_CLI_PROVIDER_ID } from "@zcode/shared/claude-cli";
import type { Logger, SessionEvent, SessionId, SessionProjection, SessionStorePort, TraceContext } from "@zcode/contracts";
import type { PromptAdmissionReceipt } from "@zcode/core";
import { ClaudeChatSession } from "./claudeChatSession.js";
import type { ClaudeAdmitOptions, ClaudeModelSelection } from "./contract.js";
import { buildCatchUp } from "./contextCatchUp.js";
import { readStoredClaudeSession, writeStoredClaudeSession } from "./sessionResume.js";

export interface ClaudeChatController {
  /** `true` when this selection must run through the Claude CLI. */
  handles(selection: { providerId?: string } | undefined): selection is ClaudeModelSelection;
  admit(
    input: string,
    selection: ClaudeModelSelection,
    mode: string | undefined,
    options: ClaudeAdmitOptions,
  ): Promise<PromptAdmissionReceipt>;
  /**
   * Catch-up block for a prompt about to run on the ZCode runtime: Claude turns the runtime has
   * not seen (docs/claude-subscription.md §6). `undefined` when there are none.
   */
  runtimeCatchUp(): Promise<string | undefined>;
  close(): Promise<void>;
}

export function createClaudeChatController(deps: {
  sessionId: SessionId;
  workingDirectory: string;
  traceContext: TraceContext;
  appendEvent: (event: SessionEvent, traceContext: TraceContext) => Promise<void>;
  readProjection: () => Promise<SessionProjection>;
  sessionStore?: SessionStorePort;
  logger: Logger;
}): ClaudeChatController {
  let session: ClaudeChatSession | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  // Claude 消息早于此刻的部分已在 cold resume 时 hydrate 进 runtime，不需要再补给它。
  const runtimeSeenUntil = Date.now();

  const ensureSession = async (
    selection: ClaudeModelSelection,
    mode: string | undefined,
  ): Promise<ClaudeChatSession> => {
    if (session?.alive) return session;
    const stored = await readStoredClaudeSession(deps.sessionStore, deps.sessionId);
    const effort = selection.options?.reasoningLevel ?? null;
    session = new ClaudeChatSession({
      sessionId: deps.sessionId,
      workingDirectory: deps.workingDirectory,
      model: selection.modelId,
      effort,
      permissionMode: mode === "plan" ? "plan" : null,
      resumeSessionId: stored?.claudeSessionId ?? null,
      traceContext: deps.traceContext,
      appendEvent: deps.appendEvent,
      readProjection: deps.readProjection,
      sessionStore: deps.sessionStore,
      logger: deps.logger,
      onClaudeSessionId: (claudeSessionId) => {
        void writeStoredClaudeSession(deps.sessionStore, deps.sessionId, {
          claudeSessionId,
          model: selection.modelId,
          effort,
        }).catch((error: unknown) =>
          deps.logger.warn("Claude session id persistence failed", {
            module: "bootstrap.claude_cli_runtime",
            error: error instanceof Error ? error.message : String(error),
          }),
        );
      },
    });
    return session;
  };

  return {
    handles: (selection): selection is ClaudeModelSelection =>
      selection?.providerId === CLAUDE_CLI_PROVIDER_ID,
    admit: (input, selection, mode, options) => {
      // Serialize admissions: the next prompt waits until the previous Claude turn ends.
      const admission = queue.then(async () => {
        const current = await ensureSession(selection, mode);
        while (current.busy) await current.idle;
        const contextPrefix = await buildCatchUp(deps.sessionStore, deps.sessionId, "claude");
        return current.admitPrompt(input, {
          ...options,
          ...(contextPrefix ? { contextPrefix } : {}),
          model: selection.modelId,
          ...(selection.options?.reasoningLevel ? { effort: selection.options.reasoningLevel } : {}),
        });
      });
      queue = admission.then(
        (receipt) => (receipt.kind === "started" ? receipt.completion.catch(() => undefined) : undefined),
        () => undefined,
      );
      return admission;
    },
    runtimeCatchUp: () => buildCatchUp(deps.sessionStore, deps.sessionId, "runtime", runtimeSeenUntil),
    close: async () => {
      await session?.close();
      session = null;
    },
  };
}
