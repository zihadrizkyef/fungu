# claude-agent-model

Claude as a plain model inside the ZCode agent ([spec](../../../../../../../docs/fungu/claude-sebagai-model.md)): a `LanguageModelV3` (ai v6) that runs the user's own `claude` binary through `@anthropic-ai/claude-agent-sdk`. It is the *provider* path (`claude-agent`), not an external engine; it never touches `external-engine/` and the shared code has no `if (provider === "claude-agent")`.

Invariants:

- Subscription login only: the child env is `sanitizeClaudeChatEnv` plus Claude Code isolation (no API key, no `CLAUDE_CODE_*` inherited, `CLAUDE_CODE_ENTRYPOINT` left to the SDK default `sdk-ts`). Fungu never reads token or login files.
- `pathToClaudeCodeExecutable` is always set. The SDK's per-platform binaries are not installed (`ignoredOptionalDependencies` in `pnpm-workspace.yaml`); without the path the SDK fails, it never falls back to another binary.
- The SDK is loaded only through `loadClaudeAgentSdk()` (lazy `import()`); the CLI bundle patches the SDK's `import.meta.url` with `apps/zcode-cli/packages/cli/scripts/claude-agent-sdk-bundle.mjs`.
- Abort and stream cancel close the SDK query (and the `claude` process); an error `result` becomes a stream `error` part, never a silent finish.
- Product name in UI/docs is "Claude Agent" (`CLAUDE_AGENT_DISPLAY_NAME`), never "Claude Code".
