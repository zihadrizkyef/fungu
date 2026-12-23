import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  canvasDraftGroupKey,
  type CanvasDraftNode,
  type CanvasModel,
  type CanvasProjectNode,
} from "@/project-sidebar/canvas/canvas-model.js";
import { CanvasDraftReadCard } from "@/project-sidebar/canvas/canvas-draft-read-card.js";
import {
  cameraForBounds,
  draftCardBounds,
  placeDraftCard,
  readCanvasReservedRightPx,
} from "@/project-sidebar/canvas/canvas-fit.js";
import type { CanvasCamera } from "@/project-sidebar/canvas/canvas-storage.js";
import type { PromptDraft } from "@/store/promptDraftStore.js";

interface ReadableRef<T> {
  current: T | null;
}

export interface UseDraftReadCardOptions {
  model: CanvasModel;
  modelRef: ReadableRef<CanvasModel>;
  containerRef: ReadableRef<HTMLDivElement>;
  commitCamera(camera: CanvasCamera): void;
  markSceneMoving(): void;
  userAdjustedRef: { current: boolean };
}

/**
 * Flow A (docs/fungu/draft-prompt.md §2): status kartu baca draf dipisah dari CanvasView.
 *
 * CanvasView tetap pemilik klik/Enter dan tombol Jalankan/Hapus; hook ini hanya menyimpan node
 * yang sedang dibaca, menutup kartu, dan mengembalikan fokus keyboard ke node setelah tutup.
 */
export function useDraftReadCard({
  model,
  modelRef,
  containerRef,
  commitCamera,
  markSceneMoving,
  userAdjustedRef,
}: UseDraftReadCardOptions) {
  const [readDraftKey, setReadDraftKey] = useState<string | null>(null);
  const restoreDraftFocusRef = useRef<string | null>(null);

  // Kamera memuat node draf (opsional sekalian kartunya) dengan lebar panel chat disisihkan.
  const focusDraftNode = useCallback(
    (node: CanvasDraftNode, includeCard: boolean) => {
      const element = containerRef.current;
      if (!element) return;
      const next = cameraForBounds(
        element,
        includeCard ? draftCardBounds(node) : node,
        readCanvasReservedRightPx(element),
      );
      if (!next) return;
      userAdjustedRef.current = true;
      commitCamera(next);
      markSceneMoving();
    },
    [commitCamera, containerRef, markSceneMoving, userAdjustedRef],
  );

  const readingDraftNode = useMemo(
    () => {
      const node = readDraftKey ? model.nodeByKey.get(readDraftKey) : undefined;
      return node?.kind === "draft" ? node : null;
    },
    [model.nodeByKey, readDraftKey],
  );

  // Draf bisa hilang dari kanvas (dihapus/Urungkan di tempat lain, project tidak fokus):
  // kartu harus ikut tutup tanpa menyisakan fokus ke node yang sudah tidak ada.
  useEffect(() => {
    if (readDraftKey && !model.nodeByKey.has(readDraftKey)) {
      restoreDraftFocusRef.current = null;
      setReadDraftKey(null);
    }
  }, [model.nodeByKey, readDraftKey]);

  /** Tutup kartu baca; `restoreFocus` mengembalikan fokus ke node draf setelah render. */
  const closeReadCard = useCallback(
    (restoreFocus = true) => {
      if (!readDraftKey) return;
      if (restoreFocus) {
        restoreDraftFocusRef.current = readDraftKey;
        // Penutupan oleh pengguna: kamera kembali ke fit node saja. Navigasi lain
        // (Jalankan/Hapus/buka chat) tidak menggeser kamera.
        const node = modelRef.current?.nodeByKey.get(readDraftKey);
        if (node?.kind === "draft") focusDraftNode(node, false);
      }
      setReadDraftKey(null);
    },
    [focusDraftNode, modelRef, readDraftKey],
  );

  // Fokus kembali ke node draf setelah kartu ditutup (Keputusan flow A §2: keyboard).
  useEffect(() => {
    if (readDraftKey !== null) return;
    const key = restoreDraftFocusRef.current;
    if (!key) return;
    restoreDraftFocusRef.current = null;
    const element = containerRef.current?.querySelector<HTMLElement>(
      `[data-canvas-node-key="${CSS.escape(key)}"]`,
    );
    element?.focus({ preventScroll: true });
  }, [containerRef, readDraftKey]);

  const showDraftCard = useCallback(
    (node: CanvasDraftNode) => {
      setReadDraftKey(node.key);
      focusDraftNode(node, true);
    },
    [focusDraftNode],
  );

  /** Klik/Enter pada node draf: buka kartu, atau tutup bila node yang sama diklik lagi. */
  const toggleDraftCard = useCallback(
    (node: CanvasDraftNode) => {
      if (readDraftKey === node.key) {
        closeReadCard();
        return;
      }
      showDraftCard(node);
    },
    [closeReadCard, readDraftKey, showDraftCard],
  );

  return { readDraftKey, readingDraftNode, closeReadCard, showDraftCard, toggleDraftCard };
}

export interface CanvasDraftReadCardLayerProps {
  node: CanvasDraftNode;
  camera: CanvasCamera;
  viewportSize: { width: number; height: number };
  projects: CanvasProjectNode[];
  onClose(): void;
  onRun(draft: PromptDraft): void;
  onDelete(draft: PromptDraft): void;
}

/**
 * Kartu baca menempel di kanan node (koordinat viewport, bukan scene) dan mengikuti pan/zoom.
 * Nama project dan posisi dihitung di sini supaya CanvasView tetap di bawah batas baris.
 */
export function CanvasDraftReadCardLayer({
  node,
  camera,
  viewportSize,
  projects,
  onClose,
  onRun,
  onDelete,
}: CanvasDraftReadCardLayerProps) {
  const { intl } = useZCodeIntl();
  const projectName = useMemo(() => {
    const groupKey = canvasDraftGroupKey(node.draft);
    const group = projects.find((project) => project.key === groupKey);
    return group && group.kind !== "unassigned"
      ? group.name
      : intl.formatMessage({ id: "project.canvasNoProject" });
  }, [intl, node, projects]);
  const position = placeDraftCard(node, camera, viewportSize);
  if (!position) return null;
  return (
    <CanvasDraftReadCard
      // 修复 2026-12-18（docs/fungu/draft-prompt.md 决策 10）：切换 draf 时必须带 key，
      // 否则 React 复用同一实例，textarea 的 useState(draft.text) 仍是上一个 draf 的文本，
      // 表现为“点 draf B 弹出的还是 draf A”，且继续输入会把 B 的文本覆盖成 A 的。
      key={node.draft.id}
      draft={node.draft}
      projectName={projectName}
      left={position.left}
      top={position.top}
      maxHeight={position.maxHeight}
      onClose={onClose}
      onRun={() => onRun(node.draft)}
      onDelete={() => onDelete(node.draft)}
    />
  );
}
