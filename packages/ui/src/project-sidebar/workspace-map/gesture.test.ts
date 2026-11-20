import { describe, expect, it } from "vitest";
import {
  ZOOM_MAX,
  ZOOM_MIN,
  adjustForResize,
  applyWheel,
  cameraFromFit,
  offsetToPoint,
  clampZoom,
  dotGridStyle,
  dotImageSvg,
  isMouseWheel,
  panCamera,
  zoomAt,
  type Camera,
  type WheelInput,
} from "./gesture.js";
import { GRID_SIZE } from "./grid.js";

const camera: Camera = { x: 100, y: 50, k: 1 };

function wheel(partial: Partial<WheelInput>): WheelInput {
  return {
    deltaX: 0,
    deltaY: 0,
    deltaMode: 0,
    ctrlKey: false,
    shiftKey: false,
    px: 0,
    py: 0,
    ...partial,
  };
}

describe("isMouseWheel", () => {
  it("large integer steps without deltaX are a mouse", () => {
    expect(isMouseWheel({ deltaX: 0, deltaY: 100, deltaMode: 0 })).toBe(true);
    expect(isMouseWheel({ deltaX: 0, deltaY: 3, deltaMode: 1 })).toBe(true);
  });
  it("small or fractional deltas are a trackpad", () => {
    expect(isMouseWheel({ deltaX: 0, deltaY: 4.5, deltaMode: 0 })).toBe(false);
    expect(isMouseWheel({ deltaX: 12, deltaY: 100, deltaMode: 0 })).toBe(false);
  });
});

describe("clampZoom", () => {
  it("stays inside the K-17 limits", () => {
    expect(clampZoom(100)).toBe(ZOOM_MAX);
    expect(clampZoom(0.0001)).toBe(ZOOM_MIN);
    expect(clampZoom(1.5)).toBe(1.5);
  });
});

describe("zoomAt", () => {
  it("keeps the world point under the pointer fixed", () => {
    const next = zoomAt(camera, 1.6, 300, 200);
    expect(next.k).toBeCloseTo(1.6);
    expect((300 - camera.x) / camera.k).toBeCloseTo((300 - next.x) / next.k);
    expect((200 - camera.y) / camera.k).toBeCloseTo((200 - next.y) / next.k);
  });
});

describe("panCamera", () => {
  it("adds the delta to the offset", () => {
    expect(panCamera(camera, -20, 15)).toEqual({ x: 80, y: 65, k: 1 });
  });
});

describe("offsetToPoint (T-256, legacy T-073)", () => {
  it("centres the new card on the pointer through a drag offset", () => {
    const card = { x: 100, y: 50, w: 300, h: 72 };
    const offset = offsetToPoint({ x: 10, y: 20, k: 2 }, card, 310, 420);
    // World point under the pointer: ((310-10)/2, (420-20)/2) = (150, 200).
    expect(offset).toEqual({ x: 150 - 150 - 100, y: 200 - 36 - 50 });
    expect(card.x + offset.x + card.w / 2).toBe(150);
    expect(card.y + offset.y + card.h / 2).toBe(200);
  });
});

describe("adjustForResize", () => {
  it("narrower screen shifts the content left by half the difference", () => {
    expect(adjustForResize(camera, { w: 1000, h: 700 }, { w: 560, h: 700 })).toEqual({
      x: -120,
      y: 50,
      k: 1,
    });
  });
  it("wider screen again restores the original camera", () => {
    const narrow = adjustForResize(camera, { w: 1000, h: 700 }, { w: 560, h: 700 });
    expect(adjustForResize(narrow, { w: 560, h: 700 }, { w: 1000, h: 700 })).toEqual(camera);
  });
  it("keeps the world point in the middle, zoom untouched", () => {
    const start: Camera = { x: 40, y: 10, k: 0.5 };
    const next = adjustForResize(start, { w: 900, h: 600 }, { w: 500, h: 400 });
    expect((500 / 2 - next.x) / next.k).toBeCloseTo((900 / 2 - start.x) / start.k);
    expect((400 / 2 - next.y) / next.k).toBeCloseTo((600 / 2 - start.y) / start.k);
    expect(next.k).toBe(0.5);
  });
});

