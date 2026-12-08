import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Blocks, CalendarClock, Eye, Plus, Search, Settings, Target } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.js";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";

/** HUD menyingkir selama kanvas digeser/di-zoom, lalu kembali setelah diam sebentar. */
export function useCanvasHudAutoHide() {
  const [hidden, setHidden] = useState(false);
  const timerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );
  const hold = useCallback(() => {
    setHidden(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);
  const release = useCallback((delay = 600) => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setHidden(false), delay);
  }, []);
  return { hidden, hold, release } as const;
}

export interface CanvasHudProps {
  /** Sembunyikan HUD saat kanvas sedang digeser/di-zoom supaya pandangan bersih. */
  hidden?: boolean;
  /** Fungu: kontrol tambahan yang diletakkan di baris HUD, mis. toolbar zoom kanvas. */
  trailing?: ReactNode;
  onCreateTask?(): void;
  onCreateProject?(): void;
  onOpenCommandCenter?(): void;
  onOpenFocus?(): void;
  /** Fungu: mode Lihat semua (docs/project-focus.md) beserta statusnya. */
  showAll?: boolean;
  onToggleShowAll?(): void;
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
  hidden = false,
  trailing,
  onCreateTask,
  onCreateProject,
  onOpenCommandCenter,
  onOpenFocus,
  showAll = false,
  onToggleShowAll,
  onOpenSettings,
  onOpenAutomations,
  onOpenPluginStore,
}: CanvasHudProps) {
  const { intl } = useZCodeIntl();
  const label = (id: string) => intl.formatMessage({ id });

  return (
    <>
      <div className={cn("fungu-canvas-hud", hidden && "is-hidden")} data-testid="fungu-canvas-hud">
        {onCreateTask ? (
          <button
            type="button"
            className="fungu-canvas-hud-primary"
            data-testid="fungu-canvas-new-task"
            onClick={onCreateTask}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>{label("taskList.newThread")}</span>
          </button>
        ) : null}
        <div className="fungu-canvas-hud-group">
          {onOpenCommandCenter ? (
            <button
              type="button"
              className="fungu-canvas-hud-icon"
              data-testid="fungu-canvas-search"
              aria-label={label("commandCenter.open")}
              title={label("commandCenter.open")}
              onClick={onOpenCommandCenter}
            >
              <Search className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
          {onCreateProject ? (
            <button
              type="button"
              className="fungu-canvas-hud-icon"
              data-testid="fungu-canvas-new-project"
              aria-label={label("workspaceSidebar.addProject")}
              title={label("workspaceSidebar.addProject")}
              onClick={onCreateProject}
            >
              <Plus className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
          {onOpenFocus ? (
            <button
              type="button"
              className="fungu-canvas-hud-icon"
              data-testid="fungu-canvas-focus"
              aria-label={label("project.focusDialogTitle")}
              title={label("project.focusDialogTitle")}
              onClick={onOpenFocus}
            >
              <Target className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
          {onToggleShowAll ? (
            <button
              type="button"
              className={cn("fungu-canvas-hud-icon", showAll && "is-active")}
              data-testid="fungu-canvas-show-all"
              aria-label={label(showAll ? "project.canvasShowAllExit" : "project.canvasShowAll")}
              aria-pressed={showAll}
              title={label(showAll ? "project.canvasShowAllExit" : "project.canvasShowAll")}
              onClick={onToggleShowAll}
            >
              <Eye className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        {trailing}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn("fungu-canvas-settings", hidden && "is-hidden")}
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
