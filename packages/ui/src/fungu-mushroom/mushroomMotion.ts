/** Gerak jamur (docs/fungu/composer-jamur.md): lompat, spora, dan penerbangan. */

/** Pegas Lentur, sama dengan --fungu-spring di fungu-material.css (Web Animations tidak membaca var). */
export const SPRING =
  "linear(0,0.009,0.035 2.1%,0.141,0.281 6.7%,0.723 12.9%,0.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,0.991,0.977 51%,0.974 53.8%,0.975 57.1%,0.997 69.8%,1.003 76.9%,1)";
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
/** Lebar jamur draf di layar lebar; ukuran spora mengikuti rasionya. */
const REFERENCE_WIDTH_PX = 176;

export function canMove(): boolean {
  return (
    typeof Element.prototype.animate === "function" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

// Satuan viewBox 1024. Gepeng dari kaki, tetapi berputar di tengah badan (390 di atas kaki).
const pose = (y: number, degrees: number, scale: string) =>
  `translateY(${y - 390}px) rotate(${degrees}deg) translateY(390px) scale(${scale})`;

export interface HopOptions {
  /** Tinggi lompatan dalam satuan viewBox. */
  height?: number;
  spin?: number;
  duration?: number;
  spores?: number;
}

/** Jongkok, lompat, mendarat. Klik cepat melanjutkan dari pose sekarang. */
export function hop(
  svg: SVGSVGElement,
  { height = 190, spin = 0, duration = 760, spores = 0 }: HopOptions = {},
): void {
  const leap = svg.querySelector<SVGGElement>("[data-mushroom-leap]");
  const shadow = svg.querySelector<SVGEllipseElement>("[data-mushroom-shadow]");
  if (!leap || !canMove()) return;
  const from = getComputedStyle(leap).transform;
  for (const running of [...leap.getAnimations(), ...(shadow?.getAnimations() ?? [])])
    running.cancel();
  const animation = leap.animate(
    [
      { transform: from === "none" ? pose(0, 0, "1, 1") : from, easing: EASE_OUT },
      {
        transform: pose(0, 0, "1.13, 0.8"),
        offset: 0.13,
        easing: "cubic-bezier(0.2, 0.7, 0.4, 1)",
      },
      {
        transform: pose(-height, spin / 2 + 9, "0.95, 1.07"),
        offset: 0.36,
        easing: "cubic-bezier(0.6, 0, 0.8, 0.4)",
      },
      { transform: pose(0, spin, "1.15, 0.8"), offset: 0.56, easing: SPRING },
      { transform: pose(0, spin, "1, 1") },
    ],
    { duration },
  );
  shadow?.animate(
    [
      { transform: "scale(1)" },
      { transform: "scale(1.12)", offset: 0.13 },
      { transform: "scale(0.6)", offset: 0.36 },
      { transform: "scale(1.2)", offset: 0.56, easing: SPRING },
      { transform: "scale(1)" },
    ],
    { duration },
  );
  if (spores === 0) return;
  // Spora keluar saat mendarat; lompatan yang dibatalkan tidak mengeluarkannya.
  window.setTimeout(() => {
    if (animation.playState === "idle" || !svg.isConnected) return;
    const rect = svg.getBoundingClientRect();
    puffSpores(
      rect.left + rect.width / 2,
      rect.top + rect.height * 0.88,
      spores,
      rect.width / REFERENCE_WIDTH_PX,
    );
  }, duration * 0.54);
}

function removeWhenDone(animation: Animation, element: Element): void {
  const remove = () => element.remove();
  animation.finished.then(remove, remove);
}

/** Titik-titik spora yang terlempar ke atas, sekali jalan. */
export function puffSpores(x: number, y: number, count: number, size: number): void {
  if (!canMove()) return;
  for (let index = 0; index < count; index++) {
    const spore = document.createElement("span");
    const diameter = (5 + (index % 3) * 3) * Math.max(0.6, size);
    const angle = Math.PI * (1.08 + (0.84 * index) / Math.max(1, count - 1));
    const reach = (54 + (index % 3) * 22) * Math.max(0.5, size);
    const dx = Math.cos(angle) * reach;
    const dy = Math.sin(angle) * reach;
    spore.className = "fungu-spore";
    spore.setAttribute("aria-hidden", "true");
    Object.assign(spore.style, {
      width: `${diameter}px`,
      height: `${diameter}px`,
      left: `${x - diameter / 2}px`,
      top: `${y - diameter / 2}px`,
    });
    document.body.append(spore);
    removeWhenDone(
      spore.animate(
        [
          { transform: "none", opacity: 1, easing: EASE_OUT },
          { transform: `translate(${dx}px, ${dy}px)`, opacity: 1, offset: 0.55, easing: "ease-in" },
          {
            transform: `translate(${dx * 1.15}px, ${dy + 26 * size}px) scale(0.4)`,
            opacity: 0,
          },
        ],
        { duration: 620 },
      ),
      spore,
    );
  }
}

/** Gambar jamur di posisi terakhirnya, disimpan saat elemennya dilepas React. */
export interface MushroomSnapshot {
  svg: SVGSVGElement;
  rect: DOMRect;
  at: number;
}

export function takeSnapshot(svg: SVGSVGElement): MushroomSnapshot | null {
  const rect = svg.getBoundingClientRect();
  if (rect.width === 0 || rect.bottom < 0 || rect.top > window.innerHeight) return null;
  return { svg: svg.cloneNode(true) as SVGSVGElement, rect, at: performance.now() };
}

function mountGhost({ svg, rect }: MushroomSnapshot): HTMLDivElement {
  const ghost = document.createElement("div");
  ghost.className = "fungu-mushroom-ghost";
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, { width: `${rect.width}px`, height: `${rect.height}px` });
  ghost.style.transform = `translate(${rect.left}px, ${rect.top}px)`;
  ghost.append(svg);
  document.body.append(ghost);
  return ghost;
}

/** Jamur draf yang menunggu di tempatnya sampai baris kerja muncul. */
export interface WaitingMushroom {
  snapshot: MushroomSnapshot;
  ghost: HTMLDivElement;
  stop: () => void;
}

/** Sesi baru bisa butuh sekitar satu detik; tanpa ini jamur hilang sebelum sempat terbang. */
export function waitInPlace(snapshot: MushroomSnapshot, limitMs: number): WaitingMushroom {
  const ghost = mountGhost(snapshot);
  const bounce = () => hop(snapshot.svg, { height: 150 });
  bounce();
  const timer = window.setInterval(bounce, 800);
  const limit = window.setTimeout(() => {
    window.clearInterval(timer);
    removeWhenDone(ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 }), ghost);
  }, limitMs);
  return {
    snapshot,
    ghost,
    stop: () => {
      window.clearInterval(timer);
      window.clearTimeout(limit);
    },
  };
}

