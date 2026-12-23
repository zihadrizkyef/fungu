/**
 * Fungu: satu riwayat Urungkan kanvas (docs/fungu/kanvas-nyaman.md §Tahap 1). Hanya di memori;
 * tombol Urungkan di toast dan Ctrl/Cmd+Z menjalankan langkah yang sama.
 */
import { useCallback, useEffect, useRef } from "react";
import {
  hasOpenModalDialog,
  isTextEntryTarget,
} from "@/project-sidebar/canvas/canvas-palette-seed.js";

const CANVAS_HISTORY_LIMIT = 50;

/**
 * Mendaftarkan satu langkah. Nilai baliknya membatalkan langkah itu sekali saja; setelah dibatalkan
 * lewat jalur mana pun, pemanggilan berikutnya tidak berefek.
 */
export type RecordCanvasUndo = (undo: () => void) => () => void;

export function useCanvasHistory(): RecordCanvasUndo {
  const stepsRef = useRef<Array<() => void>>([]);

  const record = useCallback<RecordCanvasUndo>((undo) => {
    let done = false;
    const step = () => {
      if (done) return;
      done = true;
      const index = stepsRef.current.indexOf(step);
      if (index >= 0) stepsRef.current.splice(index, 1);
      undo();
    };
    stepsRef.current.push(step);
    if (stepsRef.current.length > CANVAS_HISTORY_LIMIT) stepsRef.current.shift();
    return step;
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.shiftKey || event.altKey) return;
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
      // Di kotak teks Ctrl+Z tetap milik ketikan; di bawah dialog modal kanvas tidak diubah.
      if (isTextEntryTarget(event.target) || hasOpenModalDialog()) return;
      const step = stepsRef.current.at(-1);
      if (!step) return;
      event.preventDefault();
      step();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return record;
}
