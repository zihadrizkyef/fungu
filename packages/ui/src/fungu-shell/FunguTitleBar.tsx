import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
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
 *
 * The dropdown became a card menu in T-229 (mockup: design/acuan/Fungu Menu
 * Judul Kartu.html): 348 px wide, colored icon tiles, one line of description
 * per destination, and motion on click — a ripple from the pointer, the row
 * pressing in, the check popping in, plus animated open/close. The motion is
 * Web Animations based, so no global keyframes were added to upstream CSS.
 */

/** Menu width from the mockup; also used to clamp it inside the window. */
const MENU_WIDTH_PX = 348;
const MENU_EDGE_GAP_PX = 8;
const MENU_OPEN_MS = 170;
const MENU_CLOSE_MS = 130;
const MENU_EASING_OPEN = "cubic-bezier(.2,.9,.25,1)";
const MENU_EASING_CLOSE = "cubic-bezier(.2,.7,.3,1)";

function prefersReducedMotion(): boolean {
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

/** Soft press highlight that spreads from the click point (T-229). */
function spawnMenuRipple(
  button: HTMLElement,
  event: ReactMouseEvent<HTMLElement>,
) {
  if (prefersReducedMotion()) return;
  const rect = button.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 1.2;
  const x = (event.clientX || rect.left + rect.width / 2) - rect.left;
  const y = (event.clientY || rect.top + rect.height / 2) - rect.top;
  const ripple = document.createElement("span");
  ripple.setAttribute("aria-hidden", "true");
  Object.assign(ripple.style, {
    position: "absolute",
    left: `${x - size / 2}px`,
    top: `${y - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: "9999px",
    background: "color-mix(in srgb, var(--color-idle-task) 70%, transparent)",
    filter: "blur(9px)",
    pointerEvents: "none",
    opacity: "0.5",
  });
  button.appendChild(ripple);
  const animation = ripple.animate(
    [{ transform: "scale(0)" }, { transform: "scale(1)", opacity: 0 }],
    { duration: 460, easing: "cubic-bezier(.2,.8,.25,1)" },
  );
  animation.onfinish = () => ripple.remove();
}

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
    isMacDesktop &&
    !isMacFullscreen &&
    Number.isFinite(macWindowControlsLeftPaddingPx)
      ? Math.round(macWindowControlsLeftPaddingPx ?? 96)
      : undefined;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuListRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [menuPos, setMenuPos] = useState({ left: 0, top: 0 });

  const openMenu = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setMenuOpen(true);
  }, []);

  // Close with a plain CSS transition instead of a Web Animation: an animation
  // without `fill` snaps back to opacity 1 at its end, and React unmounts a
  // frame later — that gap was the visible blink. Inline style + timeout keeps
  // the panel at opacity 0 until it is removed.
  const closeMenu = useCallback(() => {
    if (!menuOpen || closeTimerRef.current !== null) return;
    const list = menuListRef.current;
    if (!list || prefersReducedMotion()) {
      setMenuOpen(false);
      return;
    }
    list.getAnimations().forEach((running) => running.cancel());
    list.style.transition = `opacity ${MENU_CLOSE_MS}ms ${MENU_EASING_CLOSE}, transform ${MENU_CLOSE_MS}ms ${MENU_EASING_CLOSE}`;
    list.style.opacity = "0";
    list.style.transform = "translateY(-3px)";
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setMenuOpen(false);
    }, MENU_CLOSE_MS + 20);
  }, [menuOpen]);

  // Close the menu on outside click or Escape, like any other popover.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      // The list is portaled out of menuRef, so it must be checked separately;
      // otherwise pointerdown on an item closes the menu before its click fires.
      const target = event.target as Node;
      if (
        menuRef.current?.contains(target) ||
        menuListRef.current?.contains(target)
      )
        return;
      closeMenu();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu();
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen, closeMenu]);

  // The menu is portaled to <body> (see below): pages like automations put their
  // own `[app-region:drag]` strip right under the title bar, and a dropdown that
  // merely overflows the header keeps losing clicks to it. A body-level fixed
  // layer with explicit no-drag sidesteps the whole app-region overlap.
  useLayoutEffect(() => {
    if (!menuOpen || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    setMenuPos({
      left: Math.max(
        MENU_EDGE_GAP_PX,
        Math.min(
          rect.left,
          window.innerWidth - MENU_WIDTH_PX - MENU_EDGE_GAP_PX,
        ),
      ),
      top: rect.bottom + 6,
    });
    const list = menuListRef.current;
    if (list && !prefersReducedMotion()) {
      list.animate(
        [
          { opacity: 0, transform: "translateY(-6px) scale(.97)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: MENU_OPEN_MS, easing: MENU_EASING_OPEN },
      );
    }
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
            borderBottomColor:
              "color-mix(in srgb, var(--color-border) 70%, transparent)",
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
              className="inline-flex h-[26px] items-center gap-1.5 rounded-md px-1.5 text-ui-xs font-semibold text-foreground transition-[background-color,transform] duration-150 active:scale-[.97] hover:bg-hover"
              onClick={() => (menuOpen ? closeMenu() : openMenu())}
            >
              <img
                src={appLogoUrl}
                alt=""
                className="size-[18px] shrink-0 rounded"
              />
              <b className="hidden text-ui-base font-semibold text-foreground min-[720px]:inline">
                Fungu
              </b>
              <ChevronDown
                className={cn(
                  "size-3.5 text-foreground-subtle transition-transform duration-200",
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
                    className="fixed z-50 w-[348px] max-w-[calc(100vw-1rem)] rounded-[14px] border border-border bg-background p-2 text-foreground shadow-lg [app-region:no-drag]"
                    style={{ left: menuPos.left, top: menuPos.top }}
                  >
                    <MenuNavItem
                      active={
                        !settingsOpen && workspaceMainView === "automations"
                      }
                      tone="automations"
                      icon={<CalendarClock className="size-[18px]" />}
                      label={t("map.nav.automations")}
                      description={t("map.nav.automationsDesc")}
                      testId="fungu-titlebar-automations"
                      onClick={() => {
                        onOpenAutomations();
                        closeMenu();
                      }}
                    />
                    <MenuNavItem
                      active={
                        !settingsOpen && workspaceMainView === "plugin-store"
                      }
                      tone="plugins"
                      icon={<Blocks className="size-[18px]" />}
                      label={t("map.nav.plugins")}
                      description={t("map.nav.pluginsDesc")}
                      testId="fungu-titlebar-plugins"
                      onClick={() => {
                        onOpenPluginStore();
                        closeMenu();
                      }}
                    />
                    <div className="mx-1 my-[7px] border-t border-border" />
                    <MenuNavItem
                      active={settingsOpen}
                      tone="settings"
                      icon={<Settings className="size-[18px]" />}
                      label={t("map.nav.settings")}
                      description={t("map.nav.settingsDesc")}
                      testId="fungu-titlebar-settings"
                      onClick={() => {
                        onOpenSettings();
                        closeMenu();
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
            {/* Fungu (K-89): a source build is a different app from the installed "Fungu",
                and its window title alone is easy to miss. This red pill rides the title
                bar, which every screen shares (map, chat, settings, automations, plugins),
                so the dev build stays recognizable wherever the user is. */}
            {platform.isLocalDevelopmentRuntime ? (
              <span
                data-testid="fungu-titlebar-dev-badge"
                title="Build development, bukan aplikasi Fungu yang terpasang"
                className="mr-1.5 inline-flex h-[19px] items-center rounded-full bg-[#d93a30] px-2 text-[10px] font-extrabold uppercase tracking-[0.11em] text-white shadow-[0_2px_8px_rgba(217,58,48,0.42),inset_0_1px_0_rgba(255,255,255,0.25)]"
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

/** Tint of the icon tile per destination (T-229). */
const ICON_TONE: Record<MenuNavItemTone, string> = {
  automations:
    "border-plugin-node-hover bg-plugin-node text-plugin-node-foreground",
  plugins: "border-idle-task/25 bg-idle-task-surface text-idle-task",
  settings: "border-border bg-hover text-foreground-subtle",
};

type MenuNavItemTone = "automations" | "plugins" | "settings";

function MenuNavItem({
  active,
  tone,
  icon,
  label,
  description,
  testId,
  onClick,
}: {
  active?: boolean;
  tone: MenuNavItemTone;
  icon: ReactNode;
  label: string;
  description: string;
  testId: string;
  onClick(): void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      data-testid={testId}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex w-full items-start gap-3 overflow-hidden rounded-[10px] px-2.5 py-[9px] text-left",
        "transition-[background-color,transform] duration-150 active:scale-[.985]",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        active ? "bg-foreground/6" : "hover:bg-hover",
      )}
      onClick={(event) => {
        spawnMenuRipple(event.currentTarget, event);
        onClick();
      }}
    >
      <span
        className={cn(
          "mt-px grid size-[34px] shrink-0 place-items-center rounded-[10px] border",
          "transition-transform duration-200 group-hover:scale-105",
          ICON_TONE[tone],
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 pt-px">
        <span
          className={cn(
            "block text-ui-base leading-snug text-foreground",
            active ? "font-semibold" : "font-medium",
          )}
        >
          {label}
        </span>
        <span className="mt-0.5 block text-ui-sm leading-snug text-foreground-subtle">
          {description}
        </span>
      </span>
      <Check
        aria-hidden={!active}
        className={cn(
          "mt-[13px] size-4 shrink-0 text-foreground-subtle",
          "transition-[transform,opacity] duration-300 ease-[cubic-bezier(.34,1.56,.64,1)]",
          active ? "scale-100 opacity-100" : "scale-50 opacity-0",
        )}
      />
    </button>
  );
}
