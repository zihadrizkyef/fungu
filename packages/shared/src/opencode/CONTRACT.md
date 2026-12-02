# opencode

Fungu: helpers for running chats through the user's own `opencode acp` process ([spec](../../../../docs/fungu/opencode-subscription.md)). Free models only; Fungu never reads opencode's auth files and never installs anything.

- `AcpClient` / `AcpRpcError`: transport-agnostic ACP JSON-RPC 2.0 client (newline-delimited). The owner feeds stdout chunks with `push` and supplies `write`; no IO inside, so tests drive it with a fake peer.
- `parseAcpConfigOptions` / `selectOpencodeFreeModels` / `isOpencodeFreeModel`: the model list is whatever `configOptions` of the user's opencode says (never `opencode models`); only free models pass (`-free`/`:free` ids, "Free" labels, `opencode/big-pickle`), `opencode/*` first.
- `opencodePolicyFromSessionMode` / `opencodeAutoAllows` / `buildOpencodeEnv`: Fungu mode -> opencode agent mode + who answers permission requests. `buildOpencodeEnv` injects the ask-permission config through `OPENCODE_CONFIG_CONTENT` (nothing is written to the workspace).
- `classifyOpencodeError`: stable `fungu.opencode.*` codes (notInstalled, authRequired, modelUnavailable, modelNotFound, processExited, error).
- `node.ts` (`@zcode/shared/opencode/node`): `resolveOpencodeCommand` (Windows: parse the npm `.cmd` shim, spawn the real `.exe`; override `FUNGU_OPENCODE_BIN`), `startOpencodeAcp`, `readOpencodeStatus`, `fetchOpencodeFreeModels`.
- `OPENCODE_PROVIDER_ID` (`opencode-acp`): pseudo provider id in `modelSelection.providerId`.

Invariants: `index.ts` is browser-safe (no node imports); only `node.ts` touches processes and files. Child processes are killed on host exit.
