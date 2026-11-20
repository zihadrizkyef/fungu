import { describe, expect, it } from "vitest";
import type { MapEdge, MapNode } from "./model.js";
import {
  MAP_CULL_MARGIN,
  mapCullRect,
  rectsIntersect,
  visibleCards,
  visibleWires,
  wireBounds,
} from "./viewport.js";

function node(key: string, x: number, y: number, w = 300, h = 70): MapNode {
  return { key, kind: "project", x, y, w, h, parent: null, counts: {} };
}

describe("mapCullRect", () => {
  it("is the viewport itself when the camera sits at the origin", () => {
    expect(mapCullRect({ x: 0, y: 0, k: 1 }, { w: 1000, h: 800 }, 0)).toEqual({
      x: 0,
      y: 0,
      w: 1000,
      h: 800,
    });
  });

  it("inverts a panned camera (world moves left, the view follows)", () => {
    expect(mapCullRect({ x: -200, y: -100, k: 1 }, { w: 1000, h: 800 }, 0)).toEqual({
      x: 200,
      y: 100,
      w: 1000,
      h: 800,
    });
  });

  it("inverts a zoomed camera: the visible world is smaller than the screen", () => {
    expect(mapCullRect({ x: -100, y: -50, k: 2 }, { w: 1000, h: 800 }, 0)).toEqual({
      x: 50,
      y: 25,
      w: 500,
      h: 400,
    });
  });

  it("grows by the screen margin on every side", () => {
    const rect = mapCullRect({ x: 0, y: 0, k: 1 }, { w: 1000, h: 800 });
    expect(MAP_CULL_MARGIN).toBe(240);
    expect(rect).toEqual({ x: -240, y: -240, w: 1480, h: 1280 });
  });

  it("divides the margin by the zoom, so it stays 240 px on screen", () => {
    const rect = mapCullRect({ x: 0, y: 0, k: 2 }, { w: 1000, h: 800 }, 200);
    // Screen 500×400 at k=2, expanded by margin/k = 100 on every side.
    expect(rect).toEqual({ x: -100, y: -100, w: 700, h: 600 });
  });

  it("has no rectangle before the canvas is measured", () => {
    expect(mapCullRect({ x: 0, y: 0, k: 1 }, { w: 0, h: 0 })).toBeNull();
    expect(mapCullRect({ x: 0, y: 0, k: 1 }, { w: 800, h: 0 })).toBeNull();
  });

  it("falls back to zoom 1 for a corrupt scale", () => {
    expect(mapCullRect({ x: 0, y: 0, k: 0 }, { w: 100, h: 100 }, 0)).toEqual({
      x: 0,
      y: 0,
      w: 100,
      h: 100,
    });
    expect(mapCullRect({ x: 0, y: 0, k: Number.NaN }, { w: 100, h: 100 }, 0)).toEqual({
      x: 0,
      y: 0,
      w: 100,
      h: 100,
    });
  });
});

describe("rectsIntersect", () => {
  const rect = { x: 0, y: 0, w: 100, h: 100 };

  it("accepts an overlapping box, including one that only half shows", () => {
    expect(rectsIntersect({ x: 50, y: 50, w: 10, h: 10 }, rect)).toBe(true);
    expect(rectsIntersect({ x: 90, y: -40, w: 300, h: 70 }, rect)).toBe(true);
    expect(rectsIntersect({ x: -280, y: 20, w: 300, h: 70 }, rect)).toBe(true);
  });

  it("rejects a box that only touches the edge", () => {
    expect(rectsIntersect({ x: 100, y: 0, w: 10, h: 10 }, rect)).toBe(false);
    expect(rectsIntersect({ x: -10, y: 0, w: 10, h: 10 }, rect)).toBe(false);
  });

  it("rejects a box fully outside", () => {
    expect(rectsIntersect({ x: 400, y: 400, w: 300, h: 70 }, rect)).toBe(false);
  });
});

