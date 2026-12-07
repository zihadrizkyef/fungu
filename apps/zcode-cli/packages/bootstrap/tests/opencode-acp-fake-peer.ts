// Fungu: fake `opencode acp` peer for the opencode runtime tests (docs/fungu/opencode-subscription.md).
// It speaks ACP JSON-RPC through the same AcpClient the engine uses, with no real process.
// Mirrors opencode v2.4.3 (T0): three config options (`model`, `effort`, `mode`) and
// `session/set_config_option` answers with the full, updated `configOptions`.
import { AcpClient } from "@zcode/shared/opencode";
import type { OpencodeAcpProcess, StartOpencodeAcpOptions } from "@zcode/shared/opencode/node";

export interface RpcMessage {
  jsonrpc: "2.0";
  id?: number | string;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: { code: number; message: string };
}

export const FREE_MODEL = "opencode/mimo-v2.6-flash-free";
export const PAID_MODEL = "opencode/gpt-5.5";

export const CONFIG_OPTIONS = [
  {
    id: "model",
    category: "model",
    type: "select",
    currentValue: "opencode-go/beam-contributor",
    options: [
      { value: "opencode-go/beam-contributor", name: "opencode-go/Beam Contributor" },
      { value: PAID_MODEL, name: "opencode/GPT-5.5" },
      { value: "opencode/big-pickle", name: "opencode/Big Pickle" },
      { value: FREE_MODEL, name: "opencode/MiMo-V2.6-Flash Free" },
    ],
  },
  {
    id: "effort",
    category: "thought_level",
    type: "select",
    currentValue: "default",
    options: [
      { value: "default", name: "Default" },
      { value: "low", name: "Low" },
      { value: "high", name: "High" },
    ],
  },
  {
    id: "mode",
    category: "mode",
    type: "select",
    currentValue: "build",
    options: [
      { value: "build", name: "Build" },
      { value: "plan", name: "Plan" },
    ],
  },
];

/** v2.4.3 `session/set_config_option`: the response carries the updated `configOptions`. */
export function applyConfigOption(
  configId: string,
  value: string,
  options: typeof CONFIG_OPTIONS = CONFIG_OPTIONS,
) {
  return options.map((option) =>
    option.id === configId ? { ...option, currentValue: value } : option,
  );
}

/** The three options opencode v2.4.3 offers on `session/request_permission` (T0). */
export const PERMISSION_OPTIONS = [
  { optionId: "once", kind: "allow_once", name: "Allow once" },
  { optionId: "always", kind: "allow_always", name: "Always allow" },
  { optionId: "reject", kind: "reject_once", name: "Reject" },
];

/** v2.4.3 `session/load` replays the history as `session/update` before its result (T0). */
export const REPLAYED_QUESTION = "pertanyaan lama";
export const REPLAYED_ANSWER = "jawaban lama";

export function replayHistory(peer: FakePeer, sessionId: string): void {
  peer.update(sessionId, {
    sessionUpdate: "user_message_chunk",
    messageId: "msg_old_u",
    content: { type: "text", text: REPLAYED_QUESTION },
  });
  peer.update(sessionId, {
    sessionUpdate: "agent_message_chunk",
    messageId: "msg_old_a",
    content: { type: "text", text: REPLAYED_ANSWER },
  });
}

/** One `session/request_permission` params object; defaults to an edit (write) tool call. */export function permissionParams(
  sessionId: string,
  toolCall: Record<string, unknown> = {
    toolCallId: "call_w",
    title: "out.txt",
    kind: "edit",
    status: "pending",
    locations: [{ path: "out.txt" }],
    rawInput: { path: "out.txt", content: "x" },
    content: [{ type: "diff", path: "out.txt", oldText: "", newText: "x" }],
  },
): Record<string, unknown> {
  return { sessionId, toolCall, options: PERMISSION_OPTIONS };
}

type Handler = (peer: FakePeer, message: RpcMessage) => void | Promise<void>;

