/**
 * Fungu: aksi node kanvas dari klik, klik ganda, keyboard, dan menu klik kanan.
 *
 * Dipisah dari CanvasView supaya view tetap di bawah batas file. Aturannya tetap satu: node
 * chat tidak menyimpan selectedKey sendiri (sorotannya diturunkan dari sesi aktif di chat room),
 * draf membuka kartu baca, catatan hanya dipilih, project dan kelompok disorot.
 */
import {
  useCallback,
  type Dispatch,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type RefObject,
  type SetStateAction,
} from "react";
import type { ProjectSidebarProps } from "@/project-sidebar/contract.js";
import type {
  CanvasDraftNode,
  CanvasModel,
  CanvasNode,
} from "@/project-sidebar/canvas/canvas-model.js";
import type { CanvasTreeActions } from "@/project-sidebar/canvas/canvas-tree-actions.js";
import type { CanvasNote } from "@/project-sidebar/canvas/canvas-note-store.js";
import type { PromptDraft } from "@/store/promptDraftStore.js";

export interface CanvasNodeInteractionsOptions {
  modelRef: RefObject<CanvasModel | null>;
  closeReadCard(restoreFocus?: boolean): void;
  showDraftCard(node: CanvasDraftNode): void;
  toggleDraftCard(node: CanvasDraftNode): void;
  startNoteEdit(note: CanvasNote): void;
  toggleCollapsed(key: string): void;
  /** Fungu: pilihan saat ini; Tab/Enter hanya membuat kelompok bila node sudah dipilih. */
  selectedKey: string | null;
  treeActions: Pick<CanvasTreeActions, "createGroup" | "enterBranch" | "renameGroup">;
  onSelectTask: ProjectSidebarProps["onSelectTask"];
  /** Fungu: F2 pada node chat; kosong bila chat tidak bisa diganti nama. */
  startRename?: ((key: string) => void) | undefined;
  setSelectedKey: Dispatch<SetStateAction<string | null>>;
}

export interface CanvasNodeInteractions {
  activateNode(node: CanvasNode): void;
  /** Menu klik kanan → Baca: buka kartu tanpa mengubah pilihan node project/chat. */
  openDraftCard(draft: PromptDraft): void;
  handleDoubleClick(event: ReactMouseEvent<HTMLDivElement>): void;
  handleNodeKeyDown(event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode): void;
}

