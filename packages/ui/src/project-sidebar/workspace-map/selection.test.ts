import { describe, expect, it } from "vitest";
import {
  selectionAfterClick,
  selectionAfterContextMenu,
  selectionBarBoxes,
  singleSelection,
} from "./selection.js";

describe("selectionAfterClick", () => {
  it("a plain click replaces the selection", () => {
    expect([...selectionAfterClick(new Set(["a", "b"]), "c", false)]).toEqual(["c"]);
  });

  it("Ctrl/⌘+click adds a card without dropping the others", () => {
    expect([...selectionAfterClick(new Set(["a"]), "b", true)]).toEqual(["a", "b"]);
  });

  it("Ctrl/⌘+click on a selected card removes it", () => {
    expect([...selectionAfterClick(new Set(["a", "b"]), "a", true)]).toEqual(["b"]);
  });

  it("does not mutate the current selection", () => {
    const current = new Set(["a"]);
    selectionAfterClick(current, "b", true);
    expect([...current]).toEqual(["a"]);
  });
});

describe("singleSelection", () => {
  it("returns the key only when exactly one card is selected", () => {
    expect(singleSelection(new Set())).toBeNull();
    expect(singleSelection(new Set(["a"]))).toBe("a");
    expect(singleSelection(new Set(["a", "b"]))).toBeNull();
  });
});

describe("selectionAfterContextMenu (T-245)", () => {
  it("keeps a multi-selection", () => {
    const current = new Set(["a", "b"]);
    expect(selectionAfterContextMenu(current, "c")).toBe(current);
    expect(selectionAfterContextMenu(current, "a")).toBe(current);
  });

  it("selects the right-clicked card otherwise", () => {
    expect([...selectionAfterContextMenu(new Set(), "root")]).toEqual(["root"]);
    expect([...selectionAfterContextMenu(new Set(["a"]), "b")]).toEqual(["b"]);
  });

  it("keeps the same single selection object", () => {
    const current = new Set(["a"]);
    expect(selectionAfterContextMenu(current, "a")).toBe(current);
  });
});

describe("selectionBarBoxes (T-245)", () => {
  const cards = [
    { key: "a", x: 0, y: 0, w: 10, h: 10 },
    { key: "b", x: 50, y: 0, w: 10, h: 10 },
  ];

  it("uses the stored boxes when nothing is dragged", () => {
    expect(selectionBarBoxes(cards, null)).toEqual([
      { x: 0, y: 0, w: 10, h: 10 },
      { x: 50, y: 0, w: 10, h: 10 },
    ]);
  });

  it("follows the dragged card", () => {
    expect(selectionBarBoxes(cards, { key: "b", box: { x: 80, y: 30, w: 10, h: 10 } })).toEqual([
      { x: 0, y: 0, w: 10, h: 10 },
      { x: 80, y: 30, w: 10, h: 10 },
    ]);
  });
});
