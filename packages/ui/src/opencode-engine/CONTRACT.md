# opencode-engine (UI)

Fungu: opencode UI ([spec](../../../../docs/fungu/opencode-subscription.md)). Settings → Model has an **Opencode (Free)** card with a switch (default off) and per-model checkboxes, mirroring the Claude subscription card.

- `useOpencodeFreeSettings`: card state. The switch and checked models live in AppSettings (`opencodeFreeEnabled`, `opencodeVisibleModels`, Fungu-owned file); binary status and the free-model list come from the local Host `opencode-service`. `recheck()` ignores the service cache.
- `OpencodeFreeCard`: the detail panel of the Settings entry.
- `useOpencodeComposerModels`: composer "Opencode (Free)" model group from `opencode-service.getModels()` (cached per service instance, refreshed in the background). `null` when the switch is off, the Host has no `opencode-service` (Web, phone, remote), opencode is not installed, or no checked model remains. No effort control: opencode models have none in v1.
- `useOpencodeModelReadiness`: external-engine readiness for the composer gate; an off switch is `missing` and never counts as a model source.
- `buildOpencodeModelSelectGroup` / `isOpencodeProvider` / `isOpencodeModelValue`: pure builders into the existing `ModelSelectGroup` shape.
- Predikat mesin luar (provider mana yang dijalankan engine eksternal) dan capability-nya kini ada di [`external-engine`](../../external-engine/CONTRACT.md), bukan di modul ini. Join point mengimpor dari sana.

Invariants: the model list is read from the base (local) services only, never from a remote workspace; only free models are ever offered.
