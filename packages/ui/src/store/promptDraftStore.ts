/**
 * 草稿 prompt store（Fungu「Draf prompt」，见 docs/fungu/draft-prompt.md）。
 *
 * 唯一写入者：所有草稿的增删只经过这里，composer（新建）与 sidebar/画布（运行、删除）都调用同一组 action。
 * 草稿只存在本机 localStorage，不进入 Host、CLI 或数据库；运行草稿时才走既有的新建 chat 通道。
 */
import { create } from "zustand";
import { getSafeLocalStorage } from "@/lib/browserEnvironment.js";
import {
  isPromptDraftAttachment,
  type PromptDraftAttachment,
} from "@/lib/promptDraftAttachments.js";

export interface PromptDraft {
  id: string;
  hostId: string;
  /** null = 无项目草稿，挂在「无项目」节点下。 */
  projectId: string | null;
  workspacePath: string;
  workspaceIdentity?: string;
  text: string;
  /** 附件只存路径引用，不存 File/base64；旧草稿可能没有该字段。 */
  attachments?: PromptDraftAttachment[];
  /**
   * Flow A（docs/fungu/draft-prompt.md §3）：Jalankan 只把草稿复制进 composer，草稿本身保留。
   * useCount 记录被复制的次数（节点「dipakai」），lastUsedAt 记录最后一次时间。
   * 旧草稿没有这两个字段，按 0 / 未使用处理。
   */
  useCount?: number;
  lastUsedAt?: number;
  createdAt: number;
}

const STORAGE_KEY = "fungu-prompt-drafts";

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
    (draft.useCount === undefined ||
      (typeof draft.useCount === "number" &&
        Number.isFinite(draft.useCount) &&
        draft.useCount >= 0)) &&
    (draft.lastUsedAt === undefined ||
      (typeof draft.lastUsedAt === "number" && Number.isFinite(draft.lastUsedAt))) &&
    typeof draft.createdAt === "number" &&
    Number.isFinite(draft.createdAt)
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

function readStoredDrafts(): PromptDraft[] {
  try {
    return parseDrafts(getSafeLocalStorage()?.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

function persistDrafts(drafts: PromptDraft[]): void {
  try {
    getSafeLocalStorage()?.setItem(STORAGE_KEY, JSON.stringify(drafts));
  } catch {
    /* 隐私模式或存储禁用时，草稿仍保留在当前窗口内存中。 */
  }
}

export interface PromptDraftState {
  drafts: PromptDraft[];
  /** 空白文本不保存，返回 null。计数只由 markDraftUsed 写入，调用方不能自带。 */
  addDraft: (
    input: Omit<PromptDraft, "id" | "createdAt" | "useCount" | "lastUsedAt">,
  ) => PromptDraft | null;
  /** 返回被移除的草稿，便于调用方提供「撤销」。 */
  removeDraft: (id: string) => PromptDraft | null;
  /** 撤销删除时放回；id 已存在则不重复插入。 */
  restoreDraft: (draft: PromptDraft) => void;
  /**
   * Flow A：Jalankan 把草稿复制进 composer 时调用（Keputusan 8），只做计数，不删除草稿。
   * 不在这里发送文本/附件，也不触碰 Host。
   */
  markDraftUsed: (id: string) => void;
}

export const usePromptDraftStore = create<PromptDraftState>()((set, get) => {
  const commit = (drafts: PromptDraft[]) => {
    set({ drafts });
    persistDrafts(drafts);
  };
  return {
    drafts: readStoredDrafts(),
    addDraft: (input) => {
      if (!input.text.trim()) return null;
      const draft: PromptDraft = {
        id: crypto.randomUUID(),
        hostId: input.hostId,
        projectId: input.projectId,
        workspacePath: input.workspacePath,
        ...(input.workspaceIdentity !== undefined
          ? { workspaceIdentity: input.workspaceIdentity }
          : {}),
        text: input.text,
        ...(input.attachments !== undefined && input.attachments.length > 0
          ? { attachments: input.attachments }
          : {}),
        createdAt: Date.now(),
      };
      commit(sortDrafts([...get().drafts, draft]));
      return draft;
    },
    removeDraft: (id) => {
      const current = get().drafts;
      const removed = current.find((draft) => draft.id === id) ?? null;
      if (!removed) return null;
      commit(current.filter((draft) => draft.id !== id));
      return removed;
    },
    restoreDraft: (draft) => {
      const current = get().drafts;
      if (current.some((item) => item.id === draft.id)) return;
      commit(sortDrafts([...current, draft]));
    },
    markDraftUsed: (id) => {
      const current = get().drafts;
      if (!current.some((draft) => draft.id === id)) return;
      commit(
        current.map((draft) =>
          draft.id === id
            ? {
                ...draft,
                // 旧草稿没有字段：按 0 起算，避免出现 NaN 徽标。
                useCount: Math.max(0, Math.floor(draft.useCount ?? 0)) + 1,
                lastUsedAt: Date.now(),
              }
            : draft,
        ),
      );
    },
  };
});

// 跨窗口同步：其他窗口写入后，本窗口只替换内存状态，绝不回写 localStorage，避免两个窗口互相覆盖。
// event.key 为 null 表示 localStorage.clear()，同样视为清空。
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    usePromptDraftStore.setState({ drafts: parseDrafts(event.newValue) });
  });
}
