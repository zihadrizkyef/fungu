import { createContext } from "react";
import type { ProjectTask, TaskRevealTarget } from "@/project-sidebar/contract.js";
import type { PromptDraft } from "@/store/promptDraftStore.js";

/** 列表展示配置只来自侧栏 owner；不承载 Host 行集合或会话运行态。 */
export const ProjectTaskListContext = createContext<{
  revealTask?: TaskRevealTarget | null;
  isWebRemoteControl?: boolean;
  activeWorkspaceKey?: string;
  mobileActiveTaskKey?: string | null;
  onOpenTaskFiles?: (task: ProjectTask, remoteSessionId?: string) => Promise<void>;
  onPin?: (task: ProjectTask, pinned: boolean, commit: () => Promise<unknown>) => Promise<void>;
  /** Fungu: kunci taskFocusKey chat di daftar fokus dan perintah ubahnya (docs/project-focus.md). */
  focusedTasks?: ReadonlySet<string>;
  /** Fungu: chat "Nanti" (docs/fungu/chat-nanti.md); hanya redup, tidak mengubah fokus. */
  laterTasks?: ReadonlySet<string>;
  /** Fungu: project "Nanti" (projectKey); chat di dalamnya ikut redup di daftar fokus. */
  laterProjects?: ReadonlySet<string>;
  onSetTaskFocused?: (task: ProjectTask, focused: boolean) => void;
  /** Fungu: 草稿按 project 分组（docs/fungu/draft-prompt.md），无项目草稿不在此出现。 */
  promptDraftsByProject?: ReadonlyMap<string, readonly PromptDraft[]>;
  onRunPromptDraft?: (draft: PromptDraft) => void;
  onDeletePromptDraft?: (draft: PromptDraft) => void;
}>({});
