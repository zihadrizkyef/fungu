import { describe, expect, it } from "vitest";
import type { MapLayout } from "./model.js";
import {
  DRAG_THRESHOLD_PX,
  applyNodeOffsets,
  computeOffset,
  hasOffset,
  passesThreshold,
  roundOffset,
} from "./drag.js";

function layout(): MapLayout {
  return {
    nodes: [
      { key: "root", kind: "root", x: 0, y: 0, w: 190, h: 64, parent: null, counts: {} },
      { key: "p1", kind: "project", x: 256, y: 10, w: 230, h: 56, parent: "root", counts: {} },
      {
        key: "task:1",
        kind: "task",
        x: 528,
        y: 10,
        w: 280,
        h: 34,
        parent: "p1",
        counts: {},
      },
    ],
    edges: [
      { from: "root", to: "p1" },
      { from: "p1", to: "task:1" },
    ],
    width: 832,
    height: 100,
  };
}

describe("passesThreshold", () => {
  it("movement up to the threshold still counts as a click", () => {
    expect(DRAG_THRESHOLD_PX).toBe(3);
    expect(passesThreshold(3, 0)).toBe(false);
    expect(passesThreshold(2, 2)).toBe(false);
    expect(passesThreshold(3, 3)).toBe(true);
  });
});

describe("computeOffset", () => {
  it("divides the screen movement by zoom and adds the start offset", () => {
    expect(computeOffset({ x: 10, y: -5 }, 100, 50, 2)).toEqual({ x: 60, y: 20 });
    expect(computeOffset({ x: 0, y: 0 }, 30, -30, 0.5)).toEqual({ x: 60, y: -60 });
  });
});

describe("roundOffset / hasOffset", () => {
  it("rounds to 0.1 px", () => {
    expect(roundOffset({ x: 1.2345, y: -9.876 })).toEqual({ x: 1.2, y: -9.9 });
  });
  it("zero is no offset", () => {
    expect(hasOffset({ x: 0, y: 0 })).toBe(false);
    expect(hasOffset({ x: 0, y: -0.1 })).toBe(true);
  });
});

describe("applyNodeOffsets", () => {
  it("shifts only the node with an offset; children do not follow", () => {
    const result = applyNodeOffsets(layout(), new Map([["p1", { x: 15, y: -4 }]]));
    expect(result.nodes.find((node) => node.key === "p1")).toMatchObject({
      x: 271,
      y: 6,
      w: 230,
      h: 56,
    });
    expect(result.nodes.find((node) => node.key === "task:1")).toMatchObject({ x: 528, y: 10 });
    expect(result.nodes.find((node) => node.key === "root")).toMatchObject({ x: 0, y: 0 });
  });

  it("keeps the total size and the edges, and does not mutate the input", () => {
    const base = layout();
    const result = applyNodeOffsets(base, new Map([["task:1", { x: 100, y: 100 }]]));
    expect(result.width).toBe(832);
    expect(result.height).toBe(100);
    expect(result.edges).toEqual(base.edges);
    expect(base.nodes.find((node) => node.key === "task:1")).toMatchObject({ x: 528, y: 10 });
  });

  it("without offsets it returns the same layout object", () => {
    const base = layout();
    expect(applyNodeOffsets(base, new Map())).toBe(base);
  });

  it("zero offsets and unknown keys change nothing", () => {
    const base = layout();
    expect(applyNodeOffsets(base, new Map([["p1", { x: 0, y: 0 }]]))).toBe(base);
    expect(applyNodeOffsets(base, new Map([["nope", { x: 5, y: 5 }]]))).toBe(base);
  });
});
