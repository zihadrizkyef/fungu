/**
 * Fungu: transisi masuk/keluar/geser di kanvas (docs/fungu/animasi.md §Kanvas).
 *
 * Lapisan Web Animations di atas DOM, sama seperti canvas-branch-transition.ts: tidak ada state
 * React tambahan dan tidak ada `transition: transform` di node, jadi seret, pan, dan zoom tidak
 * tertunda. Node diposisikan lewat `transform`, maka geraknya memakai properti `translate`/`scale`
 * yang terpisah.
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { puffSpores } from "@/fungu-mushroom/index.js";
import { inheritCanvasBranch } from "@/project-sidebar/canvas/canvas-draft-link.js";
import type { CanvasModel, CanvasPoint } from "@/project-sidebar/canvas/canvas-model.js";

const ENTER_MS = 480;
const FADE_MS = 200;
const EXIT_MS = 160;
const SPROUT_MS = 720;
/** Bagian SPROUT_MS sampai node paling mengerut dan paling berwarna; sesudahnya memegas. */
const SPROUT_PEAK = 0.24;
const EASING = "cubic-bezier(0.23, 1, 0.32, 1)";
/** Pegas Lentur, sama dengan --fungu-spring di fungu-material.css (Web Animations tidak membaca var). */
const SPRING =
  "linear(0, 0.009, 0.035 2.1%, 0.141, 0.281 6.7%, 0.723 12.9%, 0.938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, 0.991, 0.977 51%, 0.974 53.8%, 0.975 57.1%, 0.997 69.8%, 1.003 76.9%, 1)";
const NODE_ATTR = "data-canvas-node-key";
const EDGE_ATTR = "data-canvas-edge-key";

/**
 * Lapisan mengambang yang muncul/hilang karena aksi. Bilah cabang tidak termasuk (sudah diurus
 * transisi cabang); kotak seleksi dan label pointer tidak termasuk (mengikuti pointer).
 */
const CHROME_SELECTOR = [
  ".fungu-canvas-menu",
  ".fungu-canvas-zones",
  ".fungu-canvas-pick-bar",
  ".fungu-canvas-dock-area",
  ".fungu-canvas-outside",
  ".fungu-canvas-empty",
  ".fungu-canvas-error",
].join(",");

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function animateIn(element: Element, hidden: Keyframe): void {
  // Tanpa keyframe akhir: tujuan mengikuti gaya elemen (redup, Nanti, draf).
  // Opacity terpisah dari gerak: opacity tidak boleh ikut memantul.
  element.animate([{ opacity: 0, offset: 0 }], { duration: FADE_MS, easing: EASING });
  if (prefersReducedMotion() || Object.keys(hidden).length === 0) return;
  element.animate([{ ...hidden, offset: 0 }], { duration: ENTER_MS, easing: SPRING });
}

