import { afterEach, describe, expect, it, vi } from "vitest";
import type { MapLayout } from "./model.js";
import {
  LAYOUT_STORAGE_KEY,
  applyStore,
  clearAllOffsets,
  clearOffset,
  clearSize,
  hasAnyOffset,
  offsetOf,
  parseLayoutStore,
  readLayoutStore,
  serializeLayoutStore,
  setOffset,
  setSize,
  sizesOf,
  writeLayoutStore,
  type LayoutStore,
} from "./layout-store.js";

function fakeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => void data.delete(key),
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

function layout(): MapLayout {
  return {
    nodes: [
      { key: "root", kind: "root", x: 0, y: 0, w: 190, h: 64, parent: null, counts: {} },
      { key: "p1", kind: "project", x: 256, y: 10, w: 230, h: 56, parent: "root", counts: {} },
    ],
    edges: [{ from: "root", to: "p1" }],
    width: 500,
    height: 100,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("parseLayoutStore", () => {
  it("empty or broken text becomes an empty store", () => {
    expect(parseLayoutStore(null)).toEqual({});
    expect(parseLayoutStore("  ")).toEqual({});
    expect(parseLayoutStore("{broken")).toEqual({});
    expect(parseLayoutStore("[]")).toEqual({});
    expect(parseLayoutStore("null")).toEqual({});
  });

  it("reads offsets and sizes, rounding them", () => {
    const store = parseLayoutStore(
      '{"p1":{"dx":1.2345,"dy":-9.876,"w":320.6,"h":40.4},"task:1":{"w":300}}',
    );
    expect(store).toEqual({
      p1: { dx: 1.2, dy: -9.9, w: 321, h: 40 },
      "task:1": { w: 300 },
    });
  });

  it("drops invalid fields and empty entries", () => {
    expect(parseLayoutStore('{"p1":{"dx":"1","dy":2}}')).toEqual({});
    expect(parseLayoutStore('{"p1":{"w":0,"h":-4}}')).toEqual({});
    expect(parseLayoutStore('{"p1":[]}')).toEqual({});
    expect(parseLayoutStore('{"p1":{"dx":0,"dy":0}}')).toEqual({});
    expect(parseLayoutStore('{"p1":{"dx":9999999,"dy":1}}')).toEqual({});
  });
});

describe("serializeLayoutStore", () => {
  it("round-trips a store", () => {
    const store: LayoutStore = { p1: { dx: 4, dy: -2, w: 300, h: 80 }, "task:1": { dx: 1, dy: 1 } };
    expect(parseLayoutStore(serializeLayoutStore(store))).toEqual(store);
  });
});

describe("setOffset", () => {
  it("stores a rounded offset", () => {
    expect(setOffset({}, "p1", { x: 10.04, y: -3.06 })).toEqual({ p1: { dx: 10, dy: -3.1 } });
  });
  it("a zero offset removes the offset but keeps the size", () => {
    expect(setOffset({ p1: { dx: 4, dy: 4, w: 300, h: 80 } }, "p1", { x: 0, y: 0 })).toEqual({
      p1: { w: 300, h: 80 },
    });
    expect(setOffset({ p1: { dx: 4, dy: 4 } }, "p1", { x: 0, y: 0 })).toEqual({});
  });
});

describe("setSize", () => {
  it("stores width and height", () => {
    expect(setSize({}, "p1", { w: 320, h: 90 })).toEqual({ p1: { w: 320, h: 90 } });
  });
  it("stores a width-only size", () => {
    expect(setSize({ p1: { dx: 3, dy: 4 } }, "p1", { w: 320 })).toEqual({
      p1: { dx: 3, dy: 4, w: 320 },
    });
  });
  it("null clears the size but keeps the offset", () => {
    expect(setSize({ p1: { dx: 3, dy: 4, w: 320, h: 90 } }, "p1", null)).toEqual({
      p1: { dx: 3, dy: 4 },
    });
    expect(setSize({ p1: { w: 320, h: 90 } }, "p1", null)).toEqual({});
  });
});

describe("reset helpers", () => {
  const store: LayoutStore = {
    p1: { dx: 4, dy: 4, w: 300, h: 80 },
    "task:1": { dx: -2, dy: 1 },
  };

  it("clearOffset keeps the size", () => {
    expect(clearOffset(store, "p1")).toEqual({
      p1: { w: 300, h: 80 },
      "task:1": { dx: -2, dy: 1 },
    });
  });
  it("clearOffset on an unknown node returns the same store", () => {
    expect(clearOffset(store, "nope")).toBe(store);
  });
  it("clearAllOffsets keeps every size", () => {
    expect(clearAllOffsets(store)).toEqual({ p1: { w: 300, h: 80 } });
  });
  it("clearSize keeps the offset", () => {
    expect(clearSize(store, "p1")).toEqual({ p1: { dx: 4, dy: 4 }, "task:1": { dx: -2, dy: 1 } });
  });
});

describe("queries", () => {
  it("hasAnyOffset ignores size-only entries", () => {
    expect(hasAnyOffset({})).toBe(false);
    expect(hasAnyOffset({ p1: { w: 300, h: 80 } })).toBe(false);
    expect(hasAnyOffset({ p1: { dx: 0, dy: 0 } })).toBe(false);
    expect(hasAnyOffset({ p1: { dx: 1, dy: 0 } })).toBe(true);
  });

  it("offsetOf reads one node", () => {
    expect(offsetOf({ p1: { dx: 2, dy: 3, w: 300, h: 80 } }, "p1")).toEqual({ x: 2, y: 3 });
    expect(offsetOf({ p1: { w: 300, h: 80 } }, "p1")).toBeNull();
    expect(offsetOf({}, "p1")).toBeNull();
  });

  it("sizesOf returns only entries with both dimensions", () => {
    const sizes = sizesOf({ p1: { w: 300, h: 80 }, "task:1": { w: 250 } });
    expect([...sizes]).toEqual([["p1", { w: 300, h: 80 }]]);
  });
});

describe("applyStore", () => {
  it("applies the offsets to the layout", () => {
    const result = applyStore(layout(), { p1: { dx: 10, dy: -5 } });
    expect(result.nodes.find((node) => node.key === "p1")).toMatchObject({ x: 266, y: 5 });
  });
  it("an empty store leaves the layout untouched", () => {
    const base = layout();
    expect(applyStore(base, {})).toBe(base);
  });
});

describe("readLayoutStore / writeLayoutStore", () => {
  it("writes and reads the layout", () => {
    const localStorage = fakeStorage();
    vi.stubGlobal("window", { localStorage });
    writeLayoutStore({ p1: { dx: 2, dy: 3, w: 320, h: 90 } });
    expect(localStorage.getItem(LAYOUT_STORAGE_KEY)).not.toBeNull();
    expect(readLayoutStore()).toEqual({ p1: { dx: 2, dy: 3, w: 320, h: 90 } });
  });

  it("blocked storage reads as an empty store and writing does not throw", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
      },
    });
    expect(readLayoutStore()).toEqual({});
    expect(() => writeLayoutStore({})).not.toThrow();
  });
});
