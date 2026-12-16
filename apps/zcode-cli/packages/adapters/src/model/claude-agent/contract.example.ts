/**
 * claude-agent-model usage example: build a model for the user's `claude` binary. The SDK is
 * loaded lazily on the first call; the binary is found through `FUNGU_CLAUDE_BIN` / `PATH`.
 */
import type { LanguageModel } from "ai";
import type { ClaudeAgentModelContract } from "./contract.js";

export function exampleClaudeAgentModel(
  contract: ClaudeAgentModelContract,
  workingDirectory: string,
): LanguageModel {
  return contract.createModel("haiku", { cwd: workingDirectory });
}
