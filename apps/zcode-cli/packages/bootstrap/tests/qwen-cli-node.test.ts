// Fungu: bagian node qwen-cli (docs/fungu/qwen-cli.md): resolusi binary + shim npm Windows.
// Tes resolusi dan kasus notInstalled selalu jalan; probe binary ASLI hanya dengan
// FUNGU_REAL_QWEN_PROBE=1 (butuh qwen terpasang; tanpa membuka sesi ACP, bukan bagian
// suite reguler):
//   FUNGU_REAL_QWEN_PROBE=1 pnpm vitest run tests/qwen-cli-node.test.ts
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  QwenNotInstalledError,
  readQwenStatus,
  resolveQwenCommand,
  spawnQwenAcp,
} from "@zcode/shared/qwen-cli/node";

describe("resolveQwenCommand (Windows npm shim)", () => {
  const dirs: string[] = [];
  afterEach(async () => {
    await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  // Fixture meniru cmd-shim nyata (%APPDATA%\npm\qwen.cmd, diverifikasi probe Q0):
  // target spawn adalah cli-entry.js (file JS) lewat "%_prog%" = node.
  async function npmDir(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), "fungu-qwen-"));
    dirs.push(dir);
    const pkg = join(dir, "node_modules", "@qwen-code", "qwen-code");
    await mkdir(pkg, { recursive: true });
    await writeFile(join(pkg, "cli-entry.js"), "");
    await writeFile(
      join(dir, "qwen.cmd"),
      [
        "@ECHO off",
        "GOTO start",
        ":find_dp0",
        "SET dp0=%~dp0",
        "EXIT /b",
        ":start",
        "SETLOCAL",
        "CALL :find_dp0",
        "",
        'IF EXIST "%dp0%\\node.exe" (',
        '  SET "_prog=%dp0%\\node.exe"',
        ") ELSE (",
        '  SET "_prog=node"',
        ")",
        "",
        'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\@qwen-code\\qwen-code\\cli-entry.js" %*',
        "",
      ].join("\r\n"),
    );
    return dir;
  }

  const entry = (dir: string): string =>
    join(dir, "node_modules", "@qwen-code", "qwen-code", "cli-entry.js");

  it("parses the .cmd shim into a node+cli-entry.js pair instead of the unspawnable .cmd", async () => {
    const dir = await npmDir();
    const found = await resolveQwenCommand({ PATH: dir }, "win32");
    expect(found?.args).toEqual([entry(dir)]);
    // Tidak ada node.exe di PATH fixture → fallback nama polos (diresolve saat spawn).
    expect(found?.command).toBe("node");
  });

  it("prefers node.exe next to the shim, like cmd-shim's %dp0%\\node.exe branch", async () => {
    const dir = await npmDir();
    await writeFile(join(dir, "node.exe"), "");
    const found = await resolveQwenCommand({ PATH: dir }, "win32");
    expect(found).toEqual({ command: join(dir, "node.exe"), args: [entry(dir)] });
  });

  it("falls back to the conventional location when the shim cannot be parsed", async () => {
    const dir = await npmDir();
    await writeFile(join(dir, "qwen.cmd"), "@echo off\r\nqwen-wrapper\r\n");
    const found = await resolveQwenCommand({ Path: dir }, "win32");
    expect(found?.args).toEqual([entry(dir)]);
  });

  it("honors FUNGU_QWEN_BIN (.js via node, other = direct), picks `qwen` on other platforms, reports not installed", async () => {
    const dir = await npmDir();
    const viaJs = await resolveQwenCommand({ FUNGU_QWEN_BIN: entry(dir), PATH: "" }, "win32");
    expect(viaJs?.args).toEqual([entry(dir)]);
    expect(viaJs?.command).toBe("node");

    const exe = join(dir, "qwen-native.exe");
    await writeFile(exe, "");
    expect(await resolveQwenCommand({ FUNGU_QWEN_BIN: exe, PATH: "" }, "win32")).toEqual({
      command: exe,
      args: [],
    });
    expect(
      await resolveQwenCommand({ FUNGU_QWEN_BIN: join(dir, "missing.js"), PATH: "" }, "win32"),
    ).toBeNull();

    await writeFile(join(dir, "qwen"), "");
    expect(await resolveQwenCommand({ PATH: dir }, "linux")).toEqual({
      command: join(dir, "qwen"),
      args: [],
    });
    expect(await resolveQwenCommand({ PATH: join(dir, "empty") }, "win32")).toBeNull();
  });
});

