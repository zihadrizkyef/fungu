import { ContextMenuItem, ContextMenuSeparator } from "@/components/ui/context-menu.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";

/** Fungu: Selesai (keluar fokus) / Fokuskan dari menu klik kanan (docs/project-focus.md). */
export function TaskDoneMenuItem({ focused, onToggle }: { focused: boolean; onToggle(): void }) {
  const { intl } = useZCodeIntl();
  return (
    <>
      <ContextMenuItem data-testid="task-done-menu" onSelect={onToggle}>
        {intl.formatMessage({ id: focused ? "taskList.markDone" : "taskList.focusTask" })}
      </ContextMenuItem>
      <ContextMenuSeparator />
    </>
  );
}
