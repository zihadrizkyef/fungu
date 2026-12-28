import { describe, expect, it } from "vitest";
import { isPublishRunning } from "./fungu-publish-status.mjs";

const running = { state: "running", pid: 42, heartbeatAt: 1_000_000 };

describe("isPublishRunning", () => {
  it("berjalan bila proses hidup dan heartbeat baru", () => {
    expect(isPublishRunning(running, { now: 1_005_000, isPidAlive: () => true })).toBe(true);
  });

  it("mati bila prosesnya hilang atau PID dipakai proses lain", () => {
    expect(isPublishRunning(running, { now: 1_005_000, isPidAlive: () => false })).toBe(false);
    expect(isPublishRunning(running, { now: 1_100_000, isPidAlive: () => true })).toBe(false);
  });

  it("tidak berjalan bila sudah selesai atau belum pernah ada", () => {
    const options = { now: 1_005_000, isPidAlive: () => true };
    expect(isPublishRunning({ ...running, state: "success" }, options)).toBe(false);
    expect(isPublishRunning(null, options)).toBe(false);
  });
});
