# opencode-acp-runtime

Fungu: runs a session's prompts through the user's own `opencode acp` process when the model selection uses provider `opencode-acp` ([spec](../../../../../../docs/fungu/opencode-subscription.md)). Every model opencode reports (all providers) may be selected.

Sejak Q3b (docs/fungu/qwen-cli-tasks.md) mekanik generiknya — sesi (spawn/initialize/`session/new`/`load`+replay/prompt/stop), controller (antrean, idle reaper, judul sekali, catch-up), izin (pilih-by-kind + outcome ACP), dan stream — hidup di [`../acp-engine/`](../acp-engine/CONTRACT.md). Modul ini tinggal: `opencodeDescriptor.ts` (semua fakta khusus opencode untuk `AcpEngineDescriptor`), `engine.ts` (registrasi), `opencodeSession.ts`/`controller.ts` (fasad bernama lama), `opencodeTools.ts` + `opencodeStream.ts` (pemetaan tool + hook stream), `opencodePermission.ts` (fallback optionId), `opencodeSubagent.ts` (tracker kanal anak), `sessionResume.ts`, `contextCatchUp.ts`, `interactionBridge.ts`. Perilaku tidak berubah.

Implemented in T6 (core runtime):

- `opencodeExternalEngine` (`engine.ts`): opencode registered as an [external engine](../external-engine/CONTRACT.md) for provider `opencode-acp`; the v4 join points reach it only through that registry.
- `createOpencodeController` (one per session): `handles` / `admit` / `close`. `admit` starts the process lazily and calls the session.
- `OpencodeAcpSession` (fasad di atas `AcpEngineSession` generik): one long-lived `opencode acp` process, started lazily on the first prompt (`initialize`, then `session/load` of the stored id or `session/new`), and restarted after a crash (T10). Maps `session/update` text/reasoning chunks to the same SessionEvents the ZCode runtime emits (`ModelSelected`, `TurnStarted`, `ModelStreaming`, `ModelComplete`, `TurnComplete`/`TurnError`) through `appendEvent`, serialized in stream order. Before each prompt it sets the chosen model (any provider opencode reports) through `session/set_config_option` and reads the returned `configOptions` (v2.4.3, T0) — sejak Q3b lewat hook descriptor `selectModel`/`parseConfig`.
- Any model id outside opencode's reported list ends the turn with `fungu.opencode.modelNotFound` before a prompt reaches opencode.

Implemented in T7 (tool mapping):

- `opencodeTools.ts`: pure mapping of ACP tool info onto the Fungu tool names/inputs (`read`→`Read`, `edit`/`write`→`Edit`/`Write`, `execute`/`bash`→`Bash`, `search`/`grep`/`glob`/`list`→`Grep`/`Glob`/`LS`, `fetch`→`WebFetch`, otherwise the title). v2.4.3 `rawInput.path` is relative and is resolved against the session `cwd`; `locations[].path` is already absolute. The generic tool-info shape (`AcpToolInfo`) and result-text reading live in [`../acp-engine/`](../acp-engine/CONTRACT.md) (Q3a).
- `opencodeStream.ts` (Q3a): the stream adapter itself is generic and lives in [`../acp-engine/`](../acp-engine/CONTRACT.md) (`handleAcpUpdate`, `mergeToolInfo`, `ensureToolStarted`, `closeAcpSegments`, `handleSessionInfoUpdate`); this file only supplies the opencode hooks via `opencodeStreamHooks` — tool identity from the top-level lowercase `name` (v2.4.3), `mapTool` = `normalizeOpencodeTool` + `isReadOnlyOpencodeTool`, and the placeholder-title filter. Deferred `ToolCallScheduled`/`Started`, `ToolCallResult` on `completed`/`failed`, and `saveExternalToolPart` behavior are unchanged (see the generic contract).

Implemented in T8 (permissions + mode):

