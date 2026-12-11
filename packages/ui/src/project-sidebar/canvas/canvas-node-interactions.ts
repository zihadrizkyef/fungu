/**
 * Fungu: aksi node kanvas dari klik, klik ganda, keyboard, dan menu klik kanan.
 *
 * Dipisah dari CanvasView supaya view tetap di bawah batas file. Aturannya tetap satu: node
 * chat tidak menyimpan selectedKey sendiri (sorotannya diturunkan dari sesi aktif di chat room),
 * draf membuka kartu baca, catatan hanya dipilih, project memilih/melipat.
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
import type { CanvasNote } from "@/project-sidebar/canvas/canvas-note-store.js";
import type { PromptDraft } from "@/store/promptDraftStore.js";

export interface CanvasNodeInteractionsOptions {
  modelRef: RefObject<CanvasModel | null>;
  closeReadCard(restoreFocus?: boolean): void;
  showDraftCard(node: CanvasDraftNode): void;
  toggleDraftCard(node: CanvasDraftNode): void;
  startNoteEdit(note: CanvasNote): void;
  toggleCollapsed(key: string): void;
  onSelectTask: ProjectSidebarProps["onSelectTask"];
  setSelectedKey: Dispatch<SetStateAction<string | null>>;
  setSelectedProjectKey: Dispatch<SetStateAction<string | null>>;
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
  onSelectTask,
  setSelectedKey,
  setSelectedProjectKey,
}: CanvasNodeInteractionsOptions): CanvasNodeInteractions {
  const activateNode = useCallback(
    (node: CanvasNode) => {
      if (node.kind === "task") {
        // Fungu: node chat tidak menyimpan selectedKey sendiri. Penanda solid-nya diturunkan dari
        // sesi aktif di chat room (`activeTaskId` workspace ini). Kalau selectedKey tetap diisi,
        // membuka draf lewat tombol + (yang mengosongkan activeTaskId) meninggalkan chat lama
        // solid padahal composer masih kosong (keluhan 2026-12-06). selectedKey hanya untuk sorot
        // node project; di sini justru harus dilepas.
        closeReadCard(false);
        setSelectedKey(null);
        setSelectedProjectKey(null);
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
        setSelectedProjectKey(null);
        toggleDraftCard(node);
        return;
      }
      // Fungu: klik catatan hanya memilih; tidak membuka chat dan tidak mengubah panel kanan.
      if (node.kind === "note") {
        setSelectedProjectKey(null);
        setSelectedKey((current) => (current === node.key ? null : node.key));
        return;
      }
      closeReadCard(false);

      setSelectedProjectKey((current) => (current === node.key ? null : node.key));
      setSelectedKey((current) => (current === node.key ? null : node.key));
    },
    [closeReadCard, onSelectTask, setSelectedKey, setSelectedProjectKey, toggleDraftCard],
  );

  // Menu klik kanan → Baca: buka kartu tanpa mengubah pilihan node project/chat.
  const openDraftCard = useCallback(
    (draft: PromptDraft) => {
      const key = `draft:${draft.id}`;
      const node = modelRef.current?.nodeByKey.get(key);
      setSelectedKey(null);
      setSelectedProjectKey(null);
      if (node?.kind === "draft") showDraftCard(node);
    },
    [modelRef, setSelectedKey, setSelectedProjectKey, showDraftCard],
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
      setSelectedKey(node.key);
      setSelectedProjectKey(node.key);
      toggleCollapsed(node.key);
    },
    [modelRef, setSelectedKey, setSelectedProjectKey, startNoteEdit, toggleCollapsed],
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
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      activateNode(node);
    },
    [activateNode, startNoteEdit],
  );

  return { activateNode, openDraftCard, handleDoubleClick, handleNodeKeyDown };
}
