/**
 * Pure builders that turn the opencode free-model list into the composer's existing shapes, so
 * the model menu renders opencode without new components.
 */
import { CLAUDE_CLI_PROVIDER_ID } from "@zcode/shared/claude-cli";
import {
  filterVisibleOpencodeModels,
  OPENCODE_PROVIDER_ID,
  type OpencodeModelList,
} from "@zcode/shared/opencode";
import type { ModelSelectGroup } from "@/ModelConfigSelect.js";
import { decodeCustomModelValue, encodeCustomModelValue } from "@/lib/zcodeCustomModelValue.js";
import { OPENCODE_MODEL_GROUP_KEY } from "./contract.js";

export function isOpencodeProvider(providerId: string | null | undefined): boolean {
  return providerId === OPENCODE_PROVIDER_ID;
}

/**
 * `true` for providers run by an external engine in zcode-cli (Claude CLI, opencode): they are
 * not in the ZCode Provider Registry, so the composer freezes their selection as-is.
 */
export function isExternalEngineProvider(providerId: string | null | undefined): boolean {
  return providerId === CLAUDE_CLI_PROVIDER_ID || isOpencodeProvider(providerId);
}

export function isOpencodeModelValue(value: string): boolean {
  return isOpencodeProvider(decodeCustomModelValue(value)?.providerId);
}

/** "opencode/MiMo-V2.6-Flash Free" -> "MiMo-V2.6-Flash Free": the group label already says opencode. */
const shortLabel = (label: string): string => label.replace(/^[^/]+\//, "");

/** "Opencode (Free)" group for the composer model menu; `null` when no model is visible. */
export function buildOpencodeModelSelectGroup(
  list: OpencodeModelList,
  label: string,
  visibleModels?: readonly string[] | null,
): ModelSelectGroup | null {
  const models = filterVisibleOpencodeModels(list.models, visibleModels);
  if (models.length === 0) return null;
  return {
    key: OPENCODE_MODEL_GROUP_KEY,
    label,
    items: models.map((model) => ({
      key: `${OPENCODE_MODEL_GROUP_KEY}:${model.value}`,
      value: encodeCustomModelValue(OPENCODE_PROVIDER_ID, model.value),
      name: shortLabel(model.label),
    })),
  };
}
