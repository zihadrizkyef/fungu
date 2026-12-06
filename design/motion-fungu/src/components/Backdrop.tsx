import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {C} from '../theme';

/**
 * Latar persisten sepanjang film: hangat, tenang, dengan grid titik yang
 * bergerak sangat pelan supaya antar-scene terasa satu ruang.
 * Sengaja tanpa gradien ungu/biru dan tanpa glassmorphism.
 */
export const Backdrop: React.FC<{intensity?: number}> = ({intensity = 1}) => {
  const frame = useCurrentFrame();

  // Drift 0.12 px/frame: tidak terbaca sebagai animasi, hanya menghilangkan beku.
  const driftX = frame * 0.12;
  const driftY = frame * 0.05;

  const glow = 0.5 + 0.5 * Math.sin(frame / 140);

  return (
    <AbsoluteFill style={{backgroundColor: C.bgDeep}}>
      {/* Cahaya amber dari kiri atas, seperti lampu meja di ruang gelap. */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(760px 620px at 18% 8%, rgba(229,154,46,${0.14 * intensity}) 0%, rgba(229,154,46,0) 68%)`,
        }}
      />
      <AbsoluteFill
        style={{
          background: `radial-gradient(900px 700px at 88% 96%, rgba(184,111,12,${0.10 * intensity}) 0%, rgba(184,111,12,0) 70%)`,
        }}
      />
      {/* Grid titik kanvas. */}
      <AbsoluteFill
        style={{
          backgroundImage: `radial-gradient(circle, ${C.dot} 0 1.1px, transparent 1.2px)`,
          backgroundSize: '34px 34px',
          backgroundPosition: `${driftX}px ${driftY}px`,
          opacity: 0.45,
          maskImage: 'radial-gradient(82% 82% at 50% 46%, #000 30%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(82% 82% at 50% 46%, #000 30%, transparent 100%)',
        }}
      />
      {/* Denyut cahaya sangat halus. */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(1200px 800px at 50% 50%, rgba(229,154,46,${0.03 * glow * intensity}) 0%, rgba(229,154,46,0) 60%)`,
        }}
      />
      {/* Vignette: menjaga tepi tetap gelap saat teks diletakkan di margin. */}
      <AbsoluteFill
        style={{
          background: 'radial-gradient(120% 100% at 50% 50%, rgba(0,0,0,0) 42%, rgba(0,0,0,0.55) 100%)',
        }}
      />
      {/* Grain tipis supaya gradien tidak terlihat seperti pita warna. */}
      <AbsoluteFill style={{opacity: 0.5, mixBlendMode: 'soft-light'}}>
        <svg width="100%" height="100%">
          <filter id="fungu-grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#fungu-grain)" opacity="0.16" />
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
