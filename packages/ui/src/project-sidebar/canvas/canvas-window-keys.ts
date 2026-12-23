/** Fungu: pintasan keyboard kanvas yang tidak bergantung pada fokus node. */
import { useEffect, useRef, useState, type RefObject } from "react";
import type { CanvasModel, CanvasNode } from "@/project-sidebar/canvas/canvas-model.js";
import {
  hasOpenModalDialog,
  isPaletteSeedKey,
  isTextEntryTarget,
  requestPaletteSeedQuery,
} from "@/project-sidebar/canvas/canvas-palette-seed.js";

export interface CanvasSpacePanState {
  held: boolean;
  /** Selama Spasi ini ditahan sudah ada geseran, jadi melepasnya tidak mengaktifkan apa pun. */
  used: boolean;
}

/**
 * Fungu: status "Spasi ditahan" untuk geser paksa (docs/fungu/kanvas-nyaman.md butir 8). Aktivasi
 * node yang fokus terjadi di sini saat Spasi dilepas, bukan di keydown, supaya Spasi + seret tidak
 * ikut membuka node.
 */
export function useCanvasSpacePan({
  containerRef,
  modelRef,
  dragCleanupRef,
  activateNode,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  modelRef: RefObject<CanvasModel | null>;
  dragCleanupRef: RefObject<(() => void) | null>;
  activateNode(node: CanvasNode): void;
}): { spaceHeld: boolean; spacePanRef: RefObject<CanvasSpacePanState> } {
  const [spaceHeld, setSpaceHeld] = useState(false);
  const spacePanRef = useRef<CanvasSpacePanState>({ held: false, used: false });
  /** Node yang fokus saat Spasi ditekan. */
  const armedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const release = () => {
      spacePanRef.current.held = false;
      armedRef.current = null;
      setSpaceHeld(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== " " || event.repeat) return;
      const target = event.target;
      if (isTextEntryTarget(target) || hasOpenModalDialog()) return;
      spacePanRef.current = { held: true, used: dragCleanupRef.current !== null };
      armedRef.current =
        target instanceof HTMLElement &&
        target.matches("[data-canvas-node-key]") &&
        containerRef.current?.contains(target)
          ? target
          : null;
      setSpaceHeld(true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== " " || !spacePanRef.current.held) return;
      const armed = armedRef.current;
      const { used } = spacePanRef.current;
      release();
      // Tombol asli aktif saat keyup; dicegah hanya bila Spasi-nya dipakai menggeser.
      if (used) {
        event.preventDefault();
        return;
      }
      if (!armed || event.target !== armed) return;
      const node = modelRef.current?.nodeByKey.get(armed.dataset.canvasNodeKey ?? "");
      if (node) activateNode(node);
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", release);
    };
  }, [activateNode, containerRef, dragCleanupRef, modelRef]);

  return { spaceHeld, spacePanRef };
}

export function useCanvasWindowKeys({
  leaveBranch,
  onOpenCommandCenter,
}: {
  /** Naik satu cabang; false bila sudah di Semua. */
  leaveBranch(): boolean;
  onOpenCommandCenter?: (() => void) | undefined;
}): void {
  useEffect(() => {
    // Fungu: Alt+← naik satu cabang dari mana pun di kanvas, tanpa harus memilih node lebih dulu.
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || event.key !== "ArrowLeft" || event.defaultPrevented) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea, [contenteditable]")) {
        return;
      }
      if (leaveBranch()) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [leaveBranch]);

  // Fungu: mengetik satu karakter saat kanvas tampil membuka palet Ctrl+K dengan karakter itu sebagai
  // query awal (docs/fungu/cari-langsung-kanvas.md, keputusan 4). Listener window hanya hidup selama
  // CanvasView ter-mount, yaitu saat kanvas menjadi lapisan utama (`canvasSurfaceMode`), dan tidak
  // bergantung pada fokus node. Sengaja fase bubble: pintasan window (`useAppKeyboard`, capture)
  // sudah `preventDefault` lebih dulu, sehingga pintasan yang ada tetap menang.
  useEffect(() => {
    if (!onOpenCommandCenter) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isPaletteSeedKey(event)) return;
      event.preventDefault();
      requestPaletteSeedQuery(event.key);
      onOpenCommandCenter();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onOpenCommandCenter]);
}
