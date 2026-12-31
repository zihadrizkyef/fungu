import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Ellipsis, Plus, X } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.js";
import { Button } from "@/components/ui/button.js";
import { SettingsSearchInput } from "@/settings/SettingsSearchInput.js";
import type { ProjectTask, ProjectTree, VirtualProject } from "@/project-sidebar/contract.js";
import { taskFocusKey, type ProjectFocusState } from "@/project-sidebar/focus.js";
import {
  ageParts,
  buildFocusEntries,
  FOCUS_SECTIONS,
  groupByTime,
  lockFocusOrder,
  lockTaskOrder,
  matchesWords,
  ownerKeyOf,
  searchWords,
  snapshotFocusOrder,
  taskTime,
  type FocusEntry,
  type FocusSection,
  type TimeBucket,
} from "@/project-sidebar/focus-dialog-model.js";
import { ProjectRow, SectionHeader, TaskRow } from "@/project-sidebar/focus-dialog-rows.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";

const SECTION_LABEL: Record<FocusSection, string> = {
  frequent: "project.focusDialogSectionFrequent",
  idle: "project.focusDialogSectionIdle",
  empty: "project.focusDialogNoChats",
  other: "project.focusDialogSectionOther",
};

const BUCKET_LABEL: Record<TimeBucket, string> = {
  today: "project.focusDialogToday",
  week: "project.focusDialogWeek",
  older: "project.focusDialogOlder",
};

// Latar header menempel harus opak dan sama persis dengan kolomnya (surface di atas popover).
const leftHeaderClass = "-mx-2 bg-popover bg-linear-to-b from-surface to-surface pl-[18px]";
const headerButtonClass = "size-8 text-foreground-subtle";
const emptyClass = "px-6 py-12 text-center text-ui-base text-foreground-subtle";

/**
 * Fungu: dialog Fokus dua kolom (docs/project-focus.md): project di kiri, chat di kanan.
 * Kotak chat menunjukkan keadaan efektif (chat DAN project-nya difokuskan). Centang langsung
 * menulis ke pemilik preferensi, tanpa draf/tombol simpan. Pilihan project, pencarian, dan
 * sorotan hanya state tampilan dialog.
 */
