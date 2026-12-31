import { SidebarTooltipProvider } from "@/ControlHintTooltip.js";
export { readProjectSidebarView } from "@/project-sidebar/view-preference.js";
import { SortableProjects } from "@/project-sidebar/SortableProjects.js";
export { ArchiveManagement } from "@/project-sidebar/ArchiveManagement.js";
export { useWebRemoteControlRendererActions } from "@/project-sidebar/useWebRemoteControlRendererActions.js";
export { ProjectManagement } from "@/project-sidebar/ProjectManagement.js";
import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ScrollFadeViewport } from "@/components/ui/scroll-fade-viewport.js";
import { Button } from "@/components/ui/button.js";
import { History } from "lucide-react";
import { TID_SIDEBAR } from "@zcode/shared/test-ids";
import { remoteHostIdFromWorkspaceIdentity } from "@/project-sidebar/contract.js";
import type {
  ProjectSidebarProps,
  ProjectTask,
  VirtualProject,
  Locale,
  Theme,
  RemoteProjectHost,
  TaskRevealTarget,
} from "@/project-sidebar/contract.js";
import { useProjectPinIntent } from "@/project-sidebar/useProjectPinIntent.js";
import { ProjectTaskListContext } from "@/project-sidebar/ProjectTaskListContext.js";
import { useWebRemoteControlStatus } from "@/hooks/useWebRemoteControlStatus.js";
import { useProjectRemoteSync } from "@/project-sidebar/useProjectRemoteSync.js";
import { useProjectConnectionDiagnostics } from "@/project-sidebar/useProjectConnectionDiagnostics.js";
import { useWebRemoteControlFeatureEnabled } from "@/WebRemoteControlFeatureProvider.js";
import { useProjectDirectory } from "@/project-sidebar/ProjectDirectoryProvider.js";
export {
  ProjectDirectoryProvider,
  useOptionalProjectDirectory,
  useOptionalProjectDirectoryActions,
  useOptionalProjectSelectionDirectory,
} from "@/project-sidebar/ProjectDirectoryProvider.js";
export { ProjectComposerMenu } from "@/project-sidebar/ProjectComposerMenu.js";
export * from "@/project-sidebar/canvas-exports.js";
import { useProjectTaskNavigation } from "@/project-sidebar/useProjectTaskNavigation.js";
import { useAppControlNavigation } from "@/project-sidebar/useAppControlNavigation.js";
import { useProjectFileTree } from "@/project-sidebar/useProjectFileTree.js";
import {
  selectProjectRows,
  selectSortedProjects,
  projectKey,
  projectHasUnread,
  projectSourceServerId,
} from "@/project-sidebar/view.js";
import { TaskGroupedView } from "@/project-sidebar/TaskGroupedView.js";
import {
  applyCanvasProjectFocus,
  applyProjectFocus,
  taskFocusKey,
} from "@/project-sidebar/focus.js";
import { useTaskFocus } from "@/project-sidebar/useTaskFocus.js";
import { FocusDialog } from "@/project-sidebar/FocusDialog.js";
import { taskGroupKey } from "@/project-sidebar/grouped-view.js";
import { matchesRevealTask, useRevealTaskInViewport } from "@/project-sidebar/task-reveal.js";
import { ProjectTaskRows } from "@/project-sidebar/ProjectTaskRows.js";
import { usePromptDraftActions } from "@/project-sidebar/usePromptDraftActions.js";
import type { ChatComposerAttachment } from "@/lib/chatAttachments.js";
import { usePromptDraftStore, draftProjectKey } from "@/store/promptDraftStore.js";
import type { PromptDraft } from "@/store/promptDraftStore.js";
import {
  ProjectSidebarNode,
  runProjectAction as action,
} from "@/project-sidebar/ProjectSidebarNode.js";
import { ProjectCreation } from "@/project-sidebar/ProjectCreation.js";
import { ProjectEditor } from "@/project-sidebar/ProjectEditor.js";
import { RemoteProjectPicker } from "@/project-sidebar/RemoteProjectPicker.js";
import { ProjectSections } from "@/project-sidebar/ProjectSections.js";
import { ProjectSidebarListHeader } from "@/project-sidebar/ProjectSidebarListHeader.js";
import { CanvasView } from "@/project-sidebar/canvas/CanvasView.js";
import { useCanvasTreeStore } from "@/project-sidebar/canvas/canvas-tree-store.js";
import { canvasStorageScopeKey } from "@/project-sidebar/canvas/canvas-scope.js";
import { useCanvasBranchAdoption } from "@/project-sidebar/canvas/canvas-branch-adoption.js";
import { useCanvasSearchIntent } from "@/project-sidebar/canvas/canvas-search-intent.js";
import {
  useCanvasProjectCatalogPublisher,
  type CanvasProjectCatalogItem,
} from "@/project-sidebar/canvas/canvas-project-catalog.js";
import { ProjectSidebarNavigation } from "@/project-sidebar/ProjectSidebarNavigation.js";
import { HomeOnlyWorkspaceRows } from "@/project-sidebar/HomeOnlyWorkspaceRows.js";
import { WorkspaceSidebarFooter } from "@/WorkspaceSidebarFooter.js";
import { SidebarBottomActivity } from "@/sidebar-activity/SidebarBottomActivity.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useTabStoreApi } from "@/store/TabStoreProvider.js";
import { useZCodeSessionStore } from "@/store/zcodeSessionStore.js";
import { useZCodeStore } from "@/store/StoreProvider.js";
import { useCodingPlanUpgradeDialog } from "@/settings/CodingPlanUpgradeDialogProvider.js";
export { attachRemoteProjectWorkspace } from "@/project-sidebar/remote-navigation.js";
export { useRemoteWorkspaceConnectionGate } from "@/project-sidebar/useRemoteWorkspaceConnectionGate.js";
export { resolveEntryProject } from "@/project-sidebar/view.js";
export type {
  SidebarFileTreeOpenRequest,
  ProjectSidebarProps,
} from "@/project-sidebar/contract.js";

