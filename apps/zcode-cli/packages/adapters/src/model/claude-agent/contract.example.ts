/**
 * claude-agent-model usage example: load the SDK, build a model for the user's `claude` binary.
 */
import type { LanguageModel } from "ai";
import type { ClaudeAgentModelContract } from "./contract.js";
import type { ClaudeAgentQuery } from "./types.js";

export async function exampleClaudeAgentModel(
  contract: ClaudeAgentModelContract,
  claudeExecutable: string,
  workingDirectory: string,
): Promise<LanguageModel> {
  const sdk = await contract.loadSdk();
  return contract.createModel("haiku", {
    // Tipe tangan C0 lebih sempit dari `Options` resmi; C2 menyatukannya.
    query: sdk.query as unknown as ClaudeAgentQuery,
    executable: claudeExecutable,
    cwd: workingDirectory,
  });
}
