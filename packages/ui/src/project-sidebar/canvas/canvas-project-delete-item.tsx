import { Trash2 } from "lucide-react";
import { useConfirmDialog } from "@/hooks/useConfirmDialog.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { VirtualProject } from "@/project-sidebar/contract.js";

/**
 * Fungu: item **Hapus project** di menu klik kanan node project (docs/fungu/proyek-ganda.md).
 *
 * Dipisah dari `canvas-node-menu.tsx` supaya berkas menu tetap di bawah batas baris modul, dan
 * supaya konfirmasi tinggal di satu tempat: klik kanan di kanvas mudah salah sasaran, jadi hapus
 * selalu lewat konfirmasi dulu. Folder tidak dihapus dan project bisa dipulihkan dari
 * Pengaturan → Proyek; aksinya sendiri memakai jalur baris sidebar (`service.deleteProject`).
 */
export function CanvasDeleteProjectMenuItem({
  project,
  onDismiss,
  onDelete,
}: {
  project: VirtualProject;
  /** Tutup menu kanvas sebelum dialog konfirmasi tampil. */
  onDismiss(): void;
  onDelete(project: VirtualProject): void;
}) {
  const { intl } = useZCodeIntl();
  const confirm = useConfirmDialog();
  return (
    <button
      type="button"
      role="menuitem"
      className="is-destructive"
      data-testid="fungu-canvas-menu-delete-project"
      onClick={() => {
        onDismiss();
        void confirm({
          title: intl.formatMessage(
            { id: "project.canvasDeleteProjectConfirmTitle" },
            { name: project.name },
          ),
          description: intl.formatMessage({ id: "project.canvasDeleteProjectConfirmDescription" }),
          confirmLabel: intl.formatMessage({ id: "project.delete" }),
          confirmVariant: "destructive",
          testId: "fungu-canvas-delete-project-confirm",
        }).then((confirmed) => {
          if (confirmed) onDelete(project);
        });
      }}
    >
      <Trash2 className="size-3.5" aria-hidden="true" />
      <span>{intl.formatMessage({ id: "project.delete" })}</span>
    </button>
  );
}
