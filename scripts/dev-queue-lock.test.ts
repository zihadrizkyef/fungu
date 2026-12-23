import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  isQueueOwnerProcess,
  isStaleLock,
  parseQueueArgs,
  readLockFile,
  removeLockFileIfMatches,
  resolveLockFile,
  tryCreateLockFile,
} from "./dev-queue-lock.mjs";

const QUEUE_SCRIPT = resolve(import.meta.dirname, "dev-desktop-queue.mjs");
const DEAD_PID = 2_147_483_647;

function lockFileInTempDir() {
  return join(mkdtempSync(join(tmpdir(), "fungu-dev-queue-")), "dev-instance.lock");
}

describe("dev-queue lock", () => {
  it("membaca lock rusak/hilang sebagai null atau corrupt", () => {
    const lockFile = lockFileInTempDir();
    expect(readLockFile(lockFile)).toBeNull();
    writeFileSync(lockFile, "{ bukan json");
    expect(readLockFile(lockFile)).toEqual({ corrupt: true });
    writeFileSync(lockFile, JSON.stringify(["array", "bukan", "lock"]));
    expect(readLockFile(lockFile)).toEqual({ corrupt: true });
  });

  it("menandai lock basi hanya saat rusak, PID mati, atau terlalu tua", () => {
    const fresh = { pid: process.pid, startedAt: new Date().toISOString() };
    expect(isStaleLock(fresh)).toBe(false);
    expect(isStaleLock({ pid: DEAD_PID, startedAt: new Date().toISOString() })).toBe(true);
    expect(isStaleLock({ pid: process.pid, startedAt: new Date(0).toISOString() })).toBe(true);
    expect(isStaleLock({ corrupt: true })).toBe(true);
    expect(isStaleLock(null)).toBe(true);
  });

  it("tryCreateLockFile hanya berhasil sekali untuk path yang sama", () => {
    const lockFile = lockFileInTempDir();
    expect(tryCreateLockFile(lockFile, { pid: process.pid, startedAt: "a" })).toBe(true);
    expect(tryCreateLockFile(lockFile, { pid: process.pid, startedAt: "b" })).toBe(false);
    expect(readLockFile(lockFile)).toMatchObject({ startedAt: "a" });
  });

  it("removeLockFileIfMatches menghapus lock yang masih sama", () => {
    const lockFile = lockFileInTempDir();
    tryCreateLockFile(lockFile, { pid: 111, startedAt: "2026-12-07T00:00:00.000Z" });
    expect(removeLockFileIfMatches(lockFile, readLockFile(lockFile))).toBe(true);
    expect(readLockFile(lockFile)).toBeNull();
  });

  it("removeLockFileIfMatches tidak menghapus lock yang sudah diganti proses lain", () => {
    const lockFile = lockFileInTempDir();
    tryCreateLockFile(lockFile, { pid: 111, startedAt: "2026-12-07T00:00:00.000Z" });
    const expected = readLockFile(lockFile);
    writeFileSync(
      lockFile,
      JSON.stringify({ pid: 222, startedAt: "2026-12-07T00:00:01.000Z" }),
    );
    expect(removeLockFileIfMatches(lockFile, expected)).toBe(false);
    expect(readLockFile(lockFile)).toMatchObject({ pid: 222 });
  });

  it("removeLockFileIfMatches bisa menghapus lock rusak yang sudah dianggap basi", () => {
    const lockFile = lockFileInTempDir();
    writeFileSync(lockFile, "{ rusak");
    expect(removeLockFileIfMatches(lockFile, { corrupt: true })).toBe(true);
    expect(readLockFile(lockFile)).toBeNull();
  });

  it("isQueueOwnerProcess mengenali wrapper berpath relatif dan menolak PID pakai ulang", () => {
    const startedAt = "2026-12-23T11:41:06.370Z";
    const lock = { pid: 1, worktree: String.raw`C:\Fungu`, startedAt };
    const lockedAtMs = Date.parse(startedAt);
    const relative = "node  scripts/dev-desktop-queue.mjs";
    expect(
      isQueueOwnerProcess(lock, { commandLine: relative, startedAtMs: lockedAtMs - 500 }),
    ).toBe(true);
    expect(
      isQueueOwnerProcess(lock, { commandLine: relative, startedAtMs: lockedAtMs + 500 }),
    ).toBe(false);
    expect(isQueueOwnerProcess(lock, { commandLine: relative, startedAtMs: null })).toBe(false);
    expect(
      isQueueOwnerProcess(lock, { commandLine: "node lain.mjs", startedAtMs: lockedAtMs - 500 }),
    ).toBe(false);
    expect(
      isQueueOwnerProcess(lock, {
        commandLine: "node C:/Fungu/scripts/dev-desktop-queue.mjs",
        startedAtMs: null,
      }),
    ).toBe(true);
  });

  it("parseQueueArgs memetakan mode dan --force", () => {
    expect(parseQueueArgs([])).toMatchObject({ mode: "run", force: false });
    expect(parseQueueArgs(["--status"])).toMatchObject({ mode: "status" });
    expect(parseQueueArgs(["--check"])).toMatchObject({ mode: "check" });
    expect(parseQueueArgs(["--stop", "--force"])).toMatchObject({ mode: "stop", force: true });
    expect(() => parseQueueArgs(["--stop", "--status"])).toThrow(/salah satu mode/u);
  });

  it("resolveLockFile menghormati FUNGU_DEV_LOCK_FILE", () => {
    expect(resolveLockFile({ FUNGU_DEV_LOCK_FILE: "D:/tmp/lock.json" })).toBe("D:/tmp/lock.json");
    expect(resolveLockFile({})).toMatch(/dev-instance\.lock$/u);
  });

  it("skrip antrean memakai mode status/stop dan helper lock komparatif", () => {
    const source = readFileSync(QUEUE_SCRIPT, "utf8");
    expect(source).toContain("runStatus");
    expect(source).toContain("runStop");
    expect(source).toContain("parseQueueArgs");
    expect(source).toContain("removeLockFileIfMatches");
    // --stop tidak boleh membunuh PID tanpa verifikasi pemilik lock.
    expect(source).toContain("isQueueOwnerProcess(lock");
  });
});
