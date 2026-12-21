// Fungu: batas auto-compact mesin luar (docs/fungu/batas-auto-compact.md). Claude lewat env proses;
// lapisan ACP memicu `compactCommand` dari `usage_update`. Tidak ada proses nyata.
import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import type { Logger, SessionEvent, SessionId, TraceContext } from "@zcode/contracts";
import { ClaudeChatSession } from "../src/claude-cli-runtime/claudeChatSession.js";
import { createOpencodeController } from "../src/opencode-acp-runtime/controller.js";
import { FREE_MODEL, standardPeer, type FakePeer } from "./opencode-acp-fake-peer.js";

const spawnEnvs: NodeJS.ProcessEnv[] = [];

vi.mock("node:child_process", () => ({
  spawn: vi.fn((_command: string, _args: string[], options: { env: NodeJS.ProcessEnv }) => {
    spawnEnvs.push(options.env);
    const stream = () => Object.assign(new EventEmitter(), { setEncoding: () => undefined });
    return Object.assign(new EventEmitter(), {
      stdout: stream(),
      stderr: stream(),
      stdin: { write: () => true, end: () => undefined, on: () => undefined },
      pid: 4242,
      exitCode: null,
      kill: () => true,
    });
  }),
}));

const traceContext = { traceId: "trc_1" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;

const host = {
  sessionId: "ses_ac_1" as SessionId,
  workingDirectory: process.cwd(),
  traceContext,
  readProjection: async () => ({}) as never,
  logger,
};

describe("Claude CLI: auto-compact window", () => {
  const spawnEnv = (autoCompactTokens?: number): NodeJS.ProcessEnv => {
    new ClaudeChatSession({
      ...host,
      model: "haiku",
      appendEvent: async () => undefined,
      env: { PATH: "x", CLAUDE_CODE_AUTO_COMPACT_WINDOW: "999999" },
      ...(autoCompactTokens ? { autoCompactTokens } : {}),
    });
    return spawnEnvs.at(-1)!;
  };

  it("passes the user's limit to the process and drops inherited values", () => {
    expect(spawnEnv(400_000).CLAUDE_CODE_AUTO_COMPACT_WINDOW).toBe("400000");
    expect(spawnEnv().CLAUDE_CODE_AUTO_COMPACT_WINDOW).toBeUndefined();
  });
});

/** Agen yang melaporkan `used` setelah tiap prompt, seperti opencode. */
function reportingPeer(used: number): FakePeer {
  return standardPeer({
    "session/prompt": (p, m) => {
      const sid = String(m.params?.sessionId);
      const [block] = m.params?.prompt as { text: string }[];
      const compacting = block?.text === "/compact";
      p.update(sid, {
        sessionUpdate: "agent_message_chunk",
        messageId: "msg_1",
        content: { type: "text", text: compacting ? "ringkasan" : "jawab" },
      });
      p.update(sid, { sessionUpdate: "usage_update", used: compacting ? 1_000 : used });
      p.reply(m, { stopReason: "end_turn" });
    },
  });
}

async function runTwoPrompts(used: number, autoCompactTokens?: number) {
  const peer = reportingPeer(used);
  const events: SessionEvent[] = [];
  const controller = createOpencodeController(
    {
      ...host,
      appendEvent: async (event) => {
        events.push(event);
      },
      ...(autoCompactTokens ? { autoCompactTokens } : {}),
    },
    { start: peer.start },
  );
  for (const input of ["satu", "dua"]) {
    const receipt = await controller.admit(
      input,
      { providerId: "opencode-acp", modelId: FREE_MODEL },
      undefined,
      { traceContext },
    );
    if (receipt.kind === "started") await receipt.completion;
  }
  await controller.close();
  const prompts = peer.received
    .filter((m) => m.method === "session/prompt")
    .map((m) => (m.params?.prompt as { text: string }[])[0]?.text);
  return { prompts, events };
}

describe("ACP: compaction before the next prompt", () => {
  it("sends the compact command once usage reaches the limit, outside the transcript", async () => {
    const { prompts, events } = await runTwoPrompts(450_000, 400_000);
    expect(prompts).toEqual(["satu", "/compact", "dua"]);
    expect(JSON.stringify(events)).not.toContain("ringkasan");
  });

  it("leaves the session alone below the limit or without a limit", async () => {
    expect((await runTwoPrompts(399_999, 400_000)).prompts).toEqual(["satu", "dua"]);
    expect((await runTwoPrompts(900_000)).prompts).toEqual(["satu", "dua"]);
  });
});
