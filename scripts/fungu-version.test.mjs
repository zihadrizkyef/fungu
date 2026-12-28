import { describe, expect, it } from "vitest";
import { nextFunguVersion } from "./fungu-version.mjs";

describe("nextFunguVersion", () => {
  it("naik minor bila ada fitur", () => {
    expect(nextFunguVersion("4.0.40", ["Fungu: fitur baru", "fix: satu bug"])).toBe("4.1.0");
  });

  it("naik patch bila isinya hanya perbaikan dan urusan rumah tangga", () => {
    const messages = ["fix: satu bug", "Fungu fix: bug lain", "chore: rapikan", "Merge branch 'x'"];
    expect(nextFunguVersion("4.1.0", messages)).toBe("4.1.1");
  });

  it("naik major bila ada perubahan tidak kompatibel", () => {
    expect(nextFunguVersion("4.1.3", ["Fungu!: format data baru"])).toBe("5.0.0");
    expect(nextFunguVersion("4.1.3", ["Fungu: x\n\nBREAKING CHANGE: data lama"])).toBe("5.0.0");
  });
});
