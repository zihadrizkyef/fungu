/**
 * Temporary in-app tweaker for the canvas dot grid (2026-11-20).
 *
 * The user tunes radius, strength and color on the real map, then copies the JSON
 * readout; those numbers are baked into `gesture.ts` + `fungu-theme.css` and this file
 * is deleted afterwards. Mounted only in dev (`import.meta.env.DEV`) through the
 * dynamic import at the bottom of `gesture.ts`.
 *
 * Plain DOM on purpose: nothing here is imported by the React tree, so removing the
 * tweaker means deleting this file and that one dynamic import.
 */

import type { Camera, DotGridStyle } from "./gesture.js";

const STORAGE_KEY = "fungu:grid-tweak";
const MIN_RADIUS = 0.4;
const MAX_RADIUS = 2.6;
const DEFAULT_RADIUS = 1.6;

type DotStyleBuilder = (camera: Camera) => DotGridStyle;

let buildDotStyle: DotStyleBuilder | null = null;

/**
 * Repaint the canvas right away. React only re-renders on a camera/layout change, and
 * the dots are an SVG whose radius lives in JS, so a slider input alone would not show
 * up until the map moved. The camera is read from the world layer's transform.
 */
function refreshCanvas(): void {
  if (!buildDotStyle) return;
  const canvas = document.querySelector<HTMLElement>(".fungu-canvas");
  const world = document.querySelector<HTMLElement>("[data-map-world]");
  if (!canvas || !world) return;
  // React writes the z as `0px`, so accept any third value (`0` included).
  const match = /translate3d\(([-\d.]+)px,\s*([-\d.]+)px,\s*[-\d.]+(?:px)?\)\s*scale\(([\d.]+)\)/u.exec(
    world.style.transform,
  );
  if (!match) return;
  const style = buildDotStyle({ x: Number(match[1]), y: Number(match[2]), k: Number(match[3]) });
  canvas.style.backgroundImage = style.backgroundImage;
  canvas.style.backgroundSize = style.backgroundSize;
  canvas.style.backgroundPosition = style.backgroundPosition;
}

