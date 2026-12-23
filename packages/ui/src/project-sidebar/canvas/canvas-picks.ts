/**
 * Fungu: node yang dicentang dan alat Buat kelompok (docs/fungu/pohon-kanvas.md §Mengelompokkan
 * tanpa hafalan). State layar sementara: tidak dipersist dan terpisah dari `selectedKey`, yang
 * tetap berarti satu node yang disorot.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CanvasModel } from "@/project-sidebar/canvas/canvas-model.js";
import { topCanvasKeys } from "@/project-sidebar/canvas/canvas-grouping.js";

const NO_PICKS: ReadonlySet<string> = new Set();

export function useCanvasPicks({
  model,
  select,
}: {
  model: CanvasModel;
  select(key: string | null): void;
}) {
  const [stored, setStored] = useState(NO_PICKS);
  const [toolActive, setToolActive] = useState(false);

  // Node yang tidak lagi tampil (dilipat, selesai, pindah cabang) ikut keluar dari pilihan.
  const picked = useMemo<ReadonlySet<string>>(() => {
    const visible = [...stored].filter((key) => key !== model.branch && model.nodeByKey.has(key));
    return visible.length === stored.size ? stored : new Set(visible);
  }, [model, stored]);
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  const toolRef = useRef(toolActive);
  toolRef.current = toolActive;

  const add = useCallback(
    (keys: readonly string[]) => {
      select(null);
      setStored(new Set([...pickedRef.current, ...keys]));
    },
    [select],
  );
  const toggle = useCallback(
    (key: string) => {
      select(null);
      const next = new Set(pickedRef.current);
      if (!next.delete(key)) next.add(key);
      setStored(next);
    },
    [select],
  );
  const clear = useCallback(() => setStored(NO_PICKS), []);

  const active = picked.size > 0 || toolActive;
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Editor nama dan catatan menghentikan Esc sendiri; dari tempat lain Esc melepas pilihan dulu,
      // termasuk dari kotak pesan (docs/fungu/esc-panel-chat.md).
      setStored(NO_PICKS);
      setToolActive(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active]);

  const topKeys = useMemo(() => topCanvasKeys(model, picked), [model, picked]);
  return { picked, pickedRef, topKeys, add, toggle, clear, toolActive, toolRef, setToolActive };
}

export type CanvasPicks = ReturnType<typeof useCanvasPicks>;
