import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * Kurva simetris (ease-in-out). Kurva drawer (ease-out) membuat tampil dan sembunyi terasa beda:
 * tampil melambat di akhir, sembunyi justru berlama-lama di tepi. Kurva simetris membuat keduanya
 * bergerak dengan profil kecepatan yang sama saat arahnya dibalik.
 */
const SLIDE_EASING = "cubic-bezier(0.65, 0, 0.35, 1)";
const SLIDE_DURATION_MS = 260;
/** Geser keluar sejauh lebar kartu + margin 12 px; `#content` ber-overflow hidden jadi tidak terlihat. */
const OFFSCREEN_TRANSFORM = "translateX(calc(100% + 12px))";

/**
 * Fungu 2026-12-10: animasi sembunyi/tampil panel chat lewat `transform`, bukan lebar.
 *
 * Kenapa bukan lebar (useToggleWidthAnimation): mengubah lebar kolom chat membuat browser
 * meng-layout ulang seluruh isi chat (timeline virtual, markdown, pengukur tinggi) di setiap frame,
 * sehingga animasinya patah-patah. Transform hanya mengubah posisi di compositor dan tidak
 * menyentuh layout, jadi isi chat tidak ikut dihitung ulang. Kolom tetap di lebar semula; kartu
 * digeser keluar dari area `[data-workspace-shell]` yang `overflow-hidden`.
 */
export function useChatPanelSlideAnimation(
  elementRef: RefObject<HTMLElement | null>,
  hidden: boolean,
) {
  const previousHiddenRef = useRef(hidden);
  const animationRef = useRef<Animation | null>(null);

  useLayoutEffect(() => {
    const changed = previousHiddenRef.current !== hidden;
    previousHiddenRef.current = hidden;
    const element = elementRef.current;
    if (!changed || !element) return;
    // Tampil lagi: kartu harus terlihat sebelum animasi mulai.
    if (!hidden) element.style.visibility = "";
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      animationRef.current?.cancel();
      animationRef.current = null;
      element.style.transform = hidden ? OFFSCREEN_TRANSFORM : "";
      element.style.visibility = hidden ? "hidden" : "";
      return;
    }

    // Toggle cepat: mulai dari posisi frame yang sedang berjalan, bukan dari posisi target awal.
    const running = animationRef.current;
    const fromTransform = running
      ? getComputedStyle(element).transform
      : hidden
        ? "none"
        : OFFSCREEN_TRANSFORM;
    running?.cancel();
    const toTransform = hidden ? OFFSCREEN_TRANSFORM : "none";

    const animation = element.animate(
      [{ transform: fromTransform }, { transform: toTransform }],
      { duration: SLIDE_DURATION_MS, easing: SLIDE_EASING },
    );
    animationRef.current = animation;
    void animation.finished.then(
      () => {
        if (animationRef.current !== animation) return;
        animationRef.current = null;
        // Animasi tanpa fill kembali ke posisi awal (tanpa transform) setelah selesai. Karena itu
        // posisi akhir ditulis ke style inline; saat tersembunyi kartu juga di-`visibility: hidden`
        // supaya tepinya tidak tertinggal di kanan kanvas.
        element.style.transform = toTransform;
        element.style.visibility = hidden ? "hidden" : "";
      },
      () => {
        // cancel() karena toggle berikutnya sudah mengambil alih.
      },
    );
  }, [elementRef, hidden]);

  useLayoutEffect(
    () => () => {
      animationRef.current?.cancel();
      animationRef.current = null;
    },
    [],
  );
}
