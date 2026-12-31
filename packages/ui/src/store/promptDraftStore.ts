/**
 * 草稿 prompt store（Fungu「Draf prompt」，见 docs/fungu/draft-prompt.md）。
 *
 * 新建 chat composer 的内容即草稿，本 store 是它唯一的所有者；composerDraftStore 的 root scope 只是适配器。
 * 草稿只存在本机 localStorage，不进入 Host、CLI 或数据库。
 */
import { useMemo } from "react";
import { create } from "zustand";
import type { ModelSelection } from "@zcode/shared";
import type { SubmissionMode } from "@zcode/shared/zcode-protocol-v4";
import { getSafeLocalStorage } from "@/lib/browserEnvironment.js";
import {
  isPromptDraftAttachment,
  type PromptDraftAttachment,
} from "@/lib/promptDraftAttachments.js";
import type { ComposerMentionPrefill } from "@/store/zcodeSessionStoreTypes.js";

/** composer 正文与配置；字段含义与 V4ComposerDraft 一致。 */
export interface PromptDraftContent {
  text: string;
  editorStateJson?: string;
  mention?: ComposerMentionPrefill;
  mode?: SubmissionMode;
  planEnabled?: boolean;
  modelSelection?: ModelSelection;
  taskGroupId?: string | null;
}

/** 草稿归属。scopeKey = composerScopeKey（[clientNamespace, hostId, projectId]）。 */
export interface PromptDraftLocation {
  scopeKey: string;
  workspacePath: string;
  workspaceIdentity?: string;
}

export interface PromptDraft extends PromptDraftContent {
  id: string;
  hostId: string;
  /** null = 无项目草稿，挂在「无项目」节点下。 */
  projectId: string | null;
  workspacePath: string;
  workspaceIdentity?: string;
  /** 附件只存路径引用，不存 File/base64；旧草稿可能没有该字段。 */
  attachments?: PromptDraftAttachment[];
  createdAt: number;
  updatedAt?: number;
  /** 已发送并得到会话；等任务出现在树上后由 settleDraft 删除。 */
  sessionId?: string;
}

const STORAGE_KEY = "fungu-prompt-drafts";
const ACTIVE_STORAGE_KEY = "fungu-active-prompt-drafts";

/**
 * 草稿与 project 节点的匹配键，必须与 project-sidebar/view.ts 的 projectKey 一致
 * （projectKey = JSON.stringify([hostId, id])）。
 */
export function draftProjectKey(draft: Pick<PromptDraft, "hostId" | "projectId">): string {
  return JSON.stringify([draft.hostId, draft.projectId]);
}

function isPromptDraft(value: unknown): value is PromptDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Record<string, unknown>;
  return (
    typeof draft.id === "string" &&
    typeof draft.hostId === "string" &&
    (draft.projectId === null || typeof draft.projectId === "string") &&
    typeof draft.workspacePath === "string" &&
    (draft.workspaceIdentity === undefined || typeof draft.workspaceIdentity === "string") &&
    typeof draft.text === "string" &&
    (draft.attachments === undefined ||
      (Array.isArray(draft.attachments) && draft.attachments.every(isPromptDraftAttachment))) &&
    typeof draft.createdAt === "number" &&
    Number.isFinite(draft.createdAt) &&
    (draft.sessionId === undefined || typeof draft.sessionId === "string")
  );
}

function sortDrafts(drafts: PromptDraft[]): PromptDraft[] {
  return [...drafts].sort((a, b) => a.createdAt - b.createdAt);
}

/** 解析持久化内容；损坏或结构不符的条目直接丢弃，不让一条坏数据影响整个列表。 */
function parseDrafts(raw: string | null | undefined): PromptDraft[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? sortDrafts(parsed.filter(isPromptDraft)) : [];
  } catch {
    return [];
  }
}

function parseActive(raw: string | null | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  } catch {
    return {};
  }
}

function readStored(key: string): string | null | undefined {
  try {
    return getSafeLocalStorage()?.getItem(key);
  } catch {
    return null;
  }
}

function persist(key: string, value: unknown): void {
  try {
    getSafeLocalStorage()?.setItem(key, JSON.stringify(value));
  } catch {
    /* 隐私模式或存储禁用时，草稿仍保留在当前窗口内存中。 */
  }
}

