# opencode-acp-runtime

Fungu: runs a session's prompts through the user's own `opencode acp` process when the model selection uses provider `opencode-acp` ([spec](../../../../../../docs/fungu/opencode-subscription.md)). Free models only.

Implemented in T6 (core runtime):

- `opencodeExternalEngine` (`engine.ts`): opencode registered as an [external engine](../external-engine/CONTRACT.md) for provider `opencode-acp`; the v4 join points reach it only through that registry.
- `createOpencodeController` (one per session): `handles` / `admit` / `close`. `admit` starts the process lazily and calls the session.
- `OpencodeAcpSession`: one long-lived `opencode acp` process, started lazily on the first prompt (`initialize`, then `session/new`), and restarted after a crash. Maps `session/update` text/reasoning chunks to the same SessionEvents the ZCode runtime emits (`ModelSelected`, `TurnStarted`, `ModelStreaming`, `ModelComplete`, `TurnComplete`/`TurnError`) through `appendEvent`, serialized in stream order. Before each prompt it sets the free model through `session/set_config_option` and reads the returned `configOptions` (v2.4.3, T0).
- Only free models are sent to opencode; any other model id ends the turn with `fungu.opencode.noFreeModel` before a prompt reaches opencode.

Implemented in T7 (tool mapping):

- `opencodeTools.ts`: pure mapping of ACP tool info onto the Fungu tool names/inputs (`read`→`Read`, `edit`/`write`→`Edit`/`Write`, `execute`/`bash`→`Bash`, `search`/`grep`/`glob`/`list`→`Grep`/`Glob`/`LS`, `fetch`→`WebFetch`, otherwise the title). v2.4.3 `rawInput.path` is relative and is resolved against the session `cwd`; `locations[].path` is already absolute.
- `opencodeStream.ts`: `tool_call` closes the open text/reasoning segments (like a `tool_use` block) but `ToolCallScheduled`/`ToolCallStarted` are deferred until the real input exists (first `tool_call_update`, a permission request, or a final result). `completed`/`failed` emit `ToolCallResult` (`success` from the status, text from `content`/`rawOutput`). Tool parts are saved through `saveExternalToolPart` when a session store exists.

Implemented in T8 (permissions + mode):

- `opencodePermission.ts`: `session/request_permission` becomes `PermissionRequested` (id `opencode:<toolCallId>`, so the v4 dialog answers it) or is auto-allowed by the session policy (`PermissionResolved`). Allow → `allow_once`, allow always/session → `allow_always`, deny → `reject_once` + `PermissionDenied` (opencode then ends the turn as `cancelled`, not `TurnError`). The permission message's tool call is merged and announced before the dialog refers to it.
- Modes (`opencodePolicyFromSessionMode`): Ask (default) asks; Guarded (`acceptEdits`) auto-allows `kind=edit` and still asks for shell; Full access (`bypassPermissions`/`auto`/`dontAsk`) auto-allows everything; Plan sets the opencode agent mode `plan` through `session/set_config_option` before the prompt.
- `setPolicy` applies to the next permission request at once and approves dialogs already open when moving to full access; the agent mode lands on the next turn. `syncOpencodeLivePermissionMode` (registry `interactionBridge.ts`) wires the v4 `switchCollaborationMode`.

Implemented in T9 (stop, queue, send-now):

- `createOpencodeController` uses the generic `createExternalPromptQueue` (`../external-engine/promptQueue.ts`): idle → start; busy + queue (or `guide`, which opencode cannot steer mid-turn) → held with `TurnSteerQueued` and drained FIFO after the running turn ends (durable user row first, then `TurnSteerDrained`, then the new turn); busy + send-now → `stopTurn()` then the new prompt. `ownsPendingInput`/`discardPendingInput` expose and remove held items (`TurnSteerDiscarded`). `switchCollaborationMode` updates the held items' payload so they run with the newest mode.
- `OpencodeAcpSession.stopTurn()`: answers open permission dialogs `{outcome:"cancelled"}` (+ `PermissionDenied`), sends `session/cancel {sessionId}`, and ends the turn `cancelled` when the prompt returns `stopReason:"cancelled"`. If opencode does not end the prompt within 5 s the whole process tree is killed (`taskkill /T /F` / SIGTERM); the turn still ends cancelled and the next prompt starts a fresh process.

Not implemented here (separate tasks; the code has `TODO(T10)` markers):

- T10 resume and cross-engine catch-up: every process starts a fresh `session/new`; the new id is reported through `onOpencodeSessionId` but not persisted/loaded yet.

Invariants:

- One process per session; one prompt at a time.
- Every `session/request_permission` gets an answer; turn end and stop answer `cancelled`, so opencode never blocks.
- `fullAccessSupported` is not set: opencode offers no "Allow and switch to ..." card.
- The process tree is killed on session close and on zcode-cli exit.
- Fungu never reads opencode's auth files, never installs opencode, and never writes opencode config into the workspace (the ask-permission config travels in `OPENCODE_CONFIG_CONTENT`).
