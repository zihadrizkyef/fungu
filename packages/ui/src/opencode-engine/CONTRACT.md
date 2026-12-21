# opencode-engine (UI)

Fungu: opencode UI ([spec](../../../../docs/fungu/opencode-subscription.md)). Settings → Model has an **Opencode CLI** card with a switch (default off) and per-model checkboxes grouped by provider, mirroring the Claude CLI card.

- `useOpencodeFreeSettings`: card state. The switch and checked models live in AppSettings (`opencodeFreeEnabled`, `opencodeVisibleModels`, Fungu-owned file); binary status and the model list come from the local Host `opencode-service`. `recheck()` ignores the service cache.
- `OpencodeFreeCard`: the detail panel of the Settings entry.
- `useOpencodeComposerModels`: composer groups (`Opencode CLI · <provider>`) from `opencode-service.getModels()` (cached per service instance, refreshed in the background), one group per provider like the opencode CLI picker. Empty when the switch is off, the Host has no `opencode-service` (Web, phone, remote), opencode is not installed, or no checked model remains. `thoughtOption` is the effort of the selected model (`effortLevels` as opencode reports them per model, default `default`); models without levels show no control.
- `useOpencodeModelReadiness`: external-engine readiness for the composer gate; an off switch is `missing` and never counts as a model source.
- `buildOpencodeModelSelectGroups` / `isOpencodeProvider` / `isOpencodeModelValue`: pure builders into the existing `ModelSelectGroup` shape.
- Predikat mesin luar (provider mana yang dijalankan engine eksternal) dan capability-nya kini ada di [`external-engine`](../../external-engine/CONTRACT.md), bukan di modul ini.

Invariants: the model list is read from the base (local) services only, never from a remote workspace; every model opencode reports is offered (free and paid; billing belongs to the user's opencode account).