export interface PromptDraftState {
  drafts: PromptDraft[];
  /** composerScopeKey → draftId；id 可以还没有记录（空 composer）。 */
  activeByScope: Record<string, string>;
  /** 本窗口显式换草稿时递增；root composer 据此重新载入。跨窗口同步与晋升不递增。 */
  scopeEpoch: Record<string, number>;
  /** 内存态：提交在途的草稿，期间内容冻结。 */
  sendingIds: Record<string, true>;
  /** 为 scope 预订一个新 id（新建 chat）。 */
  reserveDraft: (scopeKey: string) => string;
  /** 让 scope 指向已有草稿；草稿在发送中或已链接会话时返回 false。 */
  openDraft: (scopeKey: string, id: string) => boolean;
  /** 换项目/脱离项目：同一个草稿改归属，不产生副本。 */
  moveDraft: (id: string, location: PromptDraftLocation) => void;
  /**
   * 写入正文与配置。已有记录不改归属（只有 moveDraft 能改）；正文空且无附件则删除记录但保留 id。
   * 锁定或已删除的 id 忽略写入并返回 false。
   */
  upsertDraft: (id: string, location: PromptDraftLocation, content: PromptDraftContent) => boolean;
  /** 返回 true 表示本次新建了记录。 */
  setDraftAttachments: (
    id: string,
    location: PromptDraftLocation,
    attachments: PromptDraftAttachment[],
  ) => boolean;
  /** 返回被移除的草稿，便于调用方提供「撤销」；锁定的草稿不删。 */
  removeDraft: (id: string) => PromptDraft | null;
  /** 撤销删除时放回；原 scope 的 composer 仍空着时重新指向它。 */
  restoreDraft: (draft: PromptDraft) => void;
  markSending: (id: string) => void;
  unmarkSending: (id: string) => void;
  /** 发送已得到会话：记录 sessionId 并释放 scope，下一次新建拿新 id。 */
  linkSession: (id: string, sessionId: string) => void;
  /** 会话任务已出现在树上：删除记录。 */
  settleDraft: (id: string) => void;
}

type DraftListener = (draft: PromptDraft) => void;
const createdListeners = new Set<DraftListener>();
const announcedIds = new Set<string>();

/** 本窗口第一次建出某草稿记录时回调；从存储载入、别的窗口同步、撤销删除都不算。 */
export function onPromptDraftCreated(listener: DraftListener): () => void {
  createdListeners.add(listener);
  return () => void createdListeners.delete(listener);
}

const settledSessionIds = new Set<string>();

/** 本窗口里这个会话是否由草稿发出；settle 删掉记录后仍成立。 */
export function wasPromptDraftSession(sessionId: string): boolean {
  return settledSessionIds.has(sessionId);
}

// 尚未认领的 id：render 期间只读取，不写 store。
const candidateIds = new Map<string, string>();
// 删除后仍可能有延迟写入（staged 正文、附件读取）；它们不能让草稿复活。
const discardedIds = new Set<string>();
// 释放过某个 id 的 scope，撤销删除或发送失败时放回。
const releasedScopes = new Map<string, string[]>();

function parseScopeKey(scopeKey: string): { hostId: string; projectId: string | null } {
  const [, hostId, projectId] = JSON.parse(scopeKey) as [string, string, string | null];
  return { hostId, projectId };
}

function ownerOf(location: PromptDraftLocation) {
  return {
    ...parseScopeKey(location.scopeKey),
    workspacePath: location.workspacePath,
    ...(location.workspaceIdentity ? { workspaceIdentity: location.workspaceIdentity } : {}),
  };
}

/** scope 当前指向的 id；没有时返回稳定的候选 id（不改 store，可在 render 中调用）。 */
export function peekActiveDraftId(scopeKey: string): string {
  const active = usePromptDraftStore.getState().activeByScope[scopeKey];
  if (active) return active;
  let candidate = candidateIds.get(scopeKey);
  if (!candidate) {
    candidate = crypto.randomUUID();
    candidateIds.set(scopeKey, candidate);
  }
  return candidate;
}

