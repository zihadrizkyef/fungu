// Fungu: claude-agent-service (docs/fungu/claude-sebagai-model.md, C4) tanpa login nyata: proses
// `claude` ditiru lewat mock `node:child_process`. Yang dibuktikan: lampu status tiga warna plus
// versi terlalu lama, login lewat `claude auth login --claudeai`, daftar model dari `initialize`,
// dan env anak yang bersih dari kredensial. Tidak ada token/berkas login yang disentuh.
import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface FakeSpawn {
  command: string;
  args: string[];
  env: NodeJS.ProcessEnv | undefined;
  child: FakeChild;
}

interface ExecCall {
  command: string;
  args: string[];
  env: NodeJS.ProcessEnv | undefined;
}

type ModelsMode = "answer" | "silent";

const fake = vi.hoisted(() => ({
  /** Keluaran `claude --version`; `ENOENT` = binary tidak ada, `FAIL` = exit non-zero. */
  version: "2.1.335 (Claude Code)" as string,
  /** Keluaran `claude auth status` (JSON). */
  authStatus: JSON.stringify({ loggedIn: true }) as string,
  modelsMode: "answer" as ModelsMode,
  /** Nama proses yang gagal start (event `error`, bukan `spawn`). */
  spawnFails: false,
  execCalls: [] as ExecCall[],
  spawns: [] as FakeSpawn[],
}));

class FakeChild extends EventEmitter {
  readonly stdout = new EventEmitter() as EventEmitter & { setEncoding: (enc: string) => void };
  readonly stderr = new EventEmitter();
  readonly stdin = new EventEmitter() as EventEmitter & { write: (chunk: string) => boolean };
  pid = 4242;
  killed = false;
  constructor(private readonly onInitialize: (child: FakeChild) => void) {
    super();
    this.stdout.setEncoding = () => undefined;
    this.stdin.write = (chunk: string): boolean => {
      if (chunk.includes('"initialize"')) this.onInitialize(this);
      return true;
    };
  }

  kill(): boolean {
    this.killed = true;
    return true;
  }
}

vi.mock("node:child_process", () => {
  const execFile = (
    command: string,
    args: string[],
    options: { env?: NodeJS.ProcessEnv },
    callback: (error: Error | null, stdout: string) => void,
  ): void => {
    fake.execCalls.push({ command, args, env: options.env });
    const isVersion = args[0] === "--version";
    const output = isVersion ? fake.version : fake.authStatus;
    setImmediate(() => {
      if (isVersion && output === "ENOENT") {
        callback(Object.assign(new Error("spawn ENOENT"), { code: "ENOENT" }), "");
      } else if (isVersion && output === "FAIL") {
        callback(new Error("exit 1"), "");
      } else {
        callback(null, output);
      }
    });
  };
  const spawn = (
    command: string,
    args: string[],
    options: { env?: NodeJS.ProcessEnv } = {},
  ): FakeChild => {
    const child = new FakeChild((self) => {
      if (fake.modelsMode === "answer") {
        const line = JSON.stringify({
          type: "control_response",
          response: {
            request_id: "fungu-model-list",
            subtype: "success",
            response: {
              models: [
                { value: "default", displayName: "Default" },
                {
                  value: "claude-opus-4-8",
                  displayName: "Opus 4.8",
                  description: "paling pintar",
                  supportsEffort: true,
                  supportedEffortLevels: ["low", "medium", "high"],
                },
                { value: "haiku", displayName: "Haiku", supportsEffort: false },
              ],
            },
          },
        });
        setImmediate(() => self.stdout.emit("data", `${line}\n`));
      } else {
        setImmediate(() => self.emit("close", 0));
      }
    });
    fake.spawns.push({ command, args, env: options.env, child });
    // Dibaca saat spawn (bukan saat event): `taskkill` dari cancelLogin tidak punya listener error.
    const fails = fake.spawnFails && command !== "taskkill";
    setImmediate(() => {
      if (fails) child.emit("error", new Error("spawn failed"));
      else child.emit("spawn");
    });
    return child;
  };
  return { execFile, spawn, default: { execFile, spawn } };
});

import { CLAUDE_INITIALIZE_REQUEST_ID } from "@zcode/shared/claude-cli";
import { createClaudeAgentService } from "../../../../../packages/services/src/claude-agent/claudeAgentService.js";

const BIN = "C:/fake/claude.exe";

function service(resolve: () => Promise<string | null> = async () => BIN) {
  return createClaudeAgentService({ resolveExecutable: resolve });
}

function loginSpawns(): FakeSpawn[] {
  return fake.spawns.filter((call) => call.args[0] === "auth");
}

function modelSpawns(): FakeSpawn[] {
  return fake.spawns.filter((call) => call.args.includes("--input-format"));
}