- `opencodePermission.ts` (Q3b: handler generiknya `handleAcpPermissionRequest` di `../acp-engine/acpPermission.ts`; file ini menyuplai fallback optionId `once`/`always`/`reject` lewat descriptor): `session/request_permission` becomes `PermissionRequested` (id `opencode:<toolCallId>`, so the v4 dialog answers it) or is auto-allowed by the session policy (`PermissionResolved`). Allow → `allow_once`, allow always/session → `allow_always`, deny → `reject_once` + `PermissionDenied` (opencode then ends the turn as `cancelled`, not `TurnError`). The permission message's tool call is merged and announced before the dialog refers to it.
- Modes (`opencodePolicyFromSessionMode`): Ask (default) asks; Guarded (`acceptEdits`) auto-allows `kind=edit` and still asks for shell; Full access (`bypassPermissions`/`auto`/`dontAsk`) auto-allows everything; Plan sets the opencode agent mode `plan` through `session/set_config_option` before the prompt.
- `setPolicy` applies to the next permission request at once and approves dialogs already open when moving to full access; the agent mode lands on the next turn. `syncOpencodeLivePermissionMode` (registry `interactionBridge.ts`) wires the v4 `switchCollaborationMode`.

Implemented in T9 (stop, queue, send-now):

- `createOpencodeController` uses the generic `createExternalPromptQueue` (`../external-engine/promptQueue.ts`): idle → start; busy + queue (or `guide`, which opencode cannot steer mid-turn) → held with `TurnSteerQueued` and drained FIFO after the running turn ends (durable user row first, then `TurnSteerDrained`, then the new turn); busy + send-now → `stopTurn()` then the new prompt. `ownsPendingInput`/`discardPendingInput` expose and remove held items (`TurnSteerDiscarded`). `switchCollaborationMode` updates the held items' payload so they run with the newest mode.
- Idle reap (fase D1, `createIdleReaper` in `../external-engine/idleReaper.ts`): after each started turn completes the process idles for `OPENCODE_IDLE_PROCESS_TIMEOUT_MS` (10 min; seam `idleProcessTimeoutMs` for tests only), then closes if no turn runs and the queue is empty. The next admission resumes with `session/load`; `ensureSession` waits for an in-flight close so two processes never overlap. Admission (`startTurn`, also used by the drain) clears the timer; `close()` clears it.
- `OpencodeAcpSession.stopTurn()`: answers open permission dialogs `{outcome:"cancelled"}` (+ `PermissionDenied`), sends `session/cancel {sessionId}`, and ends the turn `cancelled` when the prompt returns `stopReason:"cancelled"`. If opencode does not end the prompt within 5 s the whole process tree is killed (`taskkill /T /F` / SIGTERM); the turn still ends cancelled and the next prompt starts a fresh process.

Implemented in T10 (resume + cross-engine catch-up):

- `sessionResume.ts`: the opencode session id (`ses_...`) is stored right after `session/new` as the generic session entry `fungu:opencode-session-id` (`readStoredOpencodeSession` / `writeStoredOpencodeSession`).
- `OpencodeAcpSession`: a new process resumes with `session/load {sessionId, cwd, mcpServers: []}` using the absolute workspace `cwd`; every `session/update` and permission request while loading is dropped because Fungu already has the transcript (no duplicate messages). When load fails (`-32602 session not found`, ...) the session starts a fresh `session/new`, stores the new id, and sets `resumeFailed`.
- `contextCatchUp.ts` (Q3b: pembungkus `buildAcpCatchUp`/`buildAcpRuntimeCatchUp` generik dengan agent name opencode): turns another engine answered since opencode's last own message are prepended via `contextPrefix` (all history after a failed load); `runtimeCatchUp()` returns opencode turns the ZCode runtime has not seen (after its last non-opencode message, created after process start). Stored and displayed messages keep their original text.

Invariants:

- One process per session; one prompt at a time.
- Every `session/request_permission` gets an answer; turn end and stop answer `cancelled`, so opencode never blocks.
- `fullAccessSupported` is not set: opencode offers no "Allow and switch to ..." card.
- The process tree is killed on session close and on zcode-cli exit.
- Fungu never reads opencode's auth files, never installs opencode, and never writes opencode config into the workspace (the ask-permission config travels in `OPENCODE_CONFIG_CONTENT`).

Implemented in D2 (session title):

- `handleSessionInfoUpdate` (`../acp-engine/acpStream.ts`, generic since Q3a): a non-empty `session_info_update.title` that is not the engine's new-session placeholder goes to `onSessionTitle` even outside a running turn; opencode's placeholder (`New session - <ISO>`) is filtered by the `isPlaceholderTitle` hook (`isOpencodePlaceholderTitle`). Replay during `session/load` never reaches it.
- `createOpencodeController` forwards the first real title once per Fungu session (`sessionTitleForwarded` lives in the controller, so it survives idle reap) to `deps.persistGeneratedTitle`, which core writes with the same CAS as the Claude title. Without that dep nothing is forwarded.