describe("resolveQwenCommand (Windows standalone installer shim)", () => {
  const dirs: string[] = [];
  afterEach(async () => {
    await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  // Fixture meniru installer standalone nyata (%LOCALAPPDATA%\qwen-code, diverifikasi
  // 2026-12-18): shim luar di folder PATH hanya forwarder `call`, shim dalam memakai
  // variabel `%ROOT%` (`%~dp0..`) dan node.exe bundle di sebelah lib/cli-entry.js.
  async function standaloneDir(): Promise<string> {
    const root = await mkdtemp(join(tmpdir(), "fungu-qwen-standalone-"));
    dirs.push(root);
    const innerBin = join(root, "qwen-code", "bin");
    await mkdir(innerBin, { recursive: true });
    await mkdir(join(root, "qwen-code", "lib"), { recursive: true });
    await mkdir(join(root, "qwen-code", "node"), { recursive: true });
    await writeFile(join(root, "qwen-code", "lib", "cli-entry.js"), "");
    await writeFile(join(root, "qwen-code", "node", "node.exe"), "");
    await mkdir(join(root, "bin"), { recursive: true });
    await writeFile(
      join(root, "bin", "qwen.cmd"),
      ["@echo off", `call "${join(innerBin, "qwen.cmd")}" %*`, ""].join("\r\n"),
    );
    await writeFile(
      join(innerBin, "qwen.cmd"),
      [
        "@echo off",
        "setlocal",
        'set "ROOT=%~dp0.."',
        'set "QWEN_CODE_LAUNCHER_PATH=%ROOT%\\bin\\qwen.cmd"',
        '"%ROOT%\\node\\node.exe" "%ROOT%\\lib\\cli-entry.js" %*',
        "exit /b %ERRORLEVEL%",
        "",
      ].join("\r\n"),
    );
    return root;
  }

  it("follows the forwarder shim and resolves the inner shim's bundled node + entry", async () => {
    const root = await standaloneDir();
    const found = await resolveQwenCommand({ PATH: join(root, "bin") }, "win32");
    expect(found).toEqual({
      command: join(root, "qwen-code", "node", "node.exe"),
      args: [join(root, "qwen-code", "lib", "cli-entry.js")],
    });
  });

  it("resolves the inner shim directly when its own folder is on PATH", async () => {
    const root = await standaloneDir();
    const found = await resolveQwenCommand({ PATH: join(root, "qwen-code", "bin") }, "win32");
    expect(found).toEqual({
      command: join(root, "qwen-code", "node", "node.exe"),
      args: [join(root, "qwen-code", "lib", "cli-entry.js")],
    });
  });

  it("falls back to PATH node when the bundled node.exe is missing", async () => {
    const root = await standaloneDir();
    await rm(join(root, "qwen-code", "node", "node.exe"), { force: true });
    const found = await resolveQwenCommand({ PATH: join(root, "bin") }, "win32");
    expect(found?.command).toBe("node");
    expect(found?.args).toEqual([join(root, "qwen-code", "lib", "cli-entry.js")]);
  });
});

describe("qwen not installed", () => {
  it("spawnQwenAcp throws QwenNotInstalledError for a missing FUNGU_QWEN_BIN", async () => {
    const env = { FUNGU_QWEN_BIN: join(tmpdir(), "fungu-qwen-missing", "cli-entry.js") };
    await expect(
      spawnQwenAcp({
        cwd: tmpdir(),
        env,
        onNotification: () => undefined,
        onRequest: async () => ({}),
      }),
    ).rejects.toBeInstanceOf(QwenNotInstalledError);
  });

  it("readQwenStatus reports not-found without spawning anything", async () => {
    const env = { FUNGU_QWEN_BIN: join(tmpdir(), "fungu-qwen-missing", "cli-entry.js") };
    expect(await readQwenStatus(env)).toEqual({ installed: false, reason: "not-found" });
  });
});

describe("qwen real binary (manual probe)", () => {
  it.skipIf(!process.env.FUNGU_REAL_QWEN_PROBE)(
    "finds the binary and reads its version without opening a session",
    { timeout: 60_000 },
    async () => {
      const command = await resolveQwenCommand();
      expect(command).not.toBeNull();

      const status = await readQwenStatus();
      expect(status.installed).toBe(true);
      if (status.installed) expect(status.version).toMatch(/^\d+\.\d+\.\d+/);
    },
  );
});
