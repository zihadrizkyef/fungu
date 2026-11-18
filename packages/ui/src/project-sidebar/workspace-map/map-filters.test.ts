import { describe, expect, it } from "vitest";
import {
  EMPTY_MAP_FILTERS,
  MAP_VIEW_FILTERS,
  MAP_VIEW_SWITCHES,
  activeFilterCount,
  activeFilterKeys,
  barFilterKeys,
  clearFilter,
  isDefaultFilters,
  toggleFilter,
} from "./map-filters.js";

describe("map filters", () => {
  it("shows no removable tag on a fresh map", () => {
    expect(activeFilterKeys(EMPTY_MAP_FILTERS)).toEqual([]);
    expect(isDefaultFilters(EMPTY_MAP_FILTERS)).toBe(true);
  });

  it("lists the active filters in bar order", () => {
    expect(activeFilterKeys({ attentionOnly: true, pinnedOnly: true, showDone: true })).toEqual([
      "attentionOnly",
      "pinnedOnly",
      "showDone",
    ]);
  });

  it("puts no pill for Butuh kamu in the bar, it is already a pressed chip (T-243)", () => {
    expect(barFilterKeys(EMPTY_MAP_FILTERS)).toEqual([]);
    expect(barFilterKeys({ attentionOnly: true, pinnedOnly: false, showDone: false })).toEqual([]);
    expect(barFilterKeys({ attentionOnly: true, pinnedOnly: true, showDone: true })).toEqual([
      "pinnedOnly",
      "showDone",
    ]);
  });

  it("toggles one filter without touching the others", () => {
    const next = toggleFilter(EMPTY_MAP_FILTERS, "pinnedOnly");
    expect(next).toEqual({ attentionOnly: false, pinnedOnly: true, showDone: false });
    expect(toggleFilter(next, "pinnedOnly")).toEqual(EMPTY_MAP_FILTERS);
  });

  it("clears a tag straight to off", () => {
    const filtered = { attentionOnly: true, pinnedOnly: true, showDone: true };
    expect(clearFilter(filtered, "showDone")).toEqual({
      attentionOnly: true,
      pinnedOnly: true,
      showDone: false,
    });
    expect(isDefaultFilters(clearFilter(filtered, "attentionOnly"))).toBe(false);
  });

  it("offers the same order in the Tampilan popover", () => {
    expect([...MAP_VIEW_FILTERS]).toEqual(["pinnedOnly", "showDone", "attentionOnly"]);
  });

  it("keeps the popover switches to the two display filters (T-194)", () => {
    expect([...MAP_VIEW_SWITCHES]).toEqual(["pinnedOnly", "showDone"]);
  });

  it("counts the active filters for the badge", () => {
    expect(activeFilterCount(EMPTY_MAP_FILTERS)).toBe(0);
    expect(activeFilterCount({ attentionOnly: true, pinnedOnly: true, showDone: false })).toBe(2);
  });
});
