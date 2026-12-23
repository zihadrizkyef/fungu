import { memo } from "react";
import { Blocks, CalendarClock, Plus, Search, Settings } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";

export interface CanvasHudProps {
  onCreateTask?(): void;
  onOpenCommandCenter?(): void;
  onOpenSettings?(): void;
  onOpenAutomations?(): void;
  onOpenPluginStore?(): void;
}

/**
 * Fungu canvas full-panel chrome (docs/fungu/kanvas.md).
 *
 * Saat tampilan Kanvas aktif, sidebar tidak merender navigasi atas, judul tampilan, dan footer.
 * Aksi-aksi itu pindah ke sini: HUD mengambang di atas kanvas + tombol pengaturan di pojok kiri
 * bawah, sehingga kanvas tetap memenuhi panel dari atas sampai bawah.
 */
export const CanvasHud = memo(function CanvasHud({
  onCreateTask,
  onOpenCommandCenter,
  onOpenSettings,
  onOpenAutomations,
  onOpenPluginStore,
}: CanvasHudProps) {
  const { intl } = useZCodeIntl();
  const label = (id: string) => intl.formatMessage({ id });

  return (
    <>
      <div className="fungu-canvas-hud" data-testid="fungu-canvas-hud">
        {onCreateTask ? (
          <button
            type="button"
            className="fungu-canvas-hud-primary"
            data-testid="fungu-canvas-new-task"
            onClick={onCreateTask}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>{label("project.canvasNewChat")}</span>
          </button>
        ) : null}
        {onOpenCommandCenter ? (
          <div className="fungu-canvas-hud-group">
            <button
              type="button"
              className="fungu-canvas-hud-button"
              data-testid="fungu-canvas-search"
              onClick={onOpenCommandCenter}
            >
              <Search className="size-3.5" aria-hidden="true" />
              <span>{label("project.canvasSearch")}</span>
            </button>
          </div>
        ) : null}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="fungu-canvas-settings"
            data-testid="fungu-canvas-settings"
            aria-label={label("settings.title")}
            title={label("settings.title")}
          >
            <Settings className="size-4" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="min-w-48">
          {onOpenSettings ? (
            <DropdownMenuItem data-testid="fungu-canvas-settings-open" onSelect={onOpenSettings}>
              <Settings className="size-4 text-foreground-subtle" aria-hidden="true" />
              {label("settings.title")}
            </DropdownMenuItem>
          ) : null}
          {onOpenAutomations || onOpenPluginStore ? <DropdownMenuSeparator /> : null}
          {onOpenAutomations ? (
            <DropdownMenuItem
              data-testid="fungu-canvas-settings-automations"
              onSelect={onOpenAutomations}
            >
              <CalendarClock className="size-4 text-foreground-subtle" aria-hidden="true" />
              {label("workspace.openScheduledSettings")}
            </DropdownMenuItem>
          ) : null}
          {onOpenPluginStore ? (
            <DropdownMenuItem
              data-testid="fungu-canvas-settings-plugins"
              onSelect={onOpenPluginStore}
            >
              <Blocks className="size-4 text-foreground-subtle" aria-hidden="true" />
              {label("workspace.openPluginsSettings")}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
});
