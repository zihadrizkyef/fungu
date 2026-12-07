// Fungu: tes opener sesi anak milik host (docs/fungu/subagent-panel-claude.md, H3).
// Session store palsu berbasis Map; yang diuji hanya pembuatan record anak, idempotensi,
// penolakan saat induk belum ada, dan penerusan event ke appendEvent deps.
import { describe, expect, it } from "vitest";
import {
  SessionEventType,
  type CreateSessionInput,
  type ProjectId,
  type SessionEvent,
  type SessionId,
  type SessionInfo,
  type SessionStorePort,
  type TraceContext,
} from "@zcode/contracts";
import {
  createExternalChildSessionOpener,
  type ExternalChildSessionOpenerDeps,
} from "../src/app/externalChildSession.js";
import type {
  ExternalChildSessionHandle,
  ExternalChildSessionInput,
} from "../src/external-engine/index.js";

const parentSessionId = "sess_parent" as SessionId;
const childSessionId = "sess_subagent_tool_1" as SessionId;
const traceContext = { traceId: "trc_child" } as TraceContext;

const parentSession: SessionInfo = {
  id: parentSessionId,
  projectID: "proj_1" as ProjectId,
  workspaceID: undefined,
  taskType: "interactive",
  slug: "parent",
  directory: "/tmp/workspace",
  path: "/tmp/workspace/sessions/parent",
  title: "Induk",
  version: "1",
  permission: undefined,
  time: { created: 1, updated: 1 },
};

/** Session store palsu: cukup `getSession`/`createSession` sesuai SessionStorePort. */
class FakeSessionStore {
  readonly sessions = new Map<SessionId, SessionInfo>();
  readonly createCalls: CreateSessionInput[] = [];

  async getSession(sessionID: SessionId): Promise<SessionInfo | null> {
    return this.sessions.get(sessionID) ?? null;
  }

  async createSession(input: CreateSessionInput): Promise<SessionInfo> {
    this.createCalls.push(input);
    const info: SessionInfo = {
      ...input,
      taskType: input.taskType ?? "interactive",
      time: { created: 1, updated: 1 },
    };
    this.sessions.set(input.id, info);
    return info;
  }
}

interface Harness {
  store: FakeSessionStore;
  appended: Array<{ event: SessionEvent; traceContext: TraceContext }>;
  open: (input: ExternalChildSessionInput) => Promise<ExternalChildSessionHandle>;
}

function newHarness(options: { withParent?: boolean } = {}): Harness {
  const store = new FakeSessionStore();
  if (options.withParent !== false) {
    store.sessions.set(parentSessionId, parentSession);
  }
  const appended: Array<{ event: SessionEvent; traceContext: TraceContext }> = [];
  const deps: ExternalChildSessionOpenerDeps = {
    parentSessionId,
    sessionStore: store as unknown as SessionStorePort,
    appendEvent: async (event, trace) => {
      appended.push({ event, traceContext: trace });
    },
  };
  return {
    store,
    appended,
    open: createExternalChildSessionOpener(deps),
  };
}

const childInput = {
  childSessionId,
  parentToolCallId: "tool_1",
  agentType: "Explore",
  title: "Cari sesuatu",
  traceContext,
};

describe("createExternalChildSessionOpener", () => {
  it("membuat record anak subagent_child dengan induk dan lokasi induk", async () => {
    const harness = newHarness();

    const handle = await harness.open(childInput);

    expect(handle.sessionId).toBe(childSessionId);
    expect(harness.store.createCalls).toHaveLength(1);
    const created = harness.store.sessions.get(childSessionId);
    expect(created).toMatchObject({
      id: childSessionId,
      taskType: "subagent_child",
      parentID: parentSessionId,
      projectID: parentSession.projectID,
      directory: parentSession.directory,
      path: parentSession.path,
      title: childInput.title,
    });
  });

  it("panggilan kedua dengan id anak yang sama tidak membuat record lagi", async () => {
    const harness = newHarness();

    await harness.open(childInput);
    const again = await harness.open(childInput);

    expect(again.sessionId).toBe(childSessionId);
    expect(harness.store.createCalls).toHaveLength(1);
  });

  it("menolak bila sesi induk belum tersimpan", async () => {
    const harness = newHarness({ withParent: false });

    await expect(harness.open(childInput)).rejects.toThrow("parent session not persisted");
    expect(harness.store.createCalls).toHaveLength(0);
  });

  it("handle.appendEvent meneruskan event apa adanya ke appendEvent deps", async () => {
    const harness = newHarness();
    const handle = await harness.open(childInput);
    const event = {
      type: SessionEventType.ModelStreaming,
      sessionId: childSessionId,
      payload: { delta: "halo" },
    } as unknown as SessionEvent;

    await handle.appendEvent(event, traceContext);

    expect(harness.appended).toHaveLength(1);
    expect(harness.appended[0]?.event).toBe(event);
    expect(harness.appended[0]?.traceContext).toBe(traceContext);
  });
});
