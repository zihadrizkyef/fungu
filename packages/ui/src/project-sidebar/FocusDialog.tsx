import { useMemo, useState, type ReactNode } from "react";
import { Folder, MessagesSquare, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog.js";
import { Checkbox } from "@/components/ui/checkbox.js";
import { Button } from "@/components/ui/button.js";
import { cn } from "@/components/lib/utils.js";
import { SettingsSearchInput } from "@/settings/SettingsSearchInput.js";
import type { ProjectTask, ProjectTree, VirtualProject } from "@/project-sidebar/contract.js";
import { taskFocusKey, type ProjectFocusState } from "@/project-sidebar/focus.js";
import { projectKey, selectSortedProjects } from "@/project-sidebar/view.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";

const PAGE = 20;
const UNASSIGNED = "unassigned";

type Group = { key: string; project: VirtualProject | null; tasks: ProjectTask[] };

const badgeClass =
  "shrink-0 rounded-full bg-surface px-2 text-ui-xs tabular-nums text-foreground-subtle";

/**
 * Fungu: dialog Fokus dua panel master–detail (docs/project-focus.md).
 * Panel kiri memilih project, panel kanan mengatur chat project itu.
 * Aturan master–chat (interaksi dialog saja): chat hanya bisa dicentang bila
 * project-nya tercentang; bila project dilepas, kotak centang chat nonaktif dan
 * centang yang sudah ada tetap tersimpan (preferensi chat tidak diubah).
 * Centang langsung menulis ke pemilik preferensi, tanpa draf/tombol simpan.
 * Tanpa animasi tambahan: dialog ini dibuka berulang kali sepanjang hari.
 * Header punya tombol Add project yang menutup dialog ini lalu membuka dialog Buat project.
 */
export function FocusDialog({
  tree,
  focus,
  onProjectFocused,
  onTaskFocused,
  onClose,
  onCreateProject,
}: {
  tree: ProjectTree;
  focus: ProjectFocusState;
  onProjectFocused(project: VirtualProject, focused: boolean): void;
  onTaskFocused(task: ProjectTask, focused: boolean): void;
  onClose(): void;
  onCreateProject?(): void;
}) {
  const { intl } = useZCodeIntl();
  const msg = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id }, values);
  const [query, setQuery] = useState("");
  // Fungu: panel terpilih & halaman "Tampilkan semua" hanya tampilan dialog (tidak disimpan).
  const [selected, setSelected] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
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
  const matches = useMemo(() => {
    if (!needle) return [];
    return groups.flatMap((group) => {
      const nameMatches = group.project?.name.toLowerCase().includes(needle) ?? false;
      const tasks = nameMatches
        ? group.tasks
        : group.tasks.filter((task) => task.title.toLowerCase().includes(needle));
      return nameMatches || tasks.length ? [{ ...group, tasks }] : [];
    });
  }, [groups, needle]);

  // Default: project fokus pertama, supaya panel kanan langsung relevan saat dibuka.
  const activeKey =
    selected ?? groups.find((group) => focusedProjects.has(group.key))?.key ?? groups[0]?.key ?? "";
  const active = groups.find((group) => group.key === activeKey);
  const masterOff = Boolean(active?.project) && !focusedProjects.has(activeKey);

  // Fungu: dua tombol Pilih/Lepas semua yang level-nya dipisah supaya lingkup tiap tombol
  // jelas (label pane sebagai penanda). Level project = semua project; level chat = chat
  // pada lingkup panel kanan (project terpilih, atau hasil pencarian). Menulis preferensi
  // per item, sama seperti mencentang baris satu per satu.
  const focusableProjects = useMemo(
    () => groups.filter((group) => group.project !== null),
    [groups],
  );
  const allProjectsChecked =
    focusableProjects.length > 0 &&
    focusableProjects.every((group) => focusedProjects.has(group.key));
  const toggleAllProjects = () => {
    const target = !allProjectsChecked;
    for (const group of focusableProjects) {
      if (focusedProjects.has(group.key) !== target) {
        onProjectFocused(group.project!, target);
      }
    }
  };

  const chatScope = useMemo(
    () =>
      (needle ? matches : groups.filter((group) => group.key === activeKey)).flatMap((group) =>
        group.tasks.map((task) => ({ task, group })),
      ),
    [needle, matches, groups, activeKey],
  );
  const allChatsChecked =
    chatScope.length > 0 && chatScope.every(({ task }) => focusedTasks.has(taskFocusKey(task)));
  // Tanpa pencarian dan master tidak dicentang: kalau tidak ada chat tercentang untuk
  // dilepas, tombol chat dinonaktifkan (aturan master–chat melarang mencentang baru).
  const chatSelectAllDisabled =
    !chatScope.length ||
    (!needle &&
      masterOff &&
      chatScope.every(({ task }) => !focusedTasks.has(taskFocusKey(task))));
  const toggleAllChats = () => {
    const target = !allChatsChecked;
    for (const { task, group } of chatScope) {
      if (focusedTasks.has(taskFocusKey(task)) === target) continue;
      // Aturan master–chat: mencari mengcentang hanya chat dengan project tercentang;
      // melepas selalu boleh (termasuk centang lama yang tertahan aturan).
      if (target && group.project && !focusedProjects.has(group.key)) continue;
      onTaskFocused(task, target);
    }
  };

  let rightContent: ReactNode;
  if (needle) {
    rightContent = matches.length ? (
      <ul className="flex flex-col gap-2">
        {matches.map((group) => {
          const gate = group.project ? !focusedProjects.has(group.key) : false;
          const name = group.project?.name ?? msg("project.focusDialogUnassigned");
          return (
            <li key={group.key} className="flex flex-col gap-0.5">
              <div
                className="flex h-7 min-w-0 items-center gap-2 px-2 text-ui-sm font-medium text-foreground-subtle"
                data-testid={`focus-search-group-${group.key}`}
              >
                {group.project ? (
                  <Folder className="size-4 shrink-0 text-foreground-subtlest" aria-hidden />
                ) : (
                  <MessagesSquare
                    className="size-4 shrink-0 text-foreground-subtlest"
                    aria-hidden
                  />
                )}
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <span className={badgeClass}>{group.tasks.length}</span>
              </div>
              {group.tasks.map((task) => {
                const key = taskFocusKey(task);
                return (
                  <ChatRow
                    key={key}
                    testId={`focus-task-${task.taskId}`}
                    checked={focusedTasks.has(key)}
                    disabled={gate}
                    onChange={(checked) => onTaskFocused(task, checked)}
                    label={task.title || msg("taskList.untitled")}
                    ownerKey={group.key}
                    ownerProjectId={group.project?.id ?? ""}
                  />
                );
              })}
            </li>
          );
        })}
      </ul>
    ) : (
      <p className="px-2 py-6 text-center text-ui-base text-foreground-subtle">
        {msg("project.focusDialogNoMatch")}
      </p>
    );
  } else if (active && active.tasks.length) {
    const gate = active.project ? !focusedProjects.has(active.key) : false;
    const showAll = expanded.has(active.key);
    const tasks = showAll ? active.tasks : active.tasks.slice(0, PAGE);
    rightContent = (
      <ul className="flex flex-col gap-0.5">
        {tasks.map((task) => {
          const key = taskFocusKey(task);
          return (
            <li key={key}>
              <ChatRow
                testId={`focus-task-${task.taskId}`}
                checked={focusedTasks.has(key)}
                disabled={gate}
                onChange={(checked) => onTaskFocused(task, checked)}
                label={task.title || msg("taskList.untitled")}
                ownerKey={active.key}
                ownerProjectId={active.project?.id ?? ""}
              />
            </li>
          );
        })}
        {!showAll && active.tasks.length > PAGE ? (
          <li>
            <Button
              variant="ghost"
              size="sm"
              className="ml-2 h-7 w-fit px-2 text-ui-sm text-foreground-subtle"
              onClick={() => setExpanded((previous) => new Set([...previous, active.key]))}
            >
              {msg("project.focusDialogShowAll", { count: active.tasks.length })}
            </Button>
          </li>
        ) : null}
      </ul>
    );
  } else {
    rightContent = (
      <p className="px-2 py-6 text-center text-ui-sm text-foreground-subtle">
        {msg("project.focusDialogNoChats")}
      </p>
    );
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent
        className="flex h-[min(560px,80vh)] max-w-lg flex-col gap-3 sm:max-w-2xl"
        data-testid="focus-dialog"
      >
        <div className="flex items-start gap-2 pr-8">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <DialogTitle>{msg("project.focusDialogTitle")}</DialogTitle>
            <DialogDescription className="text-ui-sm text-foreground-subtle">
              {msg("project.focusDialogDescription")}
            </DialogDescription>
          </div>
          {onCreateProject ? (
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              data-testid="focus-dialog-add-project"
              onClick={onCreateProject}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              {msg("workspaceSidebar.addProject")}
            </Button>
          ) : null}
        </div>
        <SettingsSearchInput
          autoFocus
          value={query}
          placeholder={msg("project.focusDialogSearch")}
          onChange={(event) => setQuery(event.target.value)}
          onClear={() => setQuery("")}
          data-testid="focus-dialog-search"
        />
        <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] gap-2 sm:grid-cols-[220px_minmax(0,1fr)] sm:grid-rows-[minmax(0,1fr)]">
          {/* Panel kiri: memilih project yang ditampilkan panel kanan; semua grup selalu terlihat. */}
          <div className="min-h-0 max-h-40 overflow-y-auto overflow-x-hidden rounded-lg p-1 sm:max-h-none sm:border-r sm:border-border sm:pr-2">
            <div className="flex h-7 items-center gap-2 px-1">
              <span className="min-w-0 flex-1 truncate text-ui-xs font-medium text-foreground-subtlest">
                {msg("project.focusDialogProjectsLabel")}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 shrink-0 px-2 text-ui-xs text-foreground-subtle hover:text-foreground"
                disabled={!focusableProjects.length}
                data-testid="focus-dialog-select-all-projects"
                onClick={toggleAllProjects}
              >
                {msg(
                  allProjectsChecked
                    ? "project.focusDialogDeselectAll"
                    : "project.focusDialogSelectAll",
                )}
              </Button>
            </div>
            {groups.length ? (
              <ul className="flex flex-col gap-0.5">
                {groups.map((group) => (
                  <li key={group.key}>
                    <ProjectRow
                      group={group}
                      name={group.project?.name ?? msg("project.focusDialogUnassigned")}
                      active={group.key === activeKey}
                      checked={group.project ? focusedProjects.has(group.key) : false}
                      onSelect={setSelected}
                      onFocused={(checked) => onProjectFocused(group.project!, checked)}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-2 py-6 text-center text-ui-base text-foreground-subtle">
                {msg("project.focusDialogEmpty")}
              </p>
            )}
          </div>
          {/* Panel kanan: chat project terpilih; saat mencari, hasil lintas project. */}
          <div className="flex min-h-0 flex-col">
            <div className="flex h-7 items-center gap-2 px-2">
              <span className="min-w-0 flex-1 truncate text-ui-xs font-medium text-foreground-subtlest">
                {msg("project.focusDialogChatsLabel")}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 shrink-0 px-2 text-ui-xs text-foreground-subtle hover:text-foreground"
                disabled={chatSelectAllDisabled}
                data-testid="focus-dialog-select-all-chats"
                onClick={toggleAllChats}
              >
                {msg(
                  allChatsChecked
                    ? "project.focusDialogDeselectAll"
                    : "project.focusDialogSelectAll",
                )}
              </Button>
            </div>
            {masterOff && !needle ? (
              <p className="mx-1 mb-1 rounded-md bg-accent px-2 py-1.5 text-ui-sm text-foreground-subtle">
                {msg("project.focusDialogMasterOffNote")}
              </p>
            ) : null}
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-1">
              {rightContent}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Baris pilih project di panel kiri: klik baris = pilih, kotak di kanan = fokus. */
function ProjectRow({
  group,
  name,
  active,
  checked,
  onSelect,
  onFocused,
}: {
  group: Group;
  name: string;
  active: boolean;
  checked: boolean;
  onSelect(key: string): void;
  onFocused(checked: boolean): void;
}) {
  return (
    <div
      className={cn(
        "flex h-9 min-w-0 items-center gap-1 rounded-md px-1 transition-[background-color] duration-150",
        active ? "bg-selected" : "hover:bg-surface-hover",
      )}
    >
      <button
        type="button"
        className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-1 text-left active:scale-[0.99]"
        data-testid={`focus-project-select-${group.key}`}
        data-project-id={group.project?.id ?? ""}
        aria-current={active ? "true" : undefined}
        onClick={() => onSelect(group.key)}
      >
        {group.project ? (
          <Folder className="size-4 shrink-0 text-foreground-subtle" aria-hidden />
        ) : (
          <MessagesSquare className="size-4 shrink-0 text-foreground-subtle" aria-hidden />
        )}
        <span className="min-w-0 flex-1 truncate text-ui-base font-medium">{name}</span>
        <span className={badgeClass}>{group.tasks.length}</span>
      </button>
      {group.project ? (
        <label
          data-testid={`focus-project-${group.project.id}`}
          data-state={checked ? "checked" : "unchecked"}
          className="flex h-7 shrink-0 cursor-pointer items-center rounded-md px-2 active:scale-[0.99]"
        >
          <Checkbox checked={checked} onCheckedChange={(value) => onFocused(value === true)} />
        </label>
      ) : (
        // "Tanpa project" tidak punya master, jadi tanpa kotak centang.
        <span className="w-8 shrink-0" aria-hidden />
      )}
    </div>
  );
}

function ChatRow({
  testId,
  checked,
  disabled = false,
  onChange,
  label,
  ownerKey,
  ownerProjectId,
}: {
  testId: string;
  checked: boolean;
  disabled?: boolean;
  onChange(checked: boolean): void;
  label: string;
  ownerKey: string;
  ownerProjectId: string;
}) {
  // Seluruh baris label supaya target klik lebar; tekan memberi umpan balik kecil (scale 0.99).
  // Saat nonaktif (master tidak dicentang): baris div tanpa label dan checkbox disabled,
  // tapi data-state tetap mencerminkan preferensi tersimpan (centang lama tetap tampil).
  const rowClass = cn(
    "flex h-8 min-w-0 items-center gap-2 rounded-md px-2 transition-[background-color,transform] duration-150 ease-out",
    disabled
      ? "cursor-not-allowed"
      : "cursor-pointer hover:bg-surface-hover active:scale-[0.99]",
  );
  const content = (
    <>
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-ui-base",
          disabled ? "text-foreground-subtlest" : "text-foreground",
        )}
      >
        {label}
      </span>
      <Checkbox
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onChange(value === true)}
      />
    </>
  );
  const attrs = {
    "data-testid": testId,
    "data-state": checked ? ("checked" as const) : ("unchecked" as const),
    "data-owner-key": ownerKey,
    "data-owner-project-id": ownerProjectId,
  };
  if (disabled) {
    return (
      <div {...attrs} aria-disabled="true" className={rowClass}>
        {content}
      </div>
    );
  }
  return (
    <label {...attrs} className={rowClass}>
      {content}
    </label>
  );
}
