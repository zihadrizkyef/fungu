import { describe, expect, it } from "vitest";
import { freezeOffsets } from "./freeze.js";

describe("freezeOffsets", () => {
  it("keeps every card where it was on screen", () => {
    const before = new Map([
      ["a", { x: 10, y: 20 }],
      ["b", { x: 110, y: 60 }],
    ]);
    const after = [
      { key: "a", x: 0, y: 0 },
      { key: "b", x: 100, y: 40 },
    ];
    const store = freezeOffsets(before, after, {});
    expect(store["a"]).toEqual({ dx: 10, dy: 20 });
    expect(store["b"]).toEqual({ dx: 10, dy: 20 });
  });

  it("keeps the explicit size of a card while moving its offset", () => {
    const before = new Map([["a", { x: 10, y: 20 }]]);
    const store = freezeOffsets(before, [{ key: "a", x: 0, y: 0 }], {
      a: { w: 360, h: 120, dx: 4, dy: 4 },
    });
    expect(store["a"]).toEqual({ w: 360, h: 120, dx: 10, dy: 20 });
  });

  it("leaves cards that are new or gone alone", () => {
    const before = new Map([["gone", { x: 50, y: 50 }]]);
    const store = freezeOffsets(before, [{ key: "fresh", x: 200, y: 100 }], {
      gone: { dx: 5, dy: 6 },
      fresh: { w: 300 },
    });
    expect(store).toEqual({ gone: { dx: 5, dy: 6 }, fresh: { w: 300 } });
  });

  it("drops a zero offset instead of storing 0/0", () => {
    const before = new Map([["a", { x: 40, y: 30 }]]);
    const store = freezeOffsets(before, [{ key: "a", x: 40, y: 30 }], {});
    expect(store["a"]).toBeUndefined();
  });
});
