import {Easing, interpolate, spring} from 'remotion';

/** Ease-out ekspresif untuk gerak masuk. */
export const OUT = Easing.bezier(0.22, 1, 0.36, 1);
/** Ease standar untuk gerak keluar / transisi halus. */
export const INOUT = Easing.bezier(0.65, 0, 0.35, 1);

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** interpolate dengan clamp di kedua ujung, supaya tidak perlu menulis opsi berulang. */
export const lerp = (
  frame: number,
  input: [number, number],
  output: [number, number],
  easing: (t: number) => number = OUT,
): number =>
  interpolate(frame, input, output, {
    easing,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

/** Progress 0..1 dalam rentang frame. */
export const progress = (
  frame: number,
  start: number,
  duration: number,
  easing: (t: number) => number = OUT,
): number => lerp(frame, [start, start + duration], [0, 1], easing);

/** Spring melunak: tanpa overshoot berlebihan agar terasa "operasional", bukan mainan. */
export const softSpring = (frame: number, fps: number, delay = 0) =>
  spring({
    frame: frame - delay,
    fps,
    config: {damping: 200, mass: 0.7, stiffness: 110},
  });

export const popSpring = (frame: number, fps: number, delay = 0) =>
  spring({
    frame: frame - delay,
    fps,
    config: {damping: 16, mass: 0.6, stiffness: 150},
  });

/** Gerak masuk standar: naik 18px + fade. */
export const riseIn = (frame: number, start: number, duration = 18) => {
  const p = progress(frame, start, duration);
  return {
    opacity: p,
    transform: `translateY(${(1 - p) * 18}px)`,
  };
};

/** Teks yang muncul dari balik garis (mask reveal). */
export const maskUp = (frame: number, start: number, duration = 22) => {
  const p = progress(frame, start, duration);
  return {
    opacity: p < 1 ? 1 : 1,
    transform: `translateY(${(1 - p) * 105}%)`,
  };
};
