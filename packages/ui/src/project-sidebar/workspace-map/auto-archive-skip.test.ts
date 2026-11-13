import { describe, expect, it } from "vitest";
import {
  AUTO_ARCHIVE_SKIP_KEY,
  AUTO_ARCHIVE_SKIP_LIMIT,
  readAutoArchiveSkip,
  rememberAutoArchiveSkip,
} from "./auto-archive-skip.js";

/** In-memory stand-in for `localStorage`. */
function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe("readAutoArchiveSkip", () => {
  it("returns an empty set when nothing was stored", () => {
    expect(readAutoArchiveSkip(memory())).toEqual(new Set());
  });

  it("reads the stored keys", () => {
    const store = memory({ [AUTO_ARCHIVE_SKIP_KEY]: '["task:a","task:b"]' });
    expect(readAutoArchiveSkip(store)).toEqual(new Set(["task:a", "task:b"]));
  });

  it("ignores broken or foreign values instead of throwing", () => {
    expect(readAutoArchiveSkip(memory({ [AUTO_ARCHIVE_SKIP_KEY]: "not json" }))).toEqual(new Set());
    expect(readAutoArchiveSkip(memory({ [AUTO_ARCHIVE_SKIP_KEY]: '{"a":1}' }))).toEqual(new Set());
    expect(readAutoArchiveSkip(memory({ [AUTO_ARCHIVE_SKIP_KEY]: '[1,"task:a"]' }))).toEqual(
      new Set(["task:a"]),
    );
    expect(readAutoArchiveSkip(null)).toEqual(new Set());
  });
});

describe("rememberAutoArchiveSkip", () => {
  it("adds keys on top of the ones already there", () => {
    const store = memory();
    const first = rememberAutoArchiveSkip(["task:a"], new Set(), store);
    const second = rememberAutoArchiveSkip(["task:b"], first, store);
    expect(second).toEqual(new Set(["task:a", "task:b"]));
    expect(readAutoArchiveSkip(store)).toEqual(new Set(["task:a", "task:b"]));
  });

  it("keeps the newest entries when the list is capped", () => {
    const store = memory();
    const many = Array.from({ length: AUTO_ARCHIVE_SKIP_LIMIT + 10 }, (_, i) => `task:${i}`);
    const result = rememberAutoArchiveSkip(many, new Set(), store);
    expect(result.size).toBe(AUTO_ARCHIVE_SKIP_LIMIT);
    expect(result.has(`task:${AUTO_ARCHIVE_SKIP_LIMIT + 9}`)).toBe(true);
    expect(result.has("task:0")).toBe(false);
  });

  it("survives a storage that refuses writes", () => {
    const store = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(rememberAutoArchiveSkip(["task:a"], new Set(), store)).toEqual(new Set(["task:a"]));
  });
});
