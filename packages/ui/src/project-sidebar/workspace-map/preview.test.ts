import { describe, expect, it } from "vitest";
import { PREVIEW_MAX_BARS, previewLayout } from "./preview.js";
import type { MapTask } from "./model.js";

function task(id: string, status: MapTask["status"] = "idle"): MapTask {
  return {
    id,
    title: id,
    status,
    projectKey: "p",
    hostId: "local",
    workspacePath: "/w",
    lastActivityAt: 0,
    updatedAt: 0,
    pinned: false,
    unread: false,
  };
}

describe("previewLayout", () => {
  it("draws nothing without chats", () => {
    expect(previewLayout([])).toEqual({ width: 0, height: 0, scale: 1, bars: [] });
  });

  it("stacks bars top to bottom with a gap", () => {
    const layout = previewLayout([task("a"), task("b")], { maxHeight: 100 });
    expect(layout.scale).toBe(1);
    expect(layout.width).toBe(212);
    expect(layout.height).toBe(30);
    expect(layout.bars.map((bar) => bar.y)).toEqual([0, 18]);
    expect(layout.bars.every((bar) => bar.h === 12)).toBe(true);
    expect(layout.bars.map((bar) => bar.status)).toEqual(["idle", "idle"]);
  });

  it("scales down to the height cap", () => {
    const layout = previewLayout([task("a"), task("b")], { maxHeight: 15 });
    expect(layout.height).toBe(15);
    expect(layout.scale).toBe(0.5);
    expect(layout.width).toBe(106);
    expect(layout.bars[1]?.y).toBe(9);
  });

  it("stops at the bar limit", () => {
    const tasks = Array.from({ length: PREVIEW_MAX_BARS + 3 }, (_, index) => task(String(index)));
    expect(previewLayout(tasks).bars).toHaveLength(PREVIEW_MAX_BARS);
  });

  it("allows a custom limit", () => {
    const tasks = [task("a"), task("b"), task("c")];
    expect(previewLayout(tasks, { limit: 2 }).bars).toHaveLength(2);
    expect(previewLayout(tasks, { limit: 0 }).bars).toHaveLength(0);
  });
});
