// Wire geometry of the map (T-261): split out of `model.test.ts` to keep that file
// under the 800-line `architecture:check` limit.
import { describe, expect, it } from "vitest";
import { wirePath } from "./model.js";

describe("wirePath", () => {
  it("draws the legacy curve, stopping short of the child for the arrowhead", () => {
    const path = wirePath({ x: 0, y: 0, w: 200, h: 40 }, { x: 266, y: 100, h: 34 });
    expect(path).toBe("M200,20 C230,20 230,117 260,117");
  });

  it("starts at the fold dot when given an inset", () => {
    const path = wirePath({ x: 0, y: 0, w: 200, h: 40 }, { x: 266, y: 100, h: 34 }, 34);
    expect(path.startsWith("M234,20 ")).toBe(true);
  });

  it("leaves and arrives horizontally when both centres line up", () => {
    const path = wirePath({ x: 0, y: 0, w: 200, h: 40 }, { x: 266, y: 3, h: 34 });
    expect(path).toBe("M200,20 C230,20 230,20 260,20");
  });

  it("still connects a child that was dragged left of its parent", () => {
    const path = wirePath({ x: 0, y: 0, w: 200, h: 40 }, { x: 106, y: 60, h: 34 });
    expect(path).toBe("M200,20 C150,20 150,77 100,77");
  });

  it("drops from the parent bottom into the child top in the bagan direction", () => {
    const path = wirePath({ x: 0, y: 0, w: 200, h: 40 }, { x: 60, y: 166, w: 100, h: 34 }, 0, "v");
    expect(path).toBe("M100,40 C100,100 110,100 110,160");
  });

  it("starts at the fold dot under the card in the bagan direction", () => {
    const path = wirePath({ x: 0, y: 0, w: 200, h: 40 }, { x: 60, y: 166, w: 100, h: 34 }, 34, "v");
    expect(path.startsWith("M100,74 ")).toBe(true);
  });
});
