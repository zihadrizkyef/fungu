# claude-agent

Fungu: pure helpers plus a binary resolver for the `claude-agent` model provider, i.e. Claude as a plain model inside the ZCode agent ([spec](../../../../docs/fungu/claude-sebagai-model.md)). UI and docs call it "Claude Agent" (`CLAUDE_AGENT_DISPLAY_NAME` in `claude-cli`), never "Claude Code". Provider id and display name stay in `@zcode/shared/claude-cli`.

- `toClaudeAgentStatus(cliStatus)`: generic `claude` status -> `{ state, tone, installed, version, login, minVersion }`. `ready` (green) = binary found, version >= `CLAUDE_AGENT_MIN_CLAUDE_VERSION` (2.1.327, `settingsDelivery`) and logged in; `needs-login` / `needs-update` (yellow); `not-found` / `failed` (red); `unknown` (grey, `auth status` unreadable).
- `compareClaudeVersions` / `isClaudeAgentVersionSupported`: dotted-version compare; an unreadable version counts as supported.
- `CLAUDE_AGENT_BINARY_ENV` (`FUNGU_CLAUDE_BIN`): optional override of the binary location.
- `node.ts` `resolveClaudeExecutable(env?, platform?)`: absolute path of `claude` (override first, then `PATH`; Windows `claude.exe` only), `null` when missing. Touches the filesystem only to test that a file exists; never reads login files.

Invariants: `index.ts` is browser-safe (no node imports); only `node.ts` touches IO. No token, email, or account data enters any type here.
