import { readableTitleText } from "@zcode/shared/session-title-text";
import { MentionInlineText } from "@/mentions/mentionChip.js";
import { memo, useCallback, useContext, useMemo } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import { X } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { PromptDraft } from "@/store/promptDraftStore.js";
import { TaskRowActionButton } from "@/workspace-grouped-tasks/task-row-action-button.js";
import { ProjectTaskListContext } from "@/project-sidebar/ProjectTaskListContext.js";
import { projectKey } from "@/project-sidebar/view.js";
import type { VirtualProject } from "@/project-sidebar/contract.js";

/**
 * Fungu: 一条草稿在侧栏中的行（docs/fungu/draft-prompt.md §2–4）。视觉沿用 GroupedDraftTaskRow 的
 * 虚线边框：虚线 = 尚未启动。点击或 Enter 运行；悬停时才出现的 X 删除。
 */
export const PromptDraftRow = memo(function PromptDraftRow({
  draft,
  onRun,
  onDelete,
}: {
  draft: PromptDraft;
  onRun?: (draft: PromptDraft) => void;
  onDelete?: (draft: PromptDraft) => void;
}) {
  const { intl } = useZCodeIntl();
  const firstLine = useMemo(() => draft.text.trim().split("\n")[0] ?? "", [draft.text]);
  const run = useCallback(() => onRun?.(draft), [onRun, draft]);
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    run();
  };
  // 删除按钮位于整行的点击区域内，需阻止冒泡，否则会同时触发运行。
  const handleDelete = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onDelete?.(draft);
  };

  return (
    <div className="rounded-lg py-px transition-colors">
      <div
        data-testid="prompt-draft-row"
        role="button"
        tabIndex={0}
        onClick={run}
        onKeyDown={handleKeyDown}
        className={cn(
          "group/task-row flex h-7 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg pl-2.5 pr-1 text-left text-ui-base transition-colors",
          "border border-dashed border-primary/20 bg-success/10 hover:bg-success/14",
        )}
      >
        <span
          className="min-w-0 flex-1 truncate text-foreground-subtlest"
          title={readableTitleText(firstLine)}
        >
          <MentionInlineText text={firstLine} />
        </span>
        <span className="relative size-6 shrink-0">
          <span className="absolute inset-0 hidden items-center justify-center group-hover/task-row:flex">
            <TaskRowActionButton
              label={intl.formatMessage({ id: "promptDraft.delete" })}
              onClick={handleDelete}
            >
              <X className="size-3.5" />
            </TaskRowActionButton>
          </span>
        </span>
      </div>
    </div>
  );
});

/** 渲染某个 project 下的草稿；分组由 index.tsx 一次性完成，这里只按 project 取数组，引用稳定。 */
export function ProjectPromptDrafts({ project }: { project: VirtualProject }) {
  const presentation = useContext(ProjectTaskListContext);
  const drafts = presentation.promptDraftsByProject?.get(projectKey(project));
  if (!drafts?.length) return null;
  return (
    // 原因：与 ProjectTaskRows 的任务行/空态对齐（容器 pl-2 + px-8.5 = 42px），草稿不再贴左缘。
    <div data-testid="project-prompt-drafts" className="flex flex-col gap-0.5 pl-8.5">
      {drafts.map((draft) => (
        <PromptDraftRow
          key={draft.id}
          draft={draft}
          onRun={presentation.onRunPromptDraft}
          onDelete={presentation.onDeletePromptDraft}
        />
      ))}
    </div>
  );
}