beforeEach(() => {
  fake.version = "2.1.335 (Claude Code)";
  fake.authStatus = JSON.stringify({ loggedIn: true });
  fake.modelsMode = "answer";
  fake.spawnFails = false;
  fake.execCalls.length = 0;
  fake.spawns.length = 0;
  // Dengan BROWSER terisi, layanan tidak membuat penangkap URL (.cmd) dan login tidak menunggu 15 dtk.
  vi.stubEnv("BROWSER", "fake-browser");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("claude-agent-service getStatus", () => {
  it("hijau: terpasang, versi cukup, sudah login", async () => {
    const status = await service().getStatus();
    expect(status).toMatchObject({
      state: "ready",
      tone: "ready",
      installed: true,
      version: "2.1.335",
      login: "logged-in",
      minVersion: "2.1.327",
    });
  });

  it("kuning: belum login atau login kedaluwarsa", async () => {
    fake.authStatus = JSON.stringify({ loggedIn: false });
    expect(await service().getStatus()).toMatchObject({ state: "needs-login", tone: "attention" });
    fake.authStatus = JSON.stringify({ loggedIn: true, loginExpiresAt: "2000-01-01T00:00:00Z" });
    expect(await service().getStatus()).toMatchObject({
      state: "needs-login",
      tone: "attention",
      login: "expired",
    });
  });

  it("kuning: versi terlalu lama, walau sudah login", async () => {
    fake.version = "2.1.300 (Claude Code)";
    expect(await service().getStatus()).toMatchObject({
      state: "needs-update",
      tone: "attention",
      version: "2.1.300",
      login: "logged-in",
    });
  });

  it("merah: binary tidak ditemukan (resolver null atau ENOENT) tanpa menjalankan apa pun", async () => {
    const missing = service(async () => null);
    expect(await missing.getStatus()).toMatchObject({ state: "not-found", tone: "error" });
    expect(fake.execCalls).toHaveLength(0);

    fake.version = "ENOENT";
    expect(await service().getStatus()).toMatchObject({ state: "not-found", tone: "error" });
  });

  it("merah: binary ada tapi gagal dijalankan", async () => {
    fake.version = "FAIL";
    expect(await service().getStatus()).toMatchObject({ state: "failed", tone: "error" });
  });

  it("abu-abu: keluaran `auth status` tidak terbaca tidak memaksa login", async () => {
    fake.authStatus = "bukan json";
    expect(await service().getStatus()).toMatchObject({ state: "unknown", tone: "neutral" });
  });

  it("tidak pernah melempar bila resolver gagal", async () => {
    const broken = service(async () => {
      throw new Error("boom");
    });
    expect(await broken.getStatus()).toMatchObject({ state: "failed", tone: "error" });
  });

  it("hanya menjalankan --version dan auth status pada path hasil resolusi, env anak bersih", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "rahasia-uji");
    vi.stubEnv("CLAUDE_CODE_ENTRYPOINT", "cli");
    vi.stubEnv("CLAUDECODE", "1");
    await service().getStatus();
    expect(fake.execCalls.map((call) => [call.command, ...call.args])).toEqual([
      [BIN, "--version"],
      [BIN, "auth", "status"],
    ]);
    for (const call of fake.execCalls) {
      expect(call.env).toBeDefined();
      expect(call.env).not.toHaveProperty("ANTHROPIC_API_KEY");
      expect(call.env).not.toHaveProperty("CLAUDE_CODE_ENTRYPOINT");
      expect(call.env).not.toHaveProperty("CLAUDECODE");
    }
  });
});

describe("claude-agent-service login", () => {
  it("memulai `claude auth login --claudeai` dengan env bersih dan memakai ulang proses yang jalan", async () => {
    vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "rahasia-uji");
    const svc = service();
    expect(await svc.login()).toMatchObject({ started: true });
    expect(await svc.login()).toMatchObject({ started: true });
    const spawns = loginSpawns();
    expect(spawns).toHaveLength(1);
    expect(spawns[0]?.command).toBe(BIN);
    expect(spawns[0]?.args).toEqual(["auth", "login", "--claudeai"]);
    expect(spawns[0]?.env).not.toHaveProperty("ANTHROPIC_AUTH_TOKEN");
    await svc.cancelLogin();
  });

  it("cancelLogin menghentikan proses dan login berikutnya membuka proses baru", async () => {
    const svc = service();
    await svc.login();
    await svc.cancelLogin();
    // Windows menghentikan lewat taskkill (spawn), POSIX lewat child.kill().
    const first = loginSpawns()[0];
    const killedViaTaskkill = fake.spawns.some((call) => call.command === "taskkill");
    expect(first?.child.killed === true || killedViaTaskkill).toBe(true);
    await svc.login();
    expect(loginSpawns()).toHaveLength(2);
    await svc.cancelLogin();
  });

  it("started=false bila binary tidak ada atau gagal start", async () => {
    expect(await service(async () => null).login()).toEqual({ started: false });
    expect(fake.spawns).toHaveLength(0);
    fake.spawnFails = true;
    expect(await service().login()).toEqual({ started: false });
  });
});

describe("claude-agent-service getModels", () => {
  it("memuat daftar dari jawaban `initialize` (tanpa entri default) dan menyimpannya di cache", async () => {
    const svc = service();
    const list = await svc.getModels();
    expect(list.source).toBe("cli");
    expect(list.models.map((model) => model.value)).toEqual(["claude-opus-4-8", "haiku"]);
    expect(list.models[0]).toMatchObject({
      label: "Opus 4.8",
      effortLevels: ["low", "medium", "high"],
    });
    expect(list.models[1]?.effortLevels).toEqual([]);
    expect(modelSpawns()).toHaveLength(1);
    expect(modelSpawns()[0]?.env).not.toHaveProperty("CLAUDE_CODE_ENTRYPOINT");

    await svc.getModels();
    expect(modelSpawns()).toHaveLength(1);
    await svc.getModels(true);
    expect(modelSpawns()).toHaveLength(2);
    expect(CLAUDE_INITIALIZE_REQUEST_ID).toBe("fungu-model-list");
  });

  it("alias cadangan bila binary diam, dan tidak di-cache", async () => {
    fake.modelsMode = "silent";
    const svc = service();
    const list = await svc.getModels();
    expect(list.source).toBe("fallback");
    expect(list.models.map((model) => model.value)).toEqual(["opus", "sonnet", "haiku"]);
    fake.modelsMode = "answer";
    expect((await svc.getModels()).source).toBe("cli");
  });

  it("alias cadangan tanpa menjalankan proses bila binary tidak ada", async () => {
    const list = await service(async () => null).getModels();
    expect(list.source).toBe("fallback");
    expect(fake.spawns).toHaveLength(0);
  });
});