describe("visibleCards", () => {
  const rect = mapCullRect({ x: 0, y: 0, k: 1 }, { w: 1000, h: 800 }, 0)!;

  it("keeps a card that is only partly on screen", () => {
    const cards = [node("a", 900, 100), node("b", -200, 100)];
    expect(visibleCards(cards, rect).map((card) => card.key)).toEqual(["a", "b"]);
  });

  it("drops a card entirely outside the screen", () => {
    const cards = [node("inside", 100, 100), node("right", 1400, 100), node("below", 100, 900)];
    expect(visibleCards(cards, rect).map((card) => card.key)).toEqual(["inside"]);
  });

  it("keeps the cards the interaction marks as needed even when off screen", () => {
    const cards = [node("inside", 100, 100), node("selected", 5000, 5000)];
    const drawn = visibleCards(cards, rect, new Set(["selected"]));
    expect(drawn.map((card) => card.key)).toEqual(["inside", "selected"]);
  });

  it("keeps every card before the canvas has a size", () => {
    const cards = [node("a", 0, 0), node("b", 9000, 9000)];
    expect(visibleCards(cards, null)).toEqual(cards);
  });

  it("draws only a fraction of a large map", () => {
    const cards: MapNode[] = [];
    for (let column = 0; column < 20; column++) {
      for (let row = 0; row < 50; row++) {
        cards.push(node(`c${column}-${row}`, column * 400, row * 120));
      }
    }
    const drawn = visibleCards(cards, rect);
    expect(cards).toHaveLength(1000);
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.length).toBeLessThan(60);
    // Every drawn card is on screen, and every dropped card is not.
    for (const card of cards) {
      expect(rectsIntersect(card, rect)).toBe(drawn.includes(card));
    }
  });
});

describe("wireBounds", () => {
  it("covers both ends of the curve, from the parent right edge to the child left edge", () => {
    expect(wireBounds({ x: 0, y: 0, w: 300, h: 70 }, { x: 380, y: 200, w: 300, h: 70 })).toEqual({
      x: 300,
      y: 35,
      w: 74,
      h: 200,
    });
  });

  it("covers a vertical wire from the parent bottom to the child top", () => {
    expect(
      wireBounds({ x: 0, y: 0, w: 300, h: 70 }, { x: 380, y: 200, w: 300, h: 70 }, "v"),
    ).toEqual({ x: 150, y: 70, w: 380, h: 124 });
  });
});

describe("visibleWires", () => {
  const rect = mapCullRect({ x: 0, y: 0, k: 1 }, { w: 1000, h: 800 }, 0)!;
  const boxes = new Map([
    ["p1", { x: 100, y: 100, w: 300, h: 70 }],
    ["t1", { x: 480, y: 100, w: 300, h: 70 }],
    ["p2", { x: 5000, y: 5000, w: 300, h: 70 }],
    ["t2", { x: 5380, y: 5200, w: 300, h: 70 }],
  ]);

  it("keeps a wire whose ends are on screen", () => {
    const edges: MapEdge[] = [{ from: "p1", to: "t1" }];
    expect(visibleWires(edges, boxes, rect)).toEqual(edges);
  });

  it("drops a wire that is entirely off screen", () => {
    const edges: MapEdge[] = [{ from: "p2", to: "t2" }];
    expect(visibleWires(edges, boxes, rect)).toEqual([]);
  });

  it("keeps a long wire that merely crosses the screen between two off-screen cards", () => {
    const far = new Map([
      ["a", { x: 400, y: -2000, w: 300, h: 70 }],
      ["b", { x: 400, y: 2000, w: 300, h: 70 }],
    ]);
    const edges: MapEdge[] = [{ from: "a", to: "b" }];
    expect(visibleWires(edges, far, rect)).toEqual(edges);
  });

  it("drops a wire with a missing endpoint", () => {
    const edges: MapEdge[] = [{ from: "p1", to: "gone" }];
    expect(visibleWires(edges, boxes, rect)).toEqual([]);
  });

  it("keeps every valid wire before the canvas has a size", () => {
    const edges: MapEdge[] = [
      { from: "p1", to: "t1" },
      { from: "p2", to: "t2" },
      { from: "p1", to: "gone" },
    ];
    expect(visibleWires(edges, boxes, null)).toEqual(edges.slice(0, 2));
  });
});
