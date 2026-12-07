# opencode-service

Fungu: status of the user's own `opencode` binary and its model list, for the composer ([spec](../../../../docs/fungu/opencode-subscription.md)).

- `getStatus()`: resolves the real executable (Windows: through the npm `.cmd` shim, spawned as `.exe`) and runs `opencode --version`. No session is opened and nothing is installed.
- `getModels(refresh?)`: one short-lived `opencode acp` process answers `initialize` + `session/new`; every model of `configOptions` is returned (all providers, free and paid) in opencode's order; the scratch session is deleted. Cached per binary version; a failure is not cached. Empty list when opencode is missing or silent for 30 s.
- Entry points: `index.ts` exports the contract only (renderer-safe); `node.ts` exports `createOpencodeService` (desktop Host).

Invariants:

- Registered only on the desktop local Host (same capability switch as device sync state). Not part of the remote workspace RPC contract, Web, or the phone allowlist.
- No credentials are read; the child env is the user's own plus the Fungu ask-permission config.
