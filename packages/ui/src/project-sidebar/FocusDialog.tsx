import { useMemo, useState, type ReactNode } from "react";
import {
  ChevronRight,
  Folder,
  ListChevronsDownUp,
  ListChevronsUpDown,
  MessagesSquare,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog.js";
import { Checkbox } from "@/components/ui/checkbox.js";
import { Button } from "@/components/ui/button.js";
import { cn } from "@/components/lib/utils.js";
import { SettingsSearchInput } from "@/settings/SettingsSearchInput.js";
import type { ProjectTask, ProjectTree, VirtualProject } from "@/project-sidebar/contract.js";
import { taskFocusKey, type ProjectFocusState } from "@/project-sidebar/focus.js";
import { projectKey, projectSourceServerId, selectSortedProjects } from "@/project-sidebar/view.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";

const PAGE = 20;
const UNASSIGNED = "unassigned";

type Group = { key: string; project: VirtualProject | null; tasks: ProjectTask[] };

/**
 * Fungu: dialog Fokus memilih project dan chat yang tampil di sidebar (docs/project-focus.md).
 * Membaca tree lengkap; centang langsung menulis ke pemilik preferensi, tanpa draf/tombol simpan.
 * Tanpa animasi tambahan: dialog ini dibuka berulang kali sepanjang hari.
 */
export function FocusDialog({
  tree,
  focus,
  deviceNames,
  onProjectFocused,
  onTaskFocused,
  onClose,
}: {
  tree: ProjectTree;
  focus: ProjectFocusState;
  deviceNames: ReadonlyMap<string, string>;
  onProjectFocused(project: VirtualProject, focused: boolean): void;
  onTaskFocused(task: ProjectTask, focused: boolean): void;
  onClose(): void;
}) {
  const { intl } = useZCodeIntl();
  const msg = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id }, values);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  // Fungu: lipatan per grup hanya tampilan dialog (tidak disimpan); grup pencarian selalu terbuka.
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const focusedProjects = useMemo(() => new Set(focus.focusedProjects), [focus.focusedProjects]);
  const focusedTasks = useMemo(() => new Set(focus.focusedTasks), [focus.focusedTasks]);

  const groups = useMemo<Group[]>(() => {
    const byProject = new Map<string, ProjectTask[]>();
    for (const task of tree.tasks) {
      if (task.archived) continue;
      const key =
        task.projectId === null
          ? UNASSIGNED
          : projectKey({ id: task.projectId, hostId: task.hostId });
      byProject.set(key, [...(byProject.get(key) ?? []), task]);
    }
    const byRecent = (tasks: ProjectTask[]) =>
      [...tasks].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    const result: Group[] = selectSortedProjects(tree).map((project) => ({
      key: projectKey(project),
      project,
      tasks: byRecent(byProject.get(projectKey(project)) ?? []),
    }));
    const unassigned = byProject.get(UNASSIGNED);
    if (unassigned?.length)
      result.push({ key: UNASSIGNED, project: null, tasks: byRecent(unassigned) });
    return result;
  }, [tree]);

  const needle = query.trim().toLowerCase();
  const visible = useMemo(() => {
    if (!needle) return groups;
    return groups.flatMap((group) => {
      const nameMatches = group.project?.name.toLowerCase().includes(needle) ?? false;
      const tasks = nameMatches
        ? group.tasks
        : group.tasks.filter((task) => task.title.toLowerCase().includes(needle));
      return nameMatches || tasks.length ? [{ ...group, tasks }] : [];
    });
  }, [groups, needle]);
  // Saat mencari semua grup tampil terbuka, jadi tombol lipat-semua menganggap semua terbuka.
  const allOpen = visible.every((group) => Boolean(needle) || !collapsed.has(group.key));
  const toggleAll = () =>
    setCollapsed(allOpen ? new Set(visible.map((group) => group.key)) : new Set());

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent
        className="flex max-h-[80vh] max-w-lg flex-col gap-4"
        data-testid="focus-dialog"
      >
        <div className="flex flex-col gap-1 pr-8">
          <DialogTitle>{msg("project.focusDialogTitle")}</DialogTitle>
          <DialogDescription className="text-ui-sm text-foreground-subtle">
            {msg("project.focusDialogDescription")}
          </DialogDescription>
        </div>
        <div className="flex items-center gap-1">
          <SettingsSearchInput
            autoFocus
            className="min-w-0 flex-1"
            value={query}
            placeholder={msg("project.focusDialogSearch")}
            onChange={(event) => setQuery(event.target.value)}
            onClear={() => setQuery("")}
            data-testid="focus-dialog-search"
          />
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0 text-foreground-subtle hover:text-foreground"
            aria-label={msg(allOpen ? "project.focusDialogCollapseAll" : "project.focusDialogExpandAll")}
            data-testid="focus-dialog-toggle-all"
            disabled={!visible.length}
            onClick={toggleAll}
          >
            {allOpen ? (
              <ListChevronsDownUp className="size-3.5" aria-hidden />
            ) : (
              <ListChevronsUpDown className="size-3.5" aria-hidden />
            )}
          </Button>
        </div>
        <div className="-mx-2 min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2">
          {visible.length ? (
            <ul className="flex flex-col gap-3">
              {visible.map((group) => {
                const open = !needle || !collapsed.has(group.key);
                const showAll = Boolean(needle) || expanded.has(group.key);
                const tasks = open ? (showAll ? group.tasks : group.tasks.slice(0, PAGE)) : [];
                const device = group.project
                  ? deviceNames.get(projectSourceServerId(group.project) ?? "")
                  : undefined;
                const toggle = (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="-ml-1 shrink-0 text-foreground-subtle hover:text-foreground"
                    aria-expanded={open}
                    aria-label={msg(
                      open ? "project.focusDialogCollapse" : "project.focusDialogExpand",
                    )}
                    data-testid={`focus-group-toggle-${group.key}`}
                    onClick={() =>
                      setCollapsed((previous) => {
                        const next = new Set(previous);
                        if (next.has(group.key)) next.delete(group.key);
                        else next.add(group.key);
                        return next;
                      })
                    }
                  >
                    <ChevronRight
                      aria-hidden
                      className={cn("size-3.5 transition-transform", open && "rotate-90")}
                    />
                  </Button>
                );
                const leading = group.tasks.length ? toggle : undefined;
                return (
                  <li key={group.key} className="flex flex-col gap-0.5">
                    {group.project ? (
                      <FocusRow
                        testId={`focus-project-${group.project.id}`}
                        checked={focusedProjects.has(group.key)}
                        onChange={(checked) => onProjectFocused(group.project!, checked)}
                        leading={leading}
                        icon={<Folder className="size-4 text-foreground-subtle" aria-hidden />}
                        label={group.project.name}
                        detail={device}
                        strong
                      />
                    ) : (
                      <div className="flex h-8 min-w-0 items-center gap-2 rounded-md px-2 text-ui-base font-medium text-foreground-subtle transition-[background-color] duration-150 hover:bg-surface-hover">
                        {leading}
                        <MessagesSquare className="size-4" aria-hidden />
                        {msg("project.focusDialogUnassigned")}
                      </div>
                    )}
                    {open && !group.tasks.length ? (
                      <p className="pl-8 text-ui-sm text-foreground-subtle">
                        {msg("project.focusDialogNoChats")}
                      </p>
                    ) : null}
                    {tasks.map((task) => {
                      const key = taskFocusKey(task);
                      return (
                        <FocusRow
                          key={key}
                          testId={`focus-task-${task.taskId}`}
                          checked={focusedTasks.has(key)}
                          onChange={(checked) => onTaskFocused(task, checked)}
                          label={task.title || msg("taskList.untitled")}
                          indent
                        />
                      );
                    })}
                    {!open || showAll || group.tasks.length <= PAGE ? null : (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="ml-8 h-7 w-fit px-2 text-ui-sm text-foreground-subtle"
                        onClick={() => setExpanded((previous) => new Set([...previous, group.key]))}
                      >
                        {msg("project.focusDialogShowAll", { count: group.tasks.length })}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-2 py-6 text-center text-ui-base text-foreground-subtle">
              {msg(needle ? "project.focusDialogNoMatch" : "project.focusDialogEmpty")}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function FocusRow({
  testId,
  checked,
  onChange,
  icon,
  label,
  detail,
  strong = false,
  indent = false,
  leading,
}: {
  testId: string;
  checked: boolean;
  onChange(checked: boolean): void;
  icon?: ReactNode;
  label: string;
  detail?: string;
  strong?: boolean;
  indent?: boolean;
  /** Fungu: tombol lipatan grup; diletakkan di LUAR label karena button di dalam label
   * menjadi labeled control dan mengambil klik baris (baris tak lagi mencentang). */
  leading?: ReactNode;
}) {
  // Seluruh baris adalah label supaya target klik lebar; tekan memberi umpan balik kecil (scale 0.99).
  const rowClass = `flex h-8 min-w-0 items-center gap-2 rounded-md px-2 transition-[background-color,transform] duration-150 ease-out hover:bg-surface-hover ${indent ? "pl-8" : ""}`;
  const content = (
    <>
      <Checkbox checked={checked} onCheckedChange={(value) => onChange(value === true)} />
      {icon}
      <span
        className={`min-w-0 flex-1 truncate text-ui-base ${strong ? "font-medium text-foreground" : "text-foreground"}`}
      >
        {label}
      </span>
      {detail ? (
        <span className="shrink-0 truncate text-ui-sm text-foreground-subtle">{detail}</span>
      ) : null}
    </>
  );
  if (!leading) {
    return (
      <label
        data-testid={testId}
        data-state={checked ? "checked" : "unchecked"}
        className={`${rowClass} cursor-pointer active:scale-[0.99]`}
      >
        {content}
      </label>
    );
  }
  return (
    <div data-testid={testId} data-state={checked ? "checked" : "unchecked"} className={rowClass}>
      {leading}
      <label className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-1 active:scale-[0.99]">
        {content}
      </label>
    </div>
  );
}
