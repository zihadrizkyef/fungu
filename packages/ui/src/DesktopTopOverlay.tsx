import { SidebarTooltipProvider } from "@/ControlHintTooltip.js";
import type { IPlatformService, Locale, UpdateStatePayload, UserInfo } from "@zcode/shared";
import { cn } from "@/components/lib/utils.js";
import { Button } from "@/components/ui/button.js";
import { MessageCirclePlus } from "lucide-react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useZCodeStore } from "@/store/StoreProvider.js";
import { UpdateStatusButton } from "@/UpdateStatusButton.js";
import { DesktopTopOverlayActionButton } from "@/DesktopTopOverlayActionButton.js";
import {
  WorkspaceProfileAvatar,
  WorkspaceProfileMenu,
  getSidebarProfileBadge,
} from "@/WorkspaceProfileMenu.js";
import type { WorkspaceSidebarFooterUsageSummaryContent } from "@/WorkspaceSidebarFooterUsageSummary.js";
import type { Theme } from "@/useTheme.js";
import {
  createWindowsCaptionControlsStyle,
  WINDOWS_CAPTION_CONTROLS_RIGHT_INSET_VAR,
} from "@/windowCaptionControls.js";

interface DesktopTopOverlayProps {
  workspaceAbsPath: string;
  isMacDesktop?: boolean;
  isMacFullscreen?: boolean;
  isWindowsDesktop?: boolean;
  isDesktop?: boolean;
  macWindowControlsLeftPaddingPx?: number;
  windowsWindowControlsRightPaddingPx?: number;
  isSidebarVisible: boolean;
  updateReadyVersion: string | null;
  updateState: UpdateStatePayload | null;
  newTaskShortcutLabel: string;
  showNewTaskButton?: boolean;
  appLogoUrl: string;
  platform: IPlatformService;
  onCreateTask: () => void;
  newTaskDisabledReason?: string;
  // Fungu: menu profil bawaan ZCode dipakai di title bar karena sidebar tidak dirender
  // (docs/fungu/kanvas.md § Sidebar panel sekunder).
  user?: UserInfo | null;
  theme: Theme;
  localeMenuValue: Locale | "system";
  onLocaleChange(value: string): void;
  onThemeChange(value: string): void;
  onUsageClick?(): void;
  onUpgradeClick?: Parameters<
    typeof WorkspaceSidebarFooterUsageSummaryContent
  >[0]["onUpgradeClick"];
  onLogin?(): void;
  onLogout?(): void;
  workspacePath?: string;
  workspaceIdentity?: string;
}

/**
 * Overlay desktop kiri atas. Fungu 2026-12-06: tombol logo/toggle sidebar dan panah
 * back-forward dihapus; yang tersisa adalah menu profil bawaan ZCode, teks "Fungu",
 * badge build dev, dan status pembaruan.
 *
 * Fungu 2026-12-06 (toolbar jendela): tinggi bar mengikuti
 * `--fungu-app-toolbar-height` supaya setara toolbar aplikasi desktop pada umumnya.
 * Area kosong bar ini dipakai untuk menyeret jendela (lihat strip drag di
 * `WorkspaceShellLayout`); yang dapat diklik tetap ditandai `[app-region:no-drag]`.
 */
