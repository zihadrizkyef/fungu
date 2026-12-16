/**
 * Public contract of claude-agent-model (docs/fungu/claude-sebagai-model.md): Claude as a plain
 * `LanguageModel` of the ai v6 runtime, driven by the user's own `claude` binary through
 * `@anthropic-ai/claude-agent-sdk`. This is the model path, NOT an external engine.
 */
import type { LanguageModel } from "ai";
import type { ClaudeAgentModelDependencies } from "./claude-agent-language-model.js";
import type { ClaudeAgentSdkModule } from "./sdk-loader.js";

export interface ClaudeAgentModelContract {
  /**
   * Build one model for `modelId` (alias or full Claude model id). Pure construction: no process is
   * started until the first call. `doGenerate` collects the stream. Aborting the call signal or
   * cancelling the stream kills that process. The child env never carries API keys (subscription
   * login only) and Claude Code settings/tools are not inherited.
   *
   * Tools: ZCode tools of the call are offered through an in-process MCP server and Claude's own
   * tools stay off. A Claude tool call is HELD: the model emits a `tool-call` part (not
   * provider-executed) plus `finish(tool-calls)` and parks the `claude` process; the ZCode runtime
   * executes the tool (permissions and modes stay ZCode's) and the next call carrying the tool
   * results resumes that same process. A changed launch signature (system, tools, model, effort)
   * or incomplete results restart the process from a transcript of the history. If tools cannot
   * be offered the call fails; it never falls back to Claude's own tools.
   *
   * Failures: an error `result` or `rate_limit_event` is classified to `fungu.claude.*` codes
   * (`loginRequired`, `quotaExhausted`, ...) on the thrown/emitted error `code`; Claude's original
   * message stays in `cause`. Login and quota errors are not retryable.
   */
  createModel(modelId: string, dependencies?: ClaudeAgentModelDependencies): LanguageModel;
  /**
   * Load the SDK once, lazily. A failed load is not cached, so the next call retries. The SDK needs
   * `pathToClaudeCodeExecutable` (its bundled per-platform binaries are intentionally not installed);
   * the model always sets it from the user's `claude` (`FUNGU_CLAUDE_BIN`, else `PATH`).
   */
  loadSdk(): Promise<ClaudeAgentSdkModule>;
  /** Stop every parked `claude` process (shutdown). */
  stopAllSessions(): void;
}
