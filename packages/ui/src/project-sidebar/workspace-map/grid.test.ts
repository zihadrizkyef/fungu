import { describe, expect, it } from "vitest";
import { GRID_SIZE, gridScreenSpacing, gridWorldStep, snapOffset, snapValue } from "./grid.js";

describe("snapValue", () => {
  it("rounds to the nearest grid line", () => {
    expect(GRID_SIZE).toBe(32);
    expect(snapValue(0)).toBe(0);
    expect(snapValue(17)).toBe(32);
    expect(snapValue(31)).toBe(32);
    // Exactly halfway rounds up, like Math.round.
    expect(snapValue(48)).toBe(64);
    expect(snapValue(-17)).toBe(-32);
  });

  it("accepts another step", () => {
    expect(snapValue(50, 16)).toBe(48);
    expect(snapValue(8, 16)).toBe(16);
  });
});

describe("snapOffset", () => {
  it("lands the card on a grid intersection even when its layout spot is off-grid", () => {
    // 250 + 6 = 256, 10 - 10 = 0.
    expect(snapOffset({ x: 250, y: 10 }, { x: 5, y: 5 })).toEqual({ x: 6, y: -10 });
  });

  it("keeps a position that is already snapped", () => {
    expect(snapOffset({ x: 320, y: 96 }, { x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(snapOffset({ x: 300, y: 80 }, { x: 20, y: 16 })).toEqual({ x: 20, y: 16 });
  });

  it("works on negative positions", () => {
    // -30 snaps to -32, -2 snaps to 0.
    expect(snapOffset({ x: -30, y: -2 }, { x: 0, y: 0 })).toEqual({ x: -2, y: 2 });
  });
});

describe("gridWorldStep", () => {
  it("snaps to the same dots that are drawn at this zoom", () => {
    expect(gridWorldStep(1)).toBe(GRID_SIZE);
    expect(gridWorldStep(0.5)).toBe(GRID_SIZE);
    expect(gridWorldStep(0.4)).toBe(GRID_SIZE * 2);
    expect(gridWorldStep(0.2)).toBe(GRID_SIZE * 4);
  });

  it("stays a power-of-two multiple of the base grid", () => {
    for (const k of [0.15, 0.2, 0.4, 1, 2.5]) {
      const step = gridWorldStep(k);
      expect(step % GRID_SIZE).toBe(0);
      expect(Number.isInteger(Math.log2(step / GRID_SIZE))).toBe(true);
    }
  });
});

describe("gridScreenSpacing", () => {
  it("is exactly one world grid step at 100%", () => {
    expect(gridScreenSpacing(1)).toBe(GRID_SIZE);
    expect(gridScreenSpacing(2)).toBe(GRID_SIZE * 2);
  });

  it("never lets the dots sit closer than 16 screen px", () => {
    for (const k of [0.15, 0.2, 0.3, 0.49, 0.5, 1, 3]) {
      expect(gridScreenSpacing(k)).toBeGreaterThanOrEqual(16);
    }
    expect(gridScreenSpacing(0.25)).toBe(16);
    expect(gridScreenSpacing(0.15)).toBeCloseTo(19.2);
  });
});
