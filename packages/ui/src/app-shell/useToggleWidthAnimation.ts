import { useLayoutEffect, useRef, type RefObject } from "react";

/** Kurva drawer ala iOS: mulai pelan, mayoritas jarak di 10-25 frame, berhenti tanpa overshoot. */
const TOGGLE_WIDTH_EASING = "cubic-bezier(0.32, 0.72, 0, 1)";
const TOGGLE_WIDTH_DURATION_MS = 260;

/**
 * Fungu 2026-12-06: animasikan lebar elemen hanya pada commit yang mengubah `trigger`
 * (buka/tutup side pane), bukan sebagai transisi permanen.
 *
 * Kenapa WAAPI, bukan kelas `transition-[width]`:
 * - Elemen yang sama (kolom `#content`) juga berubah lebar saat kartu chat diseret dan saat
 *   jendela di-resize. Transisi permanen membuat keduanya tertinggal dari pointer/native resize.
 * - Kelas transisi yang dipasang di effect melakukan style flush setelah commit; kalau ada
 *   layout effect anak yang lebih dulu membaca layout (scroll chat, dsb.), browser sudah melihat
 *   lebar baru tanpa transition dan animasinya tidak pernah mulai. WAAPI eksplisit dari lebar
 *   lama ke lebar target, jadi tidak bergantung pada urutan effect.
 *
 * Lebar "sebelum" diambil dari `ResizeObserver` (nilai settle terakhir sebelum toggle), jadi
 * semua pintu masuk toggle (tombol toolbar, shortcut, alur otomatis) tertangani tanpa perlu
 * menangkap lebar di masing-masing handler.
 */
export function useToggleWidthAnimation(
  elementRef: RefObject<HTMLElement | null>,
  trigger: unknown,
  {
    enabled = true,
    durationMs = TOGGLE_WIDTH_DURATION_MS,
    easing = TOGGLE_WIDTH_EASING,
  }: {
    enabled?: boolean;
    durationMs?: number;
    easing?: string;
  } = {},
) {
  const lastSettledWidthRef = useRef<number | null>(null);
  const animationRef = useRef<Animation | null>(null);
  const previousTriggerRef = useRef(trigger);

  useLayoutEffect(() => {
    const element = elementRef.current;
    if (!element || typeof ResizeObserver === "undefined") {
      return;
    }

    lastSettledWidthRef.current = element.getBoundingClientRect().width;
    const observer = new ResizeObserver(() => {
      // Animasi toggle sendiri menghasilkan lebar antara; itu bukan nilai settle.
      if (animationRef.current) {
        return;
      }
      lastSettledWidthRef.current = element.getBoundingClientRect().width;
    });
    observer.observe(element);

    return () => {
      observer.disconnect();
      animationRef.current?.cancel();
      animationRef.current = null;
    };
  }, [elementRef]);

  useLayoutEffect(() => {
    const changed = previousTriggerRef.current !== trigger;
    previousTriggerRef.current = trigger;
    const element = elementRef.current;
    if (!changed || !enabled || !element) {
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    // Toggle cepat: ambil lebar frame berjalan sebagai titik awal, bukan nilai settle yang usang.
    const running = animationRef.current;
    const currentWidth = element.getBoundingClientRect().width;
    const fromWidth = running ? currentWidth : (lastSettledWidthRef.current ?? currentWidth);
    running?.cancel();
    animationRef.current = null;
    const toWidth = element.getBoundingClientRect().width;

    if (
      !Number.isFinite(fromWidth) ||
      !Number.isFinite(toWidth) ||
      Math.abs(toWidth - fromWidth) < 1
    ) {
      lastSettledWidthRef.current = toWidth;
      return;
    }

    const animation = element.animate([{ width: `${fromWidth}px` }, { width: `${toWidth}px` }], {
      duration: durationMs,
      easing,
    });
    animationRef.current = animation;
    void animation.finished.then(
      () => {
        if (animationRef.current !== animation) {
          return;
        }
        animationRef.current = null;
        lastSettledWidthRef.current = toWidth;
      },
      () => {
        // cancel() karena toggle berikutnya sudah mengambil alih; tidak ada yang perlu dibersihkan.
      },
    );
  }, [durationMs, easing, elementRef, enabled, trigger]);
}
