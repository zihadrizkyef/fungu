/**
 * Writes external-engine turns into the CLI session store so cold resume rebuilds the transcript.
 * Only existing message/part shapes are used; no schema change. The engine's `agentName` marks
 * which engine produced a message (catch-up and labels read it). Shared by Claude (via thin
 * wrappers in claude-cli-runtime/transcriptPersistence.ts) and the other engines.
 */
import {
  createPartId,
  type MessageId,
  type PartId,
  type SessionId,
  type SessionStorePort,
  type TurnId,
  type TurnInputIntentMetadata,
} from "@zcode/contracts";

const TOOL_ERROR_LIMIT = 500;

type MessageInput = Parameters<SessionStorePort["saveMessage"]>[0];
type PartInput = Parameters<SessionStorePort["savePart"]>[0];

export interface TranscriptSegment {
  kind: "text" | "thinking";
  partId: PartId;
  text: string;
}

export interface TranscriptTool {
  partId: PartId;
  startedAt: number;
  tool: string;
  input: unknown;
}

/** Attachment as the engines receive it; same fields as core `TurnAttachment` that are used. */
export interface ExternalTurnAttachment {
  type?: string;
  path?: string;
  content?: string;
  filename?: string;
  mimeType?: string;
  sizeBytes?: number;
  /**
   * URI `zcode-artifact://` asal lampiran sebelum `content` diganti data URL untuk mesin yang butuh
   * gambar inline. Dipakai sebagai ref stabil agar thumbnail pesan terkirim tetap bisa dibaca.
   */
  artifactRef?: string;
}

/** Shape of `TurnAttachmentMeta` (contracts) for TurnStarted and the session file part. */
export interface ExternalAttachmentMeta {
  fileName: string;
  mime: string;
  bytes: number;
  ref?: string;
}

const NO_STABLE_REF_PREFIX = /^(data|artifact):/i;

/** Display summary of attachments for one turn (no IO). */
export function externalAttachmentMetas(
  attachments: readonly ExternalTurnAttachment[],
): ExternalAttachmentMeta[] {
  return attachments.map((attachment, index) => {
    const path = attachment.path;
    const fileName =
      attachment.filename ?? path?.split(/[\\/]/).pop() ?? `attachment-${index + 1}`;
    const mime =
      attachment.mimeType ??
      (attachment.type === "pdf"
        ? "application/pdf"
        : attachment.type === "image"
          ? "image/*"
          : "application/octet-stream");
    const bytes =
      attachment.sizeBytes ??
      (attachment.content !== undefined ? Buffer.byteLength(attachment.content, "utf8") : 0);
    // Bug 根因：gambar yang ditempel (Ctrl+V) tidak punya path; isinya hanya di `content`
    // (URI artifact, atau data URL setelah di-materialize untuk Claude). Tanpa ref, file part
    // tersimpan dengan url kosong sehingga thumbnail di bubble pesan terkirim tampil blank
    // walau model tetap membaca gambarnya. Ref diambil dari artifactRef/content artifact.
    const artifactRef =
      attachment.artifactRef ??
      (attachment.content?.startsWith("zcode-artifact://") ? attachment.content : undefined);
    const ref =
      artifactRef ?? (path && !NO_STABLE_REF_PREFIX.test(path) ? path : undefined);
    return { fileName, mime, bytes, ...(ref ? { ref } : {}) };
  });
}

/**
 * 与 ZCode runtime（buildProjectionAnchor）相同的 projection anchor。
 *
 * Bug 根因（首条 prompt 显示两次，见 docs/fungu/claude-subscription.md）：外部引擎消息过去不写
 * `anchor.turnId`。会话在 turn 进行中才被订阅（例如 worktree 会话在 Claude turn 开始后才打开）时，
 * cold merge 只按 `anchor.turnId` 剔除仍在运行 turn 的 transcript 消息；缺少 anchor 时，这条 user
 * 消息被合成为第二个 TurnStarted，与 live TurnStarted 并存 → 两个 user 气泡。写入 anchor 后，
 * 运行中的 turn 只由 live 事件表示，与 runtime 路径一致。
 */
function externalMessageAnchor(
  turnId: TurnId | undefined,
  origin?: "realUser",
  sourceCommandId?: string,
): { anchor?: { turnId: TurnId; origin?: "realUser"; sourceCommandId?: string } } {
  if (!turnId) return {};
  return {
    anchor: {
      turnId,
      ...(origin ? { origin } : {}),
      ...(sourceCommandId ? { sourceCommandId } : {}),
    },
  };
}

/**
 * Intent yang ikut giliran mesin luar: hanya input bersumber (`intent.source`). TurnStarted dan
 * metadata pesan memakai hasil yang sama, jadi baris live dan cold resume membawa sumber yang sama.
 * Input ketikan user tetap tanpa intent seperti sebelumnya.
 */
