import React from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import {C, FONT} from '../theme';
import {FunguMark, FunguWord} from '../components/FunguMark';
import {progress, riseIn, softSpring} from '../anim';
import {geometry, Format} from '../layout';

const INDEX = [
  {n: '01', label: 'Kanvas proyek'},
  {n: '02', label: 'Langganan Claude'},
  {n: '03', label: 'Status pekerjaan'},
];

/**
 * Scene 5 — penutup.
 * Tiga pilar sebagai indeks tipografis di kanan, bukan tiga kartu fitur.
 */
export const SceneOutro: React.FC<{frame: number; duration: number; format: Format}> = ({
  frame,
  duration,
  format,
}) => {
  const g = geometry(format);
  const fps = useVideoConfig().fps;
  const tall = format === 'tall';

  const markIn = progress(frame, 0, 26);
  const wordIn = progress(frame, 8, 24);
  const ruleIn = softSpring(frame, fps, 14);
  const statementIn = progress(frame, 26, 24);

  const x = g.copyX;
  const y = tall ? 700 : 402;
  const wordSize = tall ? 132 : 156;

  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: x, top: y, display: 'flex', alignItems: 'center', gap: tall ? 22 : 32}}>
        <div style={{opacity: markIn, transform: `translateY(${(1 - markIn) * 14}px)`}}>
          <FunguMark size={tall ? 116 : 132} progress={progress(frame, 0, 40)} />
        </div>
        <div style={{overflow: 'hidden', paddingBottom: 10}}>
          <div style={{transform: `translateY(${(1 - wordIn) * 104}%)`}}>
            <FunguWord size={wordSize} />
          </div>
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: x,
          top: y + (tall ? 186 : 200),
          width: tall ? 560 : 520,
          height: 1,
          background: `linear-gradient(to right, rgba(229,154,46,0.85) ${ruleIn * 100}%, rgba(250,247,242,0.08) ${ruleIn * 100}%)`,
        }}
      />

      <div
        style={{
          position: 'absolute',
          left: x,
          top: y + (tall ? 232 : 246),
          width: tall ? 900 : 780,
          ...riseIn(frame, 28, 24),
        }}
      >
        <div
          style={{
            fontFamily: FONT.display,
            fontSize: tall ? 42 : 40,
            lineHeight: 1.3,
            fontWeight: 500,
            letterSpacing: '-0.025em',
            color: C.ink,
            opacity: statementIn,
          }}
        >
          ZCode + Project Management
          <br />
          <span style={{color: C.inkMuted}}>+ Langganan Claude.</span>
        </div>
      </div>

      {/* Indeks tiga pilar sebagai catatan margin, bukan daftar kartu. */}
      <div
        style={{
          position: 'absolute',
          right: tall ? 64 : 96,
          top: y + (tall ? 260 : 262),
          display: 'flex',
          alignItems: 'stretch',
          gap: 18,
          opacity: tall ? 0 : 1,
        }}
      >
        <div
          style={{
            width: 1,
            background: 'linear-gradient(to bottom, rgba(229,154,46,0.5), rgba(250,247,242,0.06))',
            transformOrigin: 'top',
            transform: `scaleY(${progress(frame, 34, 26)})`,
          }}
        />
        <div style={{display: 'flex', flexDirection: 'column', gap: 22}}>
          {INDEX.map((item, i) => {
            const p = progress(frame, 36 + i * 7, 18);
            return (
              <div
                key={item.n}
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 12,
                  opacity: p * 0.9,
                  transform: `translateX(${(1 - p) * 10}px)`,
                }}
              >
                <span
                  style={{
                    fontFamily: FONT.ui,
                    fontSize: 11,
                    fontWeight: 650,
                    letterSpacing: '0.1em',
                    color: C.amber,
                  }}
                >
                  {item.n}
                </span>
                <span style={{fontFamily: FONT.ui, fontSize: 12.5, color: C.inkFaint, letterSpacing: '0.02em'}}>
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: x,
          bottom: 48,
          opacity: progress(frame, 60, 18) * 0.75,
          fontFamily: FONT.ui,
          fontSize: 11.5,
          letterSpacing: '0.18em',
          textTransform: 'uppercase',
          color: C.inkGhost,
        }}
      >
        Demo fitur · 2026
      </div>
    </AbsoluteFill>
  );
};
