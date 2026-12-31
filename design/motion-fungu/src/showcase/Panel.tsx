import React from 'react';
import {C, PANEL} from './kit';
import {Mushroom} from './Mushroom';

const raised = `linear-gradient(in oklab, color-mix(in oklab, ${C.input} 90%, ${C.text}), ${C.input})`;

export const Send: React.FC<{ready: number; press?: number; stop?: boolean}> = ({ready, press = 0, stop}) => {
  const on = stop ? 1 : ready;
  return (
    <div style={{position: 'relative', width: 46, height: 40, flex: 'none'}}>
      <div
        style={{
          position: 'absolute',
          bottom: 2,
          left: 13,
          width: 20,
          height: 18,
          borderRadius: '5px 5px 9px 9px',
          background: 'linear-gradient(#c98a3c 45%, #fff3da 62%)',
          boxShadow: '0 2px 0 #d9a860',
          transformOrigin: '50% 100%',
          transform: `scaleY(${on * (1 - 0.5 * press)})`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: '0 0 auto',
          height: 28,
          display: 'grid',
          placeItems: 'center',
          borderRadius: '24px 24px 10px 10px',
          transform: `translateY(${10 * (1 - on) + 8 * press}px) scale(${1 + 0.06 * press}, ${1 - 0.16 * press})`,
          background:
            !stop && ready > 0.3
              ? 'radial-gradient(130% 150% at 35% 0 in oklab, #ffe3a3, #f2b544 50%, #e09a2c)'
              : `color-mix(in oklab, ${C.text} ${stop ? 20 : 12}%, ${C.input})`,
          boxShadow:
            !stop && ready > 0.3
              ? `inset 0 1px #ffffff80, 0 3px 0 #a8621a, 0 4px ${22 * ready}px rgba(242,181,68,.45)`
              : 'none',
        }}
      >
        <svg width={18} height={18} viewBox="0 0 18 18">
          {stop ? (
            <rect x={5} y={5} width={8} height={8} rx={1.5} fill={C.text} />
          ) : (
            <path d="M9 14V4.5M5 8.2l4-4 4 4" fill="none" stroke={ready > 0.3 ? '#231803' : C.sub} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
          )}
        </svg>
      </div>
    </div>
  );
};

export type ComposerState = {
  text?: string;
  placeholder: string;
  caret?: boolean;
  ready?: number;
  press?: number;
  stop?: boolean;
  model?: string;
  modelHot?: number;
  saveHot?: number;
};

const Composer: React.FC<ComposerState> = (p) => (
  <div style={{position: 'relative', height: '100%', padding: '14px 12px 8px 18px', boxSizing: 'border-box'}}>
    <div style={{fontSize: 15, lineHeight: 1.35, color: p.text ? C.text : C.sub}}>
      {p.text || p.placeholder}
      {p.caret && <span style={{display: 'inline-block', width: 1.6, height: 17, background: C.brand, marginLeft: 2, verticalAlign: -3}} />}
    </div>
    <div style={{position: 'absolute', left: 16, right: 12, bottom: 8, display: 'flex', alignItems: 'center', gap: 8}}>
      <svg width={20} height={20} viewBox="0 0 20 20">
        <path d="M10 4.5v11M4.5 10h11" stroke={C.text} strokeWidth={1.6} strokeLinecap="round" />
      </svg>
      <span style={{flex: 1}} />
      <span
        style={{
          fontSize: 14,
          fontWeight: 600,
          padding: '6px 11px',
          borderRadius: 99,
          background: `rgba(237,245,236,${0.05 + 0.15 * (p.modelHot ?? 0)})`,
        }}
      >
        {p.model ?? 'Opus'} <span style={{color: C.sub, fontWeight: 500}}>Medium</span>
      </span>
      <span
        style={{
          width: 30,
          height: 30,
          display: 'grid',
          placeItems: 'center',
          borderRadius: 99,
          background: `rgba(242,181,68,${0.35 * (p.saveHot ?? 0)})`,
          transform: `scale(${1 + 0.2 * (p.saveHot ?? 0)})`,
        }}
      >
        <svg width={18} height={18} viewBox="0 0 18 18">
          <path d="M4.5 3.5h9v11.5L9 12l-4.5 3zM9 5.6v4M7 7.6h4" fill="none" stroke={C.text} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <Send ready={p.ready ?? 0} press={p.press} stop={p.stop} />
    </div>
  </div>
);

