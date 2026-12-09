/**
 * opencode-specific ACP parts: the `initialize` params Fungu sends (no fs/terminal capabilities,
 * live child-session updates) and the `opencode/session/child_update` channel. The pure ACP
 * client (JSON-RPC stdio) lives in the `shared/acp` module.
 */

// Re-export migrasi (Q2): klien ACP murni pindah ke `shared/acp`; importir lama lewat
// `@zcode/shared/opencode` tetap jalan sampai semua sudah dipindah ke `@zcode/shared/acp`.
export {
  ACP_METHOD_NOT_FOUND,
  AcpClient,
  AcpRpcError,
  acpPromptBlocks,
  type AcpClientOptions,
  type AcpPromptAttachment,
} from "../acp/index.js";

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
