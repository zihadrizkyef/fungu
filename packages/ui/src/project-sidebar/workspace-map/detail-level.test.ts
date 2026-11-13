import { describe, expect, it } from "vitest";
import {
  DETAIL_COMPACT_SCALE,
  DETAIL_FULL_SCALE,
  detailFlags,
  detailLevel,
} from "./detail-level.js";

const flagsCount = (flags: ReturnType<typeof detailFlags>): number =>
  [flags.preview, flags.chips, flags.rows, flags.hoverActions, flags.time].filter(Boolean).length;

describe("detailLevel", () => {
  it("is full at the default zoom and above", () => {
    expect(detailLevel(3)).toBe("full");
    expect(detailLevel(1)).toBe("full");
    expect(detailLevel(DETAIL_FULL_SCALE)).toBe("full");
  });

  it("drops to compact just below the full threshold", () => {
    expect(detailLevel(DETAIL_FULL_SCALE - 0.001)).toBe("compact");
    expect(detailLevel(DETAIL_COMPACT_SCALE)).toBe("compact");
  });

  it("is minimal when zoomed far out", () => {
    expect(detailLevel(DETAIL_COMPACT_SCALE - 0.001)).toBe("minimal");
    expect(detailLevel(0.15)).toBe("minimal");
  });

  it("treats a corrupt scale as the cheapest level", () => {
    expect(detailLevel(Number.NaN)).toBe("minimal");
  });

  it("keeps full above compact above minimal", () => {
    expect(DETAIL_FULL_SCALE).toBeGreaterThan(DETAIL_COMPACT_SCALE);
    expect(DETAIL_COMPACT_SCALE).toBeGreaterThan(0);
  });
});

describe("detailFlags", () => {
  it("draws everything at full detail", () => {
    expect(detailFlags("full")).toEqual({
      preview: true,
      chips: true,
      rows: true,
      hoverActions: true,
      time: true,
    });
  });

  it("keeps the shapes but drops the costly detail at compact zoom", () => {
    expect(detailFlags("compact")).toEqual({
      preview: false,
      chips: false,
      rows: false,
      hoverActions: false,
      time: true,
    });
  });

  it("keeps only the title at the cheapest level", () => {
    expect(detailFlags("minimal")).toEqual({
      preview: false,
      chips: false,
      rows: false,
      hoverActions: false,
      time: false,
    });
  });

  it("hands back the same frozen object, so card props keep their identity", () => {
    expect(detailFlags("full")).toBe(detailFlags("full"));
    expect(detailFlags("compact")).toBe(detailFlags("compact"));
    expect(Object.isFrozen(detailFlags("minimal"))).toBe(true);
  });

  it("never adds detail while zooming out", () => {
    expect(flagsCount(detailFlags("full"))).toBeGreaterThan(flagsCount(detailFlags("compact")));
    expect(flagsCount(detailFlags("compact"))).toBeGreaterThan(flagsCount(detailFlags("minimal")));
  });
});
