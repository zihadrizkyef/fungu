# claude-subscription (UI)

Fungu: Claude subscription UI ([spec](../../../../docs/claude-subscription.md)).

- `ClaudeSubscriptionCard`: Settings → Model card. Switch (`AppSettings.claudeSubscriptionEnabled`), CLI status with **Recheck**, and model checkboxes (`AppSettings.claudeVisibleModels`; missing = all visible). Renders nothing when the local Host has no `claude-cli-service`.
- `useClaudeComposerModels`: composer "Claude" model group (checked models only) and the effort option of the selected Claude model (levels from the CLI, default `medium`).
- `buildClaudeModelSelectGroup` / `buildClaudeThoughtOption` / `isClaudeCli*`: pure builders into the existing `ModelSelectGroup` / `ZCodeConfigOption` shapes.

Invariants: AppSettings is the single owner of the switch and the visible-model list; status and model list are read from the base (local) services only, never from a remote workspace.
