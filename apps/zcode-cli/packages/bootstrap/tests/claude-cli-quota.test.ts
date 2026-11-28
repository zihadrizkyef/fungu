// Fungu: kuota langganan Claude dari `rate_limit_event` mengalir ke payload ModelComplete
// (docs/fungu/kuota-claude.md). CLI `claude` dimock seperti test admission lain; baris
// stream-json disuntik lewat stdout. Proses sesi spawn lazy saat admit pertama, jadi child
// selalu diambil dari `spawned` setelah admit.
import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  SessionEventType,
  type Logger,
  type SessionEvent,
  type SessionId,
  type TraceContext,
} from "@zcode/contracts";
import { createClaudeChatController } from "../src/claude-cli-runtime/controller.js";
import type { ClaudeModelSelection } from "../src/claude-cli-runtime/contract.js";

class FakeStdin {
  readonly lines: string[] = [];
  write(chunk: string): void {
    this.lines.push(chunk);
  }

  end(): void {}
  on(): void {}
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

const spawned: FakeChild[] = [];

vi.mock("node:child_process", () => ({
  spawn: vi.fn((_command: string, _args: string[]) => {
    const child = new FakeChild();
    (child.stdout as unknown as { setEncoding(): void }).setEncoding = () => undefined;
    (child.stderr as unknown as { setEncoding(): void }).setEncoding = () => undefined;
    spawned.push(child);
    return child as unknown as ChildProcess;
  }),
}));

const traceContext = { traceId: "trc_quota" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;

const selection: ClaudeModelSelection = {
  providerId: "claude-cli",
  modelId: "haiku",
};

const settle = async (): Promise<void> => {
  for (let i = 0; i < 12; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 4));
  }
};

const resultLine = {
  type: "result",
  subtype: "success",
  is_error: false,
  result: "oke",
  session_id: "claude_1",
  total_cost_usd: 0,
  usage: { input_tokens: 1, output_tokens: 2 },
};

const quotaLine = (rateLimitInfo: object) => ({
  type: "rate_limit_event",
  rate_limit_info: rateLimitInfo,
  session_id: "claude_1",
});

// Bentuk `rate_limit_info` sesuai skema yang diverifikasi parser arsip Fungu:
// `unifiedWindows.five_hour` / `seven_day` berisi `utilization` (0–1) + `resetsAt` (unix detik).
const twoWindows = {
  status: "allowed",
  unifiedWindows: {
    five_hour: { utilization: 0.423, resetsAt: 1767000000 },
    seven_day: { utilization: 1.234, resetsAt: 1767600000 },
  },
};

const lateQuota = {
  status: "allowed",
  unifiedWindows: {
    five_hour: { utilization: 0.9, resetsAt: 1767000000 },
    seven_day: { utilization: 0.5, resetsAt: 1767600000 },
  },
};

const feed = (child: FakeChild, lines: object[]): void => {
  child.stdout.emit("data", `${lines.map((line) => JSON.stringify(line)).join("\n")}\n`);
};

function createController() {
  const events: SessionEvent[] = [];
  const controller = createClaudeChatController({
    sessionId: "ses_1" as SessionId,
    workingDirectory: ".",
    traceContext,
    appendEvent: async (event) => {
      events.push(event);
    },
    readProjection: async () => ({}) as never,
    logger,
  });
  return { controller, events };
}

const modelCompletePayloads = (events: SessionEvent[]): Array<Record<string, unknown>> =>
  events
    .filter((event) => event.type === SessionEventType.ModelComplete)
    .map((event) => event.payload as Record<string, unknown>);

describe("claude subscription quota stream (rate_limit_event → ModelComplete)", () => {
  beforeEach(() => {
    spawned.length = 0;
  });

  it("attaches the latest quota to ModelComplete with clamped percents and ISO reset times", async () => {
    const { controller, events } = createController();
    await controller.admit("pertama", selection, undefined, { traceContext });
    const child = spawned[spawned.length - 1];

    feed(child, [quotaLine(twoWindows), resultLine]);
    await settle();

    const payloads = modelCompletePayloads(events);
    expect(payloads).toHaveLength(1);
    const quota = payloads[0].claudeQuota as {
      status: string;
      fiveHour: { usedPercent: number; resetAt: string | null };
      sevenDay: { usedPercent: number; resetAt: string | null };
      updatedAt: string;
    };
    expect(quota.status).toBe("allowed");
    // 0.423 → 42 (bulat), 1.234 → clamp 100; resetsAt unix detik → ISO.
    expect(quota.fiveHour).toEqual({
      usedPercent: 42,
      resetAt: new Date(1767000000 * 1000).toISOString(),
    });
    expect(quota.sevenDay).toEqual({
      usedPercent: 100,
      resetAt: new Date(1767600000 * 1000).toISOString(),
    });
    expect(() => new Date(quota.updatedAt).toISOString()).not.toThrow();
  });

  it("captures quota received between turns and emits it with the next ModelComplete", async () => {
    const { controller, events } = createController();
    await controller.admit("pertama", selection, undefined, { traceContext });
    let child = spawned[spawned.length - 1];
    feed(child, [quotaLine(twoWindows), resultLine]);
    await settle();

    // Di antara giliran tidak ada turn aktif; event kuota tetap harus tersimpan.
    child = spawned[spawned.length - 1];
    feed(child, [quotaLine(lateQuota)]);
    await settle();

    await controller.admit("kedua", selection, undefined, { traceContext });
    child = spawned[spawned.length - 1];
    feed(child, [resultLine]);
    await settle();

    const payloads = modelCompletePayloads(events);
    expect(payloads).toHaveLength(2);
    const quota = payloads[1].claudeQuota as { fiveHour: { usedPercent: number } };
    expect(quota.fiveHour.usedPercent).toBe(90);
  });

  it("keeps the previous quota when an event carries no recognizable window", async () => {
    const { controller, events } = createController();
    await controller.admit("pertama", selection, undefined, { traceContext });
    const child = spawned[spawned.length - 1];

    // Event pertama valid; event kedua tanpa `unifiedWindows` tidak boleh menghapus kuota.
    feed(child, [quotaLine(twoWindows), quotaLine({ status: "allowed" }), resultLine]);
    await settle();

    const payloads = modelCompletePayloads(events);
    expect(payloads).toHaveLength(1);
    const quota = payloads[0].claudeQuota as { fiveHour: unknown };
    expect(quota.fiveHour).toEqual({
      usedPercent: 42,
      resetAt: new Date(1767000000 * 1000).toISOString(),
    });
  });

  it("emits ModelComplete without claudeQuota when the CLI never sends a quota event", async () => {
    const { controller, events } = createController();
    await controller.admit("pertama", selection, undefined, { traceContext });
    const child = spawned[spawned.length - 1];

    feed(child, [resultLine]);
    await settle();

    const payloads = modelCompletePayloads(events);
    expect(payloads).toHaveLength(1);
    expect("claudeQuota" in payloads[0]).toBe(false);
  });
});
