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
   * started until the first stream. Each `doStream` runs one `claude` query; aborting the call signal
   * or cancelling the stream kills that process. The child env never carries API keys
   * (subscription login only) and Claude Code settings/tools are not inherited.
   */
  createModel(modelId: string, dependencies: ClaudeAgentModelDependencies): LanguageModel;
  /**
   * Load the SDK once, lazily. A failed load is not cached, so the next call retries. The SDK needs
   * `pathToClaudeCodeExecutable` (its bundled per-platform binaries are intentionally not installed).
   */
  loadSdk(): Promise<ClaudeAgentSdkModule>;
}
