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
 * "Pindahkan ke…" picker (T-184, T-268), the fork counterpart of the legacy
 * `DialogPindah`.
 *
 * A chat moves into another node through `IProjectService.moveTask()`; two rules
 * come from upstream: a move is refused across hosts, and it needs `addMissingRoot`
 * when the target has no root for the chat's folder — the caller asks for that
 * confirmation separately. A node moves under another node (or to "Akar") through
 * `saveProject({ parentId })`; its own subtree is already excluded by the caller.
 */
export function MapMoveDialog({
  open,
  kind,
  count,
  nodeName,
  sourceHostId,
  currentKey,
  projects,
  allowRoot,
  busy,
  onPick,
  onPickRoot,
  onClose,
}: {
  open: boolean;
  /** "chat" moves chats, "node" re-parents one node. */
  kind: "chat" | "node";
  /** How many chats are moving, for the title (chat moves). */
  count: number;
  /** Node name, for the title of a node move. */
  nodeName?: string;
  /** Host of the cards being moved; targets on another host are refused upstream. */
  sourceHostId: string;
  /** Chat: project key it lives in now. Node: parent key now (null = root). */
  currentKey: string | null;
  projects: readonly MapProject[];
  /** Node moves also offer "Akar" (`parentId: null`). */
  allowRoot: boolean;
  busy: boolean;
  onPick(project: MapProject): void;
  onPickRoot(): void;
  onClose(): void;
}) {
  const { intl } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `map.move.${id}` }, values);

  const targets = useMemo(() => projects.filter((project) => !project.unassigned), [projects]);
  const firstEnabled = useRef<HTMLButtonElement>(null);
  const rootCurrent = allowRoot && currentKey === null;
  const firstProjectKey = targets.find((project) => project.key !== currentKey)?.key ?? null;
  useEffect(() => {
    if (open) firstEnabled.current?.focus();
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="fungu-dialog" data-testid="project-map-move-dialog">
        <div className="fungu-dialog-surface">
          <DialogHeader>
            <DialogTitle>
              {kind === "node" ? t("nodeTitle", { name: nodeName ?? "" }) : t("title", { count })}
            </DialogTitle>
            <DialogDescription>
              {kind === "node" ? t("nodeDescription") : t("description")}
            </DialogDescription>
          </DialogHeader>
          <div className="fungu-move-list" role="listbox" aria-label={t("target")}>
            {allowRoot ? (
              <>
                <div className="fungu-move-section">{t("rootSection")}</div>
                <button
                  ref={!rootCurrent ? firstEnabled : null}
                  type="button"
                  role="option"
                  aria-selected={rootCurrent}
                  disabled={busy || rootCurrent}
                  data-testid="project-map-move-root"
                  className={cn("fungu-move-target", rootCurrent && "fungu-move-current")}
                  onClick={onPickRoot}
                >
                  <span className="truncate">{t("root")}</span>
                  {rootCurrent ? <small>{t("here")}</small> : null}
                </button>
              </>
            ) : null}
            <div className="fungu-move-section">{t("nodeSection")}</div>
            {targets.map((project) => {
              const current = project.key === currentKey;
              const crossHost = project.hostId !== sourceHostId;
              const disabled = current || crossHost || busy;
              return (
                <button
                  key={project.key}
                  ref={
                    (!allowRoot || rootCurrent) && project.key === firstProjectKey
                      ? firstEnabled
                      : null
                  }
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
            {!targets.length && !allowRoot ? (
              <div className="fungu-move-empty">{t("empty")}</div>
            ) : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