const boxStyle = (over: React.CSSProperties): React.CSSProperties => ({
  position: 'absolute',
  boxSizing: 'border-box',
  background: raised,
  boxShadow: `${C.lit}, 0 5px 0 ${C.lip}, 0 18px 28px -12px ${C.shade}`,
  ...over,
});

/** Draf baru: jamur, sapaan, dan composer bertopi sewarna project. */
export const DraftView: React.FC<{
  greeting: string;
  project: string;
  hue: string;
  mushroom: {y: number; sx: number; sy: number};
  composer: ComposerState;
}> = ({greeting, project, hue, mushroom, composer}) => (
  <>
    <div style={{position: 'absolute', left: 145, top: 160}}>
      <Mushroom size={110} {...mushroom} />
    </div>
    <div style={{position: 'absolute', left: 0, right: 0, top: 288, textAlign: 'center', fontSize: 24}}>{greeting}</div>
    <div style={boxStyle({left: 24, top: 380, width: 352, height: 108, borderRadius: '0 0 30px 30px'})}>
      <Composer {...composer} />
    </div>
    <div
      style={{
        position: 'absolute',
        left: 12,
        top: 340,
        width: 376,
        height: 44,
        boxSizing: 'border-box',
        padding: '0 26px',
        display: 'flex',
        alignItems: 'center',
        borderRadius: '40px 40px 14px 14px',
        color: C.ink,
        fontSize: 15,
        fontWeight: 650,
        background: `radial-gradient(circle at calc(100% - 60px) 23px, rgba(255,255,255,.5) 11px, transparent 11.5px), radial-gradient(circle at calc(100% - 88px) 12px, rgba(255,255,255,.5) 6px, transparent 6.5px), radial-gradient(circle at calc(100% - 28px) 32px, rgba(255,255,255,.5) 5px, transparent 5.5px), radial-gradient(130% 170% at 35% 0 in oklab, color-mix(in oklab, ${hue} 62%, #fff), ${hue} 48%, color-mix(in oklab, ${hue} 84%, #000))`,
        boxShadow: `inset 0 1px #ffffff80, 0 4px 0 color-mix(in oklab, ${hue} 52%, #000)`,
      }}
    >
      {project}
    </div>
  </>
);

/** Chat yang sudah berjalan. `children` = isi di antara pesan dan composer. */
export const ChatView: React.FC<{title: string; prompt: string; composer: ComposerState; children?: React.ReactNode}> = ({
  title,
  prompt,
  composer,
  children,
}) => (
  <>
    <div style={{padding: '15px 20px', fontSize: 15, fontWeight: 650, borderBottom: '1px solid rgba(237,245,236,.08)'}}>{title}</div>
    <div
      style={{
        position: 'absolute',
        right: 16,
        top: 68,
        maxWidth: 300,
        padding: '11px 16px',
        borderRadius: '22px 22px 6px 22px',
        fontSize: 15,
        background: `linear-gradient(in oklab, color-mix(in oklab, ${C.bubble} 90%, ${C.text}), ${C.bubble})`,
        boxShadow: `${C.lit}, 0 6px 12px -6px ${C.shade}`,
      }}
    >
      {prompt}
    </div>
    {children}
    <div style={boxStyle({left: 14, top: 540, width: 372, height: 98, borderRadius: 30})}>
      <Composer {...composer} />
    </div>
  </>
);

export const Working: React.FC<{top: number; pose: {y: number; sx: number; sy: number}; opacity?: number}> = ({top, pose, opacity = 1}) => (
  <div style={{position: 'absolute', left: 20, top, display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: C.sub, opacity}}>
    <Mushroom size={34} {...pose} />
    Working
  </div>
);

export const PanelFrame: React.FC<{open: number; active: number; children: React.ReactNode}> = ({open, active, children}) => (
  <div
    style={{
      position: 'absolute',
      left: PANEL.x,
      top: PANEL.y,
      width: PANEL.w,
      height: PANEL.h,
      transform: `translateX(${(1 - open) * 440}px)`,
      borderRadius: 14,
      background: C.panel,
      color: C.text,
      boxShadow: `0 0 0 ${active > 0 ? 2.5 * active : 1}px ${active > 0 ? C.text : 'rgba(237,245,236,.1)'}, 0 0 34px 4px rgba(237,245,236,${0.3 * active}), 0 20px 50px rgba(0,0,0,.4)`,
    }}
  >
    {children}
  </div>
);