// 右侧面板显隐曾让所有项目的菜单和 Tooltip 重渲染；只隔离无关父更新，保留目录/context 订阅。
export const ProjectSidebar = memo(function ProjectSidebar(props: ProjectSidebarProps) {
  const {
    tree: authoritativeTree,
    factTree,
    directory,
    service,
    remoteService,
    availability,
    hostReadErrors,
    refresh,
    error,
    loading,
    preferences,
    groups,
    deviceNames,
    revealRequest,
    finishReveal,
  } = useProjectDirectory();
  const { tree: fullTree, pin } = useProjectPinIntent(authoritativeTree);
  // Fungu: sidebar hanya menampilkan daftar fokus (docs/project-focus.md);
  // dialog History, navigasi, dan composer tetap memakai tree lengkap.
  const { focus } = preferences;
  const focusWorkspaceKey = props.workspaceIdentity?.trim() || props.workspacePath;
  // Fungu: kanvas adalah panel proyek se-Host, bukan milik satu folder workspace. Tombol +
  // membuka tab workspace folder proyek; bila tata letak dikunci per workspace, kanvas
  // ter-mount ulang lalu memuat state lain dan kamera bergeser (bug 2026-12-02). Kunci per
  // Host membuat satu tata letak berlaku untuk semua tab workspace lokal di panel yang sama.
  const canvasStorageScope = useMemo(
    () => canvasStorageScopeKey(props.workspaceIdentity),
    [props.workspaceIdentity],
  );
  const canvasLegacyStorageKeys = useMemo(() => [focusWorkspaceKey], [focusWorkspaceKey]);
  // Fungu: catatan yang project-nya sudah dihapus tampil sebagai catatan bebas. Daftar project
  // lengkap (bukan tree fokus) membedakan "project hanya lepas fokus" dari "project sudah dihapus"
  // (docs/fungu/catatan-kanvas.md §Penyimpanan).
  const canvasKnownProjectIds = useMemo(
    () => new Set(fullTree.projects.map((project) => project.id)),
    [fullTree.projects],
  );
  const focusActiveTaskId = useZCodeSessionStore(
    (state) => state.workspaces[focusWorkspaceKey]?.activeTaskId ?? null,
  );
  const focusActiveTask = useMemo(
    () =>
      focusActiveTaskId ? { workspaceKey: focusWorkspaceKey, taskId: focusActiveTaskId } : null,
    [focusActiveTaskId, focusWorkspaceKey],
  );
  // Fungu: chat/project baru masuk ke cabang kanvas yang sedang dibuka (docs/fungu/pohon-kanvas.md).
  const adoptFreshTask = useCanvasBranchAdoption({
    scope: canvasStorageScope,
    tree: fullTree,
    loading,
    focusedProjects: focus.focusedProjects,
  });
  const { visibleActive, setTaskFocusedByUser } = useTaskFocus(
    fullTree,
    loading,
    focusActiveTask,
    focus.focusedTasks,
    preferences.setTaskFocused,
    preferences.setProjectFocused,
    adoptFreshTask,
  );
  const tree = useMemo(
    () => applyProjectFocus(fullTree, focus, visibleActive),
    [fullTree, focus, visibleActive],
  );
  // Fungu: kanvas lebih ketat daripada sidebar (docs/fungu/kanvas.md §Isi). Sidebar boleh
  // menampilkan chat yang sedang dibuka walau project-nya tidak difokuskan; kanvas tidak, jadi
  // node chat itu beserta project pemiliknya tidak boleh tergambar di kanvas.
  const canvasTree = useMemo(
    () => applyCanvasProjectFocus(tree, focus.focusedProjects),
    [tree, focus.focusedProjects],
  );
  const unreadTree = useMemo(
    () => applyProjectFocus(authoritativeTree, focus, visibleActive),
    [authoritativeTree, focus, visibleActive],
  );
  // Fungu: null = dialog History tertutup; projectKey = project yang terpilih saat dibuka.
  const [focusDialog, setFocusDialog] = useState<{ projectKey: string | null } | null>(null);
  const openFocusDialog = useCallback(
    (project?: VirtualProject) =>
      setFocusDialog({ projectKey: project ? projectKey(project) : null }),
    [],
  );
  const remoteSync = useProjectRemoteSync(directory);
  const diagnostics = useProjectConnectionDiagnostics(directory, props, hostReadErrors);
  const navigateToTask = useProjectTaskNavigation(props, fullTree, remoteService);
  useAppControlNavigation(props, fullTree, navigateToTask);
  const requestChatPanelVisible = props.onRequestChatPanelVisible;
  const onSelectTask = useCallback<ProjectSidebarProps["onSelectTask"]>(
    (...args) => {
      // Fungu: membuka chat dari daftar/kanvas menampilkan lagi panel chat yang ditutup tombol X.
      requestChatPanelVisible?.();
      void navigateToTask(...args);
    },
    [navigateToTask, requestChatPanelVisible],
  );
  const { intl, localePreference, setLocalePreference } = useZCodeIntl();
  const tabStore = useTabStoreApi();
  const setTheme = useZCodeStore((state) => state.setTheme);
  const { openCodingPlanUpgrade } = useCodingPlanUpgradeDialog();
  const { view, setView } = preferences;
  // Fungu 2026-12-06: Shell pemilik tata letak dan menentukan kapan kanvas menjadi lapisan utama
  // jendela (docs/fungu/kanvas.md § Kanvas sebagai lapisan utama). Sidebar hanya merender isi
  // kanvas lalu memindahkannya ke host Shell lewat portal, sehingga kanvas tidak lagi berada di
  // dalam sidebar dan tetap tampil saat sidebar ditutup.
  const canvasSurfaceMode = Boolean(props.canvasSurfaceMode);
  const canvasSurfaceHost = props.canvasSurfaceHost ?? null;
  const sidebarRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeTask = useZCodeSessionStore((state) =>
    revealRequest
      ? state.workspaces[props.workspaceIdentity?.trim() || props.workspacePath]?.activeTaskId
      : null,
  );
  const revealRow =
    revealRequest &&
    revealRequest.view === view &&
    view !== "unread" &&
    activeTask &&
    matchesRevealTask(
      {
        taskId: activeTask,
        workspacePath: props.workspacePath,
        workspaceIdentity: props.workspaceIdentity,
      },
      revealRequest.target,
    )
      ? (factTree.tasks.find(
          (task) => !task.archived && matchesRevealTask(task, revealRequest.target),
        ) ?? null)
      : null;
  const targetAddress = revealRow ? revealRequest?.target : undefined;
  const targetHost = revealRow?.hostId;
  const targetProject = revealRow?.projectId;
  const targetPinned = revealRow?.pinned;
  // 首发期间活动与标题会刷新行对象；只广播本次定位实际需要的稳定字段。
  const revealTarget = useMemo<TaskRevealTarget | null>(
    () =>
      targetAddress &&
      targetHost !== undefined &&
      targetProject !== undefined &&
      targetPinned !== undefined
        ? { ...targetAddress, hostId: targetHost, projectId: targetProject, pinned: targetPinned }
        : null,
    [targetAddress, targetHost, targetProject, targetPinned],
  );
  const revealProject =
    view === "projects" && revealTarget && !revealTarget.pinned && revealTarget.projectId
      ? authoritativeTree.projects.find(
          (project) =>
            !project.deleted &&
            project.id === revealTarget.projectId &&
            project.hostId === revealTarget.hostId,
        )
      : undefined;
  const completeReveal = useCallback(() => {
    if (revealRequest) finishReveal(revealRequest);
  }, [revealRequest, finishReveal]);
  useLayoutEffect(() => {
    if (!revealRequest) return;
    if (
      !revealTarget ||
      (view === "projects" &&
        revealTarget.projectId &&
        !revealTarget.pinned &&
        (!revealProject || availability.get(projectKey(revealProject))?.online === false))
    ) {
      completeReveal();
      return;
    }
    if (revealProject && !preferences.isExpanded(revealProject))
      preferences.setExpanded(revealProject, true);
  }, [revealRequest, revealTarget, revealProject, availability, preferences, view, completeReveal]);
  // 分组接纳独立于首发屏障；等真实分组投影出现，不先滚到临时顶层行。
  const groupReady =
    view !== "grouped" ||
    !revealTarget ||
    revealTarget.pinned ||
    !revealRequest?.expectedGroupId ||
    groups.parents.get(taskGroupKey(revealTarget)) === revealRequest.expectedGroupId;
  const reveal = groupReady ? revealTarget : null;
  useRevealTaskInViewport(sidebarRef, scrollRef, reveal, Boolean(revealRequest), completeReveal);
  const [groupedToolbar, setGroupedToolbar] = useState<HTMLDivElement | null>(null);
  const [groupedSticky, setGroupedSticky] = useState<HTMLDivElement | null>(null);
  const [editor, setEditor] = useState<{
    project: VirtualProject | null;
  } | null>(null);
  const [creating, setCreating] = useState(false);
  // 当前任务只影响远端“创建项目”的默认设备；分组继承在点击时读，
  // 避免本地会话/草稿切换让全部项目的菜单与 Tooltip 重渲染。
  const hasActiveRemoteTask = useZCodeSessionStore((state) =>
    Boolean(
      props.workspaceIdentity &&
      state.workspaces[props.workspaceIdentity.trim() || props.workspacePath]?.activeTaskId,
    ),
  );
  const [remotePicker, setRemotePicker] = useState<RemoteProjectHost | null>(null);
  const { openFiles, openTaskFiles } = useProjectFileTree(props, directory, remoteService);
  const remoteControlEnabled = useWebRemoteControlFeatureEnabled();
  const mobileStatus = useWebRemoteControlStatus({
    enabled: Boolean(props.isDesktop && remoteControlEnabled),
  });
  const mobileView = mobileStatus.mobileConnected ? mobileStatus.mobileViewState : null;
  const mobileActiveTaskKey =
    mobileView?.activeWorkspaceKey && mobileView.activeTaskId
      ? `${mobileView.activeWorkspaceKey}:${mobileView.activeTaskId}`
      : null;
  const focusedTaskSet = useMemo(() => new Set(focus.focusedTasks), [focus.focusedTasks]);
  // Fungu: chat "Nanti" (docs/fungu/chat-nanti.md) diredupkan di kanvas dan daftar fokus.
  const laterTaskSet = useMemo(() => new Set(preferences.laterTasks), [preferences.laterTasks]);
  // Fungu: project "Nanti" meredupkan seluruh klaster (node, chat, draf, garis) dan baris sidebar.
  const laterProjectSet = useMemo(
    () => new Set(preferences.laterProjects),
    [preferences.laterProjects],
  );
  const msg = (id: string) => intl.formatMessage({ id: `project.${id}` });
  const onCreateTask = props.onCreateTask;
  const workspacePath = props.workspacePath;
  const workspaceIdentity = props.workspaceIdentity;
  const start = useCallback(
    async (
      projectId?: string,
      hostId?: string,
      taskGroupId?: string | null,
      // Fungu: draf prompt dijalankan lewat jalur ini hanya untuk mengisi composer (tidak dikirim).
      initialPrompt?: string,
      // Fungu: lampiran draf dipulihkan sebagai attachment composer (hanya di memori renderer).
      initialAttachments?: readonly ChatComposerAttachment[],
    ) => {
      // Fungu: membuat chat dari mana pun (HUD, + node project, draf) menampilkan panel chat lagi.
      requestChatPanelVisible?.();
      const activeTaskId = useZCodeSessionStore
        .getState()
        .getWorkspaceState(workspacePath, workspaceIdentity).activeTaskId;
      const inheritedGroup =
        view === "grouped" && !projectId && activeTaskId
          ? (groups.parents.get(
              taskGroupKey({
                taskId: activeTaskId,
                workspacePath,
                workspaceIdentity,
              }),
            ) ?? null)
          : view === "grouped" && !projectId
            ? (useZCodeSessionStore.getState().getWorkspaceState(workspacePath, workspaceIdentity)
                .draftTaskGroupId ?? null)
            : null;
      onCreateTask({
        projectId: projectId ?? null,
        taskGroupId: taskGroupId === undefined ? inheritedGroup : taskGroupId,
        ...(hostId ? { hostId } : {}),
        ...(initialPrompt ? { initialPrompt } : {}),
        ...(initialAttachments?.length ? { initialAttachments } : {}),
      });
    },
    [groups, onCreateTask, requestChatPanelVisible, workspaceIdentity, workspacePath, view],
  );
  // Fungu: kanvas memakai jalur yang sama dengan menu "Chat baru" pada baris project.
  const createTaskInProject = useCallback(
    (project: VirtualProject | null) => {
      void start(project?.id, project?.hostId);
    },
    [start],
  );
  // Fungu: klik chat di History (docs/fungu/history.md, aturan 2). Setter preferensi memakai
  // update fungsional, jadi melepas lalu menambah secara beruntun dalam satu event aman.
  const openHistoryTask = (task: ProjectTask) => {
    setFocusDialog(null);
    const project = fullTree.projects.find(
      (item) => item.id === task.projectId && item.hostId === task.hostId,
    );
    if (project && !focus.focusedProjects.includes(projectKey(project))) {
      // Project tersembunyi: chat lamanya dibersihkan supaya tidak ikut muncul.
      for (const other of fullTree.tasks) {
        if (other.projectId !== project.id || other.hostId !== project.hostId) continue;
        const key = taskFocusKey(other);
        if (key !== taskFocusKey(task) && focusedTaskSet.has(key)) {
          setTaskFocusedByUser(other, false);
        }
      }
      preferences.setProjectFocused(project, true);
    }
    setTaskFocusedByUser(task, true);
    // Hanya saat kanvas aktif, supaya permintaan geser tidak tertinggal untuk nanti.
    if (canvasSurfaceMode) useCanvasTreeStore.getState().requestReveal(taskFocusKey(task));
    onSelectTask(task.workspacePath, task.taskId, task.workspaceIdentity, undefined, task.unreadAt);
  };
  // Fungu: permintaan dari palet Ctrl+K diterapkan di sini (satu-satunya pemilik preferensi fokus).
  useCanvasSearchIntent({
    tree: fullTree,
    loading,
    setProjectFocused: preferences.setProjectFocused,
    setTaskFocused: setTaskFocusedByUser,
    createTaskInProject,
  });
  // Fungu: palet Ctrl+K dirender di App.tsx di luar ProjectDirectoryProvider, sehingga tidak bisa
  // membaca daftar project lewat context (bagian Project palet selalu kosong). Sidebar ini pemilik
  // tunggal daftar project yang sudah berada di dalam provider, jadi ia menerbitkan katalog
  // baca-saja ke store kecil; palet hanya membaca store itu. Project yang sudah dihapus dilewati
  // karena tidak bisa difokuskan lagi.
  const canvasProjectCatalog = useMemo<readonly CanvasProjectCatalogItem[]>(
    () =>
      fullTree.projects
        .filter((project) => !project.deleted)
        .map((project) => ({ hostId: project.hostId, projectId: project.id, name: project.name })),
    [fullTree.projects],
  );
  useCanvasProjectCatalogPublisher(canvasProjectCatalog);
  // Fungu: draf prompt (docs/fungu/draft-prompt.md). Satu langganan store di sini; baris project
  // hanya membaca Map yang sudah dikelompokkan, sehingga array per project tidak baru setiap render.
  const promptDrafts = usePromptDraftStore((state) => state.drafts);
  const { runDraft, deleteDraft } = usePromptDraftActions(start);
  // Draf tanpa project (projectId null) tidak tampil di sidebar; kanvas menampilkannya di node "tanpa proyek".
  const promptDraftsByProject = useMemo(() => {
    const byProject = new Map<string, PromptDraft[]>();
    for (const draft of promptDrafts) {
      if (!draft.projectId) continue;
      const key = draftProjectKey(draft);
      byProject.set(key, [...(byProject.get(key) ?? []), draft]);
    }
    return byProject;
  }, [promptDrafts]);
  const taskPresentation = useMemo(
    () => ({
      revealTask: reveal,
      isWebRemoteControl: props.isWebRemoteControl,
      activeWorkspaceKey: props.workspaceIdentity?.trim() || props.workspacePath,
      mobileActiveTaskKey,
      onPin: pin,
      onOpenTaskFiles: openTaskFiles,
      focusedTasks: focusedTaskSet,
      laterTasks: laterTaskSet,
      laterProjects: laterProjectSet,
      onSetTaskFocused: setTaskFocusedByUser,
      promptDraftsByProject,
      onRunPromptDraft: runDraft,
      onDeletePromptDraft: deleteDraft,
    }),
    [
      reveal,
      props.isWebRemoteControl,
      props.workspacePath,
      props.workspaceIdentity,
      mobileActiveTaskKey,
      pin,
      openTaskFiles,
      focusedTaskSet,
      laterTaskSet,
      laterProjectSet,
      setTaskFocusedByUser,
      promptDraftsByProject,
      runDraft,
      deleteDraft,
    ],
  );
  const projects = preferences.sort(selectSortedProjects(tree));
  // Fungu: kanvas memakai daftar project yang sudah disaring fokus (lihat `canvasTree`).
  const canvasProjects = preferences.sort(selectSortedProjects(canvasTree));
  const expandableProjects = projects.filter(
    (project) => availability.get(projectKey(project))?.online !== false,
  );
  const hasExpandedProjects = expandableProjects.some(preferences.isExpanded);
  const reorder = (active: string, over: string) => {
    const source = projects.find((item) => projectKey(item) === active);
    const target = projects.find((item) => projectKey(item) === over);
    if (!source || !target || source.pinned !== target.pinned) return;
    preferences.reorder(
      projects.filter((item) => item.pinned === source.pinned),
      active,
      over,
    );
  };
  const renderProject = (project: VirtualProject) => (
    <ProjectSidebarNode
      key={projectKey(project)}
      project={project}
      deviceLabel={deviceNames.get(projectSourceServerId(project) ?? "")}
      remoteHost={directory.hosts.find((host) => host.id === project.hostId)}
      diagnostics={diagnostics.get(project.hostId)}
      expanded={preferences.isExpanded(project)}
      onExpandedChange={preferences.setExpanded}
      focused={preferences.focus.focusedProjects.includes(projectKey(project))}
      later={laterProjectSet.has(projectKey(project))}
      onFocusedChange={preferences.setProjectFocused}
      hasUnread={projectHasUnread(authoritativeTree, project)}
      availability={availability.get(projectKey(project))}
      tasks={selectProjectRows(tree, {
        kind: "project",
        projectId: project.id,
        hostId: project.hostId,
      })}
      onSelect={onSelectTask}
      refresh={refresh}
      service={service}
      remoteService={remoteService}
      isDesktop={props.isDesktop}
      isWebRemoteControl={props.isWebRemoteControl}
      onCreateTask={props.onCreateTask}
      onReconnectRemoteWorkspace={props.onReconnectRemoteWorkspace}
      onEdit={setEditor}
      onViewFiles={openFiles}
      remoteActions={remoteSync.actions}
    />
  );
  const openSettings = useCallback(() => {
    tabStore.getState().openSettingsTab();
  }, [tabStore]);
  const changeLocale = useCallback(
    (value: string) => setLocalePreference(value as Locale | "system"),
    [setLocalePreference],
  );
  const changeTheme = useCallback((value: string) => setTheme(value as Theme), [setTheme]);
  const upgrade = useCallback<
    NonNullable<Parameters<typeof WorkspaceSidebarFooter>[0]["onUpgradeClick"]>
  >(
    (providerId, funnelContext) => openCodingPlanUpgrade({ providerId, funnelContext }),
    [openCodingPlanUpgrade],
  );
  // Fungu: Hapus project dari menu node kanvas memakai jalur baris sidebar — soft delete lalu
  // refresh daftar (docs/fungu/proyek-ganda.md). Konfirmasi sudah diminta oleh menu kanvas.
  const deleteProjectFromCanvas = useCallback(
    (project: VirtualProject) => {
      if (!service) return;
      action(async () => {
        await service.deleteProject(project.id, project.hostId);
        await refresh();
      });
    },
    [refresh, service],
  );
  const banner = useMemo(() => <SidebarBottomActivity />, []);
  // 手机远控 home-only 没有 base attachment，也就没有项目契约；改用 relay 层工作区列表与重连入口。
  const homeOnlySwitcher = service ? undefined : props.webRemoteControlWorkspaceSwitcher;
  return (
    <ProjectTaskListContext.Provider value={taskPresentation}>
      <SidebarTooltipProvider>
        <aside
          ref={sidebarRef}
          data-testid={TID_SIDEBAR}
          className="flex h-full min-h-0 flex-col overflow-hidden"
        >
          {/* Fungu: di mode kanvas sidebar adalah panel mengambang yang sudah berada di bawah top
              overlay, jadi strip drag setinggi title bar tidak diperlukan. */}
          {canvasSurfaceMode ? null : (
            <div
              className={`h-12 shrink-0 [app-region:drag] ${props.isWebRemoteControl ? "max-md:hidden" : ""}`}
            />
          )}
          {/* 内联改名聚焦曾把 hidden 容器横向滚动，导致手机整栏左移；滑动面板只裁切，不允许焦点滚动。 */}
          <div className="relative min-h-0 flex-1 overflow-clip">
            <div
              data-project-sidebar-panel="navigation"
              className="absolute inset-0 flex min-h-0 flex-col"
            >
              {/* 原因：顶层新建显式传 null 会抹掉当前项目；省略归属，让 Root 与快捷键共用继承路径。 */}
              <ProjectSidebarNavigation props={props} onCreate={props.onCreateTask} />
              <div
                data-testid="sidebar-task-list-region"
                className="flex min-h-0 flex-1 flex-col border-t border-border/50 pt-3 [anchor-name:--sidebar-task-list-divider]"
              >
                <ProjectSidebarListHeader
                  onOpenCommandCenter={props.onOpenCommandCenter}
                  view={view}
                  onViewChange={setView}
                  onOpenFocus={openFocusDialog}
                  groupedActionsRef={setGroupedToolbar}
                />
                {/* 原因：仅设 overflow-y:auto 会让拖拽位移打开水平滚动；列表始终只允许纵向滚动。 */}
                {/* 原因：项目侧栏迁移后普通滚动容器遗漏边缘渐隐；复用统一 mask，随实际滚动边界更新。 */}
                <div className="relative flex min-h-0 flex-1 flex-col">
                  {/* Fungu 2026-12-06: kanvas adalah lapisan utama jendela, bukan isi sidebar.
                      Shell menyediakan host-nya; portal menjaga satu pemilik data kanvas. */}
                  {canvasSurfaceMode && canvasSurfaceHost
                    ? createPortal(
                        <CanvasView
                          key={canvasStorageScope}
                          tree={canvasTree}
                          projects={canvasProjects}
                          storageScope={canvasStorageScope}
                          knownProjectIds={canvasKnownProjectIds}
                          legacyStorageKeys={canvasLegacyStorageKeys}
                          activeWorkspaceKey={focusWorkspaceKey}
                          loading={loading}
                          error={error}
                          chatPanelHidden={props.canvasChatPanelHidden ?? false}
                          onOpenFocus={openFocusDialog}
                          onSelectTask={onSelectTask}
                          onCreateTask={() => action(() => start())}
                          onOpenCommandCenter={props.onOpenCommandCenter}
                          onOpenSettings={openSettings}
                          // 远控主视图会把自动化和插件市场重置为聊天，入口同样隐藏。
                          onOpenAutomations={
                            props.isWebRemoteControl ? undefined : props.onOpenAutomations
                          }
                          onOpenPluginStore={
                            props.isWebRemoteControl ? undefined : props.onOpenPluginStore
                          }
                          onCreateTaskInProject={createTaskInProject}
                          onSetProjectFocused={preferences.setProjectFocused}
                          onDeleteProject={deleteProjectFromCanvas}
                          laterProjectKeys={laterProjectSet}
                          onSetProjectLater={preferences.setProjectLater}
                          onSetTaskFocused={setTaskFocusedByUser}
                          laterTaskKeys={laterTaskSet}
                          onSetTaskLater={preferences.setTaskLater}
                          refreshTasks={refresh}
                          promptDrafts={promptDrafts}
                          runDraft={runDraft}
                          deleteDraft={deleteDraft}
                        />,
                        canvasSurfaceHost,
                      )
                    : null}
                  <div ref={setGroupedSticky} />
                  <ScrollFadeViewport ref={scrollRef} className="overflow-x-hidden">
                    <div className="flex flex-col gap-3 pb-3">
                      {/* Fungu: daftar fokus kosong; ajak memilih tanpa menyembunyikan aksi bawaan view. */}
                      {!homeOnlySwitcher &&
                      !loading &&
                      !tree.projects.length &&
                      !tree.tasks.length ? (
                        <div
                          data-testid="sidebar-focus-empty"
                          className="mx-2 flex flex-col items-start gap-2 rounded-lg px-2.5 py-2"
                        >
                          <p className="text-ui-base text-foreground-subtle">
                            {intl.formatMessage({ id: "project.focusEmpty" })}
                          </p>
                          <Button
                            variant="outline"
                            size="sm"
                            className="transition-transform duration-150 ease-out active:scale-[0.97]"
                            onClick={() => openFocusDialog()}
                          >
                            <History className="size-3.5" aria-hidden />
                            {intl.formatMessage({
                              id: "project.focusEmptyAction",
                            })}
                          </Button>
                        </div>
                      ) : null}
                      {homeOnlySwitcher ? (
                        <HomeOnlyWorkspaceRows switcher={homeOnlySwitcher} />
                      ) : view === "projects" ? (
                        <>
                          <ProjectTaskRows
                            kind="pinned"
                            tasks={selectProjectRows(tree, { kind: "pinned" })}
                            onSelect={onSelectTask}
                            refresh={refresh}
                          />
                          <SortableProjects
                            projects={projects.filter((project) => project.pinned)}
                            renderProject={renderProject}
                            onReorder={reorder}
                          />
                          <ProjectSections
                            tree={tree}
                            projects={projects}
                            directory={directory}
                            renderProject={renderProject}
                            onReorder={reorder}
                            loading={loading}
                            onSelect={onSelectTask}
                            refresh={refresh}
                            onCreate={() => action(() => start())}
                            onAddProject={() => setCreating(true)}
                            hasExpandedProjects={hasExpandedProjects}
                            canToggleProjects={expandableProjects.length > 0}
                            onToggleProjects={() =>
                              preferences.setAllExpanded(expandableProjects, !hasExpandedProjects)
                            }
                          />
                        </>
                      ) : view === "grouped" ? (
                        <>
                          <ProjectTaskRows
                            kind="pinned"
                            tasks={selectProjectRows(tree, { kind: "pinned" })}
                            onSelect={onSelectTask}
                            refresh={refresh}
                          />
                          <TaskGroupedView
                            tasks={tree.tasks}
                            onSelect={onSelectTask}
                            refresh={refresh}
                            scrollRef={scrollRef}
                            toolbarTarget={groupedToolbar}
                            stickyTarget={groupedSticky}
                            workspacePath={props.workspacePath}
                            workspaceIdentity={props.workspaceIdentity}
                            onOpenAutomations={props.onOpenAutomations}
                            onCreate={(groupId) =>
                              action(() => start(undefined, undefined, groupId))
                            }
                          />
                        </>
                      ) : (
                        <ProjectTaskRows
                          key={view}
                          kind={view}
                          tasks={selectProjectRows(view === "unread" ? unreadTree : tree, {
                            kind: view,
                          })}
                          onSelect={onSelectTask}
                          refresh={refresh}
                        />
                      )}
                      {loading && !homeOnlySwitcher ? (
                        <p className="px-4 text-ui-sm text-foreground-subtle">
                          {intl.formatMessage({ id: "common.loading" })}
                        </p>
                      ) : null}
                      {error && !homeOnlySwitcher ? (
                        <p role="alert" className="px-4 text-ui-sm text-destructive">
                          {error}
                        </p>
                      ) : null}
                    </div>
                  </ScrollFadeViewport>
                </div>
              </div>
              <WorkspaceSidebarFooter
                className="pr-3"
                theme={props.theme}
                localeMenuValue={localePreference}
                onLocaleChange={changeLocale}
                onThemeChange={changeTheme}
                onSettingsButtonClick={openSettings}
                onUsageClick={openSettings}
                onUpgradeClick={upgrade}
                onLogin={props.onLogin}
                onLogout={props.onLogout}
                user={props.user}
                workspacePath={props.workspacePath}
                // 项目侧栏不再从 tab 反推身份；远控入口必须沿用当前 attachment 的精确 scope。
                workspaceIdentity={props.workspaceIdentity}
                workspaceRemoteSessionId={props.workspaceRemoteSessionId}
                isDesktop={props.isDesktop}
                banner={banner}
              />
            </div>
          </div>
          {creating && service && remoteService ? (
            <ProjectCreation
              workspacePath={props.workspacePath}
              workspaceIdentity={props.workspaceIdentity}
              onCreateTask={props.onCreateTask}
              directory={directory}
              defaultDeviceId={
                hasActiveRemoteTask && props.workspaceIdentity
                  ? (remoteHostIdFromWorkspaceIdentity(props.workspaceIdentity) ?? "local")
                  : "local"
              }
              allowDeviceManagement={props.isDesktop === true}
              projects={fullTree.projects}
              service={service}
              remoteService={remoteService}
              onOpenRemoteWorkspace={props.onOpenRemoteWorkspace}
              onClose={() => setCreating(false)}
              onSaved={refresh}
            />
          ) : null}
          {remotePicker && service && remoteService ? (
            <RemoteProjectPicker
              key={remotePicker.membershipId}
              host={remotePicker}
              service={service}
              remoteService={remoteService}
              onClose={() => setRemotePicker(null)}
              onSaved={refresh}
            />
          ) : null}
          {editor && service ? (
            <ProjectEditor
              key={editor.project?.id ?? "new"}
              project={editor.project}
              host={directory.hosts.find((host) => host.id === editor.project?.hostId)}
              projects={fullTree.projects.filter(
                (project) => !availability.get(projectKey(project))?.entryId,
              )}
              service={service}
              onClose={() => setEditor(null)}
              onSaved={refresh}
              onDeleted={refresh}
            />
          ) : null}
          {focusDialog ? (
            <FocusDialog
              tree={fullTree}
              focus={focus}
              initialProjectKey={focusDialog.projectKey}
              onProjectFocused={preferences.setProjectFocused}
              onOpenTask={openHistoryTask}
              onClose={() => setFocusDialog(null)}
              // Dialog History ditutup dulu supaya dialog Buat project tidak bertumpuk.
              onCreateProject={() => {
                setFocusDialog(null);
                setCreating(true);
              }}
            />
          ) : null}
          {remoteSync.dialog}
        </aside>
      </SidebarTooltipProvider>
    </ProjectTaskListContext.Provider>
  );
});

export { ComposerSubmissionPendingContext } from "@/project-sidebar/ComposerSubmissionPendingContext.js";
export { ProjectFolderIcon } from "./ProjectFolderIcon.js";
