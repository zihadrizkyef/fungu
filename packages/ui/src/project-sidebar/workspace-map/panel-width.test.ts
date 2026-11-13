import { describe, expect, it } from "vitest";
import {
  MAP_PANEL_RELEASE_MS,
  MAP_PANEL_WIDTH,
  PANEL_CLOSED,
  PANEL_OPEN,
  PANEL_STAGED,
  panelClosing,
  panelColumnWidth,
  panelOpening,
  panelReleaseDelay,
} from "./panel-width.js";

describe("panelColumnWidth", () => {
  it("is the legacy 440 px when open and 0 when closed", () => {
    expect(panelColumnWidth(true)).toBe(MAP_PANEL_WIDTH);
    expect(panelColumnWidth(true)).toBe(440);
    expect(panelColumnWidth(false)).toBe(0);
  });
});

describe("panelOpening", () => {
  it("stages a closed panel at width 0 so the width transition has a start", () => {
    expect(panelOpening(PANEL_CLOSED)).toEqual({ mounted: true, expanded: false });
    expect(panelOpening(PANEL_CLOSED)).toBe(PANEL_STAGED);
  });

  it("opens a mounted panel straight away (reopened mid-close)", () => {
    const closing = { mounted: true, expanded: false };
    expect(panelOpening(closing)).toEqual({ mounted: true, expanded: true });
  });
});

describe("panelClosing", () => {
  it("collapses without unmounting, so the panel slides out", () => {
    expect(panelClosing(PANEL_OPEN)).toEqual({ mounted: true, expanded: false });
    expect(panelClosing(PANEL_CLOSED)).toEqual({ mounted: false, expanded: false });
  });
});

describe("panelReleaseDelay", () => {
  it("waits for the 0.4 s transition before dropping a closing panel", () => {
    expect(panelReleaseDelay(false, PANEL_OPEN)).toBe(MAP_PANEL_RELEASE_MS);
    expect(MAP_PANEL_RELEASE_MS).toBeGreaterThanOrEqual(400);
  });

  it("has nothing to release while open or when never mounted", () => {
    expect(panelReleaseDelay(true, PANEL_OPEN)).toBeNull();
    expect(panelReleaseDelay(false, PANEL_CLOSED)).toBeNull();
  });
});
