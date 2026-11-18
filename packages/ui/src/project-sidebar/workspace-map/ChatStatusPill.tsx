import { type CSSProperties, useMemo } from "react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useOptionalProjectDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
import { STATUS_COLOR } from "./card-parts.js";
import { taskStatusOf } from "./model.js";

/**
 * Status pill next to the chat title (T-250, REDESIGN-10 §3.1).
 *
 * Same five-colour pill as the chat card on the map, derived the same way
 * (`taskStatusOf`) from the project directory the map reads, so the header and the
 * card can never disagree. Read-only: nothing here changes upstream behaviour.
 */
export function ChatStatusPill({ taskId }: { taskId: string | null }) {
  const { intl } = useZCodeIntl();
  const directory = useOptionalProjectDirectory();
  const tasks = directory?.tree.tasks;
  const status = useMemo(() => {
    if (!taskId || !tasks) return null;
    const task = tasks.find((candidate) => candidate.taskId === taskId);
    return task ? taskStatusOf(task) : null;
  }, [taskId, tasks]);

  // A draft has no turn yet; the map marks it with its own badge, not a status pill.
  if (!status || status === "draft") return null;
  return (
    <span
      data-testid="workspace-header-chat-status"
      data-status={status}
      className="fungu-chat-pill"
      style={{ "--c": STATUS_COLOR[status] } as CSSProperties}
    >
      {intl.formatMessage({ id: `map.status.${status}` })}
    </span>
  );
}