describe("applyWheel", () => {
  it("mouse: a normal wheel pans vertically", () => {
    expect(applyWheel(camera, wheel({ deltaY: 100 }))).toEqual({ x: 100, y: -50, k: 1 });
  });
  it("mouse: Shift+wheel pans horizontally, from deltaY or deltaX", () => {
    expect(applyWheel(camera, wheel({ deltaY: 100, shiftKey: true }))).toEqual({
      x: 0,
      y: 50,
      k: 1,
    });
    expect(applyWheel(camera, wheel({ deltaX: 100, shiftKey: true }))).toEqual({
      x: 0,
      y: 50,
      k: 1,
    });
  });
  it("trackpad: two fingers pan in any direction", () => {
    expect(applyWheel(camera, wheel({ deltaX: 7.5, deltaY: -3.5 }))).toEqual({
      x: 92.5,
      y: 53.5,
      k: 1,
    });
  });
  it("Ctrl+wheel zooms around the pointer", () => {
    const next = applyWheel(camera, wheel({ deltaY: -100, ctrlKey: true, px: 300, py: 200 }));
    expect(next.k).toBeGreaterThan(1);
    expect((300 - camera.x) / camera.k).toBeCloseTo((300 - next.x) / next.k);
    expect((200 - camera.y) / camera.k).toBeCloseTo((200 - next.y) / next.k);
  });
  it("trackpad pinch (Ctrl + small delta) zooms out on a positive delta", () => {
    expect(applyWheel(camera, wheel({ deltaY: 5.5, ctrlKey: true })).k).toBeLessThan(1);
  });
  it("line mode is scaled to pixels", () => {
    expect(applyWheel(camera, wheel({ deltaY: 2, deltaMode: 1 }))).toEqual({
      x: 100,
      y: 18,
      k: 1,
    });
  });
});

describe("cameraFromFit", () => {
  it("maps the layout fit shape to a camera", () => {
    expect(cameraFromFit({ scale: 0.75, x: 12, y: 24 })).toEqual({ x: 12, y: 24, k: 0.75 });
  });
});

describe("dotGridStyle", () => {
  // The dot is an SVG data URL: decode it to read the circle radius.
  const svg = (value: string): string =>
    decodeURIComponent(value.slice(value.indexOf(",") + 1, value.lastIndexOf('")')));
  const radius = (value: string): number =>
    Number(svg(value).match(/ r="([\d.]+)"/u)?.[1] ?? "0");
  it("keeps the dot spacing at 16 px or more and follows the camera", () => {
    const style = dotGridStyle({ x: 10, y: -20, k: 0.25 });
    const spacing = Number((style.backgroundSize.split(" ")[0] ?? "").replace("px", ""));
    expect(spacing).toBeGreaterThanOrEqual(16);
    expect(style.backgroundPosition).toBe("10px -20px");
    expect(style.backgroundImage).toContain("data:image/svg+xml");
  });
  it("paints the dot in the Fungu dot color, not the upstream border token (T-187)", () => {
    // Tests run without a DOM: the light-theme Fungu token is the fallback.
    expect(svg(dotGridStyle({ x: 0, y: 0, k: 1 }).backgroundImage)).toContain('fill="#d6c8b0"');
  });
  it("draws a circle instead of a hard-stop gradient (Chrome snaps small gradients)", () => {
    expect(dotImageSvg(32, 1.55, "#3c3c3c")).toContain('<circle cx="16" cy="16" r="1.55"');
    expect(dotImageSvg(32, 1.55, "#3c3c3c")).toContain('fill="#3c3c3c"');
  });
  it("follows the map grid, so the dots mark the snap points (grid.ts)", () => {
    const spacing = (k: number) =>
      Number(dotGridStyle({ x: 0, y: 0, k }).backgroundSize.split(" ")[0]?.replace("px", ""));
    expect(spacing(1)).toBe(GRID_SIZE);
    expect(spacing(2)).toBe(GRID_SIZE * 2);
  });
  it("shrinks the dots a little when zoomed out", () => {
    const zoomedOut = dotGridStyle({ x: 0, y: 0, k: 0.2 });
    const zoomedIn = dotGridStyle({ x: 0, y: 0, k: 3 });
    expect(radius(zoomedOut.backgroundImage)).toBeLessThan(radius(zoomedIn.backgroundImage));
  });
  it("keeps the dots readable at 100% (2026-11-20)", () => {
    expect(radius(dotGridStyle({ x: 0, y: 0, k: 1 }).backgroundImage)).toBeGreaterThanOrEqual(1.5);
  });
});
