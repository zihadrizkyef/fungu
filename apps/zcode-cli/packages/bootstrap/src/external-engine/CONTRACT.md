# external-engine

Fungu: generic "external engine" (mesin luar) abstraction. An engine runs a session's prompts outside the ZCode agent loop (today only the user's `claude` binary, provider `claude-cli`; see [claude-cli-runtime](../claude-cli-runtime/CONTRACT.md)) and maps its stream to the same SessionEvents.

- `ExternalEngine` = one process-wide entry per `providerId`: `createController` (per session), plus the v4 hooks `resolveInteraction`, `stopTurn`, `syncLivePermissionMode`, and the `inlineArtifactAttachments` flag.
- `ExternalEngine.agentName` (the `info.agent` stored on the engine's messages) and `agentLabel` (display name, e.g. `Claude`): `catchUpLabel(message)` labels cross-engine catch-up entries from them, and `externalEngineLabelForAgent(agentName)` looks the label up in the registry.
- `registerExternalEngine` / `getExternalEngine` / `isExternalEngineProvider`: the registry. Join points never compare against a concrete provider id; they ask the registry. `resolveExternalEngineInteraction`, `stopExternalEngineTurn`, `syncExternalEngineLivePermissionMode` fan out to every engine.
- `createExternalEngineHub` (one per session, built in `create-app`): a controller per registered engine. `input-facade` uses `resolve(selection)` for admission and the hub for catch-up / queue ownership / close.
- Shared helpers for engines (no engine-specific branch inside): `createExternalPromptQueue` (held-prompt queue with the `TurnSteerQueued/Drained/Discarded` order, for engines that cannot take input mid-turn), `appendSegmentDelta`/`closeSegments` (text/reasoning `ModelStreaming` segments), `saveExternal*`/`externalAttachmentMetas` (transcript rows tagged with the engine's `agentName`), `selectMessagesAfterOwn`/`formatCatchUpEntries` (cross-engine catch-up block), `readEngineSessionEntry`/`writeEngineSessionEntry` (engine session id as a generic session entry), `writeEngineModelSelection(store, sessionId, providerId, {modelId, effort?})` (per-turn model selection upsert, shared by Claude and opencode), `isAllowAnswer`/`isRememberAnswer` (v4 permission answer), `createEngineInteractionBridge(prefix)` (per-engine permission-answer, stop, and mode-sync registries; each engine's `interactionBridge.ts` is a thin wrapper that re-exports the factory's methods under its old names).
- `ExternalActiveTurn` (`turn.ts`): the base shape of a tracked turn (ids, text, segments, open text/thinking, tool count, `resolve`/`reject`). `ActiveTurn` (claude-cli) extends it with `lastCallUsage` and `userMessagePersisted`; `OpencodeActiveTurn` (opencode-acp) is an alias of it. Engines add their own fields with `extends`, not by copying the definition.
- Engines are registered by the composition root (`app/create-app.ts`), not by this module, so engine modules can depend on this contract without a cycle.

Invariants:

- Adding an engine = implement `ExternalEngine` + register it. No join point may gain an engine-specific branch.
- `providerId` is unique; re-registering the same object is a no-op, a different object under the same id throws.
- An engine must keep the event order and persistence of the ZCode runtime path (`TurnStarted`, ..., `TurnComplete`/`TurnError`; `TurnSteer*` for queue/steer) so projection and store need no engine awareness.