export function DesktopTopOverlay({
  workspaceAbsPath: _workspaceAbsPath,
  isMacDesktop,
  isMacFullscreen,
  isWindowsDesktop,
  isDesktop,
  macWindowControlsLeftPaddingPx,
  windowsWindowControlsRightPaddingPx,
  isSidebarVisible,
  updateReadyVersion,
  updateState,
  newTaskShortcutLabel,
  showNewTaskButton,
  appLogoUrl: _appLogoUrl,
  platform,
  onCreateTask,
  newTaskDisabledReason,
  user,
  theme,
  localeMenuValue,
  onLocaleChange,
  onThemeChange,
  onUsageClick,
  onUpgradeClick,
  onLogin,
  onLogout,
  workspacePath,
  workspaceIdentity,
}: DesktopTopOverlayProps) {
  const { intl } = useZCodeIntl();
  const isLinuxDesktop = Boolean(isDesktop && !isMacDesktop && !isWindowsDesktop);
  const usesCustomCaptionArea = isWindowsDesktop || isLinuxDesktop;
  const newTaskTitle = intl.formatMessage({ id: "sidebar.newTask" });
  const isNewTaskButtonVisible = showNewTaskButton ?? !isSidebarVisible;
  const profileBadge = getSidebarProfileBadge(user, intl.formatMessage);
  const isRestoringOAuthSession = useZCodeStore((state) => state.isRestoringOAuthSession);
  const macTopOverlayPaddingStyle =
    isMacDesktop && !isMacFullscreen && Number.isFinite(macWindowControlsLeftPaddingPx)
      ? { paddingLeft: `${Math.round(macWindowControlsLeftPaddingPx ?? 96)}px` }
      : undefined;
  const windowsTopOverlayPaddingStyle = isWindowsDesktop
    ? {
        ...createWindowsCaptionControlsStyle(windowsWindowControlsRightPaddingPx),
        paddingRight: WINDOWS_CAPTION_CONTROLS_RIGHT_INSET_VAR,
      }
    : undefined;
  const topOverlayWidthStyle = isSidebarVisible
    ? { width: "var(--workspace-sidebar-panel-width)" }
    : undefined;

  return (
    <SidebarTooltipProvider>
      <div
        style={topOverlayWidthStyle}
        className={cn(
          "@container/topoverlayer pointer-events-none absolute left-0 top-0 z-20 flex h-[var(--fungu-app-toolbar-height)] w-fit",
        )}
      >
        <div
          style={{
            ...macTopOverlayPaddingStyle,
            ...windowsTopOverlayPaddingStyle,
          }}
          className={cn(
            "flex h-[var(--fungu-app-toolbar-height)] items-center",
            // Windows/Linux: margin kiri 14 px supaya brand tidak menempel tepi jendela.
            usesCustomCaptionArea && "pl-3.5",
            isMacDesktop && (isMacFullscreen ? (!isSidebarVisible ? "pl-5 pt-1" : "pl-3 pt-1") : "pt-1"),
          )}
        >
          <div
            className={cn(
              // 顶部浮层按钮虽然单个按钮打了 no-drag，但外层容器本身仍悬在窗口标题区上方。
              // Electron 在这类覆盖层上会优先按父级命中拖拽区域，导致点击被窗口拖动吞掉。
              // 这里把整块交互容器一起标成 no-drag，确保菜单能稳定点击。
              "pointer-events-auto flex items-center gap-1.5 shrink-0 [app-region:no-drag]",
            )}
          >
            <WorkspaceProfileMenu
              user={user}
              theme={theme}
              localeMenuValue={localeMenuValue}
              onLocaleChange={onLocaleChange}
              onThemeChange={onThemeChange}
              onUsageClick={onUsageClick}
              onUpgradeClick={onUpgradeClick}
              onLogin={onLogin}
              onLogout={onLogout}
              isDesktop={isDesktop}
              workspacePath={workspacePath}
              workspaceIdentity={workspaceIdentity}
              trigger={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="size-6 rounded-full p-0 [app-region:no-drag]"
                  aria-label={profileBadge}
                  title={profileBadge}
                >
                  <WorkspaceProfileAvatar user={user} loading={isRestoringOAuthSession} size="sm" />
                </Button>
              }
            />
            <span
              data-testid="fungu-titlebar-brand"
              className="select-none text-ui-base font-semibold text-foreground"
            >
              Fungu
            </span>

            <div
              aria-hidden={!isNewTaskButtonVisible}
              className={cn(
                // 宽度动画会在侧栏已收敛后继续触发布局，完整视图也受影响；这里只淡入淡出。
                "inline-flex overflow-hidden transition-opacity duration-300 ease-out",
                isNewTaskButtonVisible ? "w-7 opacity-100" : "pointer-events-none w-0 opacity-0",
              )}
            >
              <DesktopTopOverlayActionButton
                title={newTaskDisabledReason ?? newTaskTitle}
                shortcut={newTaskShortcutLabel}
                ariaLabel={newTaskTitle}
                disabled={Boolean(newTaskDisabledReason)}
                onClick={onCreateTask}
              >
                <MessageCirclePlus className="size-4" />
              </DesktopTopOverlayActionButton>
            </div>

            {/* 侧栏收起后，更新按钮之前会跟着“展开态的容器宽度阈值”一起被隐藏。
                  但收起态本身已经改成把操作集中到顶部浮层里，如果这里还继续依赖侧栏宽度判断，
                  用户就会在最需要全局入口的时候反而看不到更新按钮。
                  所以展开态继续走容器查询，收起态则强制显示。 */}
            {/* Fungu: build dari repo adalah aplikasi lain dari Fungu terpasang, dan
                judul jendela "Fungu Dev" saja gampang terlewat. Pill merah ini menumpang
                title bar yang dipakai semua halaman, supaya build dev selalu terbaca.
                Acuan: design/acuan/Fungu Badge Dev.html (T-239, pil penuh #d93a30). */}
            {platform.isLocalDevelopmentRuntime ? (
              <span
                data-testid="fungu-titlebar-dev-badge"
                title="Build development, bukan aplikasi Fungu yang terpasang"
                className="mr-1.5 inline-flex h-[19px] items-center rounded-full bg-[#d93a30] px-2 text-ui-xs font-extrabold uppercase tracking-[0.11em] text-white shadow-[0_2px_8px_rgba(217,58,48,0.42),inset_0_1px_0_rgba(255,255,255,0.25)]"
              >
                Dev
              </span>
            ) : null}
            <UpdateStatusButton
              platform={platform}
              version={updateReadyVersion}
              updateState={updateState}
              isMacDesktop={isMacDesktop}
              isWindowsDesktop={isWindowsDesktop}
            />
          </div>
        </div>
      </div>
    </SidebarTooltipProvider>
  );
}
