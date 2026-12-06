import { useEffect, useState } from "react";
import { DesktopCommandIds } from "@zcode/shared";
import {
  WindowCloseIcon,
  WindowMaximizeIcon,
  WindowMinimizeIcon,
  WindowRestoreIcon,
} from "@/components/icons/windowIcons.js";
import { Button } from "@/components/ui/button.js";
import { cn } from "@/components/lib/utils.js";
import { usePlatform } from "@/hooks/usePlatform.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { logger } from "@/logger.js";

export function DesktopWindowControls() {
  const platform = usePlatform();
  const { intl } = useZCodeIntl();
  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    let disposed = false;
    let receivedEvent = false;
    const unsubscribe = platform.onDesktopWindowChromeStateChanged?.((state) => {
      receivedEvent = true;
      if (!disposed) setMaximized(state.isMaximized);
    });
    // 订阅后读取初态；较晚返回的初态不能覆盖用户刚触发的最大化事件。
    void platform
      .getDesktopWindowChromeState?.()
      .then((state) => {
        if (!disposed && !receivedEvent) setMaximized(state.isMaximized);
      })
      .catch((error) => logger.warn("读取自绘窗口按钮状态失败", { error }));
    return () => {
      disposed = true;
      unsubscribe?.();
    };
  }, [platform]);
  const items = [
    {
      id: "minimize",
      label: "titleBar.window.minimize",
      command: DesktopCommandIds.MinimizeWindow,
      Icon: WindowMinimizeIcon,
    },
    {
      id: "maximize",
      label: "titleBar.window.toggleMaximize",
      command: DesktopCommandIds.ToggleMaximizeWindow,
      Icon: maximized ? WindowRestoreIcon : WindowMaximizeIcon,
    },
    {
      id: "close",
      label: "titleBar.menu.file.closeWindow",
      command: DesktopCommandIds.CloseWindow,
      Icon: WindowCloseIcon,
    },
  ] as const;
  return (
    <div
      data-testid="desktop-window-controls"
      className="flex shrink-0 items-center [app-region:no-drag]"
    >
      {items.map(({ id, label, command, Icon }) => (
        <Button
          key={id}
          type="button"
          variant="ghost"
          size="icon"
          data-testid={`window-control-${id}`}
          data-maximized={id === "maximize" ? maximized : undefined}
          // Fungu 2026-12-06 (redesign toolbar): caption Windows 11 — 46 × tinggi toolbar,
          // sudut lurus, hover penuh, close merah. Bukan tombol ikon kecil yang mengambang.
          className={cn(
            "h-[var(--fungu-app-toolbar-height)] w-[var(--fungu-caption-button-width)] rounded-none p-0 [app-region:no-drag]",
            id === "close"
              ? "text-foreground hover:bg-[#c42b1c] hover:text-white active:bg-[#b0261a]"
              : "text-foreground hover:bg-hover hover:text-foreground active:bg-selected",
          )}
          aria-label={intl.formatMessage({ id: label })}
          onClick={() => {
            void platform
              .executeDesktopCommand(command)
              .catch((error) => logger.warn("执行窗口操作失败", { command, error }));
          }}
        >
          {/* ViewBox 24 dirender 12 px: path 20 unit = 10 px, strokeWidth 2 = 1 px di layar. */}
          <Icon className="size-3" strokeWidth={2} />
        </Button>
      ))}
    </div>
  );
}
