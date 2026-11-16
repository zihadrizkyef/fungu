import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  Blocks,
  CalendarClock,
  Check,
  ChevronDown,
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
 * Transparent and floating (T-198): the bar has no background of its own, it
 * hovers over whatever view is below. The navigation (map, automations, plugins,
 * settings) lives in a dropdown behind the Fungu logo, so the bar only shows the
 * logo, history arrows, update status and the window controls. New chat and the
 * avatar left the bar in T-198; the props stay in the contract for now.
 *
 * It owns the top strip on every page, settings included (T-199) — see the
 * two-layer note above the return statement for how drag / no-drag is arranged.
 *
 * A third, purely visual layer (T-202) tells the user the strip is not canvas:
 * a frosted-glass veil — always tinted (the gradient never reaches 0%) with a
 * hairline at its bottom edge as the title bar boundary. It is portaled to
 * <body> at z-30: above the map canvas (which floats no stacking context) but
 * below the map's floating toolbar pills and this header (both z-40), so the
 * pills stay sharp and clickable. It carries no app-region, so Electron's
 * hit-testing keeps using the drag strip underneath.
 */

export function FunguTitleBar({
  appLogoUrl,
  isMacDesktop,
  isWindowsDesktop,
  isLinuxDesktop,
  isMacFullscreen,
  macWindowControlsLeftPaddingPx,
  platform,
  updateReadyVersion,
  updateState,
  workspaceMainView,
  settingsOpen = false,
  canTaskNavBack,
  canTaskNavForward,
  goBackShortcutLabel,
  goForwardShortcutLabel,
  onGoBack,
  onGoForward,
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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuListRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState({ left: 0, top: 0 });

  // Close the menu on outside click or Escape, like any other popover.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      // The list is portaled out of menuRef, so it must be checked separately;
      // otherwise pointerdown on an item closes the menu before its click fires.
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || menuListRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  // The menu is portaled to <body> (see below): pages like automations put their
  // own `[app-region:drag]` strip right under the title bar, and a dropdown that
  // merely overflows the header keeps losing clicks to it. A body-level fixed
  // layer with explicit no-drag sidesteps the whole app-region overlap.
  useLayoutEffect(() => {
    if (!menuOpen || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    setMenuPos({ left: rect.left, top: rect.bottom + 6 });
  }, [menuOpen]);

  // Two layers (T-199). Electron merges app-region rects in document order and the
  // last one wins, regardless of z-index:
  // 1. The drag strip renders in place, as the first child of the shell — before
  //    the map, so the map's floating toolbar (declared no-drag) can punch through.
  // 2. The controls are portaled to <body> as a fixed, click-through layer that only
  //    declares no-drag. Being last, they win over every drag strip below them —
  //    including the settings page, which covers (and inerts) the workspace.
  return (
    <>
      <div
        aria-hidden="true"
        data-testid="fungu-titlebar-drag"
        className="pointer-events-none absolute inset-x-0 top-0 h-11 [app-region:drag]"
      />
      {/* T-202: the glass veil. Same height as the drag strip; the 1px border marks
          the title bar boundary. The tint uses the theme-aware background token
          (--fungu-* lives only on .fungu-map-frame, outside this portal's scope). */}
      {createPortal(
        <div
          aria-hidden="true"
          data-testid="fungu-titlebar-glass"
          className="pointer-events-none fixed inset-x-0 top-0 z-30 h-11 border-b"
          style={{
            background:
              "linear-gradient(to bottom, color-mix(in srgb, var(--color-background) 30%, transparent), color-mix(in srgb, var(--color-background) 8%, transparent))",
            borderBottomColor: "color-mix(in srgb, var(--color-border) 70%, transparent)",
            backdropFilter: "blur(9px) saturate(1.15)",
            WebkitBackdropFilter: "blur(9px) saturate(1.15)",
          }}
        />,
        document.body,
      )}
      {createPortal(
        <header
          data-testid="fungu-titlebar"
          className="pointer-events-none fixed inset-x-0 top-0 z-40 flex h-11 w-full shrink-0 items-center gap-1 bg-transparent px-2 select-none"
          style={{ paddingLeft: macPaddingLeft ?? undefined }}
        >
          <div
            ref={menuRef}
            className="pointer-events-auto relative flex items-center [app-region:no-drag]"
          >
            <button
              type="button"
              data-testid="fungu-titlebar-menu"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="inline-flex h-[26px] items-center gap-1.5 rounded-md px-1.5 text-ui-xs font-semibold text-foreground transition-colors hover:bg-hover"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <img src={appLogoUrl} alt="" className="size-[18px] shrink-0 rounded" />
              <b className="hidden text-ui-base font-semibold text-foreground min-[720px]:inline">
                Fungu
              </b>
              <ChevronDown
                className={cn(
                  "size-3.5 text-foreground-subtle transition-transform",
                  menuOpen && "rotate-180",
                )}
              />
            </button>
            {menuOpen
              ? createPortal(
                  <div
                    ref={menuListRef}
                    data-testid="fungu-titlebar-menu-list"
                    role="menu"
                    className="fixed z-50 w-56 rounded-xl border border-border bg-background p-1.5 shadow-lg [app-region:no-drag]"
                    style={{ left: menuPos.left, top: menuPos.top }}
                  >
                    <MenuNavItem
                      active={!settingsOpen && workspaceMainView === "automations"}
                      icon={<CalendarClock className="size-3.5" />}
                      label={t("map.nav.automations")}
                      testId="fungu-titlebar-automations"
                      onClick={() => {
                        onOpenAutomations();
                        setMenuOpen(false);
                      }}
                    />
                    <MenuNavItem
                      active={!settingsOpen && workspaceMainView === "plugin-store"}
                      icon={<Blocks className="size-3.5" />}
                      label={t("map.nav.plugins")}
                      testId="fungu-titlebar-plugins"
                      onClick={() => {
                        onOpenPluginStore();
                        setMenuOpen(false);
                      }}
                    />
                    <div className="my-1.5 border-t border-border" />
                    <MenuNavItem
                      active={settingsOpen}
                      icon={<Settings className="size-3.5" />}
                      label={t("map.nav.settings")}
                      testId="fungu-titlebar-settings"
                      onClick={() => {
                        onOpenSettings();
                        setMenuOpen(false);
                      }}
                    />
                  </div>,
                  document.body,
                )
              : null}
          </div>

          <span className="pointer-events-auto ml-1 flex items-center gap-0.5 [app-region:no-drag]">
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

          <span className="min-w-0 flex-1" />

          <span className="pointer-events-auto flex items-center [app-region:no-drag]">
            <UpdateStatusButton
              platform={platform}
              version={updateReadyVersion}
              updateState={updateState}
              isMacDesktop={isMacDesktop}
              isWindowsDesktop={isWindowsDesktop}
            />
          </span>
          {showWindowControls ? (
            <span className="pointer-events-auto [app-region:no-drag]">
              <DesktopWindowControls />
            </span>
          ) : null}
        </header>,
        document.body,
      )}
    </>
  );
}

function MenuNavItem({
  active,
  icon,
  label,
  testId,
  onClick,
}: {
  active?: boolean;
  icon: ReactNode;
  label: string;
  testId: string;
  onClick(): void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      data-testid={testId}
      aria-current={active ? "page" : undefined}
      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-ui-xs text-foreground transition-colors hover:bg-hover"
      onClick={onClick}
    >
      <span className="text-foreground-subtle">{icon}</span>
      {label}
      {active ? <Check className="ml-auto size-3.5 text-foreground-subtle" /> : null}
    </button>
  );
}
