import React from 'react';
import {AbsoluteFill, Easing, interpolate, Sequence, useCurrentFrame} from 'remotion';
import {Backdrop} from './components/Backdrop';
import {Format} from './layout';
import {SceneLogo} from './scenes/SceneLogo';
import {SceneKanvas} from './scenes/SceneKanvas';
import {SceneClaude} from './scenes/SceneClaude';
import {SceneSelesai} from './scenes/SceneSelesai';
import {SceneOutro} from './scenes/SceneOutro';

type SceneComponent = React.FC<{frame: number; duration: number; format: Format}>;

type SceneDef = {
  id: string;
  duration: number;
  Component: SceneComponent;
};

/** Urutan dan tempo film. Tiap scene punya fade keluar sendiri. */
export const SCENES: SceneDef[] = [
  {id: 'logo', duration: 108, Component: SceneLogo},
  {id: 'kanvas', duration: 225, Component: SceneKanvas},
  {id: 'claude', duration: 225, Component: SceneClaude},
  {id: 'selesai', duration: 154, Component: SceneSelesai},
  {id: 'outro', duration: 160, Component: SceneOutro},
];

export const OVERLAP = 0;

export const totalFrames =
  SCENES.reduce((sum, s) => sum + s.duration, 0) - OVERLAP * (SCENES.length - 1);

const SceneLayer: React.FC<{def: SceneDef; from: number; format: Format}> = ({def, from, format}) => {
  const Scene = def.Component;
  return (
    <Sequence from={from} durationInFrames={def.duration} name={def.id} layout="none">
      <Inner Scene={Scene} duration={def.duration} format={format} />
    </Sequence>
  );
};

/** Frame lokal dibaca di dalam Sequence supaya tiap scene mulai dari 0. */
const Inner: React.FC<{Scene: SceneComponent; duration: number; format: Format}> = ({
  Scene,
  duration,
  format,
}) => {
  const frame = useCurrentFrame();
  // Satu tempat untuk transisi masuk/keluar: fade ke latar ambient yang
  // sama, bukan tumpang tindih dua scene (menghindari double exposure).
  const enter = interpolate(frame, [0, 12], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const exit = interpolate(frame, [duration - 12, duration], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <AbsoluteFill style={{opacity: enter * (1 - exit)}}>
      <Scene frame={frame} duration={duration} format={format} />
    </AbsoluteFill>
  );
};

export const FunguDemo: React.FC<{format: Format}> = ({format}) => {
  let cursor = 0;
  return (
    <AbsoluteFill>
      <Backdrop />
      {SCENES.map((def) => {
        const from = cursor;
        cursor += def.duration - OVERLAP;
        return <SceneLayer key={def.id} def={def} from={from} format={format} />;
      })}
    </AbsoluteFill>
  );
};

/** Sting logo saja, untuk intro/outro pendek. */
export const FunguLogoOnly: React.FC<{format?: Format}> = ({format = 'wide'}) => {
  const duration = 108;
  return (
    <AbsoluteFill>
      <Backdrop />
      <Sequence from={0} durationInFrames={duration} layout="none">
        <Inner Scene={SceneLogo} duration={duration} format={format} />
      </Sequence>
    </AbsoluteFill>
  );
};
