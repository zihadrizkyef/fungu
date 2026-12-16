// Browser-safe public entry: contract only. Renderer reaches it through @zcode/services.
export {
  IClaudeAgentService,
  type ClaudeAgentStatus,
  type ClaudeCliLoginStart,
  type ClaudeCliModelList,
} from "./contract.js";
