/**
 * Token visual Fungu untuk motion.
 * Sumber: docs/fungu/tema-warna.md (warna brand) dan
 * design/canvas-selected-node.html (warna node kanvas).
 */

export const FONT = {
  display: "'Sora', 'Segoe UI Variable Display', 'Segoe UI', sans-serif",
  ui: "'Inter', 'Segoe UI Variable Text', 'Segoe UI', sans-serif",
} as const;

export const C = {
  bgDeep: '#100d0a',
  bg: '#16120e',
  canvas: '#191510',
  panel: '#211c17',
  panelHi: '#2a241d',
  panelSoft: '#1d1813',

  border: 'rgba(250, 247, 242, 0.10)',
  borderStrong: 'rgba(250, 247, 242, 0.18)',

  ink: '#ece7df',
  inkMuted: 'rgba(236, 231, 223, 0.64)',
  inkFaint: 'rgba(236, 231, 223, 0.40)',
  inkGhost: 'rgba(236, 231, 223, 0.24)',

  cream: '#faf7f2',
  amber: '#e59a2e',
  amberDeep: '#b86f0c',
  amberSoft: 'rgba(229, 154, 46, 0.14)',

  root: '#8a6fc9',
  rootFill: 'rgba(138, 111, 201, 0.16)',
  project: '#8f9d48',
  projectFill: 'rgba(143, 157, 72, 0.13)',
  chat: '#b4772f',
  chatFill: 'rgba(180, 119, 47, 0.13)',

  edge: 'rgba(214, 208, 197, 0.40)',
  success: '#8fae63',
  danger: '#e0604d',

  dot: 'rgba(250, 247, 242, 0.10)',
} as const;

export const SHADOW = {
  frame: '0 40px 110px rgba(0, 0, 0, 0.62), 0 3px 12px rgba(0, 0, 0, 0.38)',
  card: '0 18px 48px rgba(0, 0, 0, 0.46), 0 2px 6px rgba(0, 0, 0, 0.30)',
  node: '0 1px 2px rgba(0, 0, 0, 0.24)',
  pop: '0 16px 40px rgba(0, 0, 0, 0.50), 0 1px 0 rgba(250, 247, 242, 0.05) inset',
} as const;

/** Rasio emas kecil untuk ritme tipografi. */
export const SCALE = {
  eyebrow: 13,
  caption: 15,
  body: 19,
  h2: 54,
  h1: 72,
  wordmark: 132,
} as const;