interface GridTweak {
  /** Dot radius at 100% zoom, in screen pixels. */
  radius: number;
  /** 0–1 strength of the dot color. */
  alpha: number;
  /** Base dot color, `#rrggbb`. */
  color: string;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function parseColor(value: string): Rgb | null {
  const hex = value.trim().replace(/^#/u, "");
  if (!/^[0-9a-f]{6}$/iu.test(hex)) return null;
  return {
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16),
  };
}

function dotColor(color: string, alpha: number): string {
  const rgb = parseColor(color);
  if (!rgb) return color;
  const a = Math.min(1, Math.max(0, alpha));
  if (a >= 1) return `rgb(${rgb.r} ${rgb.g} ${rgb.b})`;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${a})`;
}

/** Dot color the current theme would use without the tweaker. */
function themeColor(): string {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue("--fungu-dot")
    .trim();
  return parseColor(value) ? value : "#d6c8b0";
}

function themeName(): string {
  return document.documentElement.classList.contains("theme-zai-dark") ? "gelap" : "terang";
}

function readStored(): GridTweak | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GridTweak>;
    const radius = Number(parsed.radius);
    const alpha = Number(parsed.alpha);
    const color = typeof parsed.color === "string" && parseColor(parsed.color) ? parsed.color : null;
    if (!Number.isFinite(radius) || !Number.isFinite(alpha) || !color) return null;
    return {
      radius: Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, radius)),
      alpha: Math.min(1, Math.max(0, alpha)),
      color,
    };
  } catch {
    return null;
  }
}

let applied = false;

function apply(tweak: GridTweak): void {
  applied = true;
  const root = document.documentElement;
  root.style.setProperty("--fungu-dot-r", `${tweak.radius}px`);
  root.style.setProperty("--fungu-dot", dotColor(tweak.color, tweak.alpha));
}

function clearApplied(): void {
  applied = false;
  const root = document.documentElement;
  root.style.removeProperty("--fungu-dot-r");
  root.style.removeProperty("--fungu-dot");
}

const PANEL_HTML = `
<div style="position:fixed;left:16px;bottom:46px;z-index:60;width:250px;padding:12px 12px 10px;border:1px solid var(--fungu-line);border-radius:12px;background:var(--fungu-panel);box-shadow:0 10px 24px rgba(0,0,0,.18);font:12px/1.45 var(--fungu-font, system-ui);color:var(--fungu-ink)">
  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
    <strong style="font-size:12px">Titik grid (sementara)</strong>
    <button data-close type="button" title="Sembunyikan" style="border:0;background:transparent;color:var(--fungu-soft);font-size:14px;line-height:1;cursor:pointer;padding:0 2px">×</button>
  </div>
  <label style="display:block;margin-bottom:4px">Ukuran titik <output data-out-radius style="float:right;color:var(--fungu-soft)"></output>
    <input data-radius type="range" min="${MIN_RADIUS}" max="${MAX_RADIUS}" step="0.05" style="width:100%;accent-color:var(--fungu-primary)">
  </label>
  <label style="display:block;margin-bottom:4px">Kekuatan <output data-out-alpha style="float:right;color:var(--fungu-soft)"></output>
    <input data-alpha type="range" min="0" max="100" step="1" style="width:100%;accent-color:var(--fungu-primary)">
  </label>
  <label style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">Warna
    <input data-color type="color" style="width:56px;height:22px;padding:0;border:1px solid var(--fungu-line);border-radius:4px;background:transparent">
  </label>
  <pre data-json style="margin:0 0 8px;padding:6px 8px;border-radius:8px;background:var(--fungu-panel2);color:var(--fungu-soft);font:11px/1.4 var(--fungu-mono, monospace);white-space:pre-wrap;word-break:break-word"></pre>
  <div style="display:flex;gap:6px">
    <button data-copy type="button" style="flex:1;padding:5px 8px;border:1px solid var(--fungu-line);border-radius:8px;background:var(--fungu-panel2);color:var(--fungu-ink);cursor:pointer;font:inherit">Salin hasil</button>
    <button data-reset type="button" style="padding:5px 8px;border:1px solid var(--fungu-line);border-radius:8px;background:transparent;color:var(--fungu-soft);cursor:pointer;font:inherit">Reset</button>
  </div>
</div>
`;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function mount(): void {
  if (document.querySelector("[data-fungu-grid-tweaker]")) return;

  const host = document.createElement("div");
  host.innerHTML = PANEL_HTML;
  const panel = host.firstElementChild as HTMLElement | null;
  if (!panel) return;
  panel.dataset.funguGridTweaker = "true";
  document.body.append(panel);

  const radiusInput = panel.querySelector<HTMLInputElement>("[data-radius]");
  const alphaInput = panel.querySelector<HTMLInputElement>("[data-alpha]");
  const colorInput = panel.querySelector<HTMLInputElement>("[data-color]");
  const radiusOut = panel.querySelector<HTMLOutputElement>("[data-out-radius]");
  const alphaOut = panel.querySelector<HTMLOutputElement>("[data-out-alpha]");
  const jsonOut = panel.querySelector<HTMLElement>("[data-json]");
  if (!radiusInput || !alphaInput || !colorInput || !radiusOut || !alphaOut || !jsonOut) return;

  const state: GridTweak = readStored() ?? { radius: DEFAULT_RADIUS, alpha: 1, color: themeColor() };

  const readout = (): string =>
    JSON.stringify({
      theme: themeName(),
      radius: round2(state.radius),
      alpha: round2(state.alpha),
      color: state.color,
    });

  const paint = (): void => {
    radiusInput.value = String(state.radius);
    alphaInput.value = String(Math.round(state.alpha * 100));
    colorInput.value = state.color;
    radiusOut.textContent = `${round2(state.radius)} px`;
    alphaOut.textContent = `${Math.round(state.alpha * 100)}%`;
    jsonOut.textContent = readout();
  };

  const commit = (): void => {
    apply(state);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage is blocked: the tweak still applies until the next reload.
    }
    paint();
    refreshCanvas();
  };

  radiusInput.addEventListener("input", () => {
    state.radius = Number(radiusInput.value);
    commit();
  });
  alphaInput.addEventListener("input", () => {
    state.alpha = Number(alphaInput.value) / 100;
    commit();
  });
  colorInput.addEventListener("input", () => {
    state.color = colorInput.value;
    commit();
  });

  panel.querySelector("[data-copy]")?.addEventListener("click", () => {
    const text = readout();
    const button = panel.querySelector<HTMLButtonElement>("[data-copy]");
    void navigator.clipboard
      ?.writeText(text)
      .then(() => {
        if (button) button.textContent = "Tersalin";
        window.setTimeout(() => {
          if (button) button.textContent = "Salin hasil";
        }, 1200);
      })
      .catch(() => {
        jsonOut.focus();
      });
  });

  panel.querySelector("[data-reset]")?.addEventListener("click", () => {
    clearApplied();
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing to clean.
    }
    state.radius = DEFAULT_RADIUS;
    state.alpha = 1;
    state.color = themeColor();
    apply(state);
    paint();
    refreshCanvas();
  });

  panel.querySelector("[data-close]")?.addEventListener("click", () => {
    // Only hides the panel; the tuned values stay applied (and stored). A small chip
    // keeps the tweaker reachable without reloading the app.
    panel.remove();
    const chip = document.createElement("button");
    chip.type = "button";
    chip.dataset.funguGridTweaker = "chip";
    chip.title = "Buka tweaker titik grid";
    chip.textContent = "◌";
    chip.style.cssText =
      "position:fixed;left:16px;bottom:46px;z-index:60;width:30px;height:30px;border-radius:50%;" +
      "border:1px solid var(--fungu-line);background:var(--fungu-panel);color:var(--fungu-soft);" +
      "font:14px/1 var(--fungu-font, system-ui);cursor:pointer;box-shadow:0 6px 16px rgba(0,0,0,.16)";
    chip.addEventListener("click", () => {
      chip.remove();
      mount();
    });
    document.body.append(chip);
  });

  if (!applied) apply(state);
  paint();
  refreshCanvas();
}

/** Called from `gesture.ts` in dev; safe to call more than once. */
export function mountGridTweaker(build: DotStyleBuilder): void {
  if (typeof document === "undefined") return;
  buildDotStyle = build;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
    return;
  }
  mount();
}

// Recovery hook for the live app: `window.__funguGridTweaker()` re-opens the panel
// without a reload. Removed together with this file.
(window as Window & { __funguGridTweaker?: () => void }).__funguGridTweaker = () => {
  if (buildDotStyle) mountGridTweaker(buildDotStyle);
};
