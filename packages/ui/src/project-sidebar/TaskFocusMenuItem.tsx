import { ContextMenuItem, ContextMenuSeparator } from "@/components/ui/context-menu.js";
import { useProjectDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
import type { ProjectTask } from "@/project-sidebar/contract.js";
import { taskFocusKey } from "@/project-sidebar/focus.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";

/** Fungu: tanda fokus sesi di menu klik kanan baris sesi (docs/project-focus.md). */
export function TaskFocusMenuItem({ task }: { task: ProjectTask }) {
  const { preferences } = useProjectDirectory();
  const { intl } = useZCodeIntl();
  const focused = preferences.focus.focusedTasks.includes(taskFocusKey(task));
  return (
    <>
      <ContextMenuItem
        data-testid="task-focus-toggle"
        onSelect={() => preferences.setTaskFocused(task, !focused)}
      >
        {intl.formatMessage({ id: focused ? "project.unfocusTask" : "project.focusTask" })}
      </ContextMenuItem>
      <ContextMenuSeparator />
    </>
  );
}
