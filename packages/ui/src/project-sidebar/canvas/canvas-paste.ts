/**
 * Fungu: tempel teks menjadi catatan (docs/fungu/kanvas-nyaman.md Tahap 3 butir 3). Hanya
 * mendengarkan `paste` milik browser; clipboard tidak pernah dibaca sendiri.
 */
import { useEffect, useRef, type RefObject } from "react";
import { toast } from "@/components/ui/toast.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  CANVAS_SIZES,
  canvasCharEm,
  clampCanvasNodeSize,
  type CanvasModel,
  type CanvasPoint,
  type CanvasPositions,
} from "@/project-sidebar/canvas/canvas-model.js";
import type { CanvasNoteActions } from "@/project-sidebar/canvas/canvas-note-actions.js";
import {
  hasOpenModalDialog,
  isTextEntryTarget,
} from "@/project-sidebar/canvas/canvas-palette-seed.js";
import {
  canvasBranchNode,
  canvasClientToWorld,
  canvasFreeSpot,
  canvasVisibleCenter,
  isCanvasSurface,
} from "@/project-sidebar/canvas/canvas-place.js";
import type { CanvasCamera } from "@/project-sidebar/canvas/canvas-storage.js";

/**
 * Catatan disimpan di localStorage yang kuotanya dipakai bersama dan gagal simpannya diam. Teks di
 * atas batas ini ditolak utuh dengan pemberitahuan, bukan dipotong.
 */
const PASTE_MAX_CHARS = 50_000;

/* Ukuran teks catatan di canvas.css: huruf 12,4 px, baris 18 px, padding kiri-kanan 12 px. */
const NOTE_FONT_PX = 12.4;
const NOTE_LINE_PX = 18;
const NOTE_PADDING_X_PX = 24;
/** Sama dengan pengurang di `canvasNoteLineClamp`. */
const NOTE_PADDING_Y_PX = 21;

/** Perkiraan jumlah baris tampil, termasuk bungkus kata; sengaja sedikit longgar. */
function countNoteLines(text: string, width: number): number {
  const maxEm = (width - NOTE_PADDING_X_PX) / (NOTE_FONT_PX * 1.06);
  let lines = 0;
  // Tautan Markdown hanya menampilkan labelnya.
  for (const line of text.replace(/\[([^\]\n]+)\]\(https?:\/\/[^\s)]+\)/g, "$1").split("\n")) {
    lines += 1;
    let used = 0;
    for (const part of line.replace(/\t/g, "        ").split(/(\s+)/)) {
      const em = Array.from(part).reduce((sum, char) => sum + canvasCharEm(char), 0);
      if (used + em <= maxEm) {
        used += em;
      } else if (!part.trim()) {
        // Spasi di ujung baris menggantung, tidak membuat baris baru.
        used = maxEm;
      } else {
        if (used > 0) lines += 1;
        // Kata yang lebih lebar dari catatan dipatah di mana saja.
        const extra = Math.max(0, Math.ceil(em / maxEm) - 1);
        lines += extra;
        used = em - extra * maxEm;
      }
    }
  }
  return lines;
}

export interface CanvasPasteOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  modelRef: RefObject<CanvasModel | null>;
  cameraRef: RefObject<CanvasCamera>;
  positionsRef: RefObject<CanvasPositions>;
  dragCleanupRef: RefObject<(() => void) | null>;
  /** Seretan dari bar bawah, yang tidak memakai `dragCleanupRef`. */
  dockDragging: boolean;
  pasteNote: CanvasNoteActions["pasteNote"];
}

export function useCanvasPaste(options: CanvasPasteOptions): void {
  const { intl } = useZCodeIntl();
  const optionsRef = useRef(options);
  optionsRef.current = options;
  /** Posisi mouse terakhir di layar; null = di luar jendela. Ref: tidak memicu render. */
  const mouseRef = useRef<CanvasPoint | null>(null);

  useEffect(() => {
    const track = (event: PointerEvent) => {
      mouseRef.current = { x: event.clientX, y: event.clientY };
    };
    const forget = () => {
      mouseRef.current = null;
    };
    window.addEventListener("pointermove", track);
    document.documentElement.addEventListener("pointerleave", forget);
    return () => {
      window.removeEventListener("pointermove", track);
      document.documentElement.removeEventListener("pointerleave", forget);
    };
  }, []);

  useEffect(() => {
    // Fase bubble: penangan tempel composer, terminal, dan form terikat ke elemennya sehingga
    // selalu jalan lebih dulu.
    const onPaste = (event: ClipboardEvent) => {
      const {
        containerRef,
        modelRef,
        cameraRef,
        positionsRef,
        dragCleanupRef,
        dockDragging,
        pasteNote,
      } = optionsRef.current;
      const container = containerRef.current;
      const model = modelRef.current;
      if (event.defaultPrevented || !container || !model) return;
      // Hanya saat fokus ada di kanvas atau tidak di mana-mana, dan bukan di kotak teks.
      const active = document.activeElement;
      if (active && active !== document.body && !container.contains(active)) return;
      if (isTextEntryTarget(active) || isTextEntryTarget(event.target)) return;
      if (hasOpenModalDialog() || container.getClientRects().length === 0) return;
      if (dragCleanupRef.current || dockDragging) return;
      const text = (event.clipboardData?.getData("text/plain") ?? "")
        .replace(/\r\n?/g, "\n")
        .replace(/\s+$/, "");
      if (!text) return;
      event.preventDefault();
      if (text.length > PASTE_MAX_CHARS) {
        toast(intl.formatMessage({ id: "project.canvasPasteTooLong" }));
        return;
      }
      const size = clampCanvasNodeSize(
        CANVAS_SIZES.noteWidth,
        NOTE_PADDING_Y_PX + countNoteLines(text, CANVAS_SIZES.noteWidth) * NOTE_LINE_PX,
      );
      const mouse = mouseRef.current;
      const under = mouse ? document.elementFromPoint(mouse.x, mouse.y) : null;
      const at =
        mouse && under && isCanvasSurface(under, container)
          ? canvasClientToWorld(container, cameraRef.current, mouse)
          : canvasVisibleCenter(container, cameraRef.current);
      // Berpusat di titik itu seperti klik dua kali latar, lalu digeser bila sudah terisi.
      const world = canvasFreeSpot(
        model,
        positionsRef.current,
        { x: at.x - size.width / 2, y: at.y - size.height / 2 },
        size,
      );
      pasteNote(canvasBranchNode(model), world, text, size.height);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [intl]);
}
