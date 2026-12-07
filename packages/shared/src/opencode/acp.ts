/**
 * Transport-agnostic ACP (Agent Client Protocol) JSON-RPC 2.0 client for `opencode acp`:
 * newline-delimited messages. It performs no IO itself: the owner feeds stdout chunks in with
 * `push` and supplies a `write` function, so the same client runs against a real process or a
 * fake peer in tests.
 */

/** JSON-RPC error carried by a failed request (agent -> client) or thrown by a request handler. */
export class AcpRpcError extends Error {
  constructor(
    readonly code: number,
    message: string,
    readonly data?: unknown,
  ) {
    super(message);
    this.name = "AcpRpcError";
  }
}

export interface AcpClientOptions {
  /** Writes one complete JSON line (already newline-terminated). */
  write(line: string): void;
  /** Agent -> client notification (`session/update`). Called synchronously, in stream order. */
  onNotification(method: string, params: unknown): void;
  /** Agent -> client request (`session/request_permission`). Throw `AcpRpcError` to refuse. */
  onRequest(method: string, params: unknown): Promise<unknown>;
}

interface Pending {
  method: string;
  resolve(value: unknown): void;
  reject(error: unknown): void;
  timer: ReturnType<typeof setTimeout> | null;
}

/** JSON-RPC "method not found"; answered for every agent request Fungu does not support. */
export const ACP_METHOD_NOT_FOUND = -32601;

export class AcpClient {
  private nextId = 1;
  private held = "";
  private closed: Error | null = null;
  private readonly pending = new Map<number, Pending>();

  constructor(private readonly options: AcpClientOptions) {}

  /** Feeds a stdout chunk; complete lines are dispatched in order. */
  push(chunk: string): void {
    const parts = (this.held + chunk).split("\n");
    this.held = parts.pop() ?? "";
    for (const part of parts) {
      const line = part.endsWith("\r") ? part.slice(0, -1) : part;
      if (line.trim() !== "") this.dispatch(line);
    }
  }

  request<T = unknown>(method: string, params: unknown, timeoutMs?: number): Promise<T> {
    if (this.closed) return Promise.reject(this.closed);
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer =
        timeoutMs === undefined
          ? null
          : setTimeout(() => {
              this.pending.delete(id);
              reject(new Error(`ACP request timed out: ${method}`));
            }, timeoutMs);
      this.pending.set(id, { method, resolve: resolve as (v: unknown) => void, reject, timer });
      this.options.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
  }

  notify(method: string, params: unknown): void {
    if (this.closed) return;
    this.options.write(`${JSON.stringify({ jsonrpc: "2.0", method, params })}\n`);
  }

  /** The transport ended: every pending request fails with `error`; later requests fail fast. */
  close(error: Error): void {
    if (this.closed) return;
    this.closed = error;
    for (const [id, entry] of this.pending) {
      if (entry.timer) clearTimeout(entry.timer);
      this.pending.delete(id);
      entry.reject(error);
    }
  }

  private dispatch(line: string): void {
    let message: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(line);
      if (typeof parsed !== "object" || parsed === null) return;
      message = parsed as Record<string, unknown>;
    } catch {
      return;
    }
    const method = typeof message.method === "string" ? message.method : null;
    const id = message.id;
    if (method !== null && (typeof id === "number" || typeof id === "string")) {
      void this.answerRequest(id, method, message.params);
      return;
    }
    if (method !== null) {
      this.options.onNotification(method, message.params);
      return;
    }
    if (typeof id === "number") this.settle(id, message);
  }

  private settle(id: number, message: Record<string, unknown>): void {
    const entry = this.pending.get(id);
    if (!entry) return;
    this.pending.delete(id);
    if (entry.timer) clearTimeout(entry.timer);
    const error = message.error;
    if (typeof error === "object" && error !== null) {
      const e = error as { code?: unknown; message?: unknown; data?: unknown };
      entry.reject(
        new AcpRpcError(
          typeof e.code === "number" ? e.code : -32000,
          typeof e.message === "string" ? e.message : `ACP error in ${entry.method}`,
          e.data,
        ),
      );
      return;
    }
    entry.resolve(message.result);
  }

  private async answerRequest(id: number | string, method: string, params: unknown): Promise<void> {
    try {
      const result = await this.options.onRequest(method, params);
      this.options.write(`${JSON.stringify({ jsonrpc: "2.0", id, result: result ?? null })}\n`);
    } catch (cause) {
      const error =
        cause instanceof AcpRpcError
          ? { code: cause.code, message: cause.message }
          : { code: ACP_METHOD_NOT_FOUND, message: `Unsupported request: ${method}` };
      this.options.write(`${JSON.stringify({ jsonrpc: "2.0", id, error })}\n`);
    }
  }
}

