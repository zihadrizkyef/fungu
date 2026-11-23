import { useEffect, useMemo, useRef } from "react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.js";
import type { MapProject } from "./model.js";

/**
 * "Pindahkan ke…" picker (T-184), the fork counterpart of the legacy
 * `DialogPindah`.
 *
 * The legacy dialog walked the group tree; here the targets are upstream projects,
 * and moving is `IProjectService.moveTask()`. Two rules come from upstream:
 * a move is refused across hosts, and it needs `addMissingRoot` when the target
 * project has no root for the chat's folder — the caller asks for that
 * confirmation separately.
 */
export function MapMoveDialog({
  open,
  count,
  sourceHostId,
  currentKey,
  projects,
  busy,
  onPick,
  onClose,
}: {
  open: boolean;
  /** How many chats are moving, for the title. */
  count: number;
  /** Host of the chats being moved; targets on another host are refused upstream. */
  sourceHostId: string;
  /** Project key the chats live in now, so it shows as "sekarang di sini". */
  currentKey: string | null;
  projects: readonly MapProject[];
  busy: boolean;
  onPick(project: MapProject): void;
  onClose(): void;
}) {
  const { intl } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `map.move.${id}` }, values);

  const targets = useMemo(() => projects.filter((project) => !project.unassigned), [projects]);
  const firstEnabled = useRef<HTMLButtonElement>(null);
  const firstKey = targets.find((project) => project.key !== currentKey)?.key ?? null;
  useEffect(() => {
    if (open) firstEnabled.current?.focus();
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="fungu-dialog" data-testid="project-map-move-dialog">
        <div className="fungu-dialog-surface">
          <DialogHeader>
            <DialogTitle>{t("title", { count })}</DialogTitle>
            <DialogDescription>{t("description")}</DialogDescription>
          </DialogHeader>
          <div className="fungu-move-list" role="listbox" aria-label={t("target")}>
            <div className="fungu-move-section">{t("projectSection")}</div>
            {targets.map((project) => {
              const current = project.key === currentKey;
              const crossHost = project.hostId !== sourceHostId;
              const disabled = current || crossHost || busy;
              return (
                <button
                  key={project.key}
                  ref={project.key === firstKey ? firstEnabled : null}
                  type="button"
                  role="option"
                  aria-selected={current}
                  disabled={disabled}
                  data-testid="project-map-move-target"
                  className={cn("fungu-move-target", current && "fungu-move-current")}
                  onClick={() => onPick(project)}
                >
                  <span className="truncate">{project.name}</span>
                  {current ? (
                    <small>{t("here")}</small>
                  ) : crossHost ? (
                    <small>{t("otherDevice")}</small>
                  ) : null}
                </button>
              );
            })}
            {!targets.length ? <div className="fungu-move-empty">{t("empty")}</div> : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
