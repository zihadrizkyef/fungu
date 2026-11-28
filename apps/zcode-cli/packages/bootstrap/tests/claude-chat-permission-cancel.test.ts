// Fungu: permission menggantung saat turn Claude berakhir (docs/fungu/claude-subscription.md §4).
// can_use_tool tiba sebelum blok tool_use di-stream, jadi interaksi izin bisa ada tanpa tool row.
// Turn-end dulu hanya melepas responder sehingga dialog izin macet; kini turn-end mengirim
// PermissionDenied lewat handle cancel agar projection menghapus pendingInteractions.
import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  SessionEventType,
  type SessionEvent,
  type SessionId,
  type TraceContext,
} from "@zcode/contracts";
import type { Logger } from "@zcode/contracts";
import { ClaudeChatSession } from "../src/claude-cli-runtime/claudeChatSession.js";
import { resolveClaudeInteraction } from "../src/claude-cli-runtime/interactionBridge.js";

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

const traceContext = { traceId: "trc_perm" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;

const settle = async (): Promise<void> => {
  for (let i = 0; i < 12; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 4));
  }
};

const resultLine = {
  type: "result",
  subtype: "error_during_execution",
  is_error: false,
  result: "",
  session_id: "claude_1",
  total_cost_usd: 0,
  usage: { input_tokens: 1, output_tokens: 2 },
};

const canUseToolLine = (requestId: string, toolUseId: string) => ({
  type: "control_request",
  request_id: requestId,
  request: {
    subtype: "can_use_tool",
    tool_name: "Edit",
    tool_use_id: toolUseId,
    input: { file_path: "a.ts" },
    permission_suggestions: [],
  },
});

const feed = (child: FakeChild, lines: object[]): void => {
  child.stdout.emit("data", `${lines.map((line) => JSON.stringify(line)).join("\n")}\n`);
};

function createSession() {
  const events: SessionEvent[] = [];
  const session = new ClaudeChatSession({
    sessionId: "ses_1" as SessionId,
    workingDirectory: ".",
    model: "haiku",
    traceContext,
    appendEvent: async (event) => {
      events.push(event);
    },
    readProjection: async () => ({}) as never,
    logger,
  });
  const child = spawned[spawned.length - 1];
  return { session, events, child };
}

const eventTypes = (events: SessionEvent[]): string[] => events.map((event) => event.type);

describe("claude chat permission cancel at turn end", () => {
  beforeEach(() => {
    spawned.length = 0;
  });

  it("turn berakhir dengan izin belum dijawab → PermissionDenied terkirim sebelum TurnComplete", async () => {
    const { session, events, child } = createSession();
    session.admitPrompt("cek tray", { traceContext });
    await settle();

    feed(child, [canUseToolLine("req_perm_1", "toolu_1")]);
    await settle();
    expect(events.some((event) => event.type === SessionEventType.PermissionRequested)).toBe(true);

    feed(child, [resultLine]);
    await settle();

    // Turn selesai: interaksi menggantung di-settle sebagai denied, responder-nya hilang.
    const deniedIndex = eventTypes(events).lastIndexOf(SessionEventType.PermissionDenied);
    const turnCompleteIndex = eventTypes(events).lastIndexOf(SessionEventType.TurnComplete);
    expect(deniedIndex).toBeGreaterThan(-1);
    expect(deniedIndex).toBeLessThan(turnCompleteIndex);
    const denied = events[deniedIndex].payload as { toolCallId: string; reason: string };
    expect(denied.toolCallId).toBe("tool_toolu_1");
    expect(resolveClaudeInteraction("claude:req_perm_1", { optionId: "allowOnce" })).toBe(false);
    // CLI tetap menerima balasan deny agar tidak menunggu selamanya.
    expect(
      child.stdin.lines.some(
        (line) => line.includes('"req_perm_1"') && line.includes('"behavior":"deny"'),
      ),
    ).toBe(true);
  });

  it("izin yang sudah dijawab tidak di-denied ulang saat turn berakhir", async () => {
    const { session, events, child } = createSession();
    session.admitPrompt("cek tray", { traceContext });
    await settle();

    feed(child, [canUseToolLine("req_perm_1", "toolu_1")]);
    await settle();
    expect(resolveClaudeInteraction("claude:req_perm_1", { optionId: "allowOnce" })).toBe(true);
    await settle();
    const resolved = events.filter((event) => event.type === SessionEventType.PermissionResolved);
    expect(resolved).toHaveLength(1);

    feed(child, [resultLine]);
    await settle();

    expect(events.some((event) => event.type === SessionEventType.PermissionDenied)).toBe(false);
    expect(eventTypes(events).lastIndexOf(SessionEventType.TurnComplete)).toBeGreaterThan(-1);
  });
});
