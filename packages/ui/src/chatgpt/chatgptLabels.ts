/**
 * Nama dan urutan model ChatGPT di composer. Registry hanya menyimpan slug dan urutan penambahan;
 * `display_name` dan urutan server dibaca dari katalog yang sama dengan kartu Pengaturan.
 */
import type { ChatGptModel } from "@zcode/shared/chatgpt";
import type { ModelSelectGroup } from "@/ModelConfigSelect.js";
import { decodeCustomModelValue } from "@/lib/zcodeCustomModelValue.js";
import { isChatGptProvider } from "./chatgptProvider.js";

export function applyChatGptModelCatalog(
  groups: readonly ModelSelectGroup[],
  models: readonly ChatGptModel[] | null,
): ModelSelectGroup[] {
  if (!models) return [...groups];
  const catalog = new Map(
    models.map((model, order) => [model.id, { name: model.displayName, order }]),
  );
  return groups.map((group) => {
    const decoded = group.items.map((item) => decodeCustomModelValue(item.value));
    if (!decoded.some((value) => isChatGptProvider(value?.providerId))) return group;
    const items = group.items
      .map((item, index) => {
        const entry = catalog.get(decoded[index]?.modelName ?? "");
        return {
          item: entry ? { ...item, name: entry.name } : item,
          order: entry?.order ?? models.length,
        };
      })
      .sort((a, b) => a.order - b.order)
      .map(({ item }) => item);
    return { ...group, items };
  });
}
