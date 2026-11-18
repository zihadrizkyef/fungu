import type {
  ZCodeProvider,
  ZCodeTaskMeta,
  ZCodeTaskChangeSummary,
  EditorInfo,
  GitRepositorySummary,
  RemoteTarget,
  UserInfo,
} from "@zcode/shared";
import { useState, type ReactNode } from "react";
import { TID_WORKSPACE_HEADER } from "@zcode/shared/test-ids";
import type { ConversationDropTargetController } from "@/v4/composer/conversationDropTarget.js";
import { cn } from "@/components/lib/utils.js";
import {
  WorkspaceHeaderActionSection,
  type WorkspaceHeaderState,
  WorkspaceHeaderTitleSection,
} from "@/WorkspaceHeaderSections.js";
import type { WorkspaceHeaderVariant } from "@/WorkspaceHeaderSections/shared.js";
import { ChatStatusPill } from "@/project-sidebar/index.js";

/**
 * 侧栏收起时左上角浮层（侧栏开关、前进后退、新建、更新）盖在内容区顶栏上，顶栏需要让出的左侧留白。
 * WorkspaceHeader 与 Side Pane 完整视图的 tab 栏共用这一规则。
 */
export function resolveTopOverlayLeadingPaddingClass({
  isSidebarVisible,
  isMacDesktop,
  isMacFullscreen,
  hasUpdateReady,
}: {
  isSidebarVisible: boolean;
  isMacDesktop?: boolean;
  isMacFullscreen?: boolean;
  hasUpdateReady?: boolean;
}): string | false {
  if (isSidebarVisible) return false;
  if (isMacDesktop) {
    if (hasUpdateReady) return isMacFullscreen ? "pl-48" : "pl-66";
    return isMacFullscreen ? "pl-38" : "pl-58";
  }
  return hasUpdateReady ? "pl-44" : "pl-38";
}

