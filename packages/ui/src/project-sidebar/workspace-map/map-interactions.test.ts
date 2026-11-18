import { describe, expect, it } from "vitest";
import type { Camera } from "./gesture.js";
import {
  doubleClickIntent,
  isPaletteToggle,
  offsetToPoint,
  toggledPaletteOpen,
  worldPointAt,
} from "./map-interactions.js";

const camera: Camera = { x: 40, y: -20, k: 2 };

describe("worldPointAt", () => {
  it("undoes the camera transform of a screen point", () => {
    expect(worldPointAt(camera, 140, 80)).toEqual({ x: 50, y: 50 });
  });

  it("keeps the point under the camera origin", () => {
    expect(worldPointAt({ x: 0, y: 0, k: 1 }, 0, 0)).toEqual({ x: 0, y: 0 });
  });
});

describe("offsetToPoint", () => {
  it("centres the card on the clicked point", () => {
    expect(offsetToPoint({ x: 100, y: 40, w: 300, h: 60 }, { x: 250, y: 70 })).toEqual({
      x: 0,
      y: 0,
    });
  });

  it("moves the card when the point is far from its box", () => {
    expect(offsetToPoint({ x: 0, y: 0, w: 200, h: 100 }, { x: 400, y: 300 })).toEqual({
      x: 300,
      y: 250,
    });
  });
});

describe("toggledPaletteOpen", () => {
  it("opens a closed palette and closes an open one", () => {
    expect(toggledPaletteOpen(false)).toBe(true);
    expect(toggledPaletteOpen(true)).toBe(false);
  });
});

describe("isPaletteToggle", () => {
  const base = { key: "k", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false };

  it("accepts Ctrl+K and Cmd+K", () => {
    expect(isPaletteToggle({ ...base, ctrlKey: true })).toBe(true);
    expect(isPaletteToggle({ ...base, metaKey: true })).toBe(true);
    expect(isPaletteToggle({ ...base, key: "K", ctrlKey: true })).toBe(true);
  });

  it("ignores plain k, other modifiers and other keys", () => {
    expect(isPaletteToggle(base)).toBe(false);
    expect(isPaletteToggle({ ...base, ctrlKey: true, shiftKey: true })).toBe(false);
    expect(isPaletteToggle({ ...base, ctrlKey: true, altKey: true })).toBe(false);
    expect(isPaletteToggle({ ...base, key: "j", ctrlKey: true })).toBe(false);
  });
});

describe("doubleClickIntent", () => {
  it("creates a chat when a project is double-clicked", () => {
    expect(doubleClickIntent("project", true)).toBe("create-chat");
  });

  it("does nothing on a project without a create handler", () => {
    expect(doubleClickIntent("project", false)).toBe("none");
  });

  it("renames only on the chat title", () => {
    expect(doubleClickIntent("taskTitle", true)).toBe("rename-chat");
    expect(doubleClickIntent("task", true)).toBe("none");
  });

  it("creates a free node on empty canvas (T-238)", () => {
    expect(doubleClickIntent("background", true)).toBe("create-node");
    expect(doubleClickIntent("background", false)).toBe("create-node");
  });

  it("ignores the root and the +N card", () => {
    expect(doubleClickIntent("other", true)).toBe("none");
  });
});
