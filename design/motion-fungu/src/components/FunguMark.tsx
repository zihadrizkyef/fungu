import React from 'react';
import {C} from '../theme';
import {clamp01} from '../anim';

type MarkProps = {
  size: number;
  /** 0..1: progres gambar ikon. */
  progress?: number;
  /** Tanpa badge coklat, hanya jamurnya. */
  bare?: boolean;
  style?: React.CSSProperties;
};

/**
 * Ikon Fungu asli (design/ikon/fungu-ikon.svg) dengan reveal bertahap:
 * topi naik, batang tumbuh, garis node menggambar, lalu node muncul.
 */
export const FunguMark: React.FC<MarkProps> = ({size, progress = 1, bare = false, style}) => {
  const p = clamp01(progress);

  // Badge & jamur: muncul paling awal.
  const badgeIn = clamp01(p / 0.35);
  const capIn = clamp01((p - 0.12) / 0.5);
  const stemIn = clamp01((p - 0.2) / 0.5);
  const lineIn = clamp01((p - 0.42) / 0.4);
  const nodeIn = clamp01((p - 0.58) / 0.42);

  const capScale = 0.86 + 0.14 * capIn;
  const capRise = (1 - capIn) * 26;
  const stemScale = 0.7 + 0.3 * stemIn;

  const dash = 260;

  return (
    <svg
      viewBox="0 0 1024 1024"
      width={size}
      height={size}
      style={{display: 'block', overflow: 'visible', ...style}}
      aria-hidden
    >
      {!bare ? (
        <rect
          width="1024"
          height="1024"
          rx="232"
          fill={C.panel}
          opacity={badgeIn}
          style={{transformOrigin: '512px 512px', transform: `scale(${0.92 + 0.08 * badgeIn})`}}
        />
      ) : null}
      <g transform="translate(0,-14)">
        {/* batang */}
        <path
          d="M400 580H624C620 690 640 760 664 806Q674 830 644 830H380Q350 830 360 806C384 760 404 690 400 580Z"
          fill={C.cream}
          opacity={stemIn}
          style={{transformOrigin: '512px 830px', transform: `scaleY(${stemScale})`}}
        />
        {/* topi */}
        <path
          d="M160 570C160 360 320 220 512 220C704 220 864 360 864 570Q864 612 822 612H202Q160 612 160 570Z"
          fill={C.amber}
          opacity={capIn}
          style={{
            transformOrigin: '512px 612px',
            transform: `translateY(${capRise}px) scale(${capScale})`,
          }}
        />
        {/* garis node tree */}
        <g stroke={C.amberDeep} strokeWidth="20" strokeLinecap="round" fill="none">
          <path
            d="M512 372L352 492"
            strokeDasharray={dash}
            strokeDashoffset={dash * (1 - lineIn)}
            opacity={lineIn > 0 ? 1 : 0}
          />
          <path
            d="M512 372L690 470"
            strokeDasharray={dash}
            strokeDashoffset={dash * (1 - clamp01((p - 0.48) / 0.4))}
            opacity={lineIn > 0 ? 1 : 0}
          />
        </g>
        {/* node */}
        <g fill={C.cream}>
          {[
            {cx: 512, cy: 372, r: 62, at: 0},
            {cx: 352, cy: 492, r: 44, at: 0.06},
            {cx: 690, cy: 470, r: 48, at: 0.12},
          ].map((n) => {
            const s = clamp01((nodeIn - n.at) / 0.6);
            return (
              <circle
                key={`${n.cx}-${n.cy}`}
                cx={n.cx}
                cy={n.cy}
                r={n.r}
                opacity={s}
                style={{transformOrigin: `${n.cx}px ${n.cy}px`, transform: `scale(${0.4 + 0.6 * s})`}}
              />
            );
          })}
        </g>
      </g>
    </svg>
  );
};

/** Wordmark "Fungu" — tracking rapat, satu bobot supaya tenang. */
export const FunguWord: React.FC<{size: number; color?: string; style?: React.CSSProperties}> = ({
  size,
  color = C.cream,
  style,
}) => (
  <span
    style={{
      fontFamily: "'Sora', sans-serif",
      fontSize: size,
      fontWeight: 600,
      letterSpacing: '-0.045em',
      lineHeight: 1,
      color,
      ...style,
    }}
  >
    Fungu
  </span>
);
