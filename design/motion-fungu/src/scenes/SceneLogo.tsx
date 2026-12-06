import React from 'react';
import {AbsoluteFill} from 'remotion';
import {C, FONT} from '../theme';
import {FunguMark, FunguWord} from '../components/FunguMark';
import {progress, riseIn} from '../anim';
import {geometry, Format} from '../layout';

/**
 * Scene 1 — pembuka identitas.
 * Komposisi asimetris: jamur + wordmark berbagi satu garis dasar,
 * ruang kosong di kanan dibiarkan bekerja sebagai jeda.
 */
export const SceneLogo: React.FC<{frame: number; duration: number; format: Format}> = ({
  frame,
  duration,
  format,
}) => {
  const g = geometry(format);
  const tall = format === 'tall';

  const markIn = progress(frame, 2, 34);
  const wordIn = progress(frame, 16, 26);
  const subIn = progress(frame, 40, 22);

  const markSize = tall ? 168 : 190;
  const wordSize = tall ? 118 : 138;

  const clusterX = g.copyX;
  const clusterY = tall ? 720 : 424;
  const gap = tall ? 28 : 44;
  const textX = clusterX + markSize + gap;

  return (
    <AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          left: clusterX,
          top: clusterY,
          display: 'flex',
          alignItems: 'center',
          gap,
        }}
      >
        <div
          style={{
            opacity: markIn,
            transform: `translateY(${(1 - markIn) * 18}px) rotate(${(1 - markIn) * -6}deg)`,
            filter: `blur(${(1 - markIn) * 6}px)`,
          }}
        >
          <FunguMark size={markSize} progress={progress(frame, 0, 52)} />
        </div>

        <div style={{display: 'flex', flexDirection: 'column'}}>
          <div style={{overflow: 'hidden', paddingBottom: 8}}>
            <div
              style={{
                transform: `translateY(${(1 - wordIn) * 104}%)`,
                opacity: wordIn > 0 ? 1 : 0,
              }}
            >
              <FunguWord size={wordSize} />
            </div>
          </div>
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: textX,
          top: clusterY + (tall ? 170 : 196),
          width: tall ? 720 : 520,
          ...riseIn(frame, 34, 22),
        }}
      >
        <div
          style={{
            fontFamily: FONT.display,
            fontSize: tall ? 40 : 30,
            lineHeight: 1.25,
            fontWeight: 500,
            letterSpacing: '-0.02em',
            color: C.ink,
            textWrap: 'pretty',
            opacity: subIn,
          }}
        >
          Ruang kerja AI dengan peta proyek.
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: g.copyX,
          bottom: 48,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          opacity: progress(frame, 24, 18) * 0.8,
        }}
      >
        <span
          style={{
            fontFamily: FONT.ui,
            fontSize: 11.5,
            fontWeight: 600,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            color: C.inkFaint,
          }}
        >
          Demo fitur
        </span>
        <span style={{width: 24, height: 1, background: C.borderStrong}} />
        <span
          style={{
            fontFamily: FONT.ui,
            fontSize: 11.5,
            fontWeight: 500,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            color: C.inkGhost,
          }}
        >
          2026
        </span>
      </div>
    </AbsoluteFill>
  );
};
