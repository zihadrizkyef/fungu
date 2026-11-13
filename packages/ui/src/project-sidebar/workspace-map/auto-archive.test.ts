import { describe, expect, it } from "vitest";
import { AUTO_ARCHIVE_DAYS, staleDoneKeys, type AutoArchiveCandidate } from "./auto-archive.js";

const NOW = Date.UTC(2026, 10, 14, 9, 0, 0);
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const candidate = (over: Partial<AutoArchiveCandidate> = {}): AutoArchiveCandidate => ({
  key: "task:a",
  status: "done",
  archived: false,
  pinned: false,
  lastActivityAt: NOW - 2 * DAY,
  ...over,
});

describe("staleDoneKeys", () => {
  it("archives a finished chat whose last activity is older than one day", () => {
    expect(staleDoneKeys([candidate()], NOW)).toEqual(["task:a"]);
  });

  it("keeps a finished chat from the last day", () => {
    expect(staleDoneKeys([candidate({ lastActivityAt: NOW - 2 * HOUR })], NOW)).toEqual([]);
  });

  it("uses a strict cutoff: exactly one day old is still kept", () => {
    expect(staleDoneKeys([candidate({ lastActivityAt: NOW - DAY })], NOW)).toEqual([]);
    expect(staleDoneKeys([candidate({ lastActivityAt: NOW - DAY - 1 })], NOW)).toEqual(["task:a"]);
  });

  it("never touches chats that are not finished", () => {
    for (const status of ["attention", "failed", "running", "waiting", "draft", "idle"] as const) {
      expect(staleDoneKeys([candidate({ status })], NOW)).toEqual([]);
    }
  });

  it("skips archived and pinned chats", () => {
    expect(staleDoneKeys([candidate({ archived: true })], NOW)).toEqual([]);
    expect(staleDoneKeys([candidate({ pinned: true })], NOW)).toEqual([]);
  });

  it("skips chats without a timestamp, because their age is unknown", () => {
    expect(staleDoneKeys([candidate({ lastActivityAt: 0 })], NOW)).toEqual([]);
  });

  it("honours a different threshold", () => {
    expect(staleDoneKeys([candidate()], NOW, 7)).toEqual([]);
    expect(AUTO_ARCHIVE_DAYS).toBe(1);
  });

  it("returns every stale chat and nothing else", () => {
    const keys = staleDoneKeys(
      [
        candidate({ key: "task:old" }),
        candidate({ key: "task:fresh", lastActivityAt: NOW - 3 * HOUR }),
        candidate({ key: "task:running", status: "running" }),
        candidate({ key: "task:older", lastActivityAt: NOW - 10 * DAY }),
      ],
      NOW,
    );
    expect(keys).toEqual(["task:old", "task:older"]);
  });
});