/** A scripted agent. `received` records every client -> agent message in order. */
export class FakePeer {
  readonly received: RpcMessage[] = [];
  readonly spawns: StartOpencodeAcpOptions[] = [];
  client: AcpClient | null = null;
  killed = 0;
  private readonly answers = new Map<number | string, (message: RpcMessage) => void>();
  private nextAgentRequestId = 1000;
  private exitResolve: ((value: { error: string | null }) => void) | null = null;
  alive = false;

  constructor(readonly handlers: Record<string, Handler> = {}) {}

  /** Handler for a client -> agent method; default replies are provided for the handshake. */
  on(method: string, handler: Handler): void {
    this.handlers[method] = handler;
  }

  reply(message: RpcMessage, result: unknown): void {
    this.push({ jsonrpc: "2.0", id: message.id, result });
  }

  fail(message: RpcMessage, code: number, text: string): void {
    this.push({ jsonrpc: "2.0", id: message.id, error: { code, message: text } });
  }

  update(sessionId: string, update: Record<string, unknown>): void {
    this.push({ jsonrpc: "2.0", method: "session/update", params: { sessionId, update } });
  }

  /** Mengirim satu notifikasi apa adanya (method + params), mis. `opencode/session/child_update`. */
  notify(method: string, params: Record<string, unknown>): void {
    this.push({ jsonrpc: "2.0", method, params });
  }

  /** Agent -> client request; resolves with the client's response message. */
  ask(method: string, params: Record<string, unknown>): Promise<RpcMessage> {
    const id = this.nextAgentRequestId++;
    return new Promise((resolve) => {
      this.answers.set(id, resolve);
      this.push({ jsonrpc: "2.0", id, method, params });
    });
  }

  exit(error: string | null): void {
    this.alive = false;
    this.exitResolve?.({ error });
  }

  private push(message: RpcMessage): void {
    this.client?.push(`${JSON.stringify(message)}\n`);
  }

  methods(): string[] {
    return this.received.flatMap((m) => (m.method ? [m.method] : []));
  }

  /** The seam passed as `OpencodeSessionOptions.start`. */
  readonly start = async (options: StartOpencodeAcpOptions): Promise<OpencodeAcpProcess> => {
    this.spawns.push(options);
    this.alive = true;
    const exited = new Promise<{ error: string | null }>((resolve) => {
      this.exitResolve = resolve;
    });
    const client = new AcpClient({
      write: (line) => {
        const message = JSON.parse(line) as RpcMessage;
        this.received.push(message);
        if (message.method === undefined && message.id !== undefined) {
          const answer = this.answers.get(message.id);
          this.answers.delete(message.id);
          answer?.(message);
          return;
        }
        const handler = this.handlers[message.method ?? ""];
        // Deliver asynchronously like a real pipe so the client can register its request first.
        queueMicrotask(() => void handler?.(this, message));
      },
      onNotification: options.onNotification,
      onRequest: options.onRequest,
    });
    this.client = client;
    const peer = this;
    void exited.then(({ error }) => client.close(new Error(error ?? "opencode process stopped")));
    return {
      client,
      exited,
      get alive() {
        return peer.alive;
      },
      kill: () => {
        peer.killed += 1;
        peer.exit(null);
      },
    };
  };
}

/** Handshake handlers: initialize, session/new, session/load, set_config_option. Prompt is per test. */
export function standardPeer(overrides: Record<string, Handler> = {}): FakePeer {
  const peer = new FakePeer({
    initialize: (p, m) => p.reply(m, { protocolVersion: 1, agentCapabilities: { loadSession: true } }),
    "session/new": (p, m) =>
      p.reply(m, { sessionId: "ses_fake1", configOptions: CONFIG_OPTIONS }),
    // v2.4.3 keeps the stored model and answers with the `model` + `mode` options (T0).
    "session/load": (p, m) => p.reply(m, { configOptions: CONFIG_OPTIONS }),
    "session/set_config_option": (p, m) =>
      p.reply(m, {
        configOptions: applyConfigOption(
          String(m.params?.configId),
          String(m.params?.value),
        ),
      }),
    ...overrides,
  });
  return peer;
}
