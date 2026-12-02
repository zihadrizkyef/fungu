# opencode

Fungu: pure helpers for running chats through the user's own `opencode acp` process ([spec](../../../../docs/fungu/opencode-subscription.md)). Free models only; Fungu never reads opencode's auth files and never installs anything. Process spawning lives in `node.ts` (task T4) and is the only file allowed to touch IO.

- `AcpClient` / `AcpRpcError`: transport-agnostic ACP JSON-RPC 2.0 client (newline-delimited). The owner feeds stdout chunks with `push` and supplies `write`; no IO inside, so tests drive it with a fake peer.
- `parseAcpConfigOptions` / `selectOpencodeFreeModels` / `isOpencodeFreeModel`: the model list is whatever `configOptions` of the user's opencode says (never `opencode models`); only free models pass (`-free`/`:free` ids, "Free" labels, `opencode/big-pickle`), `opencode/*` first. Providers observed in opencode 2.4.3: `opencode`, `opencode-go`, `kenari`.
- `opencodePolicyFromSessionMode` / `opencodeAutoAllows` / `buildOpencodeEnv`: Fungu mode -> opencode agent mode + who answers permission requests. `buildOpencodeEnv` injects the ask-permission config through `OPENCODE_CONFIG_CONTENT` (nothing is written to the workspace).
- `classifyOpencodeError`: stable `fungu.opencode.*` codes (notInstalled, authRequired, modelUnavailable, modelNotFound, noFreeModel, processExited, error).
- `AcpSessionUpdateNotification` / `AcpIgnoredSessionUpdate`: shape of `session/update` and the variants Fungu ignores (`session_info_update`, `usage_update`, `available_commands_update`, `user_message_chunk`).
- `OPENCODE_PROVIDER_ID` (`opencode-acp`): pseudo provider id in `modelSelection.providerId`.

## Rules pinned by the 2026-12-02 probe of opencode 2.4.3

- **Free models only.** An id ending in `-free`/`:free`, a label ending in "Free", or the known `opencode/big-pickle`. `*-contributor` models without such a marker (e.g. `opencode-go/beam-contributor`, which is opencode's own default) are **not** offered: the protocol carries no price proof, so Fungu refuses to risk a paid model. A selected non-free id is rejected before prompting (`fungu.opencode.noFreeModel`, produced by the runtime).
- **`configOptions` is not only `model` + `mode`.** 2.4.3 also sends `effort` (category `thought_level`, six values). It is tolerated and ignored: parsing must never fail or drop the model option because of it.
- **Permissions.** Fungu sets the v2 `permissions` array only. In 2.4.3 the v1 `permission` object also triggers prompts; a user's own `permission` key is merged through untouched (Fungu never sets or deletes it). The session mode is still enforced on each incoming `session/request_permission`.
- **Tool input shape.** Tool names are lowercase (`read`, `write`, `edit`, `execute`, ...) and `rawInput` uses `path` relative to the session `cwd` (not `file_path`). `locations[].path` from opencode is already absolute; absolutizing `rawInput.path` belongs to the tool mapper.

Invariants: `index.ts` is browser-safe (no node imports); only `node.ts` (T4) touches processes and files. Child processes are killed on host exit.