export function externalSourcedIntent(
  intent: TurnInputIntentMetadata | undefined,
): { intent?: TurnInputIntentMetadata } {
  return intent?.source ? { intent } : {};
}

export async function saveExternalUserMessage(
  store: SessionStorePort,
  params: {
    agentName: string;
    sessionId: SessionId;
    messageId: MessageId;
    createdAt: number;
    text: string;
    attachments?: readonly ExternalAttachmentMeta[];
    /** Runtime turn the message starts (or is steered into); see `externalMessageAnchor`. */
    turnId?: TurnId;
    /** v4 command that submitted the message (`inputId`). */
    sourceCommandId?: string;
    /** Canonical intent; disimpan hanya bila bersumber (`externalSourcedIntent`). */
    intent?: TurnInputIntentMetadata;
  },
): Promise<void> {
  const { intent } = externalSourcedIntent(params.intent);
  await store.saveMessage({
    id: params.messageId,
    sessionID: params.sessionId,
    role: "user",
    time: { created: params.createdAt },
    agent: params.agentName,
    ...externalMessageAnchor(params.turnId, "realUser", params.sourceCommandId),
    ...(intent ? { metadata: { inputIntent: intent } } : {}),
    semantics: {
      origin: "real_user",
      kind: "user_prompt",
      uiVisibility: "visible",
      providerVisibility: "visible",
      transcriptVisibility: "visible",
    },
  } as MessageInput);
  await store.savePart({
    id: createPartId(),
    sessionID: params.sessionId,
    messageID: params.messageId,
    type: "text",
    text: params.text,
    time: { start: params.createdAt, end: params.createdAt },
  } as PartInput);
  // File part dipakai hydrasi transkrip (chip lampiran). Tanpa ref stabil url dikosongkan.
  for (const attachment of params.attachments ?? []) {
    await store.savePart({
      id: createPartId(),
      sessionID: params.sessionId,
      messageID: params.messageId,
      type: "file",
      mime: attachment.mime,
      filename: attachment.fileName,
      url: attachment.ref ?? "",
      metadata: { sizeBytes: attachment.bytes },
    } as PartInput);
  }
}

export async function saveExternalAssistantMessage(
  store: SessionStorePort,
  params: {
    agentName: string;
    sessionId: SessionId;
    messageId: MessageId;
    parentId: MessageId;
    workingDirectory: string;
    createdAt: number;
    costUsd: number | null;
    segments: readonly TranscriptSegment[];
    turnId?: TurnId;
  },
): Promise<void> {
  const completed = Date.now();
  await store.saveMessage({
    id: params.messageId,
    sessionID: params.sessionId,
    role: "assistant",
    time: { created: params.createdAt, completed },
    parentID: params.parentId,
    mode: "build",
    agent: params.agentName,
    ...externalMessageAnchor(params.turnId),
    path: { cwd: params.workingDirectory, root: params.workingDirectory },
    cost: params.costUsd ?? 0,
    tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
    semantics: {
      origin: "agent_runtime",
      kind: "assistant_response",
      uiVisibility: "visible",
      providerVisibility: "visible",
      transcriptVisibility: "visible",
    },
  } as MessageInput);
  for (const segment of params.segments) {
    await store.savePart({
      id: segment.partId,
      sessionID: params.sessionId,
      messageID: params.messageId,
      type: segment.kind === "text" ? "text" : "reasoning",
      text: segment.text,
      time: { start: params.createdAt, end: completed },
    } as PartInput);
  }
}

export async function saveExternalToolPart(
  store: SessionStorePort,
  params: {
    sessionId: SessionId;
    messageId: MessageId;
    callId: string;
    record: TranscriptTool;
    status: "pending" | "completed" | "error";
    output?: string;
  },
): Promise<void> {
  const { record, status } = params;
  const output = params.output ?? "";
  const now = Date.now();
  const state =
    status === "pending"
      ? {
          status,
          input: record.input,
          raw: JSON.stringify({ tool: record.tool, input: record.input }),
        }
      : status === "completed"
        ? {
            status,
            input: record.input,
            output,
            title: record.tool,
            metadata: {},
            time: { start: record.startedAt, end: now },
          }
        : {
            status,
            input: record.input,
            error: output.slice(0, TOOL_ERROR_LIMIT),
            time: { start: record.startedAt, end: now },
          };
  await store.savePart({
    id: record.partId,
    sessionID: params.sessionId,
    messageID: params.messageId,
    type: "tool",
    callID: params.callId,
    tool: record.tool,
    state,
  } as PartInput);
}
