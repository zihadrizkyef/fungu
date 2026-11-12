import { describe, expect, it } from "vitest";
import { selectionAfterClick, singleSelection } from "./selection.js";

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
