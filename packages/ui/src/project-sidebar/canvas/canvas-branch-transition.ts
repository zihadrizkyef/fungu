/**
 * Fungu: kamera per cabang dan gerakan saat berpindah cabang (docs/fungu/pohon-kanvas.md §Transisi
 * cabang).
 *
 * State kamera selalu langsung berisi tujuan. Gerakannya lapisan Web Animations di atas DOM, jadi
 * node tidak dirender ulang per frame.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { cameraForModel } from "@/project-sidebar/canvas/canvas-fit.js";
import { isCombinedCanvasBranch } from "@/project-sidebar/canvas/canvas-combined.js";
import type { CanvasModel, CanvasNode } from "@/project-sidebar/canvas/canvas-model.js";
import { CANVAS_DRAG_THRESHOLD_PX } from "@/project-sidebar/canvas/canvas-pointer-drag.js";
import type { CanvasCamera } from "@/project-sidebar/canvas/canvas-storage.js";
import { canvasPath } from "@/project-sidebar/canvas/canvas-tree.js";
import { useCanvasTreeStore } from "@/project-sidebar/canvas/canvas-tree-store.js";
import { CANVAS_DOT_SIZE_PX } from "@/project-sidebar/canvas/canvas-view-config.js";

const ENTER_MS = 280;
const LEAVE_MS = 240;
const FADE_OUT_MS = 120;
const FADE_IN_MS = 160;
const REDUCED_FADE_MS = 150;
const HIGHLIGHT_MS = 1100;
/** Cepat di awal lalu melambat, tanpa pantulan. */
const EASING = "cubic-bezier(0.25, 0.7, 0.25, 1)";

// Anak langsung saja: salinan tampilan lama di wadah ghost memakai kelas yang sama.
const SCENE = ":scope > .fungu-canvas-scene";
const NODE_ATTR = "data-canvas-node-key";
const EDGE_ATTR = "data-canvas-edge-key";

export interface CanvasBranchTransitionOptions {
  model: CanvasModel;
  storageScope: string;
  initialCameras: Readonly<Record<string, CanvasCamera>>;
  camera: CanvasCamera;
  containerRef: RefObject<HTMLDivElement | null>;
  /** Wadah kosong milik React; isinya (salinan tampilan lama) hanya ditulis hook ini. */
  ghostRef: RefObject<HTMLDivElement | null>;
  cameraRef: RefObject<CanvasCamera>;
  userAdjustedRef: RefObject<boolean>;
  commitCamera(next: CanvasCamera): void;
}

interface Glide {
  to: CanvasCamera;
  animations: Animation[];
  /** Ditahan input user; dilepas setelah kamera yang terlihat selesai dirender React. */
  frozen: boolean;
}

/** Tampilan tepat sebelum cabang berganti. */
interface Snapshot {
  model: CanvasModel;
  camera: CanvasCamera;
  scene: HTMLElement;
  bar: HTMLElement | null;
}

interface Anchor {
  before: CanvasNode;
  after: CanvasNode;
}

function cameraTransform(camera: CanvasCamera): string {
  return `translate(${camera.x}px, ${camera.y}px) scale(${camera.k})`;
}

function dotStyle(camera: CanvasCamera): Keyframe {
  const size = CANVAS_DOT_SIZE_PX * camera.k;
  return {
    backgroundSize: `${size}px ${size}px`,
    backgroundPosition: `${camera.x}px ${camera.y}px`,
  };
}

/** Kamera yang sedang terlihat, termasuk di tengah animasi. */
function readVisibleCamera(scene: HTMLElement): CanvasCamera {
  const matrix = new DOMMatrixReadOnly(getComputedStyle(scene).transform);
  return { x: matrix.e, y: matrix.f, k: matrix.a };
}

/** Menggeser titik awal ke kelipatan petak terdekat supaya titik latar tidak meloncat. */
function alignDots(from: CanvasCamera, visible: CanvasCamera): CanvasCamera {
  const size = CANVAS_DOT_SIZE_PX * from.k;
  const align = (start: number, target: number) =>
    target - Math.round((target - start) / size) * size;
  return { ...from, x: align(from.x, visible.x), y: align(from.y, visible.y) };
}

function elementsByKey(root: Element, attribute: string): Map<string, HTMLElement | SVGElement> {
  const found = new Map<string, HTMLElement | SVGElement>();
  for (const element of root.querySelectorAll<HTMLElement | SVGElement>(`[${attribute}]`)) {
    found.set(element.getAttribute(attribute) ?? "", element);
  }
  return found;
}

