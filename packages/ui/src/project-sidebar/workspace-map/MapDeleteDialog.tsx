import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.js";

/**
 * Delete confirmation of the map (T-195), the fork counterpart of the legacy
 * `DialogHapus` (`DialogKelola.tsx:116-152`).
 *
 * A permanent delete cannot be undone, so the dialog offers the safer archive next
 * to it: Batal / Arsipkan saja / Hapus selamanya. The archive path reuses the
 * upstream archive + undo toast (`useMapNodeActions`), not a Fungu table.
 */
export function MapDeleteDialog({
  count,
  onCancel,
  onArchive,
  onDelete,
}: {
  /** How many chats the pending delete covers; 0/null means no dialog. */
  count: number;
  onCancel(): void;
  onArchive(): void;
  onDelete(): void;
}) {
  const { intl } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `map.${id}` }, values);
  const open = count > 0;

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onCancel())}>
      <DialogContent className="fungu-dialog" data-testid="project-map-delete-dialog">
        <div className="fungu-dialog-surface">
          <DialogHeader>
            <DialogTitle>{t("confirm.deleteTitle", { count })}</DialogTitle>
            <DialogDescription>{t("confirm.deleteDescription")}</DialogDescription>
          </DialogHeader>
          <div className="fungu-dialog-actions">
            <button type="button" className="fungu-btn" onClick={onCancel}>
              {t("confirm.cancel")}
            </button>
            <button type="button" className="fungu-btn" onClick={onArchive}>
              {t("confirm.archiveInstead")}
            </button>
            <button type="button" className="fungu-btn fungu-btn-danger" onClick={onDelete}>
              {t("confirm.delete")}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
