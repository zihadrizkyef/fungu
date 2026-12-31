import { useEffect } from "react";
import type { IPlatformService } from "@zcode/shared";
import type { ChatComposerAttachment } from "@/lib/chatAttachments.js";
import {
  composerAttachmentsFromDraft,
  syncPromptDraftAttachments,
} from "@/lib/promptDraftAttachments.js";
import { readComposerAttachmentScope } from "@/store/composerAttachmentUploadStore.js";
import { peekActiveDraftId, usePromptDraftStore } from "@/store/promptDraftStore.js";
import {
  readV4ComposerDraft,
  readComposerWorkspaceScope,
  composerScopeKey,
  resolveComposerScope,
  V4_DRAFT_SCOPE_ROOT,
  type V4ComposerDraft,
} from "@/v4/composer/composerDraftStore.js";

export interface ComposerDraftHandoff {
  sourceWorkspaceKey: string;
  draft: Omit<V4ComposerDraft, "updatedAt">;
  attachments: readonly ChatComposerAttachment[];
  /** 新建 composer 的草稿 id；交接时移动同一份草稿而不是复制。 */
  draftId?: string;
}

type DraftReader = () => Omit<ComposerDraftHandoff, "sourceWorkspaceKey">;
const draftReaders = new Map<string, DraftReader>();
const incomingAttachments = new Map<
  string,
  { draftFocusVersion: number; attachments: readonly ChatComposerAttachment[] }
>();

/** 读取编辑器当前值，避免把尚未到持久化时点的文字丢在旧工作区。 */
export function registerV4ComposerDraftReader(workspaceKey: string, read: DraftReader): () => void {
  draftReaders.set(workspaceKey, read);
  return () => {
    if (draftReaders.get(workspaceKey) === read) draftReaders.delete(workspaceKey);
  };
}

const draftFlushers = new Set<() => void>();

/** 换草稿前要同步落盘编辑器里尚未到 350ms 的正文。 */
export function registerV4ComposerDraftFlush(flush: () => void): () => void {
  draftFlushers.add(flush);
  return () => {
    draftFlushers.delete(flush);
  };
}

export function flushV4ComposerDrafts(): void {
  for (const flush of draftFlushers) flush();
}

/** 脱离项目（不经 startDraftInWorkspace）：把当前新建 composer 的草稿移到目标目录的无项目 scope。 */
export function detachV4ComposerDraft(
  source: { workspacePath: string; workspaceIdentity?: string },
  target: { workspacePath: string; workspaceIdentity?: string },
  clientNamespace: string,
): void {
  flushV4ComposerDrafts();
  const reader = draftReaders.get(getWorkspaceKey(source.workspacePath, source.workspaceIdentity));
  const draftId = reader?.().draftId;
  if (!draftId) return;
  usePromptDraftStore.getState().moveDraft(draftId, {
    scopeKey: composerScopeKey(
      resolveComposerScope(null, target.workspaceIdentity, clientNamespace),
    ),
    workspacePath: target.workspacePath,
    workspaceIdentity: target.workspaceIdentity,
  });
}

export function captureV4ComposerDraftHandoff(
  workspacePath: string,
  workspaceIdentity?: string,
  clientNamespace = "desktop",
): ComposerDraftHandoff {
  const sourceWorkspaceKey = getWorkspaceKey(workspacePath, workspaceIdentity);
  // 重建 Root 后编辑器可能尚未挂载；交接回退也要读取同一客户端的项目草稿。
  const scope = readComposerWorkspaceScope(workspacePath, workspaceIdentity, clientNamespace);
  return {
    sourceWorkspaceKey,
    ...(scope ? { draftId: peekActiveDraftId(composerScopeKey(scope)) } : {}),
    ...(draftReaders.get(sourceWorkspaceKey)?.() ?? {
      draft: readV4ComposerDraft(workspacePath, workspaceIdentity, V4_DRAFT_SCOPE_ROOT, scope) ?? {
        text: "",
      },
      attachments: readComposerAttachmentScope(
        `${sourceWorkspaceKey}\0${V4_DRAFT_SCOPE_ROOT}${scope ? `:${composerScopeKey(scope)}` : ""}`,
      ),
    }),
  };
}

/** 手机切项目会重建 Root；这里只暂存一次性交接命令，File 不落盘。 */
export function stageV4ComposerDraftAttachments(
  workspacePath: string,
  workspaceIdentity: string | undefined,
  draftFocusVersion: number,
  attachments: readonly ChatComposerAttachment[],
): void {
  const targetKey = getWorkspaceKey(workspacePath, workspaceIdentity);
  // 同目录的新项目也有独立的附件 scope；显式创建交接不能因 cwd 相同而跳过。
  incomingAttachments.set(targetKey, { draftFocusVersion, attachments });
}

export function consumeV4ComposerDraftAttachments(
  workspaceKey: string,
  draftFocusVersion: number,
): readonly ChatComposerAttachment[] | null {
  const pending = incomingAttachments.get(workspaceKey);
  incomingAttachments.delete(workspaceKey);
  // 目标草稿若已换代，晚挂载的输入区不能接收旧命令。
  return pending?.draftFocusVersion === draftFocusVersion ? pending.attachments : null;
}

