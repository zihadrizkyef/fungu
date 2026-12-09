# claude-cli-runtime

Fungu: runs a session's prompts through the user's own `claude` binary when the model selection uses provider `claude-cli` ([spec](../../../../../../docs/claude-subscription.md)).

- `claudeExternalEngine` (`engine.ts`): Claude registered as an [external engine](../external-engine/CONTRACT.md) for provider `claude-cli`; the v4 join points reach it only through that registry.
- `createClaudeChatController` (one per session, built by `claudeExternalEngine.createController`): `handles(selection)` and `admit(...)`. `input-facade.sendInput` asks it first; other selections keep the ZCode runtime path.
- Cross-engine catch-up (`contextCatchUp.ts`): `admit` prepends Claude-unseen turns via `contextPrefix`; `runtimeCatchUp()` returns runtime-unseen Claude turns that `input-facade` prepends to the runtime input (display text unchanged).
- `ClaudeChatSession`: one long-lived `claude -p` stream-json process. Maps the stream to the same SessionEvents the ZCode runtime emits (`TurnStarted`, `ModelStreaming`, `ToolCall*`, `Permission*`, `ModelComplete`, `TurnComplete`/`TurnError`) through `runtime.appendEvent`, serialized in stream order.
- `resolveClaudeInteraction` / `stopClaudeTurn`: hooks used by the v4 `resolveInteraction` and `stop` handlers. Interaction ids use the `claude:` prefix.
- `handleClaudeControlRequest` (`claudeChatControl.ts`): `can_use_tool` becomes `PermissionRequested`; the UI answer is written back as a `control_response` allow/deny line. `AskUserQuestion` is **not** a permission: it always becomes the `userInput` question card (never auto-allowed, even in Full access), carries no mode switch, and its structured UI answer (`content.answers`) is returned as `updatedInput.answers` ([spec](../../../../../../docs/fungu/kartu-pertanyaan-claude.md)).
- `readStoredClaudeSession` / `writeStoredClaudeSession`: Claude `session_id` as the generic session entry `fungu:claude-session-id` (for `--resume`).
- `ClaudeChatSession.generateSessionTitle` (`claudeChatSession.ts`): asks the CLI's own title generator over the live process (`control_request {subtype:"generate_session_title", description, persist:true}`) for a session whose title is still `default`/`first_input` ([spec](../../../../../../docs/fungu/session-title-ai.md)). `persist:true` makes the CLI write `ai-title` into its own transcript, so Fungu and Claude CLI show the same title. The title is written back by `runtime.setGeneratedSessionTitle` (core owns `titleSource`); this module never writes the title itself.

Invariants:

- One process per session; prompts are admitted FIFO (the next waits for the running turn).
- Every `control_request` gets an answer (unsupported ones get an error response) so the CLI never blocks.
- The process tree is killed on session close and on zcode-cli exit.
- No tokens or login files are read; child env drops API keys and `CLAUDE_CODE_*`.
