import { describe, expect, it } from "vitest";
import {
  MIN_CARD_HEIGHT,
  MIN_CARD_WIDTH,
  RESIZE_SIDES,
  isResizeSide,
  resizeBox,
  resizeOffset,
  type Box,
} from "./resize.js";

const start: Box = { x: 100, y: 50, w: 300, h: 100 };
const content = (): number => 72;

describe("resizeBox", () => {
  it("bottom-right edge: the left/top side stays put", () => {
    const { box, height } = resizeBox(start, "se", 40, 30, null, content);
    expect(box).toEqual({ x: 100, y: 50, w: 340, h: 130 });
    expect(height).toBe(130);
  });

  it("top-left corner: the right/bottom side stays put and the position follows", () => {
    const { box } = resizeBox(start, "nw", 60, 20, null, content);
    expect(box).toEqual({ x: 160, y: 70, w: 240, h: 80 });
    expect(box.x + box.w).toBe(start.x + start.w);
    expect(box.y + box.h).toBe(start.y + start.h);
  });

  it("width never drops below the card minimum", () => {
    expect(resizeBox(start, "e", -500, 0, null, content).box.w).toBe(MIN_CARD_WIDTH);
    const left = resizeBox(start, "w", 500, 0, null, content).box;
    expect(left.w).toBe(MIN_CARD_WIDTH);
    expect(left.x + left.w).toBe(start.x + start.w);
  });

  it("height never drops below the content height; the bottom edge stays put", () => {
    const result = resizeBox(start, "n", 0, 90, null, () => 88);
    expect(result.box.h).toBe(88);
    expect(result.box.y + result.box.h).toBe(start.y + start.h);
    expect(result.height).toBeNull();
  });

  it("height never drops below the 70 px floor even when the content is smaller (T-192)", () => {
    const result = resizeBox(start, "s", 0, -90, null, () => 40);
    expect(result.box.h).toBe(MIN_CARD_HEIGHT);
    expect(MIN_CARD_HEIGHT).toBe(70);
    expect(result.height).toBeNull();
  });

  it("a thin card can pass its own lower floor", () => {
    const result = resizeBox({ ...start, h: 34 }, "s", 0, -10, null, () => 34, 34);
    expect(result.box.h).toBe(34);
  });

  it("a dragged height taller than the content is stored", () => {
    expect(resizeBox(start, "s", 0, 60, null, content).height).toBe(160);
  });

  it("a width-only drag keeps a height the user set earlier", () => {
    const result = resizeBox({ ...start, h: 200 }, "e", 30, 0, 200, content);
    expect(result.box.h).toBe(200);
    expect(result.height).toBe(200);
  });

  it("a width-only drag drops a stored height that no longer beats the content", () => {
    const result = resizeBox({ ...start, h: 80 }, "e", 30, 0, 50, content);
    expect(result.box.h).toBe(72);
    expect(result.height).toBeNull();
  });

  it("a top edge that hits the content minimum reports no stored height", () => {
    expect(resizeBox(start, "n", 0, 90, 120, () => 88).height).toBeNull();
  });
});

describe("RESIZE_SIDES", () => {
  it("has four edges and four corners", () => {
    expect(RESIZE_SIDES).toHaveLength(8);
  });
  it("isResizeSide accepts only those eight", () => {
    expect(isResizeSide("ne")).toBe(true);
    expect(isResizeSide("x")).toBe(false);
    expect(isResizeSide(undefined)).toBe(false);
  });
});

describe("resizeOffset", () => {
  it("is the shift from the layout box to the resized box", () => {
    expect(resizeOffset(start, { ...start, x: 160, y: 70 })).toEqual({ x: 60, y: 20 });
    expect(resizeOffset(start, start)).toEqual({ x: 0, y: 0 });
  });
});
