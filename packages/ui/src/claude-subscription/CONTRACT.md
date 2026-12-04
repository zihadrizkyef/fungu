# claude-subscription (UI)

Fungu: Claude subscription UI ([spec](../../../../docs/claude-subscription.md)).

- `ClaudeSubscriptionCard`: Settings → Model card. Switch (`AppSettings.claudeSubscriptionEnabled`), CLI status with **Recheck**, and model checkboxes (`AppSettings.claudeVisibleModels`; missing = all visible). Renders nothing when the local Host has no `claude-cli-service`.
- `useClaudeLogin`: starts `login()` and polls `getStatus()` until logged in (or 5 min). Used by the Settings card (**Login** button) and the composer shortcut (**Login Claude**, shown only for a Claude model that is logged out or expired).
- `ClaudeLoginErrorAction`: Login button passed to `ChatErrorBanner` (`extraAction`) for error code `fungu.claude.loginRequired`; dismisses the banner once logged in.
- `useClaudeModelReadiness({ workspaceIdentity })`: kesiapan Claude sebagai sumber model mesin luar untuk gerbang draft (`ready` bila sakelar langganan hidup dan workspace lokal; selain itu `missing`). Gabungan dengan sumber lain lewat `combineExternalEngineReadiness`.
- `useClaudeAccountUsage(enabled)`: kuota langganan level akun `{ quota, refresh }` dari `claudeCliService.getUsage()` (proyeksi baca; mount satu panggilan, polling 5 menit saat jendela fokus, `null` tanpa capability/sakelar).
- `useClaudeComposerModels`: composer "Claude" model group (checked models only) and the effort option of the selected Claude model (levels from the CLI, default `medium`).
- `buildClaudeModelSelectGroup` / `buildClaudeThoughtOption` / `isClaudeCli*`: pure builders into the existing `ModelSelectGroup` / `ZCodeConfigOption` shapes.

Invariants: AppSettings is the single owner of the switch and the visible-model list; status and model list are read from the base (local) services only, never from a remote workspace.
