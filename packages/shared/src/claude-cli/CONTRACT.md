# claude-cli

Fungu: pure helpers for running chats through the user's own `claude` binary ([spec](../../../../docs/claude-subscription.md)). No process, file, or network access.

- `parseClaudeLine` / `ClaudeLineSplitter`: stream-json NDJSON → `ClaudeEvent` (kind + raw object).
- `claudeInitializeLine` / `parseClaudeModelList*` / `toClaudeModelList`: model list from `control_request initialize` (`default` dropped, fallback aliases when empty).
- `filterVisibleClaudeModels` / `resolveClaudeEffort`: composer visibility and effort default (`medium`).
- `parseClaudeVersion` / `parseClaudeLoginStatus`: `claude --version` and `claude auth status` (only `loggedIn` / `loginExpiresAt`).
- `buildClaudeChatArgs`, `claudeUserMessageLine`, `claudeControlRequestLine`, `claudePermissionResponseLine`, `claudeControlErrorLine`, `readClaudeStreamDelta`, `readClaudeTurnResult`, `classifyClaudeChatError`, `sanitizeClaudeChatEnv`: chat runtime building blocks.
- `claudeMcpStatusLine` / `parseClaudeAiConnectorStatus` / `claudeDeniedMcpSettings`: konektor claude.ai `needs-auth` diblokir lewat `--settings deniedMcpServers` supaya server MCP plugin/user dengan URL sama tidak tertutup; `claudeAiLoaded` memberi tahu probe apakah daftar konektor claude.ai sudah dimuat ([spec](../../../../docs/fungu/claude-mcp-konektor.md)).
- `CLAUDE_CLI_PROVIDER_ID` (`claude-cli`): pseudo provider id in `modelSelection.providerId`.
- `CLAUDE_QUOTA_EXHAUSTED_ERROR_CODE`, `isClaudeQuotaLimitText`, `claudeQuotaWindowFromText`, `parseClaudeQuotaReset`, `readClaudeQuotaEvent`: batas langganan Claude dan waktu resetnya ([spec](../../../../docs/fungu/claude-quota-continue.md)). `classifyClaudeChatError(text, context)` memakai fakta ini untuk menghasilkan code kuota + pesan berisi ISO reset.

Invariants: never `--bare`; tokens and account data are never parsed; child env drops `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `CLAUDECODE`, `CLAUDE_CODE_*`.
