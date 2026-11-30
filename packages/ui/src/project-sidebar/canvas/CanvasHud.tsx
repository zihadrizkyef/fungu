import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Bell,
  Blocks,
  CalendarClock,
  ChevronDown,
  Clock,
  Folder,
  Hash,
  Plus,
  Search,
  Settings,
  Target,
  Waypoints,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.js";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { ProjectSidebarView } from "@/project-sidebar/contract.js";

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

const CANVAS_VIEWS: readonly { view: ProjectSidebarView; icon: LucideIcon; labelId: string }[] = [
  { view: "canvas", icon: Waypoints, labelId: "project.viewCanvas" },
  { view: "projects", icon: Folder, labelId: "project.viewByProject" },
  { view: "grouped", icon: Hash, labelId: "taskGroup.view" },
  { view: "timeline", icon: Clock, labelId: "project.viewRecentlyUpdated" },
  { view: "unread", icon: Bell, labelId: "project.viewUnread" },
];

export interface CanvasHudProps {
  view: ProjectSidebarView;
  onViewChange(view: ProjectSidebarView): void;
  /** Sembunyikan HUD saat kanvas sedang digeser/di-zoom supaya pandangan bersih. */
  hidden?: boolean;
  onCreateTask?(): void;
  onCreateProject?(): void;
  onOpenCommandCenter?(): void;
  onOpenFocus?(): void;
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
  view,
  onViewChange,
  hidden = false,
  onCreateTask,
  onCreateProject,
  onOpenCommandCenter,
  onOpenFocus,
  onOpenSettings,
  onOpenAutomations,
  onOpenPluginStore,
}: CanvasHudProps) {
  const { intl } = useZCodeIntl();
  const label = (id: string) => intl.formatMessage({ id });
  const currentView = CANVAS_VIEWS.find((item) => item.view === view) ?? {
    view: "canvas" as const,
    icon: Waypoints,
    labelId: "project.viewCanvas",
  };
  const CurrentViewIcon = currentView.icon;

  return (
    <>
      <div
        className={cn("fungu-canvas-hud", hidden && "is-hidden")}
        data-testid="fungu-canvas-hud"
      >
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
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="fungu-canvas-hud-view"
              data-testid="fungu-canvas-view"
              aria-label={label("project.view")}
            >
              <CurrentViewIcon className="size-3.5" aria-hidden="true" />
              <span>{label(currentView.labelId)}</span>
              <ChevronDown className="size-3" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-44">
            <DropdownMenuRadioGroup
              value={view}
              onValueChange={(value) => onViewChange(value as ProjectSidebarView)}
            >
              {CANVAS_VIEWS.map(({ view: value, icon: Icon, labelId }) => (
                <DropdownMenuRadioItem
                  key={value}
                  value={value}
                  data-testid={`fungu-canvas-view-${value}`}
                >
                  <Icon className="size-4 text-foreground-subtle" aria-hidden="true" />
                  {label(labelId)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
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
