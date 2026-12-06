import React from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import {C, FONT} from '../theme';
import {FunguMark, FunguWord} from '../components/FunguMark';
import {StatusRail} from '../components/Caption';
import {progress, riseIn, softSpring} from '../anim';
import {geometry, Format} from '../layout';

/**
 * Penutup: tiga pilar sebagai satu kalimat, lalu rel status sebagai penutup
 * (semua keadaan yang barusan dilihat di peta).
 */
export const SceneOutro: React.FC<{frame: number; duration: number; format: Format}> = ({
  frame,
  format,
}) => {
  const g = geometry(format);
  const fps = useVideoConfig().fps;
  const tall = format === 'tall';

  const markIn = progress(frame, 0, 24);
  const wordIn = progress(frame, 6, 22);
  const ruleIn = softSpring(frame, fps, 12);
  const statementIn = progress(frame, 22, 22);

  const x = g.copyX;
  const y = tall ? 700 : 398;
  const wordSize = tall ? 130 : 154;

  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: x, top: y, display: 'flex', alignItems: 'center', gap: tall ? 22 : 32}}>
        <div style={{opacity: markIn, transform: `translateY(${(1 - markIn) * 14}px)`}}>
          <FunguMark size={tall ? 116 : 132} progress={progress(frame, 0, 36)} />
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
          top: y + (tall ? 184 : 198),
          width: tall ? 560 : 520,
          height: 1,
          background: `linear-gradient(to right, rgba(229,154,46,0.85) ${ruleIn * 100}%, rgba(250,247,242,0.08) ${ruleIn * 100}%)`,
        }}
      />

      <div
        style={{
          position: 'absolute',
          left: x,
          top: y + (tall ? 228 : 242),
          width: tall ? 900 : 800,
          ...riseIn(frame, 24, 22),
        }}
      >
        <div
          style={{
            fontFamily: FONT.display,
            fontSize: tall ? 44 : 42,
            lineHeight: 1.26,
            fontWeight: 500,
            letterSpacing: '-0.025em',
            color: C.ink,
            opacity: statementIn,
          }}
        >
          Semua proyek, semua keadaan,
          <br />
          <span style={{color: C.amber}}>satu peta.</span>
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: x,
          top: y + (tall ? 372 : 396),
          opacity: progress(frame, 40, 16),
        }}
      >
        <StatusRail
          states={{Fokus: 'done', Bekerja: 'active', Nanti: 'done', Selesai: 'done', Draf: 'done'}}
          scale={format === 'wide' ? 1 : 1.05}
        />
      </div>

      <div
        style={{
          position: 'absolute',
          left: x,
          top: y + (tall ? 462 : 486),
          ...riseIn(frame, 52, 18),
          fontFamily: FONT.ui,
          fontSize: 13,
          letterSpacing: '0.02em',
          color: C.inkFaint,
        }}
      >
        ZCode · Project Management · Langganan Claude
      </div>

      <div
        style={{
          position: 'absolute',
          left: x,
          bottom: 48,
          opacity: progress(frame, 56, 18) * 0.7,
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
