# opencode-engine (UI)

Fungu: opencode UI ([spec](../../../../docs/fungu/opencode-subscription.md)). No Settings card and no switch: the group appears in the composer model menu when the local Host `opencode-service` reports free models.

- `useOpencodeComposerModels`: composer "opencode (free)" model group from `opencode-service.getModels()` (cached per service instance, refreshed in the background). `null` when the Host has no `opencode-service` (Web, phone, remote) or opencode offers no free model. No effort control: opencode models have none in v1.
- `buildOpencodeModelSelectGroup` / `isOpencodeProvider` / `isOpencodeModelValue`: pure builders into the existing `ModelSelectGroup` shape.
- `isExternalEngineProvider`: `true` for providers run by an external engine (`claude-cli`, `opencode-acp`). Composer, queue and retry join points use it instead of comparing against one provider id.

Invariants: the model list is read from the base (local) services only, never from a remote workspace; only free models are ever offered.
