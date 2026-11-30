// Fungu: judul sesi dari AI untuk chat Claude (docs/fungu/session-title-ai.md).
// CLI `claude` dimock sebagai ChildProcess tiruan, sama seperti tes admission.
import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  CLAUDE_TITLE_MAX_CHARS,
  buildClaudeTitleArgs,
  buildClaudeTitlePrompt,
  cleanClaudeTitle,
  readClaudeTitleResult,
} from "@zcode/shared/claude-cli";
import type {
  Logger,
  SessionId,
  SessionStorePort,
  TraceContext,
} from "@zcode/contracts";
import { requestClaudeSessionTitle } from "../src/claude-cli-runtime/claudeChatTitle.js";
import { createClaudeChatController } from "../src/claude-cli-runtime/controller.js";
import type { ClaudeModelSelection } from "../src/claude-cli-runtime/contract.js";

class FakeStdin extends EventEmitter {
  readonly lines: string[] = [];

  write(chunk: string): void {
    this.lines.push(chunk);
  }

  end(chunk?: string): void {
    if (typeof chunk === "string") this.lines.push(chunk);
  }
}

class FakeChild extends EventEmitter {
  readonly stdout = new EventEmitter();
  readonly stderr = new EventEmitter();
  readonly stdin = new FakeStdin();
  pid = 4242;
  exitCode = null as number | null;
  killed = false;

  kill(): boolean {
    this.killed = true;
    return true;
  }
}

interface SpawnCall {
  command: string;
  args: string[];
  options: { cwd?: string; env?: NodeJS.ProcessEnv };
}

const spawned: FakeChild[] = [];
const spawnCalls: SpawnCall[] = [];

function makeFakeChild(): FakeChild {
  const child = new FakeChild();
  (child.stdout as unknown as { setEncoding(): void }).setEncoding = () => undefined;
  (child.stderr as unknown as { setEncoding(): void }).setEncoding = () => undefined;
  return child;
}

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  spawn: vi.fn((command: string, args: string[], options: { cwd?: string; env?: NodeJS.ProcessEnv }) => {
    const child = makeFakeChild();
    spawned.push(child);
    spawnCalls.push({ command, args, options });
    return child as unknown as ChildProcess;
  }),
}));

const traceContext = { traceId: "trc_1" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;

const selection: ClaudeModelSelection = { providerId: "claude-cli", modelId: "haiku" };

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 4));
  }
};

const storeWithTitleSource = (
  titleSource: string | undefined,
  extra: Record<string, unknown> = {},
): SessionStorePort =>
  ({
    getSession: async () => ({ titleSource, taskType: "interactive", ...extra }),
    messages: async () => [],
  }) as unknown as SessionStorePort;

describe("judul Claude: bagian murni", () => {
  it("argumen satu kali: haiku, JSON, tanpa sesi, tanpa alat", () => {
    const args = buildClaudeTitleArgs();
    expect(args).toContain("-p");
    expect(args.slice(args.indexOf("--model"))).toEqual([
      "--model",
      "haiku",
      "--output-format",
      "json",
      "--no-session-persistence",
      "--tools",
      "",
    ]);
  });

  it("prompt memuat pesan user, jawaban opsional, dan dipotong", () => {
    expect(buildClaudeTitlePrompt("buat fitur makan online")).toContain(
      "buat fitur makan online",
    );
    expect(buildClaudeTitlePrompt("a", "  ")).not.toContain("Assistant answer");
    const long = "x".repeat(900);
    const prompt = buildClaudeTitlePrompt(long);
    expect(prompt).toContain("…");
    expect(prompt.length).toBeLessThan(900);
  });

  it("membaca balasan JSON CLI dan membersihkan judul", () => {
    expect(readClaudeTitleResult('{"type":"result","result":"  Pembuatan Fitur Makan Online. "}')).toBe(
      "Pembuatan Fitur Makan Online",
    );
    expect(readClaudeTitleResult('{"is_error":true,"result":"quota"}')).toBeNull();
    expect(readClaudeTitleResult("bukan json")).toBeNull();
    expect(readClaudeTitleResult("")).toBeNull();
    expect(cleanClaudeTitle("# Judul: **Bikin Kopi**.")).toBe("Bikin Kopi");
    expect(cleanClaudeTitle("...")).toBeNull();
    expect(cleanClaudeTitle("kata ".repeat(40)).length).toBeLessThanOrEqual(
      CLAUDE_TITLE_MAX_CHARS,
    );
  });
});

