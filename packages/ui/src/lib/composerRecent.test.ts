import { describe, expect, it } from "vitest";
import {
  acceptComposerRecentReceipt,
  prepareComposerRecentReceipt,
  readComposerRecent,
} from "./composerRecent.js";
import { CLAUDE_CLI_PROVIDER_ID } from "./modelSelectionGroups.js";
import type { ComposerScope } from "@/v4/composer/composerDraftStore.js";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    get length() {
      return data.size;
    },
    key: (index: number) => Array.from(data.keys())[index] ?? null,
  };
}

const scopeNodeA: ComposerScope = { clientNamespace: "desktop", hostId: "local", projectId: "node-a" };
const scopeNodeB: ComposerScope = { clientNamespace: "desktop", hostId: "local", projectId: "node-b" };

describe("composerRecent (K-38)", () => {
  it("memakai model Claude terakhir untuk scope proyek yang belum pernah dikirim", () => {
    const storage = memoryStorage();
    acceptComposerRecentReceipt(
      prepareComposerRecentReceipt(scopeNodeA, {
        modelSelection: {
          providerId: CLAUDE_CLI_PROVIDER_ID,
          modelId: "haiku",
          options: { reasoningLevel: "medium" },
        },
        mode: "build",
      }),
      storage,
    );

    const recent = readComposerRecent("", undefined, storage, scopeNodeB);
    expect(recent?.modelSelection).toEqual({
      providerId: CLAUDE_CLI_PROVIDER_ID,
      modelId: "haiku",
      options: { reasoningLevel: "medium" },
    });
  });

  it("tidak meminjam mode dari scope proyek lain", () => {
    const storage = memoryStorage();
    acceptComposerRecentReceipt(
      prepareComposerRecentReceipt(scopeNodeA, {
        modelSelection: { providerId: "zai", modelId: "glm-5" },
        mode: "yolo",
      }),
      storage,
    );

    const scoped = readComposerRecent("", undefined, storage, scopeNodeB);
    expect(scoped?.modelSelection?.modelId).toBe("glm-5");
    expect(scoped?.mode).toBeUndefined();
  });

  it("memakai record proyek terbaru saat root scope belum pernah menulis", () => {
    const storage = memoryStorage();
    // 升级前的记录只落在项目 scope，根 scope 没有任何记录。
    storage.setItem(
      `zcode-composer-recent:v2:${JSON.stringify(["desktop", "local", "node-a"])}`,
      JSON.stringify({
        modelSelection: { providerId: CLAUDE_CLI_PROVIDER_ID, modelId: "sonnet" },
        mode: "guarded",
        order: 10,
        modeOrder: 10,
      }),
    );

    const recent = readComposerRecent("", undefined, storage, scopeNodeB);
    expect(recent?.modelSelection).toEqual({
      providerId: CLAUDE_CLI_PROVIDER_ID,
      modelId: "sonnet",
    });
    expect(recent?.mode).toBeUndefined();
  });
});