export function useCanvasNodeInteractions({
  modelRef,
  closeReadCard,
  showDraftCard,
  toggleDraftCard,
  startNoteEdit,
  toggleCollapsed,
  selectedKey,
  treeActions,
  onSelectTask,
  startRename,
  setSelectedKey,
}: CanvasNodeInteractionsOptions): CanvasNodeInteractions {
  const { createGroup, enterBranch, renameGroup } = treeActions;
  const activateNode = useCallback(
    (node: CanvasNode) => {
      if (node.kind === "task") {
        // Fungu: node chat tidak menyimpan selectedKey sendiri. Penanda solid-nya diturunkan dari
        // sesi aktif di chat room (`activeTaskId` workspace ini). Kalau selectedKey tetap diisi,
        // membuka draf lewat tombol + (yang mengosongkan activeTaskId) meninggalkan chat lama
        // solid padahal composer masih kosong (keluhan 2026-12-06). selectedKey hanya untuk sorot
        // node project/kelompok; di sini justru harus dilepas.
        closeReadCard(false);
        setSelectedKey(null);
        void onSelectTask(
          node.task.workspacePath,
          node.task.taskId,
          node.task.workspaceIdentity,
          undefined,
          node.task.unreadAt,
        );
        return;
      }
      // Flow A (docs/fungu/draft-prompt.md §2, Keputusan 6): klik/Enter pada draf membuka kartu
      // baca, bukan menjalankan. Klik node yang sama lagi menutupnya (toggle).
      if (node.kind === "draft") {
        setSelectedKey(null);
        toggleDraftCard(node);
        return;
      }
      // Fungu: klik catatan hanya memilih; tidak membuka chat dan tidak mengubah panel kanan.
      if (node.kind === "note") {
        setSelectedKey((current) => (current === node.key ? null : node.key));
        return;
      }
      closeReadCard(false);
      setSelectedKey((current) => (current === node.key ? null : node.key));
    },
    [closeReadCard, onSelectTask, setSelectedKey, toggleDraftCard],
  );

  // Menu klik kanan → Baca: buka kartu tanpa mengubah pilihan node project/chat.
  const openDraftCard = useCallback(
    (draft: PromptDraft) => {
      const key = `draft:${draft.id}`;
      const node = modelRef.current?.nodeByKey.get(key);
      setSelectedKey(null);
      if (node?.kind === "draft") showDraftCard(node);
    },
    [modelRef, setSelectedKey, showDraftCard],
  );

  const handleDoubleClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement;
      if (target.closest("button")) return;
      // Klik ganda di handel tepi hanya resize; jangan melipat project.
      if (target.closest("[data-canvas-resize]")) return;
      const nodeElement = target.closest<HTMLElement>("[data-canvas-node-key]");
      const key = nodeElement?.dataset.canvasNodeKey;
      if (!key) return;
      const node = modelRef.current?.nodeByKey.get(key);
      if (!node || node.kind === "task" || node.kind === "draft") return;
      event.preventDefault();
      // Fungu: klik ganda catatan = edit inline (docs/fungu/catatan-kanvas.md).
      if (node.kind === "note") {
        startNoteEdit(node.note);
        return;
      }
      // Fungu: klik ganda kelompok = ganti nama; melipatnya lewat pill jumlah.
      if (node.kind === "group") {
        renameGroup(node);
        return;
      }
      setSelectedKey(node.key);
      // Project tanpa isi tidak punya yang dilipat; melipatnya akan menyembunyikan isi baru nanti.
      if (node.childCount > 0) toggleCollapsed(node.key);
    },
    [modelRef, renameGroup, setSelectedKey, startNoteEdit, toggleCollapsed],
  );

  const handleNodeKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>, node: CanvasNode) => {
      // Tombol di dalam node (pill lipat, +) punya aksi sendiri; jangan ikut membuka node.
      if (event.target !== event.currentTarget) return;
      // Fungu: Enter/F2 pada catatan membuka edit inline; Spasi tetap hanya memilih.
      if (node.kind === "note" && (event.key === "Enter" || event.key === "F2")) {
        event.preventDefault();
        startNoteEdit(node.note);
        return;
      }
      // Fungu: F2 pada chat mengganti nama di node (docs/fungu/kanvas-nyaman.md Tahap 3).
      if (node.kind === "task" && event.key === "F2" && startRename) {
        event.preventDefault();
        startRename(node.key);
        return;
      }
      // Fungu: pintasan pohon (docs/fungu/pohon-kanvas.md §Interaksi). Tab hanya diambil alih saat
      // node sudah dipilih, supaya tanpa pilihan ia tetap memindahkan fokus keyboard.
      if (node.kind === "group" || node.kind === "project") {
        const selected = selectedKey === node.key;
        if (event.altKey && event.key === "ArrowRight") {
          event.preventDefault();
          enterBranch(node.key);
          return;
        }
        if (event.key === "Tab" && !event.shiftKey && selected) {
          event.preventDefault();
          createGroup(node.key);
          return;
        }
        if (node.kind === "group" && event.key === "F2") {
          event.preventDefault();
          renameGroup(node);
          return;
        }
        if (node.kind === "group" && event.key === "Enter" && selected) {
          event.preventDefault();
          const model = modelRef.current;
          // Saudara dari cabang aktif akan berada di luar layar, jadi dibuat sebagai anak.
          createGroup(
            model?.branch === node.key ? node.key : (model?.tree.parentOf.get(node.key) ?? null),
          );
          return;
        }
      }
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      // Spasi mengaktifkan node saat dilepas tanpa geseran (useCanvasSpacePan).
      if (event.key === " ") return;
      activateNode(node);
    },
    [
      activateNode,
      createGroup,
      enterBranch,
      modelRef,
      renameGroup,
      selectedKey,
      startNoteEdit,
      startRename,
    ],
  );

  return { activateNode, openDraftCard, handleDoubleClick, handleNodeKeyDown };
}
