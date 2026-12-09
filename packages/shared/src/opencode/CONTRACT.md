# opencode

Fungu: pure helpers for running chats through the user's own `opencode acp` process ([spec](../../../../docs/fungu/opencode-subscription.md)). Every model opencode reports (all providers) is offered; Fungu never reads opencode's auth files, never reads prices, and never installs anything. Process spawning lives in `node.ts` (task T4) and is the only file allowed to touch IO.

- The pure ACP client (`AcpClient` / `AcpRpcError` / `acpPromptBlocks`) lives in the shared [`acp` module](../acp/CONTRACT.md); this module keeps only the opencode-specific protocol parts (`ACP_INITIALIZE_PARAMS`, `opencode/session/child_update`).
- `parseAcpConfigOptions` / `selectOpencodeModels` / `groupOpencodeModels` / `opencodeModelProvider`: the model list is whatever `configOptions` of the user's opencode says (never `opencode models`). Every provider the user configured is offered (`opencode`, `anthropic`, `deepseek`, `kenari`, `opencode-go`, …) and grouped by the `provider` prefix of `provider/model`, mirroring the opencode CLI model picker.
- `opencodePolicyFromSessionMode` / `opencodeAutoAllows` / `buildOpencodeEnv`: Fungu mode -> opencode agent mode + who answers permission requests. `buildOpencodeEnv` injects the ask-permission config through `OPENCODE_CONFIG_CONTENT` (nothing is written to the workspace).
- `classifyOpencodeError`: stable `fungu.opencode.*` codes (notInstalled, authRequired, modelUnavailable, modelNotFound, processExited, error).
- `AcpSessionUpdateNotification` / `AcpIgnoredSessionUpdate`: shape of `session/update` and the variants Fungu ignores (`session_info_update`, `usage_update`, `available_commands_update`, `user_message_chunk`).
- `OPENCODE_PROVIDER_ID` (`opencode-acp`): pseudo provider id in `modelSelection.providerId`.

## Rules pinned by the 2026-12-02 probe of opencode 2.4.3 (rechecked on 2.4.4)

- **All reported models, grouped by provider.** Every option of the `model` config option is offered (free and paid alike; billing belongs to the user's opencode account). Grouping uses the `provider` prefix of `provider/model`, in first-appearance order, like the opencode CLI picker. A selected id outside the reported list is rejected before prompting (`fungu.opencode.modelNotFound`, produced by the runtime).
- **`configOptions` is not only `model` + `mode`.** 2.4.3 also sends `effort` (category `thought_level`, six values). It is tolerated and ignored: parsing must never fail or drop the model option because of it.
- **Permissions.** Fungu sets the v2 `permissions` array only. In 2.4.3 the v1 `permission` object also triggers prompts; a user's own `permission` key is merged through untouched (Fungu never sets or deletes it). The session mode is still enforced on each incoming `session/request_permission`.
- **Tool input shape.** Tool names are lowercase (`read`, `write`, `edit`, `execute`, ...) and `rawInput` uses `path` relative to the session `cwd` (not `file_path`). `locations[].path` from opencode is already absolute; absolutizing `rawInput.path` belongs to the tool mapper.

Invariants: `index.ts` is browser-safe (no node imports); only `node.ts` (T4) touches processes and files. Child processes are killed on host exit.
