/**
 * Pure builders that turn the opencode model list into the composer's existing shapes, one group
 * per provider like the opencode CLI model picker, so the model menu renders opencode without
 * new components.
 */
import {
  filterVisibleOpencodeModels,
  groupOpencodeModels,
  OPENCODE_PROVIDER_ID,
  type OpencodeModelList,
} from "@zcode/shared/opencode";
import type { ModelSelectGroup } from "@/ModelConfigSelect.js";
import { decodeCustomModelValue, encodeCustomModelValue } from "@/lib/zcodeCustomModelValue.js";
import { OPENCODE_MODEL_GROUP_KEY } from "./contract.js";

export function isOpencodeProvider(providerId: string | null | undefined): boolean {
  return providerId === OPENCODE_PROVIDER_ID;
}

export function isOpencodeModelValue(value: string): boolean {
  return isOpencodeProvider(decodeCustomModelValue(value)?.providerId);
}

/** "opencode/MiMo-V2.6-Flash Free" -> "MiMo-V2.6-Flash Free": the group label says the provider. */
const shortLabel = (label: string): string => label.replace(/^[^/]+\//, "");

/**
 * One "Opencode CLI · <provider>" group per provider opencode reports, mirroring the opencode CLI
 * picker. Empty array when no model is visible.
 */
export function buildOpencodeModelSelectGroups(
  list: OpencodeModelList,
  groupLabel: (provider: string) => string,
  visibleModels?: readonly string[] | null,
): ModelSelectGroup[] {
  const models = filterVisibleOpencodeModels(list.models, visibleModels);
  if (models.length === 0) return [];
  return groupOpencodeModels(models).map((group) => ({
    key: `${OPENCODE_MODEL_GROUP_KEY}:${group.provider}`,
    label: groupLabel(group.provider),
    items: group.models.map((model) => ({
      key: `${OPENCODE_MODEL_GROUP_KEY}:${group.provider}:${model.value}`,
      value: encodeCustomModelValue(OPENCODE_PROVIDER_ID, model.value),
      name: shortLabel(model.label),
    })),
  }));
}
