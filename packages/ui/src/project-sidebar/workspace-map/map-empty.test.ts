import { describe, expect, it } from "vitest";
import { mapEmptyView } from "./map-empty.js";
import { EMPTY_MAP_FILTERS } from "./map-filters.js";

const filters = { ...EMPTY_MAP_FILTERS };

describe("mapEmptyView", () => {
  it("draws nothing while the canvas has visible projects", () => {
    expect(mapEmptyView({ projects: 3, visible: 2, filters })).toBeNull();
  });

  it("offers the first project when the directory is empty", () => {
    expect(mapEmptyView({ projects: 0, visible: 0, filters })).toEqual({
      variant: "first-project",
      action: "create-project",
    });
  });

  it("turns off the focus filter when only the starred filter hides everything", () => {
    expect(mapEmptyView({ projects: 4, visible: 0, filters: { ...filters, pinnedOnly: true } })).toEqual(
      {
        variant: "focus",
        action: "disable-focus",
      },
    );
  });

  it("still prefers the focus card when other filters are on too", () => {
    expect(
      mapEmptyView({
        projects: 4,
        visible: 0,
        filters: { ...filters, pinnedOnly: true, attentionOnly: true },
      }),
    ).toEqual({ variant: "focus", action: "disable-focus" });
  });

  it("offers to clear the filters when another filter hides everything", () => {
    expect(
      mapEmptyView({ projects: 4, visible: 0, filters: { ...filters, attentionOnly: true } }),
    ).toEqual({ variant: "filtered", action: "clear-filters" });
  });

  it("treats an empty project list as the first-project card even with filters on", () => {
    expect(
      mapEmptyView({ projects: 0, visible: 0, filters: { ...filters, pinnedOnly: true } }),
    ).toEqual({ variant: "first-project", action: "create-project" });
  });
});
