// Fungu: model sesi Claude harus bertahan setelah restart (docs/fungu/claude-subscription.md).
// Regresi: entry `runtime/model_selection` tetap berisi model default (mis. DeepSeek) karena
// giliran Claude melewati runtime ZCode, sehingga chat Claude terbuka dengan model default.
import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import type { ChildProcess } from "node:child_process";
import {
  SESSION_ENTRY_MODEL_SELECTION,
  type Logger,
  type SessionEntryInfo,
  type SessionId,
  type SessionStorePort,
  type TraceContext,
} from "@zcode/contracts";
import { CLAUDE_CLI_PROVIDER_ID } from "@zcode/shared/claude-cli";
import { ClaudeChatSession } from "../src/claude-cli-runtime/claudeChatSession.js";
import { writeClaudeModelSelection } from "../src/claude-cli-runtime/sessionResume.js";

class FakeChild extends EventEmitter {
  readonly stdout = new EventEmitter();
  readonly stderr = new EventEmitter();
  readonly stdin = { write: () => undefined, end: () => undefined, on: () => undefined };
  pid = 4243;
  exitCode = null as number | null;
  kill(): boolean {
    return true;
  }
}

const spawned: FakeChild[] = [];

vi.mock("node:child_process", () => ({
  spawn: vi.fn(() => {
    const child = new FakeChild();
    (child.stdout as unknown as { setEncoding(): void }).setEncoding = () => undefined;
    (child.stderr as unknown as { setEncoding(): void }).setEncoding = () => undefined;
    spawned.push(child);
    return child as unknown as ChildProcess;
  }),
}));

const traceContext = { traceId: "trc_model_persist" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;
const sessionId = "ses_model_persist" as SessionId;

const settle = async (): Promise<void> => {
  for (let i = 0; i < 12; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 4));
  }
};

const createStore = () => {
  const entries: SessionEntryInfo[] = [];
  const store = {
    saveSessionEntry: async (entry: SessionEntryInfo) => {
      entries.push(entry);
    },
    saveMessage: async () => undefined,
    savePart: async () => undefined,
  } as unknown as SessionStorePort;
  return { entries, store };
};

describe("Claude model selection persistence", () => {
  it("writes the Claude model into the session model entry", async () => {
    const { entries, store } = createStore();
    await writeClaudeModelSelection(store, sessionId, { modelId: "opus", effort: "high" });

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      id: `${sessionId}:runtime-model-selection`,
      type: SESSION_ENTRY_MODEL_SELECTION,
      touchSession: false,
      data: {
        providerId: CLAUDE_CLI_PROVIDER_ID,
        modelId: "opus",
        options: { reasoningLevel: "high" },
      },
    });
  });

  it("omits options when no effort is set", async () => {
    const { entries, store } = createStore();
    await writeClaudeModelSelection(store, sessionId, { modelId: "haiku", effort: null });

    expect(entries[0]?.data).toEqual({ providerId: CLAUDE_CLI_PROVIDER_ID, modelId: "haiku" });
  });

  it("persists the selection when a Claude turn starts", async () => {
    const { entries, store } = createStore();
    const session = new ClaudeChatSession({
      sessionId,
      workingDirectory: ".",
      model: "sonnet",
      effort: "medium",
      traceContext,
      appendEvent: async () => undefined,
      readProjection: async () => ({}) as never,
      sessionStore: store,
      logger,
    });
    session.admitPrompt("halo", { traceContext, model: "opus", effort: "high" });
    await settle();

    const modelEntries = entries.filter((entry) => entry.type === SESSION_ENTRY_MODEL_SELECTION);
    expect(modelEntries.at(-1)?.data).toEqual({
      providerId: CLAUDE_CLI_PROVIDER_ID,
      modelId: "opus",
      options: { reasoningLevel: "high" },
    });
  });
});
