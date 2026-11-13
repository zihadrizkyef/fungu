import { describe, expect, it } from "vitest";
import {
  PREVIEW_MAX_BARS,
  PREVIEW_MAX_HEIGHT,
  PREVIEW_MAX_WIDTH,
  previewLayout,
} from "./preview.js";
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
    const layout = previewLayout([]);
    expect(layout.bars).toEqual([]);
    expect(layout.wires).toEqual([]);
    expect(layout.width).toBe(0);
  });

  it("draws the project bar plus one wired bar per chat", () => {
    const layout = previewLayout([task("a", "running"), task("b")]);
    expect(layout.bars.map((bar) => bar.key)).toEqual(["project", "a", "b"]);
    expect(layout.bars[0]?.status).toBeNull();
    expect(layout.bars[1]?.status).toBe("running");
    expect(layout.wires.map((wire) => wire.key)).toEqual(["a", "b"]);
  });

  it("centres the project bar on its chats", () => {
    const layout = previewLayout([task("a"), task("b"), task("c")]);
    const chats = layout.bars.slice(1);
    const first = chats[0]!;
    const last = chats[chats.length - 1]!;
    const project = layout.bars[0]!;
    expect(project.y + project.h / 2).toBeCloseTo((first.y + last.y + last.h) / 2);
  });

  it("fits the 212×70 box and keeps the ratio", () => {
    for (const count of [1, 3, PREVIEW_MAX_BARS]) {
      const layout = previewLayout(Array.from({ length: count }, (_, i) => task(String(i))));
      expect(layout.width).toBeLessThanOrEqual(PREVIEW_MAX_WIDTH + 0.001);
      expect(layout.height).toBeLessThanOrEqual(PREVIEW_MAX_HEIGHT + 0.001);
      expect(layout.width / layout.height).toBeCloseTo(layout.naturalWidth / layout.naturalHeight);
    }
  });

  it("stops at the bar limit", () => {
    const tasks = Array.from({ length: PREVIEW_MAX_BARS + 3 }, (_, index) => task(String(index)));
    expect(previewLayout(tasks).bars).toHaveLength(PREVIEW_MAX_BARS + 1);
  });

  it("allows a custom limit", () => {
    const tasks = [task("a"), task("b"), task("c")];
    expect(previewLayout(tasks, { limit: 2 }).wires).toHaveLength(2);
    expect(previewLayout(tasks, { limit: 0 }).bars).toHaveLength(0);
  });
});
