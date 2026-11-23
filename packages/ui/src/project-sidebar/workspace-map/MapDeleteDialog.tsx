import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.js";
import type { MapDeletePrompt } from "./map-delete.js";

/**
 * Delete confirmation of the map (T-195), the fork counterpart of the legacy
 * `DialogHapus` (`DialogKelola.tsx:116-152`).
 *
 * A permanent delete cannot be undone, so the dialog offers the safer archive next
 * to it: Batal / Arsipkan saja / Hapus selamanya. The archive path reuses the
 * upstream archive + undo toast (`useMapNodeActions`), not a Fungu table.
 *
 * A project card (T-260) takes its chats with it, like the legacy node did: the
 * title names the project and the description counts the chats that go too. With no
 * chat inside there is nothing to archive, so that button is left out.
 */
export function MapDeleteDialog({
  prompt,
  onCancel,
  onArchive,
  onDelete,
}: {
  /** Pending delete; `null` keeps the dialog closed. */
  prompt: MapDeletePrompt | null;
  onCancel(): void;
  onArchive(): void;
  onDelete(): void;
}) {
  const { intl } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `map.${id}` }, values);
  const count = prompt?.count ?? 0;
  /** Names of the project records the same prompt removes (T-260). */
  const projects = prompt?.projects.map((project) => project.name) ?? [];
  /** Subnodes that leave with the single selected node (K-97, T-268). */
  const subnodes = prompt?.subnodeCount ?? 0;
  const title =
    projects.length === 1
      ? t("confirm.deleteProjectTitle", { name: projects[0]! })
      : projects.length > 1
        ? t("confirm.deleteProjectsTitle", { count: projects.length })
        : t("confirm.deleteTitle", { count });
  const description =
    projects.length === 1 && subnodes > 0
      ? count > 0
        ? t("confirm.deleteProjectTextSubtree", { nodes: subnodes, count })
        : t("confirm.deleteProjectTextSubtreeNoChat", { nodes: subnodes })
      : projects.length
        ? count > 0
          ? t("confirm.deleteProjectTextChats", { count })
          : t("confirm.deleteProjectText")
        : t("confirm.deleteDescription");
  const canArchive = count > 0;

  return (
    <Dialog open={Boolean(prompt)} onOpenChange={(next) => (next ? undefined : onCancel())}>
      <DialogContent className="fungu-dialog" data-testid="project-map-delete-dialog">
        <div className="fungu-dialog-surface">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="fungu-dialog-actions">
            <button type="button" className="fungu-btn" onClick={onCancel}>
              {t("confirm.cancel")}
            </button>
            {canArchive ? (
              <button type="button" className="fungu-btn" onClick={onArchive}>
                {t("confirm.archiveInstead")}
              </button>
            ) : null}
            <button type="button" className="fungu-btn fungu-btn-danger" onClick={onDelete}>
              {t("confirm.delete")}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
