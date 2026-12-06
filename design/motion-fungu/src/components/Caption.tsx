import React from 'react';
import {C, FONT} from '../theme';
import {progress, riseIn} from '../anim';

type CaptionProps = {
  frame: number;
  eyebrow: string;
  headline: React.ReactNode;
  sub?: string;
  /** Lebar blok teks. */
  width: number;
  /** Skala untuk format vertikal. */
  scale?: number;
  align?: 'left';
  tone?: 'cream' | 'amber';
};

/**
 * Blok copy: eyebrow mono-spaced + kepala dua baris + satu kalimat pendukung.
 * Satu ide per scene; tidak ada paragraf kedua.
 */
export const Caption: React.FC<CaptionProps> = ({
  frame,
  eyebrow,
  headline,
  sub,
  width,
  scale = 1,
  tone = 'cream',
}) => {
  const rulesIn = progress(frame, 2, 20);
  return (
    <div style={{width, display: 'flex', flexDirection: 'column'}}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 14 * scale,
          opacity: progress(frame, 0, 12),
          marginBottom: 26 * scale,
        }}
      >
        <div
          style={{
            width: 46 * scale * rulesIn,
            height: 2,
            background: C.amber,
            borderRadius: 2,
          }}
        />
        <span
          style={{
            fontFamily: FONT.ui,
            fontSize: 13 * scale,
            fontWeight: 600,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: C.amber,
          }}
        >
          {eyebrow}
        </span>
      </div>

      {/* Kepala muncul dengan fade + naik 18px. Mask per-baris akan memotong
          glyph saat animasi berjalan (dua baris bergerak bersama), jadi tidak dipakai. */}
      <div
        style={{
          fontFamily: FONT.display,
          fontSize: 62 * scale,
          lineHeight: 1.06,
          fontWeight: 600,
          letterSpacing: '-0.035em',
          color: tone === 'amber' ? C.amber : C.cream,
          textWrap: 'pretty',
          ...riseIn(frame, 6, 26),
        }}
      >
        {headline}
      </div>

      {sub ? (
        <div
          style={{
            marginTop: 24 * scale,
            fontFamily: FONT.ui,
            fontSize: 19 * scale,
            lineHeight: 1.55,
            fontWeight: 400,
            color: C.inkMuted,
            maxWidth: width * 0.95,
            textWrap: 'pretty',
            ...riseIn(frame, 20, 22),
          }}
        >
          {sub}
        </div>
      ) : null}
    </div>
  );
};

/** Rail bawah: indeks scene + label pilar. Memberi ritme deck tanpa kotak. */
export const SceneRail: React.FC<{
  frame: number;
  index: string;
  label: string;
  scale?: number;
  width: number;
}> = ({frame, index, label, scale = 1, width}) => {
  const p = progress(frame, 4, 16);
  return (
    <div
      style={{
        position: 'absolute',
        left: 96 * scale,
        bottom: 48 * scale,
        width,
        display: 'flex',
        alignItems: 'center',
        gap: 14 * scale,
        opacity: p * 0.9,
      }}
    >
      <span
        style={{
          fontFamily: FONT.ui,
          fontSize: 11.5 * scale,
          fontWeight: 700,
          letterSpacing: '0.16em',
          color: C.amber,
        }}
      >
        {index}
      </span>
      <span style={{width: 26 * scale * p, height: 1, background: C.borderStrong}} />
      <span
        style={{
          fontFamily: FONT.ui,
          fontSize: 11.5 * scale,
          fontWeight: 500,
          letterSpacing: '0.16em',
          textTransform: 'uppercase',
          color: C.inkFaint,
        }}
      >
        {label}
      </span>
    </div>
  );
};

export type ChipState = 'idle' | 'active' | 'done';

const CHIPS = ['Fokus', 'Bekerja', 'Nanti', 'Selesai', 'Draf'] as const;

/**
 * Rel status node: penunjuk keadaan yang sedang didemokan. Mengikuti bahasa visual
 * node (bukan kartu fitur) supaya terasa satu sistem dengan kanvas.
 */
export const StatusRail: React.FC<{
  states: Partial<Record<(typeof CHIPS)[number], ChipState>>;
  scale?: number;
  appear?: number;
}> = ({states, scale = 1, appear = 1}) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 7 * scale,
      flexWrap: 'wrap',
      opacity: appear,
      fontFamily: FONT.ui,
    }}
  >
    {CHIPS.map((chip) => {
      const state = states[chip] ?? 'idle';
      const active = state === 'active';
      const done = state === 'done';
      return (
        <div
          key={chip}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6 * scale,
            height: 26 * scale,
            padding: `0 ${10 * scale}px`,
            borderRadius: 99,
            border: `1px solid ${active ? 'rgba(229,154,46,0.85)' : done ? 'rgba(229,154,46,0.35)' : C.border}`,
            background: active ? C.amber : 'rgba(250,247,242,0.03)',
            color: active ? '#241a0b' : done ? C.inkMuted : C.inkFaint,
            fontSize: 11.5 * scale,
            fontWeight: active ? 650 : 500,
            letterSpacing: '0.01em',
            transform: `scale(${active ? 1.04 : 1})`,
            boxShadow: active ? '0 4px 14px rgba(229,154,46,0.28)' : 'none',
          }}
        >
          <span
            style={{
              width: 5 * scale,
              height: 5 * scale,
              borderRadius: 99,
              background: active ? '#241a0b' : done ? C.amber : C.inkGhost,
            }}
          />
          {chip}
        </div>
      );
    })}
  </div>
);