/** Menjalankan `start` setelah tiga frame lancar berturut-turut, paling lama 600 ms. */
function whenFramesFlow(start: () => void): void {
  const began = performance.now();
  let last = began;
  let smooth = 0;
  const tick = () => {
    const now = performance.now();
    smooth = now - last < 40 ? smooth + 1 : 0;
    last = now;
    if (smooth >= 3 || now - began > 600) start();
    else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** Bergeser dari tempat lama (selisih terhadap tempat sekarang) dengan pegas. */
function slideFrom(element: Element, { x, y }: CanvasPoint): Animation {
  return element.animate([{ translate: `${x}px ${y}px` }, { translate: "0px 0px" }], {
    duration: ENTER_MS,
    easing: SPRING,
  });
}

/**
 * Draf terkirim menjadi chat (docs/fungu/draft-prompt.md §Animasi draf → chat). `element` sudah
 * node chat; bingkai awalnya meniru gaya draf supaya terbaca sebagai satu node yang berubah.
 */
function animateSprout(element: Element, draftOpacity: string, from: CanvasPoint | null): void {
  if (prefersReducedMotion()) {
    element.animate([{ opacity: draftOpacity, offset: 0 }], { duration: FADE_MS, easing: EASING });
    return;
  }
  const hue = "var(--fungu-canvas-hue-now)";
  const look = element.animate(
    [
      {
        opacity: draftOpacity,
        borderStyle: "dashed",
        borderColor: `color-mix(in oklab, ${hue} 55%, transparent)`,
        easing: "ease-out",
        offset: 0,
      },
      {
        opacity: 1,
        borderStyle: "solid",
        borderColor: hue,
        easing: EASING,
        offset: SPROUT_PEAK,
      },
    ],
    { duration: SPROUT_MS },
  );
  // Elemen sendiri, bukan backgroundColor: latar gradien chat yang berjalan akan menutupinya.
  const cap = document.createElement("span");
  cap.className = "fungu-canvas-sprout";
  cap.setAttribute("aria-hidden", "true");
  element.append(cap);
  const fill = cap.animate(
    [
      { opacity: 0, easing: "ease-out" },
      { opacity: 1, offset: SPROUT_PEAK },
      { opacity: 1, offset: SPROUT_PEAK + 0.12, easing: "ease-in-out" },
      { opacity: 0 },
    ],
    { duration: SPROUT_MS },
  );
  fill.onfinish = () => cap.remove();
  fill.oncancel = () => cap.remove();
  const squash = element.animate(
    [
      { scale: "1", easing: "ease-out" },
      { scale: "0.94", offset: SPROUT_PEAK, easing: SPRING },
      { scale: "1" },
    ],
    { duration: SPROUT_MS },
  );
  const steps = [look, fill, squash];
  // Judul chat aktif/berjalan punya warna sendiri, jadi tidak mewarisi warna node.
  const title = element.querySelector(".fungu-canvas-node-title");
  const ink = { color: "var(--fungu-canvas-cap-ink)" };
  if (title) {
    steps.push(
      title.animate(
        [
          { ...ink, offset: SPROUT_PEAK },
          { ...ink, offset: SPROUT_PEAK + 0.12 },
        ],
        { duration: SPROUT_MS },
      ),
    );
  }
  if (from) steps.push(slideFrom(element, from));
  // Panel chat ikut dipasang saat ini dan membuat beberapa frame macet: tahan di wujud draf sampai
  // frame berjalan lagi, supaya awal animasinya tidak terlewat.
  for (const step of steps) step.pause();
  whenFramesFlow(() => {
    if (!element.isConnected) return;
    for (const step of steps) step.play();
    window.setTimeout(() => {
      if (!element.isConnected) return;
      const rect = element.getBoundingClientRect();
      puffSpores(rect.left + rect.width / 2, rect.top, 5, Math.min(0.8, rect.height / 50));
    }, SPROUT_MS * SPROUT_PEAK);
  });
}

/** Elemen yang sudah dilepas React ditempel lagi sebagai salinan mati, memudar, lalu dibuang. */
function animateOut(element: HTMLElement | SVGElement, host: Node): void {
  // Salinan tidak boleh ditemukan sebagai node/menu asli oleh klik, fokus, atau pengujian.
  for (const target of [element, ...element.querySelectorAll("*")]) {
    for (const name of ["data-testid", "data-canvas-menu", NODE_ATTR, EDGE_ATTR, "id"]) {
      target.removeAttribute(name);
    }
  }
  element.setAttribute("inert", "");
  element.style.pointerEvents = "none";
  host.appendChild(element);
  const fade = element.animate([{ opacity: 0 }], {
    duration: EXIT_MS,
    easing: EASING,
    fill: "forwards",
  });
  fade.onfinish = () => element.remove();
  fade.oncancel = () => element.remove();
}

function elementsByKey(root: Element, attribute: string): Map<string, HTMLElement | SVGElement> {
  const found = new Map<string, HTMLElement | SVGElement>();
  for (const element of root.querySelectorAll<HTMLElement | SVGElement>(`[${attribute}]`)) {
    found.set(element.getAttribute(attribute) ?? "", element);
  }
  return found;
}

interface Shown {
  branch: string | null;
  nodes: Map<string, HTMLElement | SVGElement>;
  edges: Map<string, HTMLElement | SVGElement>;
  positions: Map<string, CanvasPoint>;
  /** Opasitas node draf saat masih tampil; tidak bisa dibaca lagi setelah elemennya dilepas. */
  draftOpacity: Map<string, string>;
  /** Sedang seret/resize: posisi mengikuti pointer dan tidak boleh dianimasikan. */
  held: boolean;
}

/**
 * Node dan garis: hanya yang baru dibuat/dihapus setelah isi pertama tampil. Membuka kanvas
 * (termasuk mount ulang) dan berpindah cabang hanya mencatat keadaan.
 */
function useCanvasNodeMotion(
  containerRef: RefObject<HTMLDivElement | null>,
  model: CanvasModel,
  loading: boolean,
  held: boolean,
): void {
  const shownRef = useRef<Shown | null>(null);
  const readyRef = useRef(false);

  useLayoutEffect(() => {
    // Anak langsung: salinan cabang lama di wadah ghost memakai kelas yang sama.
    const scene = containerRef.current?.querySelector(":scope > .fungu-canvas-scene");
    if (!scene) return;
    const next: Shown = {
      branch: model.branch,
      nodes: elementsByKey(scene, NODE_ATTR),
      edges: elementsByKey(scene, EDGE_ATTR),
      positions: new Map(model.nodes.map((node) => [node.key, { x: node.x, y: node.y }])),
      draftOpacity: new Map(),
      held,
    };
    for (const node of model.nodes) {
      const element = node.kind === "draft" ? next.nodes.get(node.key) : undefined;
      if (element) next.draftOpacity.set(node.key, getComputedStyle(element).opacity);
    }
    const previous = shownRef.current;
    shownRef.current = next;
    const ready = readyRef.current;
    readyRef.current = ready || !loading;
    // Dari kosong ke banyak node = data baru tiba, bukan aksi user; satu node = buatan user.
    if (!previous || !ready) return;
    // Tampilan gabungan menyebut kunci draf; menggantinya dengan kunci chat bukan pindah cabang.
    if (inheritCanvasBranch(previous.branch, model.heirs) !== next.branch) return;
    if (previous.nodes.size === 0 && next.nodes.size > 1) return;

    const nodeHost = scene.querySelector(":scope > .fungu-canvas-leaving");
    const edgeHost = scene.querySelector(".fungu-canvas-edges-leaving");
    const draftOf = new Map(
      model.heirs
        .filter(([draftKey, taskKey]) => previous.nodes.has(draftKey) && next.nodes.has(taskKey))
        .map(([draftKey, taskKey]) => [taskKey, draftKey]),
    );
    const sprouted = new Set(draftOf.values());
    for (const [key, element] of previous.nodes) {
      if (sprouted.has(key)) continue;
      if (!next.nodes.has(key) && nodeHost) animateOut(element, nodeHost);
    }
    for (const [key, element] of previous.edges) {
      if (sprouted.has(key)) continue;
      if (!next.edges.has(key) && edgeHost) animateOut(element, edgeHost);
    }

    const moved = new Set<string>();
    for (const [key, element] of next.nodes) {
      const draftKey = draftOf.get(key);
      if (draftKey === undefined && !previous.nodes.has(key)) {
        animateIn(element, { translate: "0px 10px" });
        continue;
      }
      const before = previous.positions.get(draftKey ?? key);
      const after = next.positions.get(key);
      const still = held || previous.held || !before || !after || prefersReducedMotion();
      const offset = still ? null : { x: before.x - after.x, y: before.y - after.y };
      const shift = offset && Math.hypot(offset.x, offset.y) >= 0.5 ? offset : null;
      if (shift) moved.add(key);
      if (draftKey !== undefined) {
        animateSprout(element, previous.draftOpacity.get(draftKey) ?? "1", shift);
      } else if (shift) {
        slideFrom(element, shift);
      }
    }
    for (const [key, element] of next.edges) {
      const parent = model.tree.parentOf.get(key) ?? null;
      const shifted = moved.has(key) || (parent !== null && moved.has(parent));
      if (shifted || !(previous.edges.has(key) || draftOf.has(key))) animateIn(element, {});
    }
  }, [containerRef, held, loading, model]);
}

/** Menu, kartu baca, bar, dan pesan: diamati dari DOM karena pemiliknya tersebar. */
function useCanvasChromeMotion(containerRef: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    // Menempel ulang salinan memicu pengamat ini lagi; salinan tidak dianimasikan dua kali.
    const ghosts = new WeakSet<Node>();
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.removedNodes) {
          if (!(node instanceof HTMLElement) || ghosts.has(node)) continue;
          if (!node.matches(CHROME_SELECTOR) || node.isConnected) continue;
          if (!record.target.isConnected) continue;
          ghosts.add(node);
          animateOut(node, record.target);
        }
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement) || ghosts.has(node)) continue;
          if (!node.matches(CHROME_SELECTOR) || !node.isConnected) continue;
          if (node.matches(".fungu-canvas-menu")) animateIn(node, { scale: "0.9" });
          else animateIn(node, { translate: "0px 10px" });
        }
      }
    });
    observer.observe(container, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [containerRef]);
}

export function useCanvasMotion({
  containerRef,
  model,
  loading,
  held,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  model: CanvasModel;
  loading: boolean;
  held: boolean;
}): void {
  useCanvasNodeMotion(containerRef, model, loading, held);
  useCanvasChromeMotion(containerRef);
}
