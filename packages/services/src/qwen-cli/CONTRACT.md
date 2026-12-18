# qwen-cli-service

Fungu: status of the user's own `qwen` binary (Qwen Code CLI) and its model list, for the composer ([spec](../../../../docs/fungu/qwen-cli.md)).

- `getStatus()`: resolves the real spawn pair (Windows: through the npm `.cmd` shim to `node <cli-entry.js>`) and runs `qwen --version`. No session is opened and nothing is installed.
- `getModels(refresh?)`: one short-lived `qwen --acp` process answers `initialize` + `session/new` in a scratch directory; the models come from `models.availableModels` (modelId is opaque, `<base>(<authType>)`) and the effort levels from the `reasoning_effort` config option (`effortLevels`, Q15 — never hardcoded, empty when the engine does not offer effort control). Qwen has no `session/delete`, so the scratch session is simply left when the process is killed. Cached per binary version; only a real answer (`source: "qwen"`) is cached. `source: "needs-login"` when `session/new` rejects with `-32000` (the user has not signed in / selected a model via `/auth` — a status, not an error); `unavailable` when qwen is missing or silent for 30 s.
- Entry points: `index.ts` exports the contract only (renderer-safe); `node.ts` exports `createQwenCliService` (desktop Host).

Invariants:

- Registered only on the desktop local Host (same capability switch as the opencode/Claude services). Not part of the remote workspace RPC contract, Web, or the phone allowlist.
- No credentials are read (`~/.qwen/subscription_credentials.json` and `~/.qwen/settings.json` belong to the user's CLI); the child env is the user's own (Qwen has no permission-config env injection, unlike opencode).
- The same instance feeds the Host readiness gate (`ExternalEngineReadinessSource`) and the RPC channel, like `opencode-service` (T12).
