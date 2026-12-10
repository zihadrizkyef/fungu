/**
 * Builder murni: daftar model Qwen → bentuk `ModelSelectGroup` yang sudah ada, satu grup
 * "Qwen CLI" (Qwen tidak melaporkan provider seperti opencode; semua model milik satu akun),
 * sehingga menu model merender Qwen tanpa komponen baru.
 */
import {
  filterVisibleQwenModels,
  QWEN_CLI_PROVIDER_ID,
  type QwenModelList,
} from "@zcode/shared/qwen-cli";
import type { ModelSelectGroup } from "@/ModelConfigSelect.js";
import { decodeCustomModelValue, encodeCustomModelValue } from "@/lib/zcodeCustomModelValue.js";
import { QWEN_MODEL_GROUP_KEY } from "./contract.js";

export function isQwenProvider(providerId: string | null | undefined): boolean {
  return providerId === QWEN_CLI_PROVIDER_ID;
}

export function isQwenModelValue(value: string): boolean {
  return isQwenProvider(decodeCustomModelValue(value)?.providerId);
}

/**
 * Satu grup "Qwen CLI" berisi model yang dicentang user. Array kosong bila tidak ada model
 * terlihat — pemanggil tidak perlu membedakan `needs-login`/`unavailable` di composer
 * (keduanya ber-`models: []`); pembedaan sumber tetap tersedia di `QwenModelList.source`
 * untuk kartu pengaturan Q13.
 */
export function buildQwenModelSelectGroups(
  list: QwenModelList,
  groupLabel: string,
  visibleModels?: readonly string[] | null,
): ModelSelectGroup[] {
  const models = filterVisibleQwenModels(list.models, visibleModels);
  if (models.length === 0) return [];
  return [
    {
      key: QWEN_MODEL_GROUP_KEY,
      label: groupLabel,
      items: models.map((model) => ({
        key: `${QWEN_MODEL_GROUP_KEY}:${model.value}`,
        // modelId Qwen opaque (mis. `qwen4-max(qwen-subscription)`); tanda kurung aman di
        // encodeCustomModelValue (dikonfirmasi tabel beda Q1).
        value: encodeCustomModelValue(QWEN_CLI_PROVIDER_ID, model.value),
        name: model.label,
      })),
    },
  ];
}
