import { Folder } from "lucide-react";

/**
 * Breadcrumb proyek › sesi di tengah toolbar jendela Fungu.
 *
 * Fungu 2026-12-06 (redesign toolbar): bar atas sebelumnya terasa kosong karena hanya
 * berisi brand di kiri dan aksi di kanan. Breadcrumb ini mengisi ruang tengah dengan
 * konteks yang sudah tersedia (nama proyek dan judul sesi aktif) tanpa menambah data
 * atau perilaku baru. Sengaja non-interaktif seperti judul dokumen di title bar native:
 * di mode kanvas panel sidebar tidak selalu bisa dibuka, jadi klik di sini akan terasa
 * rusak. Pada jendela sempit breadcrumb disembunyikan agar tidak bertabrakan dengan
 * brand dan aksi.
 */
export function FunguTitleBarBreadcrumb({
  projectName,
  taskTitle,
}: {
  projectName: string;
  taskTitle?: string | null;
}) {
  const project = projectName.trim();
  const task = taskTitle?.trim();
  if (!project && !task) {
    return null;
  }

  return (
    <div
      data-testid="fungu-titlebar-breadcrumb"
      className="pointer-events-none absolute left-1/2 top-0 z-20 hidden h-[var(--fungu-app-toolbar-height)] max-w-[min(420px,38vw)] -translate-x-1/2 items-center gap-1.5 px-2 text-ui-sm text-foreground-subtle lg:flex"
    >
      <Folder aria-hidden="true" className="size-3.5 shrink-0 text-brand" />
      {project ? <span className="truncate font-medium text-foreground">{project}</span> : null}
      {project && task ? (
        <span aria-hidden="true" className="shrink-0 text-foreground-subtlest">
          /
        </span>
      ) : null}
      {task ? <span className="truncate">{task}</span> : null}
    </div>
  );
}
