// Fungu: card izin Claude menawarkan "Allow and switch to …" dan mode sesi ikut berubah
// (docs/fungu/claude-subscription.md §4). Masuk bypassPermissions tidak sah mid-session, jadi
// selama proses belum di-spawn ulang dengan flag, izin berikutnya dijawab allow otomatis.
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

const traceContext = { traceId: "trc_grant" } as TraceContext;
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
    readProjection: async () => ({ mode: "build", planEnabled: false }) as never,
    logger,
  });
  const child = spawned[spawned.length - 1];
  return { session, events, child };
}

const isAllowLineFor = (child: FakeChild, requestId: string): boolean =>
  child.stdin.lines.some(
    (line) => line.includes(`"${requestId}"`) && line.includes('"behavior":"allow"'),
  );

describe("claude chat permission grant", () => {
  beforeEach(() => {
    spawned.length = 0;
  });

  it("can_use_tool menawarkan mode switch (fullAccessSupported)", async () => {
    const { session, events, child } = createSession();
    session.admitPrompt("ubah berkas", { traceContext });
    await settle();

    feed(child, [canUseToolLine("req_1", "toolu_1")]);
    await settle();

    const requested = events.find(
      (event) => event.type === SessionEventType.PermissionRequested,
    );
    expect(requested).toBeDefined();
    expect((requested!.payload as { fullAccessSupported?: boolean }).fullAccessSupported).toBe(
      true,
    );
  });

  it("allow and switch to Full access: izin jalan, mode sesi jadi yolo, izin berikutnya auto-allow", async () => {
    const { session, events, child } = createSession();
    session.admitPrompt("ubah berkas", { traceContext });
    await settle();

    feed(child, [canUseToolLine("req_1", "toolu_1")]);
    await settle();
    expect(resolveClaudeInteraction("claude:req_1", { optionId: "fullAccess" })).toBe(true);
    await settle();

    expect(isAllowLineFor(child, "req_1")).toBe(true);
    const modeChange = events.find(
      (event) => event.type === SessionEventType.SessionModeChanged,
    );
    expect(modeChange).toBeDefined();
    expect(modeChange!.payload).toMatchObject({
      mode: "yolo",
      source: "command",
      permissionGrant: { interactionId: "claude:req_1", queueItemIds: [] },
    });
    expect(session.desiredPermissionMode).toBe("bypassPermissions");

    // Proses belum di-spawn ulang, tapi izin berikutnya di giliran yang sama tidak boleh
    // memunculkan card lagi.
    feed(child, [canUseToolLine("req_2", "toolu_2")]);
    await settle();
    expect(
      events.filter((event) => event.type === SessionEventType.PermissionRequested),
    ).toHaveLength(1);
    expect(isAllowLineFor(child, "req_2")).toBe(true);
  });

  it("allow and switch to Guarded tetap interaktif untuk izin berikutnya", async () => {
    const { session, events, child } = createSession();
    session.admitPrompt("ubah berkas", { traceContext });
    await settle();

    feed(child, [canUseToolLine("req_1", "toolu_1")]);
    await settle();
    expect(resolveClaudeInteraction("claude:req_1", { optionId: "allowAndSwitchGuarded" })).toBe(
      true,
    );
    await settle();

    expect(isAllowLineFor(child, "req_1")).toBe(true);
    const modeChange = events.find(
      (event) => event.type === SessionEventType.SessionModeChanged,
    );
    expect(modeChange!.payload).toMatchObject({ mode: "guarded", source: "command" });
    // Guarded = `auto`: sesi tetap interaktif untuk aksi yang ditahan classifier risiko,
    // tapi bukan `acceptEdits` (yang juga menanyakan perintah shell rutin).
    expect(session.desiredPermissionMode).toBe("auto");

    feed(child, [canUseToolLine("req_2", "toolu_2")]);
    await settle();
    expect(
      events.filter((event) => event.type === SessionEventType.PermissionRequested),
    ).toHaveLength(2);
  });

  it("pindah ke Full access saat card tampil menjawab izin itu otomatis", async () => {
    const { session, events, child } = createSession();
    session.admitPrompt("ubah berkas", { traceContext });
    await settle();

    feed(child, [canUseToolLine("req_1", "toolu_1")]);
    await settle();
    expect(
      events.filter((event) => event.type === SessionEventType.PermissionRequested),
    ).toHaveLength(1);

    // Jalur chip mode: controller memanggil setDesiredPermissionMode("bypassPermissions").
    session.setDesiredPermissionMode("bypassPermissions");
    await settle();

    expect(isAllowLineFor(child, "req_1")).toBe(true);
    expect(
      events.filter((event) => event.type === SessionEventType.PermissionResolved),
    ).toHaveLength(1);
  });
});
