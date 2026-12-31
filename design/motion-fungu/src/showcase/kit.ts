import {Easing, interpolate, spring} from 'remotion';

/** Ukuran jendela aplikasi dalam piksel logis; video menggambarnya 1,5 kali. */
export const APP = {w: 1280, h: 720, scale: 1.5};
export const PANEL = {x: 868, y: 52, w: 400, h: 656};

/** Palet Hutan (docs/fungu/gaya-racikan.md). */
export const C = {
  bg: '#0f1a14',
  panel: '#18261e',
  input: '#213329',
  text: '#edf5ec',
  sub: '#a3b8a8',
  brand: '#f2b544',
  ink: '#1d1610',
  edge: '#5f8a6c',
  bubble: '#2c4a38',
  ok: '#92d69a',
  lip: 'color-mix(in oklab, #213329 48%, #000)',
  shade: 'color-mix(in oklab, #0f1a14 40%, #000)',
  lit: 'inset 0 1px rgba(237,245,236,.16)',
};
export const HUE = {amber: '#f2b544', blue: '#8ec9ee', purple: '#cda8f2', mint: '#7fd6c2', lime: '#c6d66b'};

export const UI_FONT = "Candara, 'Trebuchet MS', Inter, sans-serif";
export const HEAD_FONT = "Fredoka, 'Trebuchet MS', sans-serif";

export const pop = (frame: number, at: number, damping = 12) =>
  frame < at ? 0 : spring({frame: frame - at, fps: 30, config: {damping, stiffness: 170, mass: 0.8}});

export const ramp = (frame: number, from: number, to: number, a = 0, b = 1) =>
  interpolate(frame, [from, to], [a, b], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });

export type Shot = {at: number; x: number; y: number; z: number};
export const FULL = {x: APP.w / 2, y: APP.h / 2, z: 1};
/** Seluruh peta tanpa panel chat; dirapatkan supaya nama node terbaca. */
export const MAP = {x: 571, y: 360, z: 1.12};

/** Kamera berpindah antar bidikan dalam `move` frame, lalu diam. Zoom diinterpolasi logaritmik. */
export const camera = (frame: number, shots: Shot[], move = 26): Omit<Shot, 'at'> => {
  let now: Omit<Shot, 'at'> = shots[0];
  for (const shot of shots.slice(1)) {
    const t = ramp(frame, shot.at, shot.at + move);
    now = {
      x: now.x + (shot.x - now.x) * t,
      y: now.y + (shot.y - now.y) * t,
      z: Math.exp(Math.log(now.z) + (Math.log(shot.z) - Math.log(now.z)) * t),
    };
  }
  const halfW = APP.w / 2 / now.z;
  const halfH = APP.h / 2 / now.z;
  return {
    z: now.z,
    x: Math.min(APP.w - halfW, Math.max(halfW, now.x)),
    y: Math.min(APP.h - halfH, Math.max(halfH, now.y)),
  };
};

export type Way = {at: number; x: number; y: number; click?: boolean};

/** Kursor tiba di tiap titik tepat pada frame `at`. */
export const cursorAt = (frame: number, ways: Way[], move = 20) => {
  let x = ways[0].x;
  let y = ways[0].y;
  for (const way of ways.slice(1)) {
    const t = ramp(frame, way.at - move, way.at);
    x += (way.x - x) * t;
    y += (way.y - y) * t;
  }
  const hit = ways.filter((w) => w.click && frame >= w.at).pop();
  return {x, y, sinceClick: hit ? frame - hit.at : 999, opacity: ramp(frame, ways[0].at, ways[0].at + 8)};
};

/** Satu lompatan jamur: tertekan, melayang, mendarat. t = 0..1. */
export const hopPose = (t: number, height: number) => {
  if (t <= 0 || t >= 1) return {y: 0, sx: 1, sy: 1};
  const k = [0, 0.16, 0.3, 0.5, 0.74, 0.86, 1];
  return {
    y: interpolate(t, [0.16, 0.5, 0.78], [0, -height, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: (v) => v,
    }),
    sx: interpolate(t, k, [1, 1.14, 0.93, 1, 0.95, 1.13, 1]),
    sy: interpolate(t, k, [1, 0.82, 1.1, 1, 1.07, 0.84, 1]),
  };
};
