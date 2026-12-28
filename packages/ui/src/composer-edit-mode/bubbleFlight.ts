/**
 * Fungu: bubble pesan terbang antara chat dan composer (docs/fungu/animasi.md#mode-edit).
 * Hanya menggambar salinan bubble; tidak menyimpan atau mengubah state edit.
 */

export const FLIGHT_MS = 420;
const RESIZE_MS = 280;
/** Bubble tujuan bisa baru dipasang virtualizer beberapa frame setelah commit. */
const MAX_WAIT_FRAMES = 12;
const EASING = "cubic-bezier(0.45, 0.05, 0.15, 1)";

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Pose {
  box: Box;
  /** 1 = latar bubble utuh, 0 = menyatu dengan composer. */
  background: number;
  textX: number;
  textY: number;
}

export type FlightDirection = "toComposer" | "toChat";

export interface BubbleFlight {
  fly: (direction: FlightDirection, rowId: number, onFrame?: () => void) => void;
  dispose: () => void;
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function findBubble(container: HTMLElement, rowId: number): HTMLElement | null {
  return container.querySelector<HTMLElement>(
    `[data-row-id="${rowId}"] [data-v4-user-input-bubble]`,
  );
}

export function findComposerInput(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>("[data-composer-layout] [contenteditable]");
}

export function findScroller(element: HTMLElement): HTMLElement | null {
  let current = element.parentElement;
  while (current) {
    if (/auto|scroll/.test(getComputedStyle(current).overflowY)) return current;
    current = current.parentElement;
  }
  return null;
}

/** cubic-bezier yang sama dengan `EASING`, untuk gerak yang tujuannya dibaca ulang tiap frame. */
function ease(time: number): number {
  let low = 0;
  let high = 1;
  let u = time;
  for (let step = 0; step < 18; step += 1) {
    const x = 3 * (1 - u) ** 2 * u * 0.45 + 3 * (1 - u) * u * u * 0.15 + u ** 3;
    if (x < time) low = u;
    else high = u;
    u = (low + high) / 2;
  }
  return 3 * (1 - u) ** 2 * u * 0.05 + 3 * (1 - u) * u * u + u ** 3;
}

const mix = (from: number, to: number, progress: number) => from + (to - from) * progress;
const clamp = (value: number) => Math.min(1, Math.max(0, value));

function mixPose(from: Pose, to: Pose, time: number): Pose {
  const progress = ease(time);
  return {
    box: {
      x: mix(from.box.x, to.box.x, progress),
      y: mix(from.box.y, to.box.y, progress),
      width: mix(from.box.width, to.box.width, progress),
      height: mix(from.box.height, to.box.height, progress),
    },
    background: mix(from.background, to.background, clamp(time * 1.25)),
    textX: mix(from.textX, to.textX, progress),
    textY: mix(from.textY, to.textY, progress),
  };
}

/** Tinggi kotak tulis berubah halus saat isinya diganti, bukan melompat. */
export function smoothInputResize(input: HTMLElement): void {
  if (prefersReducedMotion() || typeof ResizeObserver === "undefined") return;
  const before = input.offsetHeight;
  // Isi baru dipasang composer satu frame kemudian; ResizeObserver berjalan sebelum frame itu dilukis.
  const observer = new ResizeObserver(() => {
    const after = input.offsetHeight;
    if (Math.abs(after - before) < 1) return;
    observer.disconnect();
    input.animate(
      [
        { height: `${before}px`, overflow: "hidden" },
        { height: `${after}px`, overflow: "hidden" },
      ],
      { duration: RESIZE_MS, easing: EASING },
    );
  });
  observer.observe(input);
  window.setTimeout(() => observer.disconnect(), FLIGHT_MS);
}

function createGhost(container: HTMLElement, bubble: HTMLElement) {
  const root = document.createElement("div");
  root.setAttribute("aria-hidden", "true");
  root.dataset.funguEditGhost = "";
  root.inert = true;
  root.style.cssText =
    "position:absolute;left:0;top:0;z-index:40;overflow:hidden;pointer-events:none;";

  const background = bubble.cloneNode(false) as HTMLElement;
  const text = bubble.cloneNode(true) as HTMLElement;
  for (const element of [background, text, ...text.querySelectorAll<HTMLElement>("*")]) {
    element.removeAttribute("data-testid");
    element.removeAttribute("id");
  }
  const base = "position:absolute;margin:0;max-width:none;visibility:visible;box-sizing:border-box;";
  background.style.cssText = `${base}inset:0;width:100%;height:100%;`;
  // Lebar teks tetap lebar bubble asli supaya baris tidak terpotong ulang selama terbang.
  text.style.cssText = `${base}left:0;top:0;width:${bubble.offsetWidth + 0.5}px;background:none;box-shadow:none;`;
  root.append(background, text);
  container.append(root);
  return { root, background, text };
}

export function createBubbleFlight(container: HTMLElement): BubbleFlight {
  let frame = 0;
  let ghost: ReturnType<typeof createGhost> | null = null;
  let current: Pose | null = null;
  let hidden: HTMLElement | null = null;

  const hide = (bubble: HTMLElement | null) => {
    if (hidden === bubble) return;
    if (hidden) hidden.style.visibility = "";
    hidden = bubble;
    if (bubble) bubble.style.visibility = "hidden";
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    ghost?.root.remove();
    ghost = null;
    hide(null);
  };
  const boxOf = (element: HTMLElement): Box => {
    const origin = container.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    return {
      x: rect.left - origin.left,
      y: rect.top - origin.top,
      width: rect.width,
      height: rect.height,
    };
  };
  const bubblePose = (bubble: HTMLElement): Pose => ({
    box: boxOf(bubble),
    background: 1,
    textX: 0,
    textY: 0,
  });
  const composerPose = (input: HTMLElement, bubble: HTMLElement): Pose => {
    const inputStyle = getComputedStyle(input);
    const bubbleStyle = getComputedStyle(bubble);
    return {
      box: boxOf(input),
      background: 0,
      textX: parseFloat(inputStyle.paddingLeft) - parseFloat(bubbleStyle.paddingLeft),
      textY: parseFloat(inputStyle.paddingTop) - parseFloat(bubbleStyle.paddingTop),
    };
  };

  const fly: BubbleFlight["fly"] = (direction, rowId, onFrame) => {
    const input = findComposerInput(container);
    if (!input || prefersReducedMotion()) {
      stop();
      current = null;
      onFrame?.();
      return;
    }
    // Dibatalkan di tengah jalan: penerbangan baru mulai dari posisi yang sedang terlihat.
    let from = current;
    let startedAt = 0;
    let waited = 0;
    // Titik awal diukur sekarang, sebelum composer menerima isi barunya.
    const composerBox = boxOf(input);
    stop();

    const step = (now: number) => {
      onFrame?.();
      const bubble = findBubble(container, rowId);
      if (!bubble || !input.isConnected) {
        waited += 1;
        if (waited > MAX_WAIT_FRAMES || startedAt !== 0) {
          stop();
          current = null;
        } else frame = requestAnimationFrame(step);
        return;
      }
      if (!ghost) {
        const scroller = findScroller(bubble)?.getBoundingClientRect();
        const rect = bubble.getBoundingClientRect();
        // Bubble di luar layar: tidak ada yang bisa diikuti mata, cukup memudar.
        if (!from && scroller && (rect.bottom <= scroller.top || rect.top >= scroller.bottom)) {
          current = null;
          return;
        }
        from ??=
          direction === "toComposer"
            ? bubblePose(bubble)
            : { ...composerPose(input, bubble), box: composerBox };
        ghost = createGhost(container, bubble);
      }
      // Jam mulai di frame kedua, supaya biaya layout pertama tidak memakan awal gerak.
      if (now !== 0) startedAt ||= now;
      const time = startedAt === 0 ? 0 : clamp((now - startedAt) / FLIGHT_MS);
      if (direction === "toChat") hide(bubble);
      // Tujuan dibaca ulang tiap frame: chat dan composer ikut bergerak selama penerbangan.
      const target =
        direction === "toComposer" ? composerPose(input, bubble) : bubblePose(bubble);
      const pose = mixPose(from!, target, time);
      current = pose;
      ghost.root.style.transform = `translate(${pose.box.x}px, ${pose.box.y}px)`;
      ghost.root.style.width = `${pose.box.width}px`;
      ghost.root.style.height = `${pose.box.height}px`;
      ghost.background.style.opacity = String(pose.background);
      ghost.text.style.transform = `translate(${pose.textX}px, ${pose.textY}px)`;
      // Teks salinan bertukar dengan teks composer yang bisa diedit di seperempat terakhir.
      ghost.text.style.opacity =
        direction === "toComposer" ? String(1 - clamp((time - 0.75) / 0.25)) : "1";
      if (time < 1) {
        frame = requestAnimationFrame(step);
        return;
      }
      stop();
      current = null;
    };
    step(0);
  };

  return {
    fly,
    dispose: () => {
      stop();
      current = null;
    },
  };
}
