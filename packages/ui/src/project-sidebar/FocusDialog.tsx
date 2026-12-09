import { useMemo, useState } from "react";
import {
  ChevronRight,
  ChevronsDown,
  ChevronsUp,
  Folder,
  Lock,
  MessagesSquare,
  Plus,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog.js";
import { Checkbox } from "@/components/ui/checkbox.js";
import { Button } from "@/components/ui/button.js";
import { cn } from "@/components/lib/utils.js";
import { SettingsSearchInput } from "@/settings/SettingsSearchInput.js";
import type { ProjectTask, ProjectTree, VirtualProject } from "@/project-sidebar/contract.js";
import { taskFocusKey, type ProjectFocusState } from "@/project-sidebar/focus.js";
import { projectKey, selectSortedProjects } from "@/project-sidebar/view.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";

const UNASSIGNED = "unassigned";

type Group = { key: string; project: VirtualProject | null; tasks: ProjectTask[] };

const badgeClass =
  "shrink-0 rounded-full bg-surface px-2 text-ui-xs tabular-nums text-foreground-subtle";

const bulkRowLabelClass =
  "shrink-0 text-ui-xs font-medium uppercase tracking-wide text-foreground-subtlest";

const bulkButtonClass =
  "h-6 shrink-0 px-2 text-ui-xs text-foreground-subtle hover:text-foreground";

/**
 * Fungu: dialog Fokus berupa satu daftar accordion (docs/project-focus.md).
 * Setiap project (termasuk "Tanpa project") adalah header grup yang bisa dibuka/tutup;
 * chat tampil sebagai baris di dalam grup saat terbuka. Pencarian menyaring project dan
 * chat sekaligus lalu membuka grup yang cocok, dan tombol Buka/Tutup semua bekerja pada
 * grup yang sedang tampil. Aturan master–chat (interaksi dialog saja): chat hanya bisa
 * dicentang bila project-nya tercentang; bila project dilepas, kotak centang chat nonaktif
 * dan centang yang sudah ada tetap tersimpan (preferensi chat tidak diubah).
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
  // Fungu: state buka/tutup grup hanya tampilan dialog (tidak disimpan). `searchClosed`
  // mencatat grup hasil yang ditutup manual saat mencari; kata kunci baru meresetnya.
  const [searchClosed, setSearchClosed] = useState<ReadonlySet<string>>(new Set());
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

  // Default saat dibuka: project fokus pertama, bila tidak ada maka grup pertama.
  // Grup lain tertutup; user membukanya sendiri lewat header. State ini hanya tampilan
  // dialog, jadi initializer cukup berjalan sekali.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => {
    const first =
      groups.find((group) => group.project !== null && focusedProjects.has(group.key))?.key ??
      groups[0]?.key;
    return first ? new Set([first]) : new Set();
  });

  const needle = query.trim().toLowerCase();
  const searching = needle.length > 0;

  // Pencarian mencari chat DAN project: nama project cocok menampilkan semua chat-nya,
  // judul chat cocok menampilkan grup itu dengan hanya chat yang cocok.
  const visibleGroups = useMemo(() => {
    if (!needle) return groups;
    return groups.flatMap((group) => {
      const nameMatches = group.project?.name.toLowerCase().includes(needle) ?? false;
      const tasks = nameMatches
        ? group.tasks
        : group.tasks.filter((task) => task.title.toLowerCase().includes(needle));
      return nameMatches || tasks.length ? [{ ...group, tasks }] : [];
    });
  }, [groups, needle]);

  // Saat mencari, semua grup hasil otomatis terbuka (kecuali ditutup manual sesudahnya).
  const openGroups = useMemo(
    () =>
      visibleGroups.filter((group) =>
        searching ? !searchClosed.has(group.key) : expanded.has(group.key),
      ),
    [visibleGroups, searching, searchClosed, expanded],
  );
  const openKeys = useMemo(() => new Set(openGroups.map((group) => group.key)), [openGroups]);
  const allGroupsOpen = visibleGroups.length > 0 && openGroups.length === visibleGroups.length;

  const updateQuery = (value: string) => {
    setQuery(value);
    // Kata kunci berubah: grup hasil dibuka lagi, penutupan manual sebelumnya direset.
    setSearchClosed(new Set());
  };

  const toggleGroup = (key: string) => {
    if (searching) {
      setSearchClosed((previous) => {
        const next = new Set(previous);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
      return;
    }
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // Tombol Buka/Tutup semua hanya menyentuh grup yang sedang tampil (hasil pencarian
  // saat mencari). Label mengikuti keadaan: masih ada tertutup → Buka semua.
  const toggleAllGroups = () => {
    if (!visibleGroups.length) return;
    const openAll = !allGroupsOpen;
    if (searching) {
      setSearchClosed((previous) => {
        const next = new Set(previous);
        for (const group of visibleGroups) {
          if (openAll) next.delete(group.key);
          else next.add(group.key);
        }
        return next;
      });
      return;
    }
    setExpanded((previous) => {
      const next = new Set(previous);
      for (const group of visibleGroups) {
        if (openAll) next.add(group.key);
        else next.delete(group.key);
      }
      return next;
    });
  };

  // Fungu: dua tombol Pilih/Lepas semua yang level-nya dipisah supaya lingkup tiap tombol
  // jelas (label level sebagai penanda). Level project = semua project; level chat = chat
  // pada grup yang sedang terbuka (saat mencari, hanya chat hasil di grup terbuka).
  // Menulis preferensi per item, sama seperti mencentang baris satu per satu.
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
    () => openGroups.flatMap((group) => group.tasks.map((task) => ({ task, group }))),
    [openGroups],
  );
  // Chat dengan project tidak tercentang tidak bisa dicentang baru, jadi dihitung
  // "sudah" untuk label tombol; Lepas semua tetap melepas centang lama yang tertahan.
  const allChatsChecked =
    chatScope.length > 0 &&
    chatScope.every(
      ({ task, group }) =>
        focusedTasks.has(taskFocusKey(task)) ||
        (Boolean(group.project) && !focusedProjects.has(group.key)),
    );
  const chatSelectAllDisabled = !chatScope.some(
    ({ task, group }) =>
      !group.project || focusedProjects.has(group.key) || focusedTasks.has(taskFocusKey(task)),
  );
  const toggleAllChats = () => {
    const target = !allChatsChecked;
    for (const { task, group } of chatScope) {
      if (focusedTasks.has(taskFocusKey(task)) === target) continue;
      // Aturan master–chat: mencentang hanya chat dengan project tercentang;
      // melepas selalu boleh (termasuk centang lama yang tertahan aturan).
      if (target && group.project && !focusedProjects.has(group.key)) continue;
      onTaskFocused(task, target);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent
        className="fungu-focus-dialog flex h-[min(560px,80vh)] max-w-lg flex-col gap-3 sm:max-w-2xl"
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
          onChange={(event) => updateQuery(event.target.value)}
          onClear={() => updateQuery("")}
          data-testid="focus-dialog-search"
        />
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1">
          <span className={bulkRowLabelClass}>{msg("project.focusDialogProjectsLabel")}</span>
          <Button
            variant="ghost"
            size="sm"
            className={bulkButtonClass}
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
          <span className={bulkRowLabelClass}>{msg("project.focusDialogChatsLabel")}</span>
          <Button
            variant="ghost"
            size="sm"
            className={bulkButtonClass}
            disabled={chatSelectAllDisabled}
            data-testid="focus-dialog-select-all-chats"
            onClick={toggleAllChats}
          >
            {msg(
              allChatsChecked ? "project.focusDialogDeselectAll" : "project.focusDialogSelectAll",
            )}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn(bulkButtonClass, "ml-auto")}
            disabled={!visibleGroups.length}
            aria-expanded={allGroupsOpen}
            data-testid="focus-dialog-toggle-all"
            onClick={toggleAllGroups}
          >
            {allGroupsOpen ? (
              <ChevronsUp className="size-3.5" aria-hidden="true" />
            ) : (
              <ChevronsDown
                className="fungu-focus-accent-icon size-3.5"
                aria-hidden="true"
              />
            )}
            {msg(
              allGroupsOpen
                ? "project.focusDialogCollapseAll"
                : "project.focusDialogExpandAll",
            )}
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-1">
          {!groups.length ? (
            <p className="px-2 py-6 text-center text-ui-sm text-foreground-subtle">
              {msg("project.focusDialogEmpty")}
            </p>
          ) : !visibleGroups.length ? (
            <p className="px-2 py-6 text-center text-ui-sm text-foreground-subtle">
              {msg("project.focusDialogNoMatch")}
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5 pb-1">
              {visibleGroups.map((group, index) => {
                const open = openKeys.has(group.key);
                const project = group.project;
                const locked = project !== null && !focusedProjects.has(group.key);
                const name = project?.name ?? msg("project.focusDialogUnassigned");
                const bodyId = `fungu-focus-group-body-${index}`;
                return (
                  <li key={group.key} className="flex flex-col">
                    {/* Header grup: klik = buka/tutup; kotak project terpisah supaya
                        klik header tidak ikut mencentang project. */}
                    <div className="flex min-w-0 items-center gap-1 rounded-md transition-colors hover:bg-surface-hover">
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={bodyId}
                        data-testid={`focus-group-${group.key}`}
                        className="flex h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-1 text-left"
                        onClick={() => toggleGroup(group.key)}
                      >
                        <ChevronRight
                          className={cn(
                            "size-4 shrink-0 text-foreground-subtlest transition-transform duration-150",
                            open && "rotate-90",
                          )}
                          aria-hidden="true"
                        />
                        {project ? (
                          <Folder
                            className="fungu-focus-accent-icon size-4 shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <MessagesSquare
                            className="fungu-focus-accent-icon size-4 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span className="min-w-0 flex-1 truncate text-ui-base font-medium">
                          {name}
                        </span>
                        <span className={badgeClass}>{group.tasks.length}</span>
                      </button>
                      {project ? (
                        <label
                          data-testid={`focus-project-${project.id}`}
                          data-state={focusedProjects.has(group.key) ? "checked" : "unchecked"}
                          className="flex h-7 shrink-0 cursor-pointer items-center rounded-md px-2 active:scale-[0.99]"
                        >
                          <Checkbox
                            checked={focusedProjects.has(group.key)}
                            onCheckedChange={(value) => onProjectFocused(project, value === true)}
                          />
                        </label>
                      ) : (
                        // "Tanpa project" tidak punya master, jadi tanpa kotak centang.
                        <span className="w-8 shrink-0" aria-hidden="true" />
                      )}
                    </div>
                    <div
                      id={bodyId}
                      hidden={!open}
                      className="flex flex-col gap-0.5 pb-1 pl-6"
                    >
                      {open ? (
                        <>
                          {locked ? (
                            <p className="fungu-focus-note mr-1 my-0.5 flex items-start gap-1.5 rounded-md px-2 py-1.5 text-ui-sm text-foreground-subtle">
                              <Lock
                                className="fungu-focus-accent-icon mt-0.5 size-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>{msg("project.focusDialogMasterOffNote")}</span>
                            </p>
                          ) : null}
                          {group.tasks.length ? (
                            group.tasks.map((task) => {
                              const key = taskFocusKey(task);
                              return (
                                <ChatRow
                                  key={key}
                                  testId={`focus-task-${task.taskId}`}
                                  checked={focusedTasks.has(key)}
                                  disabled={locked}
                                  onChange={(checked) => onTaskFocused(task, checked)}
                                  label={task.title || msg("taskList.untitled")}
                                  ownerKey={group.key}
                                  ownerProjectId={project?.id ?? ""}
                                />
                              );
                            })
                          ) : (
                            <p className="px-2 py-2 text-ui-sm text-foreground-subtle">
                              {msg("project.focusDialogNoChats")}
                            </p>
                          )}
                        </>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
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
