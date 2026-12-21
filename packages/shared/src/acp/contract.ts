/**
 * Public contract of the Fungu acp domain module (docs/fungu/mesin-luar-agnostik.md):
 * transport-agnostic ACP (Agent Client Protocol) JSON-RPC 2.0 pieces shared by every
 * ACP-speaking engine. Pure types and constants; no engine name and no IO in this module.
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

/** JSON-RPC "method not found"; answered for every agent request Fungu does not support. */
export const ACP_METHOD_NOT_FOUND = -32601;

export interface AcpClientOptions {
  /** Writes one complete JSON line (already newline-terminated). */
  write(line: string): void;
  /** Agent -> client notification (`session/update`). Called synchronously, in stream order. */
  onNotification(method: string, params: unknown): void;
  /** Agent -> client request (`session/request_permission`). Throw `AcpRpcError` to refuse. */
  onRequest(method: string, params: unknown): Promise<unknown>;
}

/** Effort / thinking level of an ACP session: the `configOptions` select in `thought_level`. */
export interface AcpThoughtLevelOption {
  /** `configId` for `session/set_config_option`; engines name it differently. */
  configId: string;
  /** Levels offered for the active model, in the engine's own order. */
  levels: string[];
  currentValue: string | null;
}

/** Attachment as the engine receives it (shape of core `TurnAttachment`, fields used only). */
export interface AcpPromptAttachment {
  type?: string;
  path?: string;
  content?: string;
  filename?: string;
  mimeType?: string;
}
