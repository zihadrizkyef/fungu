import React from 'react';
import {C, FONT, SHADOW} from '../theme';
import {geometry, Format} from '../layout';
import {AppWindow} from './AppShell';
import {CanvasHud} from './Graph';
import {WORLD} from './Graph';

/**
 * Panggung kanvas: jendela Fungu + kamera. Kamera hanya memindahkan lapisan dunia,
 * kartu chat tetap di tempatnya seperti di aplikasi.
 */
export const Stage: React.FC<{
  format: Format;
  zoom: number;
  /** Titik dunia yang diletakkan di tengah area kanvas yang tersisa. */
  cx: number;
  cy: number;
  cardW?: number;
  breadcrumb?: string;
  hud?: number;
  children: React.ReactNode;
  card?: React.ReactNode;
  overlay?: React.ReactNode;
}> = ({format, zoom, cx, cy, cardW = 0, breadcrumb, hud = 1, children, card, overlay}) => {
  const g = geometry(format);
  const {stage} = g;
  const canvasH = stage.h - 40;
  const camX = (stage.w - cardW) / 2 - cx * zoom;
  const camY = canvasH / 2 - cy * zoom;

  return (
    <div style={{position: 'absolute', left: stage.x, top: stage.y, width: stage.w, height: stage.h}}>
      <AppWindow width={stage.w} height={stage.h} breadcrumb={breadcrumb}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `radial-gradient(circle, ${C.dot} 0 1.1px, transparent 1.2px)`,
            backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
            backgroundPosition: `${camX}px ${camY}px`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: WORLD.w,
            height: WORLD.h,
            transformOrigin: '0 0',
            transform: `translate(${camX}px, ${camY}px) scale(${zoom})`,
          }}
        >
          {children}
        </div>
        <CanvasHud appear={hud} />
        {overlay}
        {card ? (
          <div style={{position: 'absolute', right: 12, top: 12, height: canvasH - 24, display: 'flex'}}>
            {card}
          </div>
        ) : null}
      </AppWindow>
    </div>
  );
};

/** Toast kecil di bawah kanvas, seperti notifikasi Urungkan milik aplikasi. */
export const CanvasToast: React.FC<{appear: number; width?: number; children: React.ReactNode}> = ({
  appear,
  width = 244,
  children,
}) => (
  <div
    style={{
      position: 'absolute',
      left: '50%',
      bottom: 18,
      width,
      transform: `translateX(-50%) translateY(${(1 - appear) * 12}px) scale(${0.96 + 0.04 * appear})`,
      opacity: appear,
      height: 36,
      borderRadius: 9,
      border: `1px solid ${C.borderStrong}`,
      background: 'rgba(33,28,23,0.96)',
      boxShadow: SHADOW.pop,
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      padding: '0 12px',
      fontFamily: FONT.ui,
      fontSize: 12,
      color: C.ink,
      backdropFilter: 'blur(8px)',
    }}
  >
    {children}
  </div>
);
