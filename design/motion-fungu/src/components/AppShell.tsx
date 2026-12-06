import React from 'react';
import {C, FONT, SHADOW} from '../theme';

/** Jendela aplikasi: title bar Fungu + area kanvas. */
export const AppWindow: React.FC<{
  width: number;
  height: number;
  breadcrumb?: string;
  appear?: number;
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({width, height, breadcrumb = 'Klinik Sehat / Perbaiki tombol simpan struk', appear = 1, children, style}) => {
  return (
    <div
      style={{
        width,
        height,
        borderRadius: 14,
        border: `1px solid ${C.borderStrong}`,
        background: C.canvas,
        boxShadow: SHADOW.frame,
        overflow: 'hidden',
        opacity: appear,
        display: 'flex',
        flexDirection: 'column',
        fontFamily: FONT.ui,
        ...style,
      }}
    >
      <div
        style={{
          height: 40,
          flex: 'none',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '0 12px',
          borderBottom: `1px solid ${C.border}`,
          background: 'rgba(250,247,242,0.025)',
        }}
      >
        {/* Ikon + nama aplikasi. */}
        <div style={{display: 'flex', alignItems: 'center', gap: 7}}>
          <div
            style={{
              width: 18,
              height: 18,
              borderRadius: 5,
              background: C.panel,
              border: `1px solid ${C.border}`,
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <svg width="11" height="11" viewBox="0 0 1024 1024" aria-hidden>
              <path
                d="M400 580H624C620 690 640 760 664 806Q674 830 644 830H380Q350 830 360 806C384 760 404 690 400 580Z"
                fill={C.cream}
              />
              <path d="M160 570C160 360 320 220 512 220C704 220 864 360 864 570Q864 612 822 612H202Q160 612 160 570Z" fill={C.amber} />
              <circle cx="512" cy="372" r="52" fill={C.cream} />
            </svg>
          </div>
          <span style={{fontSize: 12.5, fontWeight: 600, color: C.ink, letterSpacing: '-0.01em'}}>Fungu</span>
        </div>

        <div
          style={{
            marginLeft: 6,
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 11.5,
            color: C.inkFaint,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          <span style={{color: C.inkMuted}}>{breadcrumb.split(' / ')[0]}</span>
          <span style={{opacity: 0.5}}>/</span>
          <span style={{overflow: 'hidden', textOverflow: 'ellipsis'}}>{breadcrumb.split(' / ')[1] ?? ''}</span>
        </div>

        <div style={{marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 2, flex: 'none'}}>
          {['min', 'max', 'close'].map((kind) => (
            <div
              key={kind}
              style={{
                width: 26,
                height: 24,
                borderRadius: 5,
                display: 'grid',
                placeItems: 'center',
                color: C.inkFaint,
                background: kind === 'close' ? 'rgba(224,96,77,0.10)' : 'transparent',
              }}
            >
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3">
                {kind === 'min' ? <path d="M2 6h8" /> : null}
                {kind === 'max' ? <rect x="2.5" y="2.5" width="7" height="7" rx="1" /> : null}
                {kind === 'close' ? <path d="M3 3l6 6M9 3l-6 6" /> : null}
              </svg>
            </div>
          ))}
        </div>
      </div>

      <div style={{position: 'relative', flex: 1, minHeight: 0, background: C.canvas}}>{children}</div>
    </div>
  );
};

