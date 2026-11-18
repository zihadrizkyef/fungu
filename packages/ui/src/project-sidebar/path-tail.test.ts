import { describe, expect, it } from "vitest";
import { splitPathTail } from "./path-tail.js";

describe("splitPathTail", () => {
  it("keeps the last Windows folder as the tail", () => {
    expect(splitPathTail(String.raw`D:\Dev\Claude\Projects\Fungu`)).toEqual([
      String.raw`D:\Dev\Claude\Projects\ `.trimEnd(),
      "Fungu",
    ]);
  });

  it("handles POSIX paths and trailing separators", () => {
    expect(splitPathTail("/home/kamu/repo/")).toEqual(["/home/kamu/", "repo"]);
    expect(splitPathTail(String.raw`C:\repo\ `.trimEnd())).toEqual([
      String.raw`C:\ `.trimEnd(),
      "repo",
    ]);
  });

  it("returns the whole value as the tail when there is no separator", () => {
    expect(splitPathTail("repo")).toEqual(["", "repo"]);
    expect(splitPathTail("/")).toEqual(["", "/"]);
  });

  it("joins back to the trimmed path", () => {
    const path = String.raw`C:\Users\kamu\Documents\monorepo\apps\web`;
    expect(splitPathTail(path).join("")).toBe(path);
  });
});