/** Jamur draf melompat ke baris kerja; tujuan disembunyikan supaya hanya ada satu jamur. */
export function flyTo(waiting: WaitingMushroom, target: SVGSVGElement): () => void {
  const { ghost, snapshot } = waiting;
  const from = snapshot.rect;
  waiting.stop();
  snapshot.svg.querySelector("[data-mushroom-shadow]")?.remove();
  target.style.visibility = "hidden";
  const startedAt = performance.now();
  let frame = 0;
  const finish = () => {
    cancelAnimationFrame(frame);
    ghost.remove();
    target.style.visibility = "";
  };
  // Tujuan dibaca ulang tiap frame: baris kerja masih bisa bergeser saat pesan baru masuk.
  const step = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - startedAt) / 520));
    const to = target.getBoundingClientRect();
    const eased = t * t * (3 - 2 * t);
    const x = from.left + (to.left - from.left) * eased;
    const y = from.top + (to.top - from.top) * eased - Math.sin(Math.PI * t) * 90;
    const scale = 1 + (to.width / from.width - 1) * eased;
    ghost.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    if (t < 1) {
      frame = requestAnimationFrame(step);
      return;
    }
    finish();
    hop(target, { height: 0, duration: 480, spores: 4 });
  };
  step(startedAt);
  return finish;
}

/** Salto terakhir di tempat jamur kerja berada saat giliran selesai. */
export function somersault(snapshot: MushroomSnapshot): void {
  if (!canMove()) return;
  const ghost = mountGhost(snapshot);
  hop(snapshot.svg, { height: 520, spin: 360, duration: 900, spores: 7 });
  removeWhenDone(
    ghost.animate([{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], {
      duration: 1060,
    }),
    ghost,
  );
}
