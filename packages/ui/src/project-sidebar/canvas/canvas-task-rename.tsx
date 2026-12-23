/** Fungu: ganti nama chat langsung di node (docs/fungu/kanvas-nyaman.md Tahap 3). */
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "@/components/ui/toast.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { logger } from "@/logger.js";
import { restoreMentionLinks, toCompactMentionText } from "@/mentions/mentionMarkdown.js";
import { CanvasNameEditor } from "@/project-sidebar/canvas/canvas-name-editor.js";
import type { CanvasTaskNode } from "@/project-sidebar/canvas/canvas-model.js";
import type { ProjectTask, ProjectTree } from "@/project-sidebar/contract.js";
import { taskFocusKey } from "@/project-sidebar/focus.js";
import { useProjectTaskActions } from "@/project-sidebar/useProjectTaskActions.js";

interface PendingTitle {
  title: string;
  /** Judul lama yang masih mungkin dikirim data; di luar ini data yang menang. */
  stale: Set<string>;
}

/** Menampilkan judul baru selagi disimpan; hasilnya dipanggil dengan sukses/gagal. */
type ShowPendingTitle = (task: ProjectTask, title: string) => (saved: boolean) => void;

/**
 * `tree` yang dikembalikan sudah memuat judul yang sedang disimpan. Judul itu dibuang begitu data
 * membawa judul di luar `stale` (hasil simpan atau perubahan dari sumber lain) atau simpan gagal.
 */
export function useCanvasTaskRename({
  tree,
  refreshTasks,
  focusNode,
}: {
  tree: ProjectTree;
  refreshTasks?: (() => Promise<void>) | undefined;
  focusNode(key: string): void;
}) {
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [pending, setPending] = useState<ReadonlyMap<string, PendingTitle>>(() => new Map());

  const shownTree = useMemo(() => {
    if (pending.size === 0) return tree;
    const tasks = tree.tasks.map((task) => {
      const entry = pending.get(taskFocusKey(task));
      return entry?.stale.has(task.title) ? { ...task, title: entry.title } : task;
    });
    return { ...tree, tasks };
  }, [pending, tree]);

  useEffect(() => {
    setPending((current) => {
      if (current.size === 0) return current;
      const next = new Map(current);
      for (const task of tree.tasks) {
        const key = taskFocusKey(task);
        const entry = next.get(key);
        if (entry && !entry.stale.has(task.title)) next.delete(key);
      }
      return next.size === current.size ? current : next;
    });
  }, [tree]);

  const showPending = useCallback<ShowPendingTitle>((task, title) => {
    const key = taskFocusKey(task);
    const entry: PendingTitle = { title, stale: new Set([task.title]) };
    setPending((current) => {
      // Ganti nama beruntun: judul dari simpan sebelumnya juga belum tentu sudah lewat.
      const previous = current.get(key);
      for (const old of previous ? [previous.title, ...previous.stale] : []) entry.stale.add(old);
      return new Map(current).set(key, entry);
    });
    return (saved) =>
      setPending((current) => {
        // Sudah digantikan simpan yang lebih baru.
        if (current.get(key) !== entry) return current;
        // Sukses: tunggu data. Kecuali judulnya kembali ke judul lama, yang tak bisa dibedakan.
        if (saved && !entry.stale.has(entry.title)) return current;
        const next = new Map(current);
        next.delete(key);
        return next;
      });
  }, []);

  const cancelRename = useCallback(() => setEditingKey(null), []);

  const renderTitleEditor = (node: CanvasTaskNode) =>
    node.key === editingKey && refreshTasks ? (
      <CanvasTaskTitleEditor
        task={node.task}
        refreshTasks={refreshTasks}
        showPending={showPending}
        onClose={(byKey) => {
          setEditingKey(null);
          if (byKey) focusNode(node.key);
        }}
      />
    ) : null;

  return {
    tree: shownTree,
    editingKey,
    /** Kosong bila kanvas tidak bisa menyimpan, sehingga item menu dan F2 tidak berlaku. */
    startRename: refreshTasks ? setEditingKey : undefined,
    cancelRename,
    renderTitleEditor,
  };
}

function CanvasTaskTitleEditor({
  task,
  refreshTasks,
  showPending,
  onClose,
}: {
  task: ProjectTask;
  refreshTasks: () => Promise<void>;
  showPending: ShowPendingTitle;
  onClose(byKey: boolean): void;
}) {
  const { intl } = useZCodeIntl();
  const { rename } = useProjectTaskActions(task, refreshTasks);
  // Judul saat editor dibuka: perubahan data selagi mengetik tidak boleh membuat teks lama tersimpan.
  const [original] = useState(task.title);
  // Link skill/plugin tampil ringkas; link penuhnya dipulihkan saat disimpan.
  const initialValue = toCompactMentionText(original);

  const commit = (value: string | null, byKey: boolean) => {
    onClose(byKey);
    const next = value?.trim() ?? "";
    if (!next || next === initialValue.trim()) return;
    const title = restoreMentionLinks(next, original);
    if (title === task.title) return;
    const settle = showPending(task, title);
    // Editor sudah unmount saat simpan selesai; keduanya hanya memakai closure.
    void rename(task.taskId, title).then(
      () => settle(true),
      (error: unknown) => {
        logger.error("[project-sidebar] ganti nama chat gagal", { taskId: task.taskId, error });
        settle(false);
        toast(intl.formatMessage({ id: "project.canvasRenameFailed" }));
      },
    );
  };

  return (
    <CanvasNameEditor
      className="fungu-canvas-task-input"
      testId={`fungu-canvas-task-input-${task.taskId}`}
      initialValue={initialValue}
      label={intl.formatMessage({ id: "project.canvasRenamePlaceholder" })}
      onCommit={commit}
    />
  );
}