describe("requestClaudeSessionTitle", () => {
  beforeEach(() => {
    spawned.length = 0;
    spawnCalls.length = 0;
  });

  it("menjalankan satu proses claude dengan env dibersihkan dan mengembalikan judul", async () => {
    const pending = requestClaudeSessionTitle({
      userText: "buatkan fitur makan online di room berdagang",
      workingDirectory: ".",
      env: { PATH: "/bin", ANTHROPIC_API_KEY: "secret", CLAUDE_CODE_X: "1" },
      sessionId: "ses_1" as SessionId,
      logger,
    });
    const child = spawned[0];
    expect(spawnCalls[0].command).toBe("claude");
    expect(spawnCalls[0].args).toEqual(buildClaudeTitleArgs());
    expect(spawnCalls[0].options.env?.ANTHROPIC_API_KEY).toBeUndefined();
    expect(spawnCalls[0].options.env?.CLAUDE_CODE_X).toBeUndefined();
    expect(spawnCalls[0].options.env?.PATH).toBe("/bin");
    expect(child.stdin.lines.join("")).toContain("buatkan fitur makan online");

    child.stdout.emit("data", JSON.stringify({ type: "result", result: "Fitur Makan Online" }));
    child.emit("close", 0);

    await expect(pending).resolves.toBe("Fitur Makan Online");
  });

  it("keluar bukan 0 atau tanpa judul = null, bukan melempar", async () => {
    const failed = requestClaudeSessionTitle({
      userText: "halo dunia ini panjang",
      workingDirectory: ".",
      logger,
    });
    spawned[0].emit("close", 1);
    await expect(failed).resolves.toBeNull();

    const empty = requestClaudeSessionTitle({
      userText: "halo dunia ini panjang",
      workingDirectory: ".",
      logger,
    });
    spawned[1].stdout.emit("data", JSON.stringify({ type: "result", result: "  " }));
    spawned[1].emit("close", 0);
    await expect(empty).resolves.toBeNull();
  });

  it("lewat batas waktu = null", async () => {
    const pending = requestClaudeSessionTitle({
      userText: "halo dunia ini panjang",
      workingDirectory: ".",
      timeoutMs: 5,
      logger,
    });
    await expect(pending).resolves.toBeNull();
    expect(spawned[0].killed || spawned.length > 1).toBe(true);
  });
});

describe("ClaudeChatController: pemicu judul", () => {
  beforeEach(() => {
    spawned.length = 0;
    spawnCalls.length = 0;
  });

  const createController = (options: {
    store?: SessionStorePort;
    title?: { generate: (input: { userText: string }) => Promise<string | null>; persist: (title: string) => Promise<void> };
  }) =>
    createClaudeChatController({
      sessionId: "ses_1" as SessionId,
      workingDirectory: ".",
      traceContext,
      appendEvent: async () => undefined,
      readProjection: async () => ({}) as never,
      logger,
      ...(options.store ? { sessionStore: options.store } : {}),
      ...(options.title ? { titleGeneration: options.title } : {}),
    });

  it("membuat judul dari pesan pertama dan menuliskannya lewat port persist", async () => {
    const generated: Array<{ userText: string }> = [];
    const persisted: string[] = [];
    const controller = createController({
      store: storeWithTitleSource("first_input"),
      title: {
        generate: async (input) => {
          generated.push(input);
          return "Pembuatan Fitur Makan Online";
        },
        persist: async (title) => {
          persisted.push(title);
        },
      },
    });

    const receipt = await controller.admit(
      "buatkan fitur makan online di room berdagang saat user sedang jalan ke market",
      selection,
      undefined,
      { traceContext },
    );
    expect(receipt.kind).toBe("started");
    await settle();

    expect(generated).toHaveLength(1);
    expect(generated[0].userText).toBe(
      "buatkan fitur makan online di room berdagang saat user sedang jalan ke market",
    );
    expect(persisted).toEqual(["Pembuatan Fitur Makan Online"]);
  });

  it("mention skill dibaca sebagai label, bukan link mentah", async () => {
    const generated: Array<{ userText: string }> = [];
    const controller = createController({
      store: storeWithTitleSource("first_input"),
      title: {
        generate: async (input) => {
          generated.push(input);
          return "Mulai Sesi Baru";
        },
        persist: async () => undefined,
      },
    });

    await controller.admit(
      String.raw`[$mulai-sesi](C:\\skills\\mulai-sesi\\SKILL.md) buat halaman login`,
      selection,
      undefined,
      { traceContext },
    );
    await settle();
    expect(generated[0]?.userText).toBe("Mulai Sesi buat halaman login");
  });

  it("tidak mencoba lagi untuk pesan berikutnya", async () => {
    let calls = 0;
    const controller = createController({
      store: storeWithTitleSource("first_input"),
      title: {
        generate: async () => {
          calls += 1;
          return "Judul Sekali";
        },
        persist: async () => undefined,
      },
    });

    await controller.admit("pesan pertama yang cukup panjang", selection, undefined, {
      traceContext,
    });
    await settle();
    spawned[0].emit("close", 0);
    await controller.admit("pesan kedua juga cukup panjang", selection, undefined, {
      traceContext,
    });
    await settle();
    expect(calls).toBe(1);
  });

  it("judul custom tidak ditimpa dan input pendek tidak memicu permintaan", async () => {
    let calls = 0;
    const custom = createController({
      store: storeWithTitleSource("custom"),
      title: {
        generate: async () => {
          calls += 1;
          return "Tidak Boleh";
        },
        persist: async () => undefined,
      },
    });
    await custom.admit("pesan pertama yang cukup panjang", selection, undefined, {
      traceContext,
    });
    await settle();
    expect(calls).toBe(0);

    const short = createController({
      store: storeWithTitleSource("first_input"),
      title: {
        generate: async () => {
          calls += 1;
          return "Tidak Boleh";
        },
        persist: async () => undefined,
      },
    });
    await short.admit("hi", selection, undefined, { traceContext });
    await settle();
    expect(calls).toBe(0);
  });
});
