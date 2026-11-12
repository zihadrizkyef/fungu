/**
 * Unsent composer drafts per task, read from the upstream V4 draft storage (T-183).
 *
 * The fork persists a draft per workspace as
 * `zcode-v4-composer-drafts:v1:<encoded workspaceKey>` → `{ version: 1, scopes: { <sessionId>: { text, updatedAt } } }`
 * (`v4/composer/composerDraftStore.ts`). The map only reads it, so the legacy "draft
 * saved" badge can be restored without a new upstream field. Pure: no DOM.
 */

export const DRAFT_STORAGE_PREFIX = "zcode-v4-composer-drafts:v1:";
/** Scope of a brand-new chat that has no session yet; it cannot map to a card. */
const DRAFT_SCOPE_ROOT = "__draft__";

export interface StorageEntry {
  key: string;
  value: string | null;
}

/** sessionId → when the draft was last touched, only for non-empty drafts. */
export function draftsFromEntries(entries: readonly StorageEntry[]): Map<string, number> {
  const drafts = new Map<string, number>();
  for (const { key, value } of entries) {
    if (!key.startsWith(DRAFT_STORAGE_PREFIX) || !value) continue;
    const scopes = readScopes(value);
    if (!scopes) continue;
    for (const [scopeId, scope] of Object.entries(scopes)) {
      if (scopeId === DRAFT_SCOPE_ROOT || !isRecord(scope)) continue;
      const text = typeof scope.text === "string" ? scope.text : "";
      const updatedAt =
        typeof scope.updatedAt === "number" && Number.isFinite(scope.updatedAt)
          ? scope.updatedAt
          : null;
      if (!text.trim() || updatedAt === null) continue;
      drafts.set(scopeId, updatedAt);
    }
  }
  return drafts;
}

function readScopes(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.scopes)) return null;
    return parsed.scopes;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
