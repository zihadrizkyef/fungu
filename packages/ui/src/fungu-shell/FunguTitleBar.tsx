import type { ReactNode } from "react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  Blocks,
  CalendarClock,
  Map as MapIcon,
  Plus,
  Settings,
} from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { UpdateStatusButton } from "@/UpdateStatusButton.js";
import { DesktopTopOverlayActionButton } from "@/DesktopTopOverlayActionButton.js";
import { DesktopWindowControls } from "@/DesktopWindowControls.js";
import type { FunguTitleBarProps } from "./contract.js";

/**
 * Fungu (T-179, K-72): the window title bar.
 *
 * The left panel is gone, so everything that used to live in it — logo, new chat,
 * the main navigation, settings and the account — moved up here. The bar spans the
 * whole window and is the only drag surface; every control opts out with
 * `[app-region:no-drag]`.
 */

export function FunguTitleBar({
  appLogoUrl,
  isMacDesktop,
  isWindowsDesktop,
  isLinuxDesktop,
  isMacFullscreen,
  macWindowControlsLeftPaddingPx,
  user,
  platform,
  updateReadyVersion,
  updateState,
  workspaceMainView,
  canTaskNavBack,
  canTaskNavForward,
  goBackShortcutLabel,
  goForwardShortcutLabel,
  newTaskShortcutLabel,
  newTaskDisabledReason,
  onGoBack,
  onGoForward,
  onCreateTask,
  onOpenMap,
  onOpenAutomations,
  onOpenPluginStore,
  onOpenSettings,
}: FunguTitleBarProps) {
  const { intl } = useZCodeIntl();
  const t = (id: string) => intl.formatMessage({ id });
  const showWindowControls = Boolean(isWindowsDesktop || isLinuxDesktop);
  const macPaddingLeft =
    isMacDesktop && !isMacFullscreen && Number.isFinite(macWindowControlsLeftPaddingPx)
      ? Math.round(macWindowControlsLeftPaddingPx ?? 96)
      : undefined;
  const displayName = user?.displayName?.trim() || user?.username?.trim() || "";
  const initial = (displayName || "F").slice(0, 1).toUpperCase();

  return (
    <header
      data-testid="fungu-titlebar"
      className="absolute inset-x-0 top-0 z-30 flex h-11 w-full shrink-0 items-center gap-1 border-b border-border bg-background px-2 [app-region:drag] select-none"
      style={{ paddingLeft: macPaddingLeft ?? undefined }}
    >
      <span className="flex items-center gap-1.5 pl-1">
        <img src={appLogoUrl} alt="" className="size-[18px] shrink-0 rounded" />
        <b className="hidden text-ui-base font-semibold text-foreground min-[720px]:inline">
          Fungu
        </b>
      </span>

      <span className="ml-1 flex items-center gap-0.5 [app-region:no-drag]">
        <DesktopTopOverlayActionButton
          title={t("taskNav.back")}
          shortcut={goBackShortcutLabel}
          ariaLabel={t("taskNav.back")}
          testId="fungu-titlebar-back"
          disabled={!canTaskNavBack}
          onClick={onGoBack}
        >
          <ArrowLeftIcon className="size-4" />
        </DesktopTopOverlayActionButton>
        <DesktopTopOverlayActionButton
          title={t("taskNav.forward")}
          shortcut={goForwardShortcutLabel}
          ariaLabel={t("taskNav.forward")}
          testId="fungu-titlebar-forward"
          disabled={!canTaskNavForward}
          onClick={onGoForward}
        >
          <ArrowRightIcon className="size-4" />
        </DesktopTopOverlayActionButton>
      </span>

      <nav
        aria-label={t("map.nav.label")}
        className="ml-1 flex items-center gap-1 [app-region:no-drag]"
      >
        <button
          type="button"
          data-testid="fungu-titlebar-new-chat"
          title={
            newTaskDisabledReason
              ? newTaskDisabledReason
              : newTaskShortcutLabel
                ? `${t("map.nav.newChat")} (${newTaskShortcutLabel})`
                : t("map.nav.newChat")
          }
          disabled={Boolean(newTaskDisabledReason)}
          className="inline-flex h-[26px] items-center gap-1.5 rounded-md bg-primary px-2.5 text-ui-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-50"
          onClick={() => onCreateTask()}
        >
          <Plus className="size-3.5" />
          <span className="hidden min-[860px]:inline">{t("map.nav.newChat")}</span>
        </button>
        <TitleNavItem
          active={workspaceMainView === "map"}
          icon={<MapIcon className="size-3.5" />}
          label={t("map.nav.map")}
          testId="fungu-titlebar-map"
          onClick={onOpenMap}
        />
        <TitleNavItem
          active={workspaceMainView === "automations"}
          icon={<CalendarClock className="size-3.5" />}
          label={t("map.nav.automations")}
          testId="fungu-titlebar-automations"
          onClick={onOpenAutomations}
        />
        <TitleNavItem
          active={workspaceMainView === "plugin-store"}
          icon={<Blocks className="size-3.5" />}
          label={t("map.nav.plugins")}
          testId="fungu-titlebar-plugins"
          onClick={onOpenPluginStore}
        />
      </nav>

      <span className="min-w-0 flex-1" />

      <UpdateStatusButton
        platform={platform}
        version={updateReadyVersion}
        updateState={updateState}
        isMacDesktop={isMacDesktop}
        isWindowsDesktop={isWindowsDesktop}
      />
      <span className="[app-region:no-drag]">
        <DesktopTopOverlayActionButton
          title={t("map.nav.settings")}
          ariaLabel={t("map.nav.settings")}
          testId="fungu-titlebar-settings"
          onClick={onOpenSettings}
        >
          <Settings className="size-4" />
        </DesktopTopOverlayActionButton>
      </span>
      <span
        data-testid="fungu-titlebar-avatar"
        title={displayName || user?.username || undefined}
        aria-hidden={displayName ? undefined : true}
        className="mx-1.5 grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold"
        style={{
          backgroundColor: "color-mix(in srgb, var(--color-trajectory-tool-call) 13%, transparent)",
          color: "var(--color-trajectory-tool-call)",
        }}
      >
        {initial}
      </span>
      {showWindowControls ? (
        <span className="[app-region:no-drag]">
          <DesktopWindowControls />
        </span>
      ) : null}
    </header>
  );
}

function TitleNavItem({
  active,
  icon,
  label,
  testId,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  label: string;
  testId: string;
  onClick(): void;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex h-[26px] items-center gap-1.5 rounded-md px-2.5 text-ui-xs transition-colors",
        active
          ? "bg-selected font-semibold text-foreground"
          : "text-foreground-subtle hover:bg-hover hover:text-foreground",
      )}
      onClick={onClick}
    >
      {icon}
      <span className="hidden min-[860px]:inline">{label}</span>
    </button>
  );
}
