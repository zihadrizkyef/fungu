/**
 * Nama tampilan Claude Agent di composer (docs/fungu/claude-sebagai-model.md).
 *
 * Registry hanya menyimpan modelId alias (`opus`/`sonnet`/`haiku`), jadi
 * `buildRegistryModelSelectGroups` menampilkan id mentah di composer, sementara panel
 * Pengaturan → Model sudah menampilkan `displayName` CLI ("Opus 5.5"). Modul ini
 * menyamakan keduanya: label dibaca dari sumber yang sama (`claudeAgentService.getModels()`)
 * lalu ditambalkan ke item grup `claude-agent`; provider lain tidak tersentuh.
 */
import { CLAUDE_AGENT_PROVIDER_ID, type ClaudeCliModelList } from "@zcode/shared/claude-cli";
import type { ModelSelectGroup } from "@/ModelConfigSelect.js";
import { decodeCustomModelValue } from "@/lib/zcodeCustomModelValue.js";

/** Peta `value → label` daftar model Claude (label = `displayName` CLI atau alias cadangan). */
export function buildClaudeAgentLabelMap(list: ClaudeCliModelList): ReadonlyMap<string, string> {
  return new Map(list.models.map((model) => [model.value, model.label]));
}

/**
 * Ganti `name` item provider `claude-agent` dengan label CLI; item tanpa label dan grup lain
 * tetap memakai nama aslinya. `value` tidak berubah, jadi pilihan model, validasi Registry,
 * dan argumen `--model` yang dikirim ke `claude` tetap memakai id alias.
 */
export function applyClaudeAgentModelLabels(
  groups: readonly ModelSelectGroup[],
  labels: ReadonlyMap<string, string>,
): ModelSelectGroup[] {
  if (labels.size === 0) return [...groups];
  return groups.map((group) => {
    let changed = false;
    const items = group.items.map((item) => {
      const decoded = decodeCustomModelValue(item.value);
      if (decoded?.providerId !== CLAUDE_AGENT_PROVIDER_ID || !decoded.modelName) return item;
      const label = labels.get(decoded.modelName);
      if (!label || label === item.name) return item;
      changed = true;
      return { ...item, name: label };
    });
    return changed ? { ...group, items } : group;
  });
}