/** 节点标题：正文首个非空行；只有附件时用第一个文件名。 */
export function promptDraftTitle(draft: Pick<PromptDraft, "text" | "attachments">): string {
  const line = draft.text.trim().split("\n")[0];
  return line || (draft.attachments?.[0]?.filename ?? "");
}

function listSignature(drafts: readonly PromptDraft[]): string {
  return JSON.stringify(
    drafts.map((draft) => [
      draft.id,
      draft.hostId,
      draft.projectId,
      draft.sessionId,
      promptDraftTitle(draft),
      draft.attachments?.length ?? 0,
    ]),
  );
}

/**
 * 列表视图（画布、侧栏）用：只有节点的存在、归属或标题变化时才换引用，避免每次自动保存都重建。
 * 返回的正文可能过期；打开或删除时按 id 从 store 读。
 */
export function usePromptDraftList(): readonly PromptDraft[] {
  const signature = usePromptDraftStore((state) => listSignature(state.drafts));
  return useMemo(() => {
    void signature;
    return usePromptDraftStore.getState().drafts;
  }, [signature]);
}

/** 发送中或已链接会话的草稿不能编辑。 */
export function isPromptDraftLocked(draft: PromptDraft): boolean {
  return Boolean(draft.sessionId || usePromptDraftStore.getState().sendingIds[draft.id]);
}

