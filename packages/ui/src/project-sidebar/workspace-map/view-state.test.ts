import { beforeEach, describe, expect, it } from "vitest";
import { EMPTY_MAP_FILTERS } from "./map-filters.js";
import { readViewState, resetViewState, writeViewState } from "./view-state.js";

describe("map view state", () => {
  beforeEach(() => resetViewState());

  it("starts with the default map", () => {
    expect(readViewState("filters")).toEqual(EMPTY_MAP_FILTERS);
    expect(readViewState("viewProjectKey")).toBeNull();
    expect(readViewState("panel")).toBeNull();
    expect(readViewState("selectedKeys").size).toBe(0);
  });

  it("keeps what was written, like a remount would read it back", () => {
    writeViewState("filters", { ...EMPTY_MAP_FILTERS, attentionOnly: true });
    writeViewState("viewProjectKey", "project:a");
    writeViewState("panel", { key: "project:a", tab: "done" });
    writeViewState("selectedKeys", new Set(["task:1"]));

    expect(readViewState("filters").attentionOnly).toBe(true);
    expect(readViewState("viewProjectKey")).toBe("project:a");
    expect(readViewState("panel")).toEqual({ key: "project:a", tab: "done" });
    expect([...readViewState("selectedKeys")]).toEqual(["task:1"]);
  });

  it("writes one field without touching the others", () => {
    writeViewState("viewProjectKey", "project:a");
    writeViewState("panel", { key: "project:a", tab: "archived" });
    writeViewState("viewProjectKey", null);
    expect(readViewState("panel")?.tab).toBe("archived");
  });

  it("resets everything", () => {
    writeViewState("viewProjectKey", "project:a");
    resetViewState();
    expect(readViewState("viewProjectKey")).toBeNull();
  });
});