function shownAncestor(model: CanvasModel, key: string): CanvasNode | undefined {
  return canvasPath(model.tree, key)
    .map((item) => model.nodeByKey.get(item))
    .findLast((node) => node !== undefined);
}

/** Node yang sama di kedua tampilan; saat keluar dari cabang terlipat, leluhurnya yang tampil. */
function findAnchor(before: CanvasModel, after: CanvasModel): Anchor | null {
  for (const key of after.roots) {
    const entered = before.nodeByKey.get(key);
    const shown = after.nodeByKey.get(key);
    if (entered && shown) return { before: entered, after: shown };
  }
  for (const key of before.roots) {
    const left = before.nodeByKey.get(key);
    const shown = shownAncestor(after, key);
    if (left && shown) return { before: left, after: shown };
  }
  return null;
}

/**
 * Isi tampilan gabungan bertambah/berkurang: kamera tetap di tempat. Node lama yang ditambahkan lewat
 * tombol + dikecualikan karena bisa berada di luar layar; seluruh isi dimuat ulang.
 */
function keepsCamera(before: CanvasModel, after: CanvasModel): boolean {
  return (
    isCombinedCanvasBranch(before.branch) &&
    isCombinedCanvasBranch(after.branch) &&
    after.roots.some((key) => before.roots.includes(key)) &&
    !after.roots.some((key) => !before.roots.includes(key) && before.allNodes.has(key))
  );
}

/** Kamera yang membuat jangkar tetap di titik layar yang sama setelah tata letak berganti. */
function anchoredCamera({ x, y, k }: CanvasCamera, { before, after }: Anchor): CanvasCamera {
  return { k, x: x + (before.x - after.x) * k, y: y + (before.y - after.y) * k };
}

function fadeIn(element: Element, duration: number): void {
  // Tanpa keyframe akhir: opasitas tujuan mengikuti gaya node (redup, Nanti, draf).
  element.animate([{ opacity: 0, offset: 0 }], { duration, easing: "ease-out" });
}

/** Memudarkan salinan tampilan lama; bagian yang masih digambar dibuang dari salinan. */
function fadeOutSnapshot(
  host: HTMLElement,
  live: HTMLElement,
  { camera, scene, bar }: Snapshot,
  glide: { to: CanvasCamera; duration: number } | null,
): void {
  for (const attribute of [NODE_ATTR, EDGE_ATTR]) {
    const kept = elementsByKey(live, attribute);
    for (const [key, element] of elementsByKey(scene, attribute)) {
      if (kept.has(key)) element.remove();
      else element.removeAttribute(attribute);
    }
  }
  const roots = bar ? [scene, bar] : [scene];
  // Salinan tidak boleh ditemukan sebagai node asli oleh fokus keyboard atau pengujian.
  for (const root of roots) {
    root.inert = true;
    root.removeAttribute("data-testid");
    for (const element of root.querySelectorAll("[data-testid]")) {
      element.removeAttribute("data-testid");
    }
  }
  scene.style.transform = cameraTransform(camera);
  if (bar) bar.style.animation = "none";
  host.replaceChildren(...roots);
  if (glide) {
    scene.animate(
      [{ transform: cameraTransform(camera) }, { transform: cameraTransform(glide.to) }],
      { duration: glide.duration, easing: EASING },
    );
  }
  for (const element of roots) {
    const fade = element.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: FADE_OUT_MS,
      easing: "ease-out",
      fill: "forwards",
    });
    fade.onfinish = () => element.remove();
  }
}

/** Memunculkan node baru dan meluruskan node lama yang susunannya bergeser terhadap jangkar. */
function animateContent(
  live: HTMLElement,
  snapshot: Snapshot,
  model: CanvasModel,
  anchor: Anchor | null,
  duration: number,
): void {
  const oldNodes = elementsByKey(snapshot.scene, NODE_ATTR);
  const oldEdges = elementsByKey(snapshot.scene, EDGE_ATTR);
  const shifted = new Set<string>();
  for (const [key, element] of elementsByKey(live, NODE_ATTR)) {
    if (!oldNodes.has(key)) {
      fadeIn(element, FADE_IN_MS);
      continue;
    }
    const before = snapshot.model.nodeByKey.get(key);
    const after = model.nodeByKey.get(key);
    if (!anchor || !before || !after) continue;
    const dx = before.x - anchor.before.x - (after.x - anchor.after.x);
    const dy = before.y - anchor.before.y - (after.y - anchor.after.y);
    if (Math.hypot(dx, dy) < 0.5) continue;
    shifted.add(key);
    element.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0px 0px" }], {
      duration,
      easing: EASING,
    });
  }
  for (const [key, element] of elementsByKey(live, EDGE_ATTR)) {
    const parent = model.tree.parentOf.get(key) ?? null;
    const moved = shifted.has(key) || (parent !== null && shifted.has(parent));
    if (moved || !oldEdges.has(key)) fadeIn(element, moved ? duration : FADE_IN_MS);
  }
}

