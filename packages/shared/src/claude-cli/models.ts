/**
 * Claude model list from the CLI `initialize` control response. Pure: no process access;
 * the process and cache live in `packages/services/src/claude-cli/`.
 */
import type { ClaudeCliModel, ClaudeCliModelList } from "./contract.js";

/** Effort levels known to the CLI, lightest first. */
export const CLAUDE_EFFORT_LEVELS: readonly string[] = ["low", "medium", "high", "xhigh", "max"];

/** Request id Fungu uses for `initialize`; the response is matched by it. */
export const CLAUDE_INITIALIZE_REQUEST_ID = "fungu-model-list";

/** Aliases used when the CLI does not answer (most capable first). */
export const CLAUDE_FALLBACK_MODELS: readonly ClaudeCliModel[] = [
  { value: "opus", label: "Opus", description: "", effortLevels: [...CLAUDE_EFFORT_LEVELS] },
  { value: "sonnet", label: "Sonnet", description: "", effortLevels: [...CLAUDE_EFFORT_LEVELS] },
  { value: "haiku", label: "Haiku", description: "", effortLevels: [...CLAUDE_EFFORT_LEVELS] },
];

/** One stdin NDJSON line: the `initialize` control request. */
export function claudeInitializeLine(): string {
  return `${JSON.stringify({
    type: "control_request",
    request_id: CLAUDE_INITIALIZE_REQUEST_ID,
    request: { subtype: "initialize" },
  })}\n`;
}

const hasText = (v: unknown): v is string => typeof v === "string" && v.length > 0;

/**
 * Reads `models` from a `control_response` object. `null` when the shape does not match or the
 * list is empty. The `default` entry is dropped: it is a shortcut to another model.
 */
export function parseClaudeModelList(data: unknown): ClaudeCliModel[] | null {
  if (typeof data !== "object" || data === null) return null;
  const d = data as { type?: unknown; response?: unknown };
  if (d.type !== "control_response") return null;
  const outer = d.response as { request_id?: unknown; response?: unknown } | undefined;
  if (typeof outer !== "object" || outer === null) return null;
  if (outer.request_id !== CLAUDE_INITIALIZE_REQUEST_ID) return null;
  const body = outer.response as { models?: unknown } | undefined;
  if (typeof body !== "object" || body === null || !Array.isArray(body.models)) return null;

  const models: ClaudeCliModel[] = [];
  for (const entry of body.models) {
    if (typeof entry !== "object" || entry === null) continue;
    const r = entry as Record<string, unknown>;
    if (!hasText(r.value) || r.value === "default") continue;
    if (models.some((m) => m.value === r.value)) continue;
    const effortLevels =
      r.supportsEffort === true && Array.isArray(r.supportedEffortLevels)
        ? r.supportedEffortLevels.filter(
            (l): l is string => typeof l === "string" && CLAUDE_EFFORT_LEVELS.includes(l),
          )
        : [];
    models.push({
      value: r.value,
      label: hasText(r.displayName) ? r.displayName : r.value,
      description: hasText(r.description) ? r.description : "",
      effortLevels,
    });
  }
  return models.length > 0 ? models : null;
}

/** Reads the model list from one CLI output line; other lines give `null`. */
export function parseClaudeModelListLine(line: string): ClaudeCliModel[] | null {
  try {
    return parseClaudeModelList(JSON.parse(line));
  } catch {
    return null;
  }
}

/** Model list view: CLI list, or fallback aliases when the CLI did not answer. */
export function toClaudeModelList(models: readonly ClaudeCliModel[] | null): ClaudeCliModelList {
  if (models && models.length > 0) return { source: "cli", models: [...models] };
  return { source: "fallback", models: [...CLAUDE_FALLBACK_MODELS] };
}

/** Models shown in the composer. `visible` undefined = all models (user never changed it). */
export function filterVisibleClaudeModels(
  models: readonly ClaudeCliModel[],
  visible: readonly string[] | null | undefined,
): ClaudeCliModel[] {
  return visible ? models.filter((m) => visible.includes(m.value)) : [...models];
}

/** Effort shown for a model: the explicit value when valid, else the default when supported. */
export function resolveClaudeEffort(
  model: ClaudeCliModel | undefined,
  current: string | null | undefined,
  defaultEffort: string,
): string | null {
  if (!model || model.effortLevels.length === 0) return null;
  if (current && model.effortLevels.includes(current)) return current;
  return model.effortLevels.includes(defaultEffort)
    ? defaultEffort
    : (model.effortLevels[0] ?? null);
}
