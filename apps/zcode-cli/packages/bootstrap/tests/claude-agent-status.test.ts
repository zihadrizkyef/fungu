// Fungu: modul claude-agent (docs/fungu/claude-sebagai-model.md, C4): lampu status Claude Agent,
// cek versi minimum `claude`, dan resolver binary (override env, lalu PATH).
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  CLAUDE_AGENT_BINARY_ENV,
  CLAUDE_AGENT_MIN_CLAUDE_VERSION,
  compareClaudeVersions,
  isClaudeAgentVersionSupported,
  toClaudeAgentStatus,
} from "@zcode/shared/claude-agent";
import { resolveClaudeExecutable } from "@zcode/shared/claude-agent/node";

describe("compareClaudeVersions", () => {
  it("membandingkan per segmen angka, bukan per teks", () => {
    expect(compareClaudeVersions("2.1.327", "2.1.327")).toBe(0);
    expect(compareClaudeVersions("2.1.1000", "2.1.327")).toBeGreaterThan(0);
    expect(compareClaudeVersions("2.0.999", "2.1.0")).toBeLessThan(0);
    expect(compareClaudeVersions("2.1", "2.1.0")).toBe(0);
  });

  it("memberi null untuk teks yang bukan versi titik", () => {
    expect(compareClaudeVersions("2.1.x", "2.1.0")).toBeNull();
    expect(compareClaudeVersions("", "2.1.0")).toBeNull();
  });
});

describe("isClaudeAgentVersionSupported", () => {
  it("minimum 2.1.327 (settingsDelivery)", () => {
    expect(CLAUDE_AGENT_MIN_CLAUDE_VERSION).toBe("2.1.327");
    expect(isClaudeAgentVersionSupported("2.1.326")).toBe(false);
    expect(isClaudeAgentVersionSupported("2.1.327")).toBe(true);
    expect(isClaudeAgentVersionSupported("2.2.0")).toBe(true);
  });

  it("versi tak terbaca tidak memblokir binary", () => {
    expect(isClaudeAgentVersionSupported(null)).toBe(true);
  });
});

describe("toClaudeAgentStatus", () => {
  it("hijau: terpasang, versi cukup, sudah login", () => {
    const status = toClaudeAgentStatus({ installed: true, version: "2.1.335", login: "logged-in" });
    expect(status).toMatchObject({ state: "ready", tone: "ready", installed: true, version: "2.1.335" });
    expect(status.minVersion).toBe("2.1.327");
  });

  it("kuning: perlu login (logged-out dan expired)", () => {
    for (const login of ["logged-out", "expired"] as const) {
      const status = toClaudeAgentStatus({ installed: true, version: "2.1.335", login });
      expect(status).toMatchObject({ state: "needs-login", tone: "attention", login });
    }
  });

  it("kuning: versi terlalu lama didahulukan dari login", () => {
    const status = toClaudeAgentStatus({ installed: true, version: "2.1.300", login: "logged-in" });
    expect(status).toMatchObject({ state: "needs-update", tone: "attention", version: "2.1.300" });
  });

  it("merah: tidak ditemukan atau gagal dijalankan", () => {
    expect(toClaudeAgentStatus({ installed: false, reason: "not-found" })).toMatchObject({
      state: "not-found",
      tone: "error",
      installed: false,
      version: null,
      login: null,
    });
    expect(toClaudeAgentStatus({ installed: false, reason: "failed" })).toMatchObject({
      state: "failed",
      tone: "error",
    });
  });

  it("abu-abu: login tidak terbaca tidak memaksa user login", () => {
    expect(
      toClaudeAgentStatus({ installed: true, version: "2.1.335", login: "unknown" }),
    ).toMatchObject({ state: "unknown", tone: "neutral" });
  });
});

describe("resolveClaudeExecutable", () => {
  const dirs: string[] = [];
  afterEach(async () => {
    await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  async function binDir(fileName: string): Promise<{ dir: string; file: string }> {
    const dir = await mkdtemp(join(tmpdir(), "fungu-claude-agent-"));
    dirs.push(dir);
    const file = join(dir, fileName);
    await writeFile(file, "");
    await chmod(file, 0o755);
    return { dir, file };
  }

  it("mencari di PATH (Windows hanya claude.exe)", async () => {
    const win = await binDir("claude.exe");
    expect(await resolveClaudeExecutable({ Path: win.dir }, "win32")).toBe(win.file);
    const posix = await binDir("claude");
    expect(await resolveClaudeExecutable({ PATH: posix.dir }, "linux")).toBe(posix.file);
  });

  it("melewati direktori PATH yang tidak punya binary", async () => {
    const { dir, file } = await binDir("claude");
    const env = { PATH: [join(tmpdir(), "fungu-tidak-ada"), dir].join(delimiter) };
    expect(await resolveClaudeExecutable(env, "linux")).toBe(file);
  });

  it("shim .cmd di Windows tidak dihitung", async () => {
    const { dir } = await binDir("claude.cmd");
    expect(await resolveClaudeExecutable({ Path: dir }, "win32")).toBeNull();
  });

  it("override env menang atas PATH, dan harus ada", async () => {
    const onPath = await binDir("claude");
    const custom = await binDir("claude-custom");
    expect(
      await resolveClaudeExecutable(
        { PATH: onPath.dir, [CLAUDE_AGENT_BINARY_ENV]: custom.file },
        "linux",
      ),
    ).toBe(custom.file);
    // Override menunjuk berkas yang tidak ada: tidak jatuh balik ke PATH diam-diam.
    expect(
      await resolveClaudeExecutable(
        { PATH: onPath.dir, [CLAUDE_AGENT_BINARY_ENV]: join(custom.dir, "hilang") },
        "linux",
      ),
    ).toBeNull();
  });

  it("tidak ditemukan = null", async () => {
    // Direktori kosong baru: tmpdir() bersama bisa kebetulan berisi berkas bernama `claude`.
    const empty = await mkdtemp(join(tmpdir(), "fungu-claude-agent-"));
    dirs.push(empty);
    expect(await resolveClaudeExecutable({ PATH: empty }, "linux")).toBeNull();
    expect(await resolveClaudeExecutable({}, "linux")).toBeNull();
  });
});
