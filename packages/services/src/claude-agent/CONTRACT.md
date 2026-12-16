# claude-agent-service

Fungu: status, login and model list of the user's own `claude` binary for the `claude-agent` model provider, i.e. Claude as a plain model inside the ZCode agent ([spec](../../../../docs/fungu/claude-sebagai-model.md)). Shown as "Claude Agent" in the UI, never "Claude Code".

- It is a thin layer over `claude-cli-service`: the same binary, the same login, the same model list. It adds binary resolution (`FUNGU_CLAUDE_BIN`, else `PATH`, via `@zcode/shared/claude-agent/node`) and the Claude Agent traffic light. One `claude-cli-service` instance is kept per resolved path (cache, login process and single-flight come with it); the instance registered for the `claude-cli` engine is a separate one and is not touched.
- `getStatus()`: `ClaudeAgentStatus` (`state`, `tone`, `installed`, `version`, `login`, `minVersion`). Green `ready` = found, `claude` >= 2.1.327 (`settingsDelivery`) and logged in; yellow = `needs-login` / `needs-update`; red = `not-found` / `failed`; grey = `unknown`. Never throws.
- `login()` / `cancelLogin()`: the official `claude auth login --claudeai` (Fungu reads no token and runs no login of its own); poll `getStatus()`. `started: false` when the binary is missing.
- `getModels(refresh?)`: the `initialize` answer of the binary (the same data the Agent SDK exposes as `supportedModels` / `supportedEffortLevels`), so the SDK is not loaded into the Host; cached per version, fallback aliases when the binary is missing or silent.
- Entry points: `index.ts` exports the contract only (renderer-safe); `node.ts` exports `createClaudeAgentService` (desktop Host).

Invariants:

- Registered only on the desktop local Host (same capability switch as the `claude-cli` service). Not part of the remote workspace RPC contract, Web, or the phone allowlist.
- Child env drops `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `CLAUDECODE`, `CLAUDE_CODE_*` (inherited from `claude-cli-service`). No shared code branches on the provider id.