// 附件 scope 按项目划分、跨草稿复用；记录它现在装的是哪份草稿的附件（重挂载后仍在内存）。
const attachmentOwners = new Map<string, string>();

/**
 * 新建 composer 的附件与草稿双向交接（docs/fungu/draft-prompt.md）：
 * 换草稿时整体替换 composer 附件（含清空），之后的增删按冻结的 draftId 写回。
 */
export function usePromptDraftAttachments({
  isRootDraft,
  draftId,
  draftScopeKey,
  workspacePath,
  workspaceIdentity,
  draftFocusVersion,
  attachmentScopeKey,
  attachments,
  restoreDraftAttachments,
  platform,
  onDraftCreated,
}: {
  isRootDraft: boolean;
  draftId: string | undefined;
  /** composerScopeKey；仅新建记录时用来确定归属。 */
  draftScopeKey: string | null | undefined;
  workspacePath: string;
  workspaceIdentity: string | undefined;
  draftFocusVersion: number;
  attachmentScopeKey: string;
  attachments: readonly ChatComposerAttachment[];
  restoreDraftAttachments: (attachments: readonly ChatComposerAttachment[]) => void;
  platform: IPlatformService;
  /** 只有附件就新建了记录时调用，让正文侧补写模型/模式。 */
  onDraftCreated: () => void;
}): void {
  const workspaceKey = getWorkspaceKey(workspacePath, workspaceIdentity);
  useEffect(() => {
    if (!isRootDraft) return;
    const staged = consumeV4ComposerDraftAttachments(workspaceKey, draftFocusVersion);
    const previous = attachmentOwners.get(attachmentScopeKey);
    if (draftId) attachmentOwners.set(attachmentScopeKey, draftId);
    if (staged) {
      restoreDraftAttachments(staged);
      return;
    }
    if (!draftId) return;
    const saved =
      usePromptDraftStore.getState().drafts.find((draft) => draft.id === draftId)?.attachments ??
      [];
    // 同一份草稿只在内存附件丢失（刷新、重建）时回填，避免丢掉没有路径的 File。
    const replace =
      previous === draftId
        ? saved.length > 0 && readComposerAttachmentScope(attachmentScopeKey).length === 0
        : previous !== undefined || saved.length > 0;
    if (replace) restoreDraftAttachments(composerAttachmentsFromDraft(saved));
  }, [
    isRootDraft,
    draftId,
    draftFocusVersion,
    workspaceKey,
    attachmentScopeKey,
    restoreDraftAttachments,
  ]);

  // 必须声明在上面之后：读取 store 的实时列表，而不是本次 render 里可能属于上一份草稿的数组。
  useEffect(() => {
    if (!isRootDraft || !draftId || !draftScopeKey) return;
    if (attachmentOwners.get(attachmentScopeKey) !== draftId) return;
    const location = { scopeKey: draftScopeKey, workspacePath, workspaceIdentity };
    syncPromptDraftAttachments(
      draftId,
      readComposerAttachmentScope(attachmentScopeKey),
      platform,
      (captured) => {
        if (usePromptDraftStore.getState().setDraftAttachments(draftId, location, captured))
          onDraftCreated();
      },
    );
  }, [
    isRootDraft,
    draftId,
    draftScopeKey,
    workspacePath,
    workspaceIdentity,
    attachmentScopeKey,
    attachments,
    platform,
    onDraftCreated,
  ]);
}

interface ComposerDraftWorkspaceTransferRequest {
  sourceWorkspacePath: string;
  sourceWorkspaceIdentity?: string;
  targetWorkspacePath: string;
  targetWorkspaceIdentity?: string;
}

let pendingRequest: ComposerDraftWorkspaceTransferRequest | null = null;

function getWorkspaceKey(path: string, identity?: string): string {
  return identity?.trim() || path;
}

export function requestV4ComposerDraftWorkspaceTransfer(
  request: ComposerDraftWorkspaceTransferRequest,
): void {
  pendingRequest = request;
}

export function consumeV4ComposerDraftWorkspaceTransferRequest(
  transition: ComposerDraftWorkspaceTransferRequest,
): boolean {
  if (!pendingRequest) {
    return false;
  }
  const matches =
    getWorkspaceKey(pendingRequest.sourceWorkspacePath, pendingRequest.sourceWorkspaceIdentity) ===
      getWorkspaceKey(transition.sourceWorkspacePath, transition.sourceWorkspaceIdentity) &&
    getWorkspaceKey(pendingRequest.targetWorkspacePath, pendingRequest.targetWorkspaceIdentity) ===
      getWorkspaceKey(transition.targetWorkspacePath, transition.targetWorkspaceIdentity);
  if (matches) {
    pendingRequest = null;
  }
  return matches;
}

export function clearV4ComposerDraftWorkspaceTransferRequest(): void {
  pendingRequest = null;
}
