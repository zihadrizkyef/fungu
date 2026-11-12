import { describe, expect, it } from "vitest";
import { DRAFT_STORAGE_PREFIX, draftsFromEntries, type StorageEntry } from "./drafts.js";

function file(scopes: Record<string, unknown>): string {
  return JSON.stringify({ version: 1, scopes });
}

function entry(key: string, value: string | null): StorageEntry {
  return { key, value };
}

const key = (workspace: string) => `${DRAFT_STORAGE_PREFIX}${encodeURIComponent(workspace)}`;

describe("draftsFromEntries", () => {
  it("reads non-empty drafts and their timestamp", () => {
    const drafts = draftsFromEntries([
      entry(
        key("C:/kerja/fungu"),
        file({
          task1: { text: "tolong rapikan peta", updatedAt: 1_700 },
          task2: { text: "   ", updatedAt: 1_800 },
        }),
      ),
    ]);
    expect(drafts.get("task1")).toBe(1_700);
    expect(drafts.has("task2")).toBe(false);
  });

  it("skips the new-chat scope and other storage keys", () => {
    const drafts = draftsFromEntries([
      entry(key("C:/w"), file({ __draft__: { text: "chat baru", updatedAt: 5 } })),
      entry("zcode-project-draft:v1:x", file({ task1: { text: "x", updatedAt: 6 } })),
    ]);
    expect(drafts.size).toBe(0);
  });

  it("survives broken JSON and unknown versions", () => {
    const drafts = draftsFromEntries([
      entry(key("C:/w"), "{not json"),
      entry(
        key("C:/w2"),
        JSON.stringify({ version: 2, scopes: { t: { text: "x", updatedAt: 1 } } }),
      ),
      entry(key("C:/w3"), null),
    ]);
    expect(drafts.size).toBe(0);
  });

  it("merges several workspace files into one session map", () => {
    const drafts = draftsFromEntries([
      entry(key("C:/a"), file({ t1: { text: "satu", updatedAt: 10 } })),
      entry(key("C:/b"), file({ t2: { text: "dua", updatedAt: 20 } })),
    ]);
    expect([...drafts]).toEqual([
      ["t1", 10],
      ["t2", 20],
    ]);
  });
});
