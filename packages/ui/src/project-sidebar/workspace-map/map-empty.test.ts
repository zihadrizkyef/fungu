import { describe, expect, it } from "vitest";
import { mapEmptyView } from "./map-empty.js";
import { buildMapForest } from "./map-forest.js";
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

  it("stays away when a top-level node is drawn on a project-less map", () => {
    // `visible` counts every drawn root branch (K-88): the node the user just made is
    // on the canvas, so nothing is empty.
    expect(mapEmptyView({ projects: 0, visible: 1, filters })).toBeNull();
  });

  it("counts the forest roots the map actually draws (T-259 seam)", () => {
    // Exactly what `WorkspaceMap` feeds `useMapEmpty`: `forest.roots.length`. One
    // node and zero project cards is the screenshot from the bug report.
    const forest = buildMapForest([
      {
        key: "n1",
        id: "n1",
        hostId: "local",
        name: "Seraapp",
        pinned: false,
        online: true,
        totalChats: 0,
        doneCount: 0,
        tasks: [],
      },
    ]);
    expect(forest.roots).toHaveLength(1);
    expect(mapEmptyView({ projects: 0, visible: forest.roots.length, filters })).toBeNull();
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