export function WorkspaceHeader({
  variant = "task",

  draftDropTargetController,
  readOnlyReason,
  workspaceAbsPath,
  remoteSessionId,
  workspaceIdentity,
  remoteTarget,
  localWorkspacePath,
  projectName,
  activeTaskTitle,
  activeTaskChangeSummary,
  hasUpdateReady,
  activeTaskId,
  user,
  activeTraceId,
  activeSessionId,
  activeTaskProvider,
  resolvedActiveTaskMeta,
  sessionLogPath,
  nativeSessionLogProvider,
  nativeSessionLogPath,
  nativeSessionLogExists,
  nativeSessionLogLoading,
  providerWorkspaceConfigPath,
  providerWorkspaceConfigExists,
  providerWorkspaceConfigLoading,
  workspaceHeaderState,
  gitSummary,
  gitDirtyFileCount,
  isMacDesktop,
  isMacFullscreen,
  isWindowsDesktop,
  isWebRemoteControl = false,

  isDesktop,
  simplifyForNarrowRemote = false,
  isSidebarVisible,
  isTerminalOpen,
  isSidePaneOpen,
  onRefreshGit,
  onToggleTerminal,
  onToggleSidePane,
  toggleSidePaneShortcutLabel,
  onReloadSession,
  reloadSessionDisabled,
  reloadSessionPending,
  reserveTopOverlaySpace,
  showInlineWindowControls,
  leadingSlot,
}: {
  variant?: WorkspaceHeaderVariant;
  draftDropTargetController?: ConversationDropTargetController | null;
  readOnlyReason?: string;
  workspaceAbsPath: string;
  remoteSessionId?: string;
  workspaceIdentity?: string;
  remoteTarget?: RemoteTarget;
  localWorkspacePath?: string;
  projectName: string;
  activeTaskTitle: string;
  activeTaskChangeSummary?: ZCodeTaskChangeSummary | null;
  hasUpdateReady: boolean;
  activeTaskId: string | null;
  user?: UserInfo | null;
  activeTraceId: string | null;
  activeSessionId: string | null;
  activeTaskProvider: ZCodeProvider | null;
  resolvedActiveTaskMeta?: ZCodeTaskMeta | null;
  sessionLogPath: string | null;
  nativeSessionLogProvider: ZCodeProvider | null;
  nativeSessionLogPath: string | null;
  nativeSessionLogExists: boolean;
  nativeSessionLogLoading: boolean;
  providerWorkspaceConfigPath: string | null;
  providerWorkspaceConfigExists: boolean;
  providerWorkspaceConfigLoading: boolean;
  workspaceHeaderState: WorkspaceHeaderState;
  gitSummary: GitRepositorySummary;
  gitDirtyFileCount: number;
  isMacDesktop?: boolean;
  isMacFullscreen?: boolean;
  isWindowsDesktop?: boolean;
  reserveWindowControls?: boolean;
  isWebRemoteControl?: boolean;
  windowsWindowControlsRightPaddingPx?: number;
  isDesktop?: boolean;
  simplifyForNarrowRemote?: boolean;
  isSidebarVisible: boolean;
  isTerminalOpen: boolean;
  isSidePaneOpen: boolean;
  onRefreshGit: () => void;
  onToggleTerminal: () => void;
  onToggleBrowser: () => void;
  onToggleSidePane: () => void;
  toggleSidePaneShortcutLabel?: string;
  onReloadSession: (options?: {
    resumeTaskId?: string | null;
    provider?: ZCodeProvider | null;
  }) => void | Promise<void>;
  reloadSessionDisabled?: boolean;
  reloadSessionPending?: boolean;
  onCreateTask: () => void;
  onOpenWorkspace: () => void;
  allowOpenWorkspace?: boolean;
  /**
   * Fungu (T-179, K-72): the desktop shell draws its own title bar and no longer floats
   * the sidebar-toggle overlay over this header. `false` drops the padding that reserved
   * room for that overlay.
   */
  reserveTopOverlaySpace?: boolean;
  /** Fungu (T-179): the title bar owns the window buttons now, so the header must not draw them twice. */
  showInlineWindowControls?: boolean;
  /** Extra controls shown before the task title (Fungu uses it for the "back to map" button). */
  leadingSlot?: ReactNode;
}) {
  const [selectedEditor, setSelectedEditor] = useState<EditorInfo | null>(null);
  // Linux 与 Windows 共用内联窗控，不再预留旧悬浮窗控的标题栏区域。
  const usesInlineWindowControls =
    showInlineWindowControls ?? Boolean(isWindowsDesktop || (isDesktop && !isMacDesktop));
  const headerWindowControlsPaddingClass =
    reserveTopOverlaySpace === false
      ? false
      : resolveTopOverlayLeadingPaddingClass({
          isSidebarVisible,
          isMacDesktop,
          isMacFullscreen,
          hasUpdateReady,
        });

  return (
    <header
      data-testid={TID_WORKSPACE_HEADER}
      data-workspace-header-variant={variant}
      data-fungu-header={leadingSlot ? "true" : undefined}
      className={cn(
        "@container/workspace-header relative flex w-full shrink-0 h-12 border-b",
        variant === "draft" ? "border-transparent" : "border-border/50",
      )}
    >
      {variant === "draft" && draftDropTargetController?.active ? (
        <div
          className="absolute inset-0 z-40 bg-accent/55 backdrop-blur-sm pointer-events-auto [app-region:no-drag]"
          data-testid="new-task-draft-drop-mask"
          onDragOver={draftDropTargetController.onDragOver}
          onDragLeave={draftDropTargetController.onDragLeave}
          onDrop={draftDropTargetController.onDrop}
        />
      ) : null}
      <div
        className={cn(
          // 大会话 resize trace 显示 titlebar padding 动画层会触发 scrollbar-color 非合成动画；
          // 明确限定 transition-property 为 padding，避免 duration-300 退回默认 all。
          "flex h-12 flex-1 min-w-0 items-center justify-between gap-2 overflow-hidden p-2 [app-region:drag] transition-[padding] duration-300",
          // 旧 caption 菜单移除后不能继续清零右边距，否则终端按钮会贴住面板边框。
          headerWindowControlsPaddingClass,
        )}
      >
        {/* Fungu (T-250): one left-aligned row — ← Peta · title · status pill — instead of
            a title floating in the middle between the back button and the actions. */}
        <div
          data-fungu-header-lead={leadingSlot ? "true" : undefined}
          className={cn("flex min-w-0 items-center gap-1", leadingSlot ? "flex-1" : "contents")}
        >
          {leadingSlot}
          {leadingSlot && variant === "task" ? (
            <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-border" />
          ) : null}
          {variant === "task" || remoteTarget || workspaceIdentity || remoteSessionId ? (
            <WorkspaceHeaderTitleSection
              variant={variant}
              readOnlyReason={readOnlyReason}
              workspaceAbsPath={workspaceAbsPath}
              remoteSessionId={remoteSessionId}
              workspaceIdentity={workspaceIdentity}
              remoteTarget={remoteTarget}
              localWorkspacePath={localWorkspacePath}
              projectName={projectName}
              activeTaskTitle={activeTaskTitle}
              activeTaskChangeSummary={activeTaskChangeSummary}
              activeTaskId={activeTaskId}
              activeTraceId={activeTraceId}
              activeSessionId={activeSessionId}
              activeTaskProvider={activeTaskProvider}
              resolvedActiveTaskMeta={resolvedActiveTaskMeta}
              gitSummary={gitSummary}
              gitDirtyFileCount={gitDirtyFileCount}
              sessionLogPath={sessionLogPath}
              nativeSessionLogProvider={nativeSessionLogProvider}
              nativeSessionLogPath={nativeSessionLogPath}
              nativeSessionLogExists={nativeSessionLogExists}
              nativeSessionLogLoading={nativeSessionLogLoading}
              providerWorkspaceConfigPath={providerWorkspaceConfigPath}
              providerWorkspaceConfigExists={providerWorkspaceConfigExists}
              providerWorkspaceConfigLoading={providerWorkspaceConfigLoading}
              workspaceHeaderState={workspaceHeaderState}
              isMacDesktop={isMacDesktop}
              isMacFullscreen={isMacFullscreen}
              isWindowsDesktop={isWindowsDesktop}
              isWebRemoteControl={isWebRemoteControl}
              simplifyForNarrowRemote={simplifyForNarrowRemote}
              selectedEditor={selectedEditor}
              onReloadSession={onReloadSession}
              reloadSessionDisabled={reloadSessionDisabled}
              reloadSessionPending={reloadSessionPending}
              onRefreshGit={onRefreshGit}
            />
          ) : leadingSlot ? null : (
            <div className="min-w-0 flex-1" aria-hidden="true" />
          )}
          {leadingSlot && variant === "task" ? <ChatStatusPill taskId={activeTaskId} /> : null}
        </div>
        <WorkspaceHeaderActionSection
          variant={variant}
          activeTaskId={activeTaskId}
          user={user}
          readOnlyReason={readOnlyReason}
          workspaceAbsPath={workspaceAbsPath}
          workspaceIdentity={workspaceIdentity}
          remoteSessionId={remoteSessionId}
          remoteTarget={remoteTarget}
          isWebRemoteControl={isWebRemoteControl}
          isDesktop={isDesktop}
          isTerminalOpen={isTerminalOpen}
          isSidePaneOpen={isSidePaneOpen}
          onToggleTerminal={onToggleTerminal}
          onToggleSidePane={onToggleSidePane}
          toggleSidePaneShortcutLabel={toggleSidePaneShortcutLabel}
          simplifyForNarrowRemote={simplifyForNarrowRemote}
          hideHelpMenu={false}
          showWindowControls={usesInlineWindowControls}
          // 面板操作按钮沿用 macOS 紧凑样式，Windows/Linux 窗控跟随最右侧 Header。
          onSelectedEditorChange={setSelectedEditor}
        />
      </div>
    </header>
  );
}