export const usePromptDraftStore = create<PromptDraftState>()((set, get) => {
  const commit = (drafts: PromptDraft[]) => {
    set({ drafts });
    persist(STORAGE_KEY, drafts);
  };
  const find = (id: string) => get().drafts.find((draft) => draft.id === id);
  const setActive = (activeByScope: Record<string, string>, switched: readonly string[]) => {
    const scopeEpoch = { ...get().scopeEpoch };
    for (const scopeKey of switched) scopeEpoch[scopeKey] = (scopeEpoch[scopeKey] ?? 0) + 1;
    set({ activeByScope, scopeEpoch });
    persist(ACTIVE_STORAGE_KEY, activeByScope);
  };
  const point = (scopeKey: string, id: string, switched: boolean) => {
    candidateIds.delete(scopeKey);
    setActive({ ...get().activeByScope, [scopeKey]: id }, switched ? [scopeKey] : []);
  };
  /** 解除指向该 id 的 scope；switched 时 root composer 立即换到空草稿。 */
  const release = (id: string, switched: boolean) => {
    const active = { ...get().activeByScope };
    const scopes = Object.keys(active).filter((scopeKey) => active[scopeKey] === id);
    for (const scopeKey of scopes) delete active[scopeKey];
    for (const [scopeKey, candidate] of candidateIds) {
      if (candidate === id) candidateIds.delete(scopeKey);
    }
    if (!scopes.length) return;
    releasedScopes.set(id, scopes);
    setActive(active, switched ? scopes : []);
  };
  const reclaim = (id: string, switched: boolean) => {
    for (const scopeKey of releasedScopes.get(id) ?? []) {
      // scope 已指向别的草稿（新建 chat 或已输入内容）时不抢回。
      if (!get().activeByScope[scopeKey]) point(scopeKey, id, switched);
    }
    releasedScopes.delete(id);
  };
  const writable = (id: string) =>
    !discardedIds.has(id) && !get().sendingIds[id] && !find(id)?.sessionId;
  /** 写入一条草稿；空内容即删除记录。返回是否新建。 */
  const save = (next: PromptDraft, location: PromptDraftLocation): boolean => {
    const current = find(next.id);
    if (!next.text.trim() && !next.attachments?.length) {
      if (current) commit(get().drafts.filter((draft) => draft.id !== next.id));
      return false;
    }
    // 自动保存和附件上传进度会反复写同样的内容；不让侧栏/画布跟着刷新。
    if (
      current &&
      JSON.stringify({ ...current, updatedAt: 0 }) === JSON.stringify({ ...next, updatedAt: 0 })
    )
      return false;
    commit(
      current
        ? get().drafts.map((draft) => (draft.id === next.id ? next : draft))
        : sortDrafts([...get().drafts, next]),
    );
    if (!get().activeByScope[location.scopeKey]) point(location.scopeKey, next.id, false);
    if (!current && !announcedIds.has(next.id)) {
      announcedIds.add(next.id);
      for (const listener of createdListeners) listener(next);
    }
    return !current;
  };
  const blank = (id: string, location: PromptDraftLocation): PromptDraft => ({
    id,
    ...ownerOf(location),
    text: "",
    createdAt: Date.now(),
  });
  return {
    drafts: parseDrafts(readStored(STORAGE_KEY)),
    activeByScope: parseActive(readStored(ACTIVE_STORAGE_KEY)),
    scopeEpoch: {},
    sendingIds: {},
    reserveDraft: (scopeKey) => {
      const id = crypto.randomUUID();
      point(scopeKey, id, true);
      return id;
    },
    openDraft: (scopeKey, id) => {
      const draft = find(id);
      if (!draft || isPromptDraftLocked(draft)) return false;
      point(scopeKey, id, true);
      return true;
    },
    moveDraft: (id, location) => {
      if (!writable(id)) return;
      release(id, false);
      releasedScopes.delete(id);
      point(location.scopeKey, id, true);
      commit(
        get().drafts.map((draft) => {
          if (draft.id !== id) return draft;
          const { workspaceIdentity: _identity, ...rest } = draft;
          return { ...rest, ...ownerOf(location) };
        }),
      );
    },
    upsertDraft: (id, location, content) => {
      if (!writable(id)) return false;
      const {
        editorStateJson: _state,
        mention: _mention,
        ...kept
      } = find(id) ?? blank(id, location);
      // undefined 沿用旧分组，null 才撤销。
      const taskGroupId =
        content.taskGroupId === undefined ? kept.taskGroupId : content.taskGroupId;
      save(
        {
          ...kept,
          ...content,
          ...(taskGroupId === undefined ? {} : { taskGroupId }),
          updatedAt: Date.now(),
        },
        location,
      );
      return true;
    },
    setDraftAttachments: (id, location, attachments) => {
      if (!writable(id)) return false;
      const { attachments: _previous, ...kept } = find(id) ?? blank(id, location);
      return save(
        { ...kept, ...(attachments.length ? { attachments } : {}), updatedAt: Date.now() },
        location,
      );
    },
    removeDraft: (id) => {
      const removed = find(id);
      // 已链接但任务从未出现的草稿仍要能删掉，只有发送中的锁住。
      if (!removed || get().sendingIds[id]) return null;
      discardedIds.add(id);
      commit(get().drafts.filter((draft) => draft.id !== id));
      release(id, true);
      return removed;
    },
    restoreDraft: (draft) => {
      discardedIds.delete(draft.id);
      if (find(draft.id)) return;
      commit(sortDrafts([...get().drafts, draft]));
      reclaim(draft.id, true);
    },
    markSending: (id) => {
      set({ sendingIds: { ...get().sendingIds, [id]: true } });
      // 发送在途时回到新建 composer 应是空的。
      release(id, false);
    },
    unmarkSending: (id) => {
      if (!get().sendingIds[id]) return;
      const { [id]: _done, ...sendingIds } = get().sendingIds;
      set({ sendingIds });
      if (!find(id)?.sessionId) reclaim(id, false);
    },
    linkSession: (id, sessionId) => {
      release(id, false);
      releasedScopes.delete(id);
      const { [id]: _done, ...sendingIds } = get().sendingIds;
      set({ sendingIds });
      if (!find(id)) return;
      commit(get().drafts.map((draft) => (draft.id === id ? { ...draft, sessionId } : draft)));
    },
    settleDraft: (id) => {
      const settled = find(id);
      if (!settled) return;
      if (settled.sessionId) settledSessionIds.add(settled.sessionId);
      discardedIds.add(id);
      commit(get().drafts.filter((draft) => draft.id !== id));
    },
  };
});

// 跨窗口同步：其他窗口写入后，本窗口只替换内存状态，绝不回写 localStorage，避免两个窗口互相覆盖。
// event.key 为 null 表示 localStorage.clear()，同样视为清空。
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY || event.key === null)
      usePromptDraftStore.setState({ drafts: parseDrafts(event.newValue) });
    if (event.key === ACTIVE_STORAGE_KEY || event.key === null)
      usePromptDraftStore.setState({ activeByScope: parseActive(event.newValue) });
  });
}