export function FocusDialog({
  tree,
  focus,
  initialProjectKey,
  onProjectFocused,
  onTaskFocused,
  onClose,
  onCreateProject,
}: {
  tree: ProjectTree;
  focus: ProjectFocusState;
  initialProjectKey?: string | null;
  onProjectFocused(project: VirtualProject, focused: boolean): void;
  onTaskFocused(task: ProjectTask, focused: boolean): void;
  onClose(): void;
  onCreateProject?(): void;
}) {
  const { intl, locale } = useZCodeIntl();
  const msg = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id }, values);
  const ageFormat = useMemo(
    () => new Intl.RelativeTimeFormat(locale, { style: "narrow" }),
    [locale],
  );

  // Waktu dan urutan dibekukan saat dibuka supaya baris tidak melompat.
  const [now] = useState(() => Date.now());
  const [order] = useState(() => snapshotFocusOrder(buildFocusEntries(tree, now), taskFocusKey));
  const entries = useMemo(
    () => lockFocusOrder(buildFocusEntries(tree, now), order, taskFocusKey),
    [tree, now, order],
  );
  const focusedProjects = useMemo(() => new Set(focus.focusedProjects), [focus.focusedProjects]);
  const focusedTasks = useMemo(() => new Set(focus.focusedTasks), [focus.focusedTasks]);

  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState(
    () => (entries.find((entry) => entry.key === initialProjectKey) ?? entries[0])?.key ?? "",
  );
  // Penyempit hasil pencarian; null = semua project.
  const [only, setOnly] = useState<string | null>(null);
  const [cursor, setCursor] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);

  const entryName = (entry: FocusEntry) =>
    entry.project?.name ?? msg("project.focusDialogUnassigned");
  const taskTitle = (task: ProjectTask) => task.title || msg("taskList.untitled");
  const openedTime = (task: ProjectTask) => order.times.get(taskFocusKey(task)) ?? taskTime(task);
  const isProjectFocused = (entry: FocusEntry) =>
    entry.project === null || focusedProjects.has(entry.key);
  const isTaskChecked = (task: ProjectTask) =>
    focusedTasks.has(taskFocusKey(task)) &&
    (task.projectId === null || focusedProjects.has(ownerKeyOf(task)));

  const words = searchWords(query);
  const searching = words.length > 0;
  const entryByKey = new Map(entries.map((entry) => [entry.key, entry]));
  const selected = entryByKey.get(picked) ?? entries[0];
  const found = searching
    ? lockTaskOrder(
        entries.flatMap((entry) =>
          entry.tasks.filter((task) =>
            matchesWords(`${taskTitle(task)} ${entryName(entry)}`, words),
          ),
        ),
        order,
        taskFocusKey,
      )
    : [];
  const foundCounts = new Map<string, number>();
  for (const task of found) {
    foundCounts.set(ownerKeyOf(task), (foundCounts.get(ownerKeyOf(task)) ?? 0) + 1);
  }
  const resultEntries = searching
    ? entries.filter((entry) => foundCounts.has(entry.key) || matchesWords(entryName(entry), words))
    : [];
  let listed: readonly ProjectTask[] = selected?.tasks ?? [];
  if (searching) {
    listed = only === null ? found : found.filter((task) => ownerKeyOf(task) === only);
  }
  const groups = groupByTime(listed, openedTime, now);
  // Urutan baris seperti yang tampil; dipakai sorotan panah dan Enter.
  const rows = groups.flatMap((group) => group.items);
  const activeIndex = Math.min(cursor, rows.length - 1);
  const activeTask = rows[activeIndex];

  const projectCount = entries.filter(
    (entry) => entry.project !== null && focusedProjects.has(entry.key),
  ).length;
  const chatCount = entries.reduce(
    (sum, entry) => sum + entry.tasks.filter(isTaskChecked).length,
    0,
  );

  // Project yang belum difokuskan ikut difokuskan; centang lamanya dibersihkan sekali per
  // project sebelum mencentang, supaya chat lain tidak muncul tanpa diminta.
  const checkTasks = (tasks: readonly ProjectTask[]) => {
    const wanted = new Set(tasks.map(taskFocusKey));
    for (const key of new Set(tasks.map(ownerKeyOf))) {
      const entry = entryByKey.get(key);
      if (!entry?.project || focusedProjects.has(key)) continue;
      for (const other of entry.tasks) {
        const otherKey = taskFocusKey(other);
        if (focusedTasks.has(otherKey) && !wanted.has(otherKey)) onTaskFocused(other, false);
      }
      onProjectFocused(entry.project, true);
    }
    for (const task of tasks) onTaskFocused(task, true);
  };
  const setTaskChecked = (task: ProjectTask, checked: boolean) => {
    if (checked) checkTasks([task]);
    else onTaskFocused(task, false);
  };
  const uncheckListed = () => {
    for (const task of listed) {
      if (focusedTasks.has(taskFocusKey(task))) onTaskFocused(task, false);
    }
  };
  const setAllProjects = (focused: boolean) => {
    for (const entry of entries) {
      if (entry.project && focusedProjects.has(entry.key) !== focused) {
        onProjectFocused(entry.project, focused);
      }
    }
  };

  const scrollToTop = (column: HTMLDivElement | null) => {
    if (column) column.scrollTop = 0;
  };
  const updateQuery = (value: string) => {
    setQuery(value);
    setOnly(null);
    setCursor(searchWords(value).length ? 0 : -1);
    scrollToTop(leftRef.current);
    scrollToTop(rightRef.current);
  };
  const clearQuery = () => {
    updateQuery("");
    inputRef.current?.focus();
  };
  const selectProject = (key: string | null) => {
    if (searching) setOnly(key);
    else if (key !== null) setPicked(key);
    setCursor(-1);
    scrollToTop(rightRef.current);
  };

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setCursor(Math.max(0, Math.min(rows.length - 1, activeIndex + step)));
    } else if (event.key === "Enter" && activeTask) {
      event.preventDefault();
      setTaskChecked(activeTask, !isTaskChecked(activeTask));
    }
  };

  const projectRow = (entry: FocusEntry) => {
    const project = entry.project;
    const name = entryName(entry);
    return (
      <ProjectRow
        key={entry.key}
        testId={`focus-group-${entry.key}`}
        name={name}
        words={words}
        count={searching ? (foundCounts.get(entry.key) ?? 0) : entry.tasks.length}
        selected={(searching ? only : selected?.key) === entry.key}
        focused={isProjectFocused(entry)}
        onSelect={() => selectProject(entry.key)}
        checkbox={
          project
            ? {
                testId: `focus-project-${project.id}`,
                label: msg("project.focusDialogFocusProject", { name }),
                onChange: (focused) => onProjectFocused(project, focused),
              }
            : undefined
        }
      />
    );
  };

  const taskList = groups.map((group) => (
    <div key={group.bucket}>
      <SectionHeader className="bg-popover">{msg(BUCKET_LABEL[group.bucket])}</SectionHeader>
      {group.items.map((task) => {
        const ownerKey = ownerKeyOf(task);
        const owner = entryByKey.get(ownerKey);
        const { value, unit } = ageParts(openedTime(task), now);
        return (
          <TaskRow
            key={taskFocusKey(task)}
            taskId={task.taskId}
            title={taskTitle(task)}
            ownerName={searching && owner ? entryName(owner) : undefined}
            age={ageFormat.format(value, unit)}
            words={words}
            checked={isTaskChecked(task)}
            highlighted={activeTask === task}
            ownerKey={ownerKey}
            ownerProjectId={task.projectId ?? ""}
            onChange={(checked) => setTaskChecked(task, checked)}
          />
        );
      })}
    </div>
  ));
  const noChats = <p className={emptyClass}>{msg("project.focusDialogNoChats")}</p>;

  const projectStatus = (entry: FocusEntry) => {
    if (!isProjectFocused(entry)) return msg("project.focusDialogNotFocused");
    if (!entry.tasks.length) return msg("project.focusDialogInFocus");
    return msg("project.focusDialogShownChats", {
      shown: entry.tasks.filter(isTaskChecked).length,
      total: entry.tasks.length,
    });
  };

  const leftColumn = searching ? (
    <>
      <SectionHeader className={leftHeaderClass}>{msg("project.focusDialogResults")}</SectionHeader>
      <ProjectRow
        name={msg("project.focusDialogAllProjects")}
        words={[]}
        count={found.length}
        selected={only === null}
        focused
        onSelect={() => selectProject(null)}
      />
      {resultEntries.map(projectRow)}
    </>
  ) : (
    FOCUS_SECTIONS.map((section) => {
      const inSection = entries.filter((entry) => entry.section === section);
      return inSection.length ? (
        <div key={section}>
          <SectionHeader className={leftHeaderClass}>{msg(SECTION_LABEL[section])}</SectionHeader>
          {inSection.map(projectRow)}
        </div>
      ) : null;
    })
  );

  const searchResults = () => {
    if (rows.length) return taskList;
    if (resultEntries.length) return noChats;
    return (
      <div className={emptyClass}>
        <p className="[overflow-wrap:anywhere]">{msg("project.focusDialogNoMatch", { query })}</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={clearQuery}>
          {msg("project.focusDialogClearSearch")}
        </Button>
      </div>
    );
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent
        // Tombol tutup ditaruh sendiri di baris header supaya sejajar dengan tombol lain.
        showCloseButton={false}
        className="fungu-focus-dialog flex h-[min(600px,85vh)] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden rounded-[14px] p-0 sm:max-w-[860px]"
        data-testid="focus-dialog"
        // Esc pertama menghapus pencarian; Esc berikutnya baru menutup.
        onEscapeKeyDown={(event) => {
          if (event.isComposing) event.preventDefault();
          else if (query) {
            event.preventDefault();
            clearQuery();
          }
        }}
      >
        <div className="flex items-center gap-1.5 pt-3.5 pr-3.5 pb-2.5 pl-5">
          <DialogTitle className="text-ui-lg font-semibold">
            {msg("project.focusDialogTitle")}
          </DialogTitle>
          <DialogDescription className="ml-2 min-w-0 flex-1 truncate text-ui-sm text-foreground-subtle max-[720px]:invisible">
            {msg("project.focusDialogSummary", { projects: projectCount, chats: chatCount })}
          </DialogDescription>
          {onCreateProject ? (
            <Button
              variant="ghost"
              size="icon-sm"
              className={headerButtonClass}
              aria-label={msg("workspaceSidebar.addProject")}
              title={msg("workspaceSidebar.addProject")}
              data-testid="focus-dialog-add-project"
              onClick={onCreateProject}
            >
              <Plus className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className={headerButtonClass}
                aria-label={msg("project.focusDialogMenu")}
                title={msg("project.focusDialogMenu")}
                data-testid="focus-dialog-menu"
              >
                <Ellipsis className="size-4" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                data-testid="focus-dialog-check-chats"
                onSelect={() => checkTasks(listed.filter((task) => !isTaskChecked(task)))}
              >
                {msg("project.focusDialogCheckChats")}
              </DropdownMenuItem>
              <DropdownMenuItem data-testid="focus-dialog-uncheck-chats" onSelect={uncheckListed}>
                {msg("project.focusDialogUncheckChats")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                data-testid="focus-dialog-check-projects"
                onSelect={() => setAllProjects(true)}
              >
                {msg("project.focusDialogCheckProjects")}
              </DropdownMenuItem>
              <DropdownMenuItem
                data-testid="focus-dialog-uncheck-projects"
                onSelect={() => setAllProjects(false)}
              >
                {msg("project.focusDialogUncheckProjects")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <DialogClose asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className={headerButtonClass}
              aria-label={msg("common.close")}
              title={msg("common.close")}
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </DialogClose>
        </div>
        <SettingsSearchInput
          ref={inputRef}
          autoFocus
          containerClassName="mx-4 mb-3"
          className="fungu-focus-search h-10 rounded-lg"
          value={query}
          placeholder={msg("project.focusDialogSearch")}
          aria-label={msg("project.focusDialogSearch")}
          clearLabel={msg("project.focusDialogClearSearch")}
          onChange={(event) => updateQuery(event.target.value)}
          onClear={clearQuery}
          onKeyDown={onSearchKeyDown}
          data-testid="focus-dialog-search"
        />
        {!entries.length ? (
          <p className={`${emptyClass} flex-1 border-t border-border`}>
            {msg("project.focusDialogEmpty")}
          </p>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-[272px_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] border-t border-border max-[720px]:grid-cols-1 max-[720px]:grid-rows-[38%_minmax(0,1fr)]">
            <div
              ref={leftRef}
              data-focus-scroll
              className="min-h-0 overflow-y-auto border-r border-border bg-surface px-2 pb-3 max-[720px]:border-r-0 max-[720px]:border-b"
            >
              {leftColumn}
            </div>
            <div ref={rightRef} data-focus-scroll className="min-h-0 overflow-y-auto px-3 pb-3.5">
              {searching ? (
                searchResults()
              ) : selected ? (
                <>
                  <div className="flex items-baseline gap-2.5 px-2.5 pt-3.5">
                    <h3 className="min-w-0 text-ui-lg font-semibold [overflow-wrap:anywhere]">
                      {entryName(selected)}
                    </h3>
                    <span className="shrink-0 text-ui-sm text-foreground-subtle">
                      {projectStatus(selected)}
                    </span>
                  </div>
                  {rows.length ? taskList : noChats}
                </>
              ) : null}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
