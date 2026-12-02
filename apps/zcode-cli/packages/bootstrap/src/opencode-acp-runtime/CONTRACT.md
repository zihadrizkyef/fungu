# opencode-acp-runtime

Fungu: runs a session's prompts through the user's own `opencode acp` process when the model selection uses provider `opencode-acp` ([spec](../../../../../../docs/fungu/opencode-subscription.md)). Free models only.

- `opencodeExternalEngine` (`engine.ts`): opencode registered as an [external engine](../external-engine/CONTRACT.md) for provider `opencode-acp`; the v4 join points reach it only through that registry.
- `createOpencodeController` (one per session): `handles` / `admit`. Queue, send-now and discard come from the generic `createExternalPromptQueue` (ACP cannot steer a running turn, so `guide` queues). Cross-engine catch-up (`contextCatchUp.ts`) prepends turns opencode has not seen.
- `OpencodeAcpSession`: one long-lived `opencode acp` process, started lazily on the first prompt (`initialize`, then `session/load` of the stored id or `session/new`) and restarted after a crash. Maps `session/update` to the same SessionEvents the ZCode runtime emits (`TurnStarted`, `ModelStreaming`, `ToolCall*`, `Permission*`, `ModelComplete`, `TurnComplete`/`TurnError`) through `appendEvent`, serialized in stream order. History replayed by `session/load` is dropped.
- `opencodePermission.ts`: `session/request_permission` -> `PermissionRequested` (or auto-allow by session mode); answers go back as the ACP outcome. `resolveOpencodeInteraction` / `stopOpencodeTurn` / `syncOpencodeLivePermissionMode`: hooks for the v4 `resolveInteraction`, `stop`, `switchCollaborationMode` handlers (interaction ids use the `opencode:` prefix).
- `readStoredOpencodeSession` / `writeStoredOpencodeSession`: the opencode session id as the generic session entry `fungu:opencode-session-id`.

Invariants:

- One process per session; one prompt at a time (the next waits in the queue).
- Every `session/request_permission` gets an answer (turn end/stop answers `cancelled`) so opencode never blocks.
- The process tree is killed on session close and on zcode-cli exit.
- Fungu never reads opencode's auth files, never installs opencode, and never writes opencode config into the workspace (the ask-permission config travels in `OPENCODE_CONFIG_CONTENT`).
- Only free models are sent to opencode; any other model id ends the turn with `fungu.opencode.noFreeModel`.
