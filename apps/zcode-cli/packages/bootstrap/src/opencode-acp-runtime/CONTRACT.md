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

Not implemented here (separate tasks; the code has `TODO(T8..T10)` markers):

- T8 permission dialogs and mode policies: every `session/request_permission` is answered cancelled so opencode never blocks (its tool call is still tracked for the row); `build`/`plan` agent mode is applied but no dialog is shown.
- T9 queue / send-now: a prompt admitted while a turn is running is rejected; only the basic stop button is wired.
- T10 resume and cross-engine catch-up: every process starts a fresh `session/new`; the new id is reported through `onOpencodeSessionId` but not persisted/loaded yet.

Invariants:

- One process per session; one prompt at a time.
- Every `session/request_permission` gets an answer (cancelled until T8) so opencode never blocks.
- The process tree is killed on session close and on zcode-cli exit.
- Fungu never reads opencode's auth files, never installs opencode, and never writes opencode config into the workspace (the ask-permission config travels in `OPENCODE_CONFIG_CONTENT`).
