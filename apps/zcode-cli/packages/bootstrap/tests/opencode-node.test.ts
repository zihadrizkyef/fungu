// Fungu: bagian node opencode (docs/fungu/opencode-subscription.md): resolusi binary + spawn.
// Tes resolusi dan kasus notInstalled selalu jalan; probe binary ASLI hanya dengan
// FUNGU_REAL_OPENCODE_PROBE=1 (butuh opencode terpasang + jaringan, bukan bagian suite reguler):
//   FUNGU_REAL_OPENCODE_PROBE=1 pnpm vitest run tests/opencode-node.test.ts
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ACP_INITIALIZE_PARAMS } from "@zcode/shared/opencode";
import {
  OpencodeNotInstalledError,
  fetchOpencodeFreeModels,
  readOpencodeStatus,
  resolveOpencodeCommand,
  startOpencodeAcp,
} from "@zcode/shared/opencode/node";

describe("resolveOpencodeCommand (Windows npm shim)", () => {
  const dirs: string[] = [];
  afterEach(async () => {
    await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  async function npmDir(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), "fungu-oc-"));
    dirs.push(dir);
    const bin = join(dir, "node_modules", "@opencode", "cli", "bin");
    await mkdir(bin, { recursive: true });
    await writeFile(join(bin, "opencode.exe"), "");
    await writeFile(
      join(dir, "opencode.cmd"),
      '@ECHO off\r\nSETLOCAL\r\n"%dp0%\\node_modules\\@opencode\\cli\\bin\\opencode.exe"   %*\r\n',
    );
    return dir;
  }

  it("parses the .cmd shim and returns the real .exe instead of the unspawnable .cmd", async () => {
    const dir = await npmDir();
    const found = await resolveOpencodeCommand({ PATH: dir }, "win32");
    expect(found).toBe(join(dir, "node_modules", "@opencode", "cli", "bin", "opencode.exe"));
  });

  it("falls back to the conventional location when the shim cannot be parsed", async () => {
    const dir = await npmDir();
    await writeFile(join(dir, "opencode.cmd"), "@echo off\r\nopencode-wrapper\r\n");
    const found = await resolveOpencodeCommand({ Path: dir }, "win32");
    expect(found).toBe(join(dir, "node_modules", "@opencode", "cli", "bin", "opencode.exe"));
  });

  it("honors FUNGU_OPENCODE_BIN, picks `opencode` on other platforms, and reports not installed", async () => {
    const dir = await npmDir();
    const exe = join(dir, "node_modules", "@opencode", "cli", "bin", "opencode.exe");
    expect(await resolveOpencodeCommand({ FUNGU_OPENCODE_BIN: exe, PATH: "" }, "win32")).toBe(exe);
    expect(
      await resolveOpencodeCommand({ FUNGU_OPENCODE_BIN: join(dir, "missing.exe") }, "win32"),
    ).toBeNull();
    await writeFile(join(dir, "opencode"), "");
    expect(await resolveOpencodeCommand({ PATH: dir }, "linux")).toBe(join(dir, "opencode"));
    expect(await resolveOpencodeCommand({ PATH: join(dir, "empty") }, "win32")).toBeNull();
  });
});

describe("opencode not installed", () => {
  it("startOpencodeAcp throws OpencodeNotInstalledError for a missing FUNGU_OPENCODE_BIN", async () => {
    const env = { FUNGU_OPENCODE_BIN: join(tmpdir(), "fungu-oc-missing", "opencode.exe") };
    await expect(
      startOpencodeAcp({
        cwd: tmpdir(),
        env,
        onNotification: () => undefined,
        onRequest: async () => ({}),
      }),
    ).rejects.toBeInstanceOf(OpencodeNotInstalledError);
  });

  it("readOpencodeStatus reports not-found without spawning anything", async () => {
    const env = { FUNGU_OPENCODE_BIN: join(tmpdir(), "fungu-oc-missing", "opencode.exe") };
    expect(await readOpencodeStatus(env)).toEqual({ installed: false, reason: "not-found" });
  });
});

describe("opencode real binary (manual probe)", () => {
  it.skipIf(!process.env.FUNGU_REAL_OPENCODE_PROBE)(
    "finds the binary, answers initialize and lists free models",
    { timeout: 180_000 },
    async () => {
      const command = await resolveOpencodeCommand();
      expect(command).not.toBeNull();

      const status = await readOpencodeStatus();
      expect(status.installed).toBe(true);
      if (status.installed) expect(status.version).toMatch(/^\d+\.\d+\.\d+/);

      const proc = await startOpencodeAcp({
        cwd: tmpdir(),
        onNotification: () => undefined,
        onRequest: async () => ({}),
      });
      try {
        const initialized = await proc.client.request<{
          protocolVersion?: number;
          agentCapabilities?: unknown;
        }>("initialize", ACP_INITIALIZE_PARAMS, 60_000);
        expect(initialized.protocolVersion).toBe(1);
        expect(initialized.agentCapabilities).toBeTruthy();
      } finally {
        proc.kill();
      }

      const models = await fetchOpencodeFreeModels();
      expect(Array.isArray(models)).toBe(true);
      expect(models?.length ?? 0).toBeGreaterThan(0);
      for (const model of models ?? []) expect(model.value).toMatch(/^[\w.-]+\/[\w.:-]+$/);
    },
  );
});
