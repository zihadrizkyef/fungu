// Fungu: model sesi opencode harus bertahan setelah restart (docs/fungu/opencode-subscription.md).
// Regresi: entry `runtime/model_selection` tetap berisi model default sesi (mis. DeepSeek) karena
// giliran opencode melewati runtime ZCode, sehingga chat terbuka ulang dengan model default.
import { describe, expect, it } from "vitest";
import {
  SESSION_ENTRY_MODEL_SELECTION,
  type Logger,
  type SessionEntryInfo,
  type SessionId,
  type SessionStorePort,
  type TraceContext,
} from "@zcode/contracts";
import { OPENCODE_PROVIDER_ID } from "@zcode/shared/opencode";
import { OpencodeAcpSession } from "../src/opencode-acp-runtime/opencodeSession.js";
import { writeOpencodeModelSelection } from "../src/opencode-acp-runtime/sessionResume.js";
import {
  FREE_MODEL,
  standardPeer,
  type FakePeer,
  type RpcMessage,
} from "./opencode-acp-fake-peer.js";

const traceContext = { traceId: "trc_opencode_model_persist" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;
const sessionId = "ses_opencode_model_persist" as SessionId;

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

const answering = (p: FakePeer, m: RpcMessage): void => {
  p.reply(m, {
    stopReason: "end_turn",
    usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2, cachedReadTokens: 0 },
  });
};

describe("opencode model selection persistence", () => {
  it("writes the opencode selection into the session model entry", async () => {
    const { entries, store } = createStore();
    await writeOpencodeModelSelection(store, sessionId, FREE_MODEL);

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      id: `${sessionId}:runtime-model-selection`,
      type: SESSION_ENTRY_MODEL_SELECTION,
      touchSession: false,
      data: { providerId: OPENCODE_PROVIDER_ID, modelId: FREE_MODEL },
    });
  });

  it("persists the selection when an opencode turn starts", async () => {
    const { entries, store } = createStore();
    const peer = standardPeer({ "session/prompt": answering });
    const session = new OpencodeAcpSession({
      sessionId,
      workingDirectory: process.cwd(),
      start: peer.start,
      traceContext,
      appendEvent: async () => undefined,
      readProjection: async () => ({}) as never,
      sessionStore: store,
      logger,
    });

    const receipt = session.admitPrompt("halo", { traceContext, model: FREE_MODEL });
    expect(receipt.kind).toBe("started");
    if (receipt.kind === "started") await receipt.completion;

    const modelEntries = entries.filter((entry) => entry.type === SESSION_ENTRY_MODEL_SELECTION);
    expect(modelEntries.at(-1)?.data).toEqual({
      providerId: OPENCODE_PROVIDER_ID,
      modelId: FREE_MODEL,
    });
  });
});
