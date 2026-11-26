# claude-cli

Fungu: pure helpers for running chats through the user's own `claude` binary ([spec](../../../../docs/claude-subscription.md)). No process, file, or network access.

- `parseClaudeLine` / `ClaudeLineSplitter`: stream-json NDJSON → `ClaudeEvent` (kind + raw object).
- `claudeInitializeLine` / `parseClaudeModelList*` / `toClaudeModelList`: model list from `control_request initialize` (`default` dropped, fallback aliases when empty).
- `filterVisibleClaudeModels` / `resolveClaudeEffort`: composer visibility and effort default (`medium`).
- `parseClaudeVersion` / `parseClaudeLoginStatus`: `claude --version` and `claude auth status` (only `loggedIn` / `loginExpiresAt`).
- `buildClaudeChatArgs`, `claudeUserMessageLine`, `claudeControlRequestLine`, `claudePermissionResponseLine`, `claudeControlErrorLine`, `readClaudeStreamDelta`, `readClaudeTurnResult`, `classifyClaudeChatError`, `sanitizeClaudeChatEnv`: chat runtime building blocks.
- `CLAUDE_CLI_PROVIDER_ID` (`claude-cli`): pseudo provider id in `modelSelection.providerId`.

Invariants: never `--bare`; tokens and account data are never parsed; child env drops `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `CLAUDECODE`, `CLAUDE_CODE_*`.
