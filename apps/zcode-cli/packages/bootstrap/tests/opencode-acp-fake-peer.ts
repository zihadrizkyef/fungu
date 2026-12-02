// Fungu: fake `opencode acp` peer for the opencode runtime tests (docs/fungu/opencode-subscription.md).
// It speaks ACP JSON-RPC through the same AcpClient the engine uses, with no real process.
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

/** Handshake handlers: initialize, session/new, set_config_option. Prompt behavior is per test. */
export function standardPeer(overrides: Record<string, Handler> = {}): FakePeer {
  const peer = new FakePeer({
    initialize: (p, m) => p.reply(m, { protocolVersion: 1, agentCapabilities: { loadSession: true } }),
    "session/new": (p, m) => p.reply(m, { sessionId: "ses_fake1", configOptions: CONFIG_OPTIONS }),
    "session/load": (p, m) => {
      // opencode replays history before the result; the engine must not turn it into events.
      p.update(String(m.params?.sessionId), {
        sessionUpdate: "user_message_chunk",
        content: { type: "text", text: "old question" },
      });
      p.update(String(m.params?.sessionId), {
        sessionUpdate: "agent_message_chunk",
        messageId: "old",
        content: { type: "text", text: "old answer" },
      });
      p.reply(m, { configOptions: CONFIG_OPTIONS });
    },
    "session/set_config_option": (p, m) => p.reply(m, { configOptions: CONFIG_OPTIONS }),
    ...overrides,
  });
  return peer;
}
