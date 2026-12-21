# claude-cli-service

Fungu: status of the user's own `claude` binary and the Claude model list, for Settings → Model and the composer ([spec](../../../../docs/claude-subscription.md)).

- `getStatus()`: `claude --version` + `claude auth status`. Only `loggedIn` / `loginExpiresAt` are read; tokens and account data never leave the CLI.
- `login()`: starts the official `claude auth login --claudeai` in the background (opens the browser). Fungu does not read its result; callers poll `getStatus()`. One login process at a time, stopped after 5 minutes.
- `getModels(refresh?)`: one short-lived `claude -p` stream-json process answers `control_request initialize`; `models[]` minus `default`. Cached per binary version; fallback aliases (`opus`, `sonnet`, `haiku`) are returned but not cached when the CLI does not answer within 30 s.
- `getUsage({ refresh? })`: one short-lived `claude -p /usage` (cwd = temp dir, no model turn, no token read) returns the account quota `{ quota, stale }`. Single-flight per generation; a success is cached 30 s; after a failed run calls within 60 s return the previous `quota` with `stale: true` without spawning (`refresh` skips both windows). A failed run keeps the previous `quota` with `stale: true`; a missing binary returns `{ quota: null, stale: false }`. Never throws. See [kuota-claude-akun spec](../../../../docs/fungu/kuota-claude-akun.md).
- `invalidateUsage()`: bumps the usage generation and resets the 30 s success throttle and 60 s failure backoff without spawning `claude`; the previous `quota` is kept. A fetch already running before invalidation does not restart throttle/backoff when it finishes (generation guard); callers of the new generation wait for it, then run one fresh fetch (single-flight per generation).
- Entry points: `index.ts` exports the contract only (renderer-safe); `node.ts` exports `createClaudeCliService` (desktop Host).

Invariants:

- Registered only on the desktop local Host (same capability switch as device sync state). Not part of the remote workspace RPC contract, Web, or the phone allowlist.
- Child env drops `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `CLAUDECODE`, `CLAUDE_CODE_*` so billing stays on the subscription.
