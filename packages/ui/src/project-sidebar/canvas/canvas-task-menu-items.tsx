/** Fungu: item arsip menu node chat (docs/fungu/kanvas.md §Interaksi). */
import { Archive } from "lucide-react";
import { toast } from "@/components/ui/toast.js";
import { logger } from "@/logger.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { RecordCanvasUndo } from "@/project-sidebar/canvas/canvas-history.js";
import type { ProjectTask } from "@/project-sidebar/contract.js";
import { useProjectTaskActions } from "@/project-sidebar/useProjectTaskActions.js";

/** Item arsip butuh hook per-task, jadi dirender sebagai komponen di dalam menu. */
export function CanvasArchiveMenuItem({
  task,
  refreshTasks,
  closeMenu,
  record,
  onRestoreFocus,
}: {
  task: ProjectTask;
  refreshTasks: () => Promise<void>;
  closeMenu: () => void;
  record: RecordCanvasUndo;
  /** Mengembalikan fokus dan tanda Nanti seperti saat menu dibuka. */
  onRestoreFocus: (task: ProjectTask) => void;
}) {
  const { intl } = useZCodeIntl();
  const { archiveWithOutcome, unarchive } = useProjectTaskActions(
    task,
    refreshTasks,
    "project.canvasArchiveFailed",
  );

  // Komponen ini sudah unmount saat toast muncul dan saat Urungkan dijalankan; keduanya hanya
  // memakai closure, tanpa state lokal.
  const undoArchive = async () => {
    try {
      await unarchive();
      // useTaskFocus mengeluarkan chat arsip dari fokus, jadi tanpa ini node tidak kembali.
      // Harus sesudah refresh: selagi tree masih menandainya arsip, fokusnya dicabut lagi.
      onRestoreFocus(task);
    } catch (error) {
      logger.error("[project-sidebar] batal arsip gagal", { taskId: task.taskId, error });
      toast(intl.formatMessage({ id: "project.canvasUnarchiveFailed" }));
    }
  };
  const archiveChat = async () => {
    if (!(await archiveWithOutcome())) return;
    const title = task.title.trim() || intl.formatMessage({ id: "project.canvasUntitled" });
    const undo = record(() => void undoArchive());
    toast(intl.formatMessage({ id: "project.canvasArchivedToast" }, { title }), {
      variant: "success",
      actionLabel: intl.formatMessage({ id: "project.canvasUndo" }),
      onAction: undo,
      durationMs: 7000,
      dedupeKey: `fungu-canvas-archived:${task.workspaceIdentity?.trim() || task.workspacePath}:${task.taskId}`,
    });
  };

  return (
    <button
      type="button"
      role="menuitem"
      data-testid="fungu-canvas-menu-archive"
      onClick={() => {
        closeMenu();
        // Galat arsip sudah ditangani hook lewat toast, berikut pembersihan state chat aktif.
        void archiveChat();
      }}
    >
      <Archive className="size-3.5" aria-hidden="true" />
      <span>{intl.formatMessage({ id: "project.canvasArchiveChat" })}</span>
    </button>
  );
}