function highlight(live: HTMLElement, key: string): void {
  const shown = { outline: "2px solid var(--fungu-canvas-brand)", outlineOffset: "3px" };
  elementsByKey(live, NODE_ATTR)
    .get(key)
    ?.animate(
      [
        shown,
        { ...shown, offset: 0.45 },
        { outline: "2px solid transparent", outlineOffset: "3px" },
      ],
      { duration: HIGHLIGHT_MS, easing: "ease-out" },
    );
}

export function useCanvasBranchTransition({
  model,
  storageScope,
  initialCameras,
  camera,
  containerRef,
  ghostRef,
  cameraRef,
  userAdjustedRef,
  commitCamera,
}: CanvasBranchTransitionOptions) {
  // Kamera per cabang ("" = Semua); cameraRef selalu milik cabang yang sedang tampil.
  const branchCamerasRef = useRef(new Map(Object.entries(initialCameras)));
  const shownBranchRef = useRef<string | null>(null);
  const shownModelRef = useRef(model);
  const snapshotRef = useRef<Snapshot | null>(null);
  const glideRef = useRef<Glide | null>(null);

  const stopGlide = useCallback(() => {
    for (const animation of glideRef.current?.animations ?? []) animation.cancel();
    glideRef.current = null;
  }, []);

  const startGlide = useCallback(
    (from: CanvasCamera, to: CanvasCamera, duration: number, dotsFrom: CanvasCamera = from) => {
      stopGlide();
      const scene = containerRef.current?.querySelector<HTMLElement>(SCENE);
      const dots = containerRef.current?.querySelector<HTMLElement>(":scope > .fungu-canvas-dots");
      if (!scene || !dots) return;
      const timing = { duration, easing: EASING };
      const move = scene.animate(
        [{ transform: cameraTransform(from) }, { transform: cameraTransform(to) }],
        timing,
      );
      const glide: Glide = {
        to,
        animations: [move, dots.animate([dotStyle(dotsFrom), dotStyle(to)], timing)],
        frozen: false,
      };
      glideRef.current = glide;
      move.onfinish = () => {
        if (glideRef.current === glide) glideRef.current = null;
      };
    },
    [containerRef, stopGlide],
  );

  // Store memberi tahu secara sinkron sebelum React merender, jadi DOM di sini masih cabang lama.
  useEffect(
    () =>
      useCanvasTreeStore.subscribe((state, previous) => {
        const next = state.branches[storageScope] ?? null;
        if (next === (previous.branches[storageScope] ?? null)) return;
        const container = containerRef.current;
        const scene = container?.querySelector<HTMLElement>(SCENE);
        if (!container || !scene) return;
        const bar = container.querySelector<HTMLElement>(":scope > .fungu-canvas-branch-bar");
        const snapshot: Snapshot = {
          model: shownModelRef.current,
          camera: readVisibleCamera(scene),
          scene: scene.cloneNode(true) as HTMLElement,
          bar: bar ? (bar.cloneNode(true) as HTMLElement) : null,
        };
        snapshotRef.current = snapshot;
        // Cabang yang diminta bisa ternyata sama dengan yang tampil; jangan tinggalkan salinannya.
        window.requestAnimationFrame(() => {
          if (snapshotRef.current === snapshot) snapshotRef.current = null;
        });
      }),
    [containerRef, storageScope],
  );

  useLayoutEffect(() => {
    shownModelRef.current = model;
    // Berpindah cabang menyimpan kamera cabang lama dan memulihkan milik cabang baru; kunjungan
    // pertama memuat seluruh cabang (docs/fungu/pohon-kanvas.md §Aturan cabang).
    const previous = shownBranchRef.current;
    if (previous === model.branch) return;
    const container = containerRef.current;
    const live = container?.querySelector<HTMLElement>(SCENE);
    if (!container || !live) return;
    // Kombinasi tampilan gabungan tidak terbatas; kameranya hanya diingat selama sedang dibuka.
    if (previous !== null && isCombinedCanvasBranch(previous))
      branchCamerasRef.current.delete(previous);
    else branchCamerasRef.current.set(previous ?? "", cameraRef.current);
    shownBranchRef.current = model.branch;
    const snapshot = snapshotRef.current;
    const anchor = snapshot ? findAnchor(snapshot.model, model) : null;
    const saved =
      snapshot && anchor && keepsCamera(snapshot.model, model)
        ? anchoredCamera(snapshot.camera, anchor)
        : branchCamerasRef.current.get(model.branch ?? "");
    const to = saved ?? cameraForModel(container, model) ?? cameraRef.current;
    userAdjustedRef.current = Boolean(saved);
    stopGlide();
    commitCamera(to);

    snapshotRef.current = null;
    const host = ghostRef.current;
    // Tanpa salinan = cabang dipulihkan saat kanvas dibuka, bukan perpindahan oleh user.
    if (!snapshot || !host) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      fadeIn(live, REDUCED_FADE_MS);
      return;
    }

    const leaving =
      anchor !== null &&
      snapshot.model.roots.includes(anchor.before.key) &&
      !model.roots.includes(anchor.before.key);
    const duration = leaving ? LEAVE_MS : ENTER_MS;
    animateContent(live, snapshot, model, anchor, duration);
    if (!anchor) {
      fadeOutSnapshot(host, live, snapshot, null);
      return;
    }
    const dx = anchor.before.x - anchor.after.x;
    const dy = anchor.before.y - anchor.after.y;
    const visible = snapshot.camera;
    const from = anchoredCamera(visible, anchor);
    startGlide(from, to, duration, alignDots(from, visible));
    // Koordinat lama digeser supaya salinan tetap menempel pada jangkar selama memudar.
    const ghostTo = { k: to.k, x: to.x - dx * to.k, y: to.y - dy * to.k };
    fadeOutSnapshot(host, live, snapshot, { to: ghostTo, duration });
    if (!leaving) return;
    for (const node of new Set(snapshot.model.roots.map((key) => shownAncestor(model, key)))) {
      if (node) highlight(live, node.key);
    }
  }, [
    cameraRef,
    commitCamera,
    containerRef,
    ghostRef,
    model,
    startGlide,
    stopGlide,
    userAdjustedRef,
  ]);

  useLayoutEffect(() => {
    // Fit, tombol zoom, atau reveal di tengah gerakan: belokkan dari posisi yang terlihat. Tanpa ini
    // animasi menutupi kamera baru lalu meloncat ke sana saat selesai.
    const glide = glideRef.current;
    if (!glide || glide.to === camera) return;
    if (glide.frozen) {
      stopGlide();
      return;
    }
    const scene = containerRef.current?.querySelector<HTMLElement>(SCENE);
    if (scene) startGlide(readVisibleCamera(scene), camera, LEAVE_MS);
  }, [camera, containerRef, startGlide, stopGlide]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let release: AbortController | null = null;

    /** Menjadikan kamera yang terlihat sebagai kamera sebenarnya, sebelum pan/zoom membacanya. */
    const freeze = (): { at: CanvasCamera; to: CanvasCamera } | null => {
      const glide = glideRef.current;
      const scene = container.querySelector<HTMLElement>(SCENE);
      if (!glide || glide.frozen || !scene) return null;
      // Dijeda dulu, dibatalkan setelah React merender kamera ini; kalau langsung dibatalkan,
      // satu frame menampilkan kamera tujuan.
      for (const animation of glide.animations) animation.pause();
      glide.frozen = true;
      const at = readVisibleCamera(scene);
      commitCamera(at);
      return { at, to: glide.to };
    };
    const onPointerDown = (event: PointerEvent) => {
      const held = freeze();
      if (!held) return;
      const branch = shownBranchRef.current;
      release?.abort();
      const controller = new AbortController();
      release = controller;
      const onRelease = (up: PointerEvent) => {
        if (up.pointerId !== event.pointerId) return;
        controller.abort();
        const distance = Math.hypot(up.clientX - event.clientX, up.clientY - event.clientY);
        if (distance >= CANVAS_DRAG_THRESHOLD_PX) return;
        if (cameraRef.current !== held.at || shownBranchRef.current !== branch) return;
        // Klik biasa: selesaikan perjalanan supaya kanvas tidak berhenti setengah jalan.
        startGlide(held.at, held.to, LEAVE_MS);
        commitCamera(held.to);
      };
      window.addEventListener("pointerup", onRelease, { signal: controller.signal });
      window.addEventListener("pointercancel", onRelease, { signal: controller.signal });
    };
    const onWheel = () => {
      freeze();
    };
    container.addEventListener("pointerdown", onPointerDown, true);
    container.addEventListener("wheel", onWheel, { capture: true, passive: true });
    return () => {
      container.removeEventListener("pointerdown", onPointerDown, true);
      container.removeEventListener("wheel", onWheel, true);
      release?.abort();
      stopGlide();
    };
  }, [cameraRef, commitCamera, containerRef, startGlide, stopGlide]);

  return { branchCamerasRef, shownBranchRef };
}
