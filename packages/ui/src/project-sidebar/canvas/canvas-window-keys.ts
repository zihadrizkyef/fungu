/** Fungu: pintasan keyboard kanvas yang tidak bergantung pada fokus node. */
import { useEffect } from "react";
import {
  isPaletteSeedKey,
  requestPaletteSeedQuery,
} from "@/project-sidebar/canvas/canvas-palette-seed.js";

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
