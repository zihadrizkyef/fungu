// Fungu: proses `claude` yang menganggur ditutup untuk membebaskan memori
// (docs/fungu/claude-subscription.md §"Proses idle"). CLI dimock sebagai ChildProcess tiruan.
import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChildProcess } from "node:child_process";
import type { Logger, SessionId, TraceContext } from "@zcode/contracts";
import { createClaudeChatController } from "../src/claude-cli-runtime/controller.js";
import type { ClaudeModelSelection } from "../src/claude-cli-runtime/contract.js";

class FakeChild extends EventEmitter {
  readonly stdout = new EventEmitter();
  readonly stderr = new EventEmitter();
  readonly stdin = { write: () => true, end: () => undefined, on: () => undefined };
  pid = 4242;
  exitCode = null as number | null;
  killed = false;
  constructor(readonly command: string) {
    super();
  }

  kill(): boolean {
    this.killed = true;
    return true;
  }
}

const spawned: FakeChild[] = [];

vi.mock("node:child_process", () => ({
  spawn: vi.fn((command: string) => {
    const child = new FakeChild(command);
    (child.stdout as unknown as { setEncoding(): void }).setEncoding = () => undefined;
    (child.stderr as unknown as { setEncoding(): void }).setEncoding = () => undefined;
    spawned.push(child);
    return child as unknown as ChildProcess;
  }),
}));

// Pemeriksaan konektor claude.ai ikut memakai spawn tiruan dan tidak pernah selesai; di luar cakupan.
vi.mock("../src/claude-cli-runtime/claudeMcpConnectors.js", () => ({
  unauthenticatedClaudeAiConnectors: async () => [],
}));

const traceContext ={ traceId: "trc_idle" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;
const selection: ClaudeModelSelection = { providerId: "claude-cli", modelId: "haiku" };
const IDLE_MS = 40;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const claudeChildren = () => spawned.filter((child) => child.command !== "taskkill");
/** Dibunuh lewat SIGTERM (POSIX) atau `taskkill` (Windows). */
const killRequested = (child: FakeChild) =>
  child.killed || spawned.some((other) => other.command === "taskkill");

const resultLine = {
  type: "result",
  subtype: "success",
  is_error: false,
  result: "oke",
  session_id: "claude_idle",
  total_cost_usd: 0,
  usage: { input_tokens: 1, output_tokens: 2 },
};

function createController() {
  return createClaudeChatController({
    sessionId: "ses_idle" as SessionId,
    workingDirectory: ".",
    traceContext,
    appendEvent: async () => undefined,
    readProjection: async () => ({}) as never,
    logger,
    idleProcessTimeoutMs: IDLE_MS,
  });
}

describe("claude chat idle process", () => {
  beforeEach(() => {
    spawned.length = 0;
  });

  it("keeps the process during a turn, closes it after idling, and respawns on the next prompt", async () => {
    const controller = createController();
    await controller.admit("pertama", selection, undefined, { traceContext });
    const first = claudeChildren()[0];

    // Giliran masih berjalan: tidak boleh dibunuh walau melewati batas idle.
    await wait(IDLE_MS * 2);
    expect(killRequested(first)).toBe(false);

    first.stdout.emit("data", `${JSON.stringify(resultLine)}\n`);
    await wait(IDLE_MS * 3);
    expect(killRequested(first)).toBe(true);
    first.emit("close", null, "SIGTERM");
    await wait(10);

    const next = await controller.admit("kedua", selection, undefined, { traceContext });
    expect(next.kind).toBe("started");
    expect(claudeChildren()).toHaveLength(2);
    const closing = controller.close();
    claudeChildren()[1].emit("close", null, "SIGTERM");
    await closing;
  });
});
