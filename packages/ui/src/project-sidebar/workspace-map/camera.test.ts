import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CAMERA_KEY,
  cameraFor,
  cameraKey,
  parseCamera,
  readCamera,
  serializeCamera,
  writeCamera,
} from "./camera.js";

const stored = { x: 120, y: -40, k: 0.8, w: 1000, h: 700 };

function fakeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => void data.delete(key),
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("cameraKey", () => {
  it("the root view uses the base key, a project view gets its own", () => {
    expect(cameraKey(null)).toBe(CAMERA_KEY);
    expect(cameraKey("p1")).toBe(`${CAMERA_KEY}:gp1`);
  });
});

describe("parseCamera", () => {
  it("reads back what serializeCamera wrote", () => {
    expect(parseCamera(serializeCamera(stored))).toEqual(stored);
  });

  it("migrates the pre-T-173 {scale,x,y} shape", () => {
    expect(parseCamera('{"scale":0.75,"x":30,"y":40}')).toEqual({
      x: 30,
      y: 40,
      k: 0.75,
      w: 0,
      h: 0,
    });
  });

  it("empty, broken or non-object text is null", () => {
    expect(parseCamera(null)).toBeNull();
    expect(parseCamera("   ")).toBeNull();
    expect(parseCamera("{not json")).toBeNull();
    expect(parseCamera("[]")).toBeNull();
    expect(parseCamera('"hello"')).toBeNull();
  });

  it("missing or non-numeric fields are rejected", () => {
    expect(parseCamera('{"x":1,"y":2,"k":1,"w":800}')).toBeNull();
    expect(parseCamera('{"x":"1","y":2,"k":1,"w":800,"h":600}')).toBeNull();
    expect(parseCamera('{"x":1,"y":2,"k":null,"w":800,"h":600}')).toBeNull();
    expect(parseCamera('{"x":1,"y":2,"k":1,"w":-1,"h":600}')).toBeNull();
  });

  it("zero or negative zoom and absurd offsets are rejected", () => {
    expect(parseCamera('{"x":0,"y":0,"k":0,"w":800,"h":600}')).toBeNull();
    expect(parseCamera('{"x":0,"y":0,"k":-1,"w":800,"h":600}')).toBeNull();
    expect(parseCamera('{"x":9999999,"y":0,"k":1,"w":800,"h":600}')).toBeNull();
  });
});

describe("serializeCamera", () => {
  it("rounds numbers so the stored text stays compact", () => {
    const text = serializeCamera({ x: 10.4, y: -3.6, k: 0.123456, w: 999.7, h: 600.2 });
    expect(JSON.parse(text)).toEqual({ x: 10, y: -4, k: 0.1235, w: 1000, h: 600 });
  });
});

describe("cameraFor", () => {
  it("same viewport keeps the camera", () => {
    expect(cameraFor(stored, { w: 1000, h: 700 })).toEqual({ x: 120, y: -40, k: 0.8 });
  });

  it("narrower viewport keeps the old centre", () => {
    expect(cameraFor(stored, { w: 600, h: 700 })).toEqual({ x: -80, y: -40, k: 0.8 });
  });

  it("clamps zoom to the gesture limits", () => {
    expect(cameraFor({ ...stored, k: 9 }, { w: 1000, h: 700 }).k).toBe(3);
  });

  it("a migrated entry without a size keeps its position", () => {
    expect(cameraFor({ x: 5, y: 6, k: 2, w: 0, h: 0 }, { w: 800, h: 600 })).toEqual({
      x: 5,
      y: 6,
      k: 2,
    });
  });
});

describe("readCamera / writeCamera", () => {
  it("writes and reads per view", () => {
    const localStorage = fakeStorage();
    vi.stubGlobal("window", { localStorage });
    writeCamera(null, { x: 1, y: 2, k: 1.5 }, { w: 800, h: 600 });
    writeCamera("p1", { x: 9, y: 8, k: 2 }, { w: 800, h: 600 });
    expect(readCamera(null)).toEqual({ x: 1, y: 2, k: 1.5, w: 800, h: 600 });
    expect(readCamera("p1")).toEqual({ x: 9, y: 8, k: 2, w: 800, h: 600 });
    expect(localStorage.getItem(CAMERA_KEY)).not.toBeNull();
  });

  it("blocked storage reads as null and writing does not throw", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
      },
    });
    expect(readCamera(null)).toBeNull();
    expect(() => writeCamera(null, { x: 0, y: 0, k: 1 }, { w: 1, h: 1 })).not.toThrow();
  });
});
