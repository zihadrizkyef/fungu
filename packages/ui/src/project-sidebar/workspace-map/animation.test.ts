import { describe, expect, it } from "vitest";
import {
  DURATION_MS,
  easeInOut,
  mixCamera,
  prefersReducedMotion,
  progress,
  sameCamera,
} from "./animation.js";

describe("easeInOut", () => {
  it("starts at 0, ends at 1 and passes through 0.5 in the middle", () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
  });
  it("keeps rising and clamps to 0..1", () => {
    let previous = 0;
    for (let t = 0.05; t <= 1; t += 0.05) {
      const value = easeInOut(t);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
    expect(easeInOut(-1)).toBe(0);
    expect(easeInOut(2)).toBe(1);
  });
});

describe("progress", () => {
  it("returns the proportion and clamps", () => {
    expect(progress(DURATION_MS / 2)).toBeCloseTo(0.5);
    expect(progress(DURATION_MS * 3)).toBe(1);
    expect(progress(-5)).toBe(0);
  });
  it("a zero duration is already done", () => {
    expect(progress(0, 0)).toBe(1);
  });
});

describe("mixCamera", () => {
  const a = { x: 0, y: 0, k: 1 };
  const b = { x: 100, y: -50, k: 4 };
  it("the ends equal the inputs", () => {
    expect(mixCamera(a, b, 0)).toEqual(a);
    expect(mixCamera(a, b, 1)).toEqual(b);
  });
  it("zoom is interpolated geometrically", () => {
    const middle = mixCamera(a, b, 0.5);
    expect(middle.x).toBe(50);
    expect(middle.y).toBe(-25);
    expect(middle.k).toBeCloseTo(2);
  });
  it("sameCamera compares every value", () => {
    expect(sameCamera(a, { ...a })).toBe(true);
    expect(sameCamera(a, b)).toBe(false);
  });
});

describe("prefersReducedMotion", () => {
  it("is false outside a browser", () => {
    expect(prefersReducedMotion()).toBe(false);
  });
});