// Fungu: kapabilitas klien untuk meminta isi subagent dikirim live lewat ACP
// (docs/fungu/subagent-panel-claude.md, bagian opencode).
export const OPENCODE_CHILD_SESSION_UPDATES = "opencode/child-session-updates";
/** Nama notifikasi kanal anak opencode; beda dari `session/update` milik sesi induk. */
export const OPENCODE_CHILD_UPDATE_METHOD = "opencode/session/child_update";

/** `initialize` parameters Fungu sends: no fs/terminal capabilities, opencode uses its own. */
export const ACP_INITIALIZE_PARAMS = {
  protocolVersion: 1,
  clientCapabilities: {
    fs: { readTextFile: false, writeTextFile: false },
    terminal: false,
    // Fungu: minta isi subagent dikirim live (docs/fungu/subagent-panel-claude.md, opencode).
    _meta: { [OPENCODE_CHILD_SESSION_UPDATES]: true },
  },
  clientInfo: { name: "fungu", version: "1" },
} as const;

/** Satu notifikasi `opencode/session/child_update` yang sudah divalidasi bentuknya. */
export interface OpencodeChildUpdate {
  childSessionId: string;
  parentSessionId: string;
  depth: number;
  title: string;
  kind: "status" | "update";
  /** Ada bila kind = status. */
  status?: string;
  /** Ada bila kind = update (bentuk ACP SessionUpdate). */
  update?: Record<string, unknown>;
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** `null` bila params tidak valid (field wajib hilang atau type tak dikenal). */
export function parseOpencodeChildUpdate(params: unknown): OpencodeChildUpdate | null {
  if (typeof params !== "object" || params === null) return null;
  const record = params as Record<string, unknown>;
  const { childSessionId, parentSessionId, type } = record;
  if (!nonEmptyString(childSessionId) || !nonEmptyString(parentSessionId)) return null;
  if (type !== "status" && type !== "update") return null;
  const result: OpencodeChildUpdate = {
    childSessionId,
    parentSessionId,
    depth: typeof record.depth === "number" ? record.depth : 1,
    title: typeof record.title === "string" ? record.title : "",
    kind: type,
  };
  if (type === "status") {
    if (typeof record.status === "string") result.status = record.status;
  } else if (typeof record.update === "object" && record.update !== null) {
    result.update = record.update as Record<string, unknown>;
  }
  return result;
}

/** Attachment as the engine receives it (shape of core `TurnAttachment`, fields used only). */
export interface AcpPromptAttachment {
  type?: string;
  path?: string;
  content?: string;
  filename?: string;
  mimeType?: string;
}

/**
 * `session/prompt` blocks: the text, images with inline data as ACP image blocks, everything
 * else as a text reference (a local path lets opencode open the file with its own tools).
 */
export function acpPromptBlocks(
  text: string,
  attachments: readonly AcpPromptAttachment[] = [],
): Array<Record<string, unknown>> {
  const blocks: Array<Record<string, unknown>> = [{ type: "text", text }];
  for (const item of attachments) {
    const dataUrl =
      typeof item.content === "string" ? /^data:([^;,]+);base64,(.*)$/s.exec(item.content) : null;
    if (item.type === "image" && dataUrl) {
      blocks.push({
        type: "image",
        data: dataUrl[2],
        mimeType: dataUrl[1] ?? item.mimeType ?? "image/png",
      });
      continue;
    }
    const name = item.filename ?? item.path ?? "file";
    const path = item.path && !/^(data|artifact|zcode-artifact):/i.test(item.path) ? item.path : "";
    blocks.push({
      type: "text",
      text: path && path !== name ? `[Attachment: ${name} - ${path}]` : `[Attachment: ${name}]`,
    });
  }
  return blocks;
}
