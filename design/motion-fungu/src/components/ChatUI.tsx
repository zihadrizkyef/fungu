import React from 'react';
import {C, FONT, SHADOW} from '../theme';
import {progress} from '../anim';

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

/** Pesan chat. */
export const Bubble: React.FC<{
  role: 'user' | 'assistant';
  children: React.ReactNode;
  appear?: number;
  scale?: number;
}> = ({role, children, appear = 1, scale = 1}) => {
  const isUser = role === 'user';
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: isUser ? 'flex-end' : 'flex-start',
        opacity: appear,
        transform: `translateY(${(1 - appear) * 8}px)`,
      }}
    >
      <div
        style={{
          maxWidth: isUser ? '86%' : '100%',
          padding: isUser ? `${8 * scale}px ${12 * scale}px` : '0',
          borderRadius: isUser ? 10 : 0,
          background: isUser ? 'rgba(250,247,242,0.07)' : 'transparent',
          border: isUser ? `1px solid ${C.border}` : 'none',
          fontSize: 13.5 * scale,
          lineHeight: 1.5,
          color: isUser ? C.ink : C.inkMuted,
        }}
      >
        {children}
      </div>
    </div>
  );
};

/** Baris tool call. */
export const ToolRow: React.FC<{
  label: string;
  detail?: string;
  state: 'running' | 'done';
  appear?: number;
  scale?: number;
}> = ({label, detail, state, appear = 1, scale = 1}) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      padding: `${6 * scale}px ${9 * scale}px`,
      borderRadius: 7,
      border: `1px solid ${C.border}`,
      background: 'rgba(250,247,242,0.035)',
      opacity: appear,
      transform: `translateY(${(1 - appear) * 6}px)`,
      fontSize: 11.5 * scale,
      color: C.inkMuted,
      lineHeight: 1.3,
    }}
  >
    <div
      style={{
        width: 13 * scale,
        height: 13 * scale,
        flex: 'none',
        borderRadius: 4,
        display: 'grid',
        placeItems: 'center',
        background: state === 'done' ? 'rgba(143,174,99,0.16)' : 'rgba(229,154,46,0.16)',
        color: state === 'done' ? C.success : C.amber,
      }}
    >
      {state === 'done' ? (
        <svg width="8" height="8" viewBox="0 0 10 10" fill="none">
          <path d="M1.6 5.2 4 7.4 8.4 2.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <div
          style={{
            width: 6,
            height: 6,
            borderRadius: 99,
            border: `1.4px solid ${C.amber}`,
            borderTopColor: 'transparent',
          }}
        />
      )}
    </div>
    <span style={{fontWeight: 500}}>{label}</span>
    {detail ? (
      <span style={{color: C.inkFaint, fontFamily: "'Inter', monospace", fontSize: 11 * scale, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
        {detail}
      </span>
    ) : null}
    {state === 'done' ? (
      <span style={{marginLeft: 'auto', color: C.inkFaint, fontSize: 10.5 * scale, flex: 'none'}}>selesai</span>
    ) : null}
  </div>
);

/** Dialog izin tool: bagian nyata dari alur Fungu, bukan hiasan. */
export const PermissionCard: React.FC<{
  appear: number;
  path: string;
  approve: number;
  scale?: number;
}> = ({appear, path, approve, scale = 1}) => (
  <div
    style={{
      border: `1px solid ${approve > 0.2 ? 'rgba(229,154,46,0.45)' : C.borderStrong}`,
      borderRadius: 8,
      background: 'rgba(229,154,46,0.05)',
      padding: `${9 * scale}px ${10 * scale}px`,
      opacity: appear,
      transform: `translateY(${(1 - appear) * 8}px)`,
      boxShadow: approve > 0.2 ? '0 0 0 3px rgba(229,154,46,0.08)' : 'none',
    }}
  >
    <div style={{display: 'flex', alignItems: 'center', gap: 7}}>
      <svg width={12 * scale} height={12 * scale} viewBox="0 0 16 16" fill="none" stroke={C.amber} strokeWidth="1.5" strokeLinecap="round">
        <path d="M8 2.6 13.4 5v4.2c0 2.4-2.2 3.9-5.4 4.6-3.2-.7-5.4-2.2-5.4-4.6V5L8 2.6Z" />
      </svg>
      <span style={{fontSize: 12.5 * scale, fontWeight: 600, color: C.ink}}>Izinkan menulis berkas?</span>
    </div>
    <div style={{fontSize: 11.5 * scale, color: C.inkFaint, marginTop: 4 * scale, fontFamily: "'Inter', monospace"}}>
      {path}
    </div>
    <div style={{display: 'flex', gap: 6 * scale, marginTop: 8 * scale}}>
      <div
        style={{
          height: 22 * scale,
          padding: `0 ${9 * scale}px`,
          borderRadius: 5,
          border: `1px solid ${C.border}`,
          color: C.inkMuted,
          fontSize: 11 * scale,
          fontWeight: 550,
          display: 'flex',
          alignItems: 'center',
        }}
      >
        Tolak
      </div>
      <div
        style={{
          height: 22 * scale,
          padding: `0 ${9 * scale}px`,
          borderRadius: 5,
          background: `rgba(229,154,46,${0.22 + 0.6 * approve})`,
          color: approve > 0.4 ? '#1a1206' : C.amber,
          fontSize: 11 * scale,
          fontWeight: 650,
          display: 'flex',
          alignItems: 'center',
          transform: `scale(${1 - 0.04 * Math.sin(approve * Math.PI)})`,
        }}
      >
        Izinkan
      </div>
    </div>
  </div>
);

/** Ringkasan perubahan berkas. */
export const DiffStat: React.FC<{appear: number; scale?: number}> = ({appear, scale = 1}) => (
  <div style={{display: 'flex', alignItems: 'center', gap: 7, opacity: appear, fontSize: 11 * scale, color: C.inkFaint}}>
    <span style={{fontFamily: "'Inter', monospace"}}>FormStruk.tsx</span>
    <span style={{color: C.success, fontWeight: 600}}>+12</span>
    <span style={{color: C.danger, fontWeight: 600}}>−3</span>
  </div>
);

/** Kursor ketik. */
export const Caret: React.FC<{frame: number; color?: string}> = ({frame, color = C.amber}) => (
  <span
    style={{
      display: 'inline-block',
      width: 2,
      height: '1.05em',
      marginLeft: 1,
      verticalAlign: '-0.16em',
      background: color,
      opacity: Math.floor(frame / 8) % 2 === 0 ? 1 : 0,
    }}
  />
);

const MODELS = [
  {name: 'Claude Opus 4.8', sub: 'Langganan Claude', tag: 'aktif'},
  {name: 'Claude Sonnet 4.5', sub: 'Langganan Claude', tag: ''},
  {name: 'opencode · big-pickle', sub: 'Model gratis', tag: 'gratis'},
];

/** Pemilih model di atas composer. */
export const ModelPicker: React.FC<{
  frame: number;
  open: number;
  highlight: number;
  scale?: number;
  width: number;
}> = ({frame, open, highlight, scale = 1, width}) => {
  if (open <= 0.001) {
    return null;
  }
  return (
    <div
      style={{
        position: 'absolute',
        bottom: 86 * scale,
        left: 10 * scale,
        width,
        borderRadius: 10,
        border: `1px solid ${C.borderStrong}`,
        background: C.panel,
        boxShadow: SHADOW.pop,
        overflow: 'hidden',
        opacity: open,
        transform: `translateY(${(1 - open) * 8}px) scale(${0.985 + 0.015 * open})`,
        transformOrigin: 'bottom left',
        zIndex: 5,
      }}
    >
      <div
        style={{
          padding: `${7 * scale}px ${11 * scale}px`,
          fontSize: 10.5 * scale,
          fontWeight: 600,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          color: C.inkFaint,
          borderBottom: `1px solid ${C.border}`,
        }}
      >
        Model
      </div>
      {MODELS.map((m, i) => {
        const active = highlight === i;
        return (
          <div
            key={m.name}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 9,
              padding: `${7 * scale}px ${11 * scale}px`,
              background: active ? 'rgba(229,154,46,0.12)' : 'transparent',
              borderTop: i === 2 ? `1px solid ${C.border}` : 'none',
              position: 'relative',
            }}
          >
            <div
              style={{
                width: 7,
                height: 7,
                borderRadius: 99,
                flex: 'none',
                background: active ? C.amber : 'rgba(250,247,242,0.18)',
                boxShadow: active ? '0 0 0 3px rgba(229,154,46,0.16)' : 'none',
              }}
            />
            <div style={{minWidth: 0}}>
              <div style={{fontSize: 12.5 * scale, fontWeight: 550, color: active ? C.ink : C.inkMuted}}>{m.name}</div>
              <div style={{fontSize: 10.5 * scale, color: C.inkFaint, marginTop: 1 * scale}}>{m.sub}</div>
            </div>
            {m.tag ? (
              <div
                style={{
                  marginLeft: 'auto',
                  fontSize: 9.5 * scale,
                  fontWeight: 650,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: m.tag === 'aktif' ? C.amber : C.inkFaint,
                  border: `1px solid ${m.tag === 'aktif' ? 'rgba(229,154,46,0.35)' : C.border}`,
                  borderRadius: 99,
                  padding: `${1.5 * scale}px ${6 * scale}px`,
                }}
              >
                {m.tag}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};

/** Composer: input + baris toolbar model/token/kirim. */
export const Composer: React.FC<{
  frame: number;
  typed: string;
  showCaret?: boolean;
  model: string;
  scale?: number;
  focusRing: number;
  picker?: React.ReactNode;
  sendActive: number;
  placeholder?: string;
}> = ({frame, typed, showCaret = true, model, scale = 1, focusRing, picker, sendActive, placeholder = 'Balas Claude…'}) => (
  <div style={{position: 'relative'}}>
    {picker}
    <div
      style={{
        borderRadius: 11 * scale,
        border: `1px solid ${focusRing > 0.05 ? `rgba(229,154,46,${0.28 + 0.5 * focusRing})` : C.borderStrong}`,
        background: C.panel,
        boxShadow: focusRing > 0.05 ? `0 0 0 ${3 * focusRing}px rgba(229,154,46,0.10)` : SHADOW.card,
        padding: `${9 * scale}px ${11 * scale}px ${8 * scale}px`,
      }}
    >
      <div style={{minHeight: 22 * scale, fontSize: 13 * scale, lineHeight: 1.45, color: typed ? C.ink : C.inkFaint}}>
        {typed || placeholder}
        {showCaret ? <Caret frame={frame} /> : null}
      </div>
      <div style={{display: 'flex', alignItems: 'center', gap: 6 * scale, marginTop: 8 * scale}}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            height: 22 * scale,
            padding: `0 ${7 * scale}px`,
            borderRadius: 6,
            border: `1px solid ${C.border}`,
            fontSize: 10.5 * scale,
            fontWeight: 550,
            color: C.inkMuted,
            background: 'rgba(250,247,242,0.03)',
          }}
        >
          <div style={{width: 5, height: 5, borderRadius: 99, background: C.success}} />
          {model}
        </div>
        <div
          style={{
            height: 22 * scale,
            padding: `0 ${7 * scale}px`,
            borderRadius: 6,
            border: `1px solid ${C.border}`,
            fontSize: 10.5 * scale,
            color: C.inkFaint,
            display: 'flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <svg width={10 * scale} height={10 * scale} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M8 2v12M2 8h12" />
          </svg>
          Lampirkan
        </div>
        <div
          style={{
            marginLeft: 'auto',
            width: 26 * scale,
            height: 26 * scale,
            borderRadius: 7,
            display: 'grid',
            placeItems: 'center',
            background: sendActive > 0.3 ? C.amber : 'rgba(250,247,242,0.08)',
            color: sendActive > 0.3 ? '#1a1206' : C.inkFaint,
            transform: `scale(${0.92 + 0.08 * sendActive})`,
          }}
        >
          <svg width={13 * scale} height={13 * scale} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />
          </svg>
        </div>
      </div>
    </div>
  </div>
);

/** Kartu chat mengambang di atas kanvas (panel kanan Fungu). */
export const ChatCard: React.FC<{
  width: number;
  height: number;
  title: string;
  model: string;
  appear: number;
  slideFrom?: number;
  scale?: number;
  children: React.ReactNode;
  composer: React.ReactNode;
  headerMeta?: React.ReactNode;
}> = ({width, height, title, model, appear, slideFrom = 42, scale = 1, children, composer, headerMeta}) => (
  <div
    style={{
      width,
      height,
      borderRadius: 12,
      border: `1px solid ${C.borderStrong}`,
      background: C.panel,
      boxShadow: SHADOW.card,
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      opacity: appear,
      transform: `translateX(${(1 - appear) * slideFrom}px)`,
      fontFamily: FONT.ui,
    }}
  >
    <div
      style={{
        flex: 'none',
        padding: `${9 * scale}px ${12 * scale}px`,
        borderBottom: `1px solid ${C.border}`,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <div
        style={{
          minWidth: 0,
          fontSize: 12.5 * scale,
          fontWeight: 600,
          color: C.ink,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {title}
      </div>
      {headerMeta}
      <div style={{marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, flex: 'none'}}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            height: 20 * scale,
            padding: `0 ${7 * scale}px`,
            borderRadius: 5,
            background: C.amberSoft,
            color: C.amber,
            fontSize: 10 * scale,
            fontWeight: 600,
          }}
        >
          <div style={{width: 4, height: 4, borderRadius: 99, background: C.amber}} />
          {model}
        </div>
        <svg width={12 * scale} height={12 * scale} viewBox="0 0 16 16" fill="none" stroke={C.inkFaint} strokeWidth="1.6">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </div>
    </div>

    <div style={{flex: 1, minHeight: 0, padding: `${12 * scale}px ${12 * scale}px 0`, display: 'flex', flexDirection: 'column', gap: 9 * scale, overflow: 'hidden'}}>
      {children}
    </div>

    <div style={{flex: 'none', padding: 10 * scale}}>{composer}</div>
  </div>
);

/** Garis "sedang mengetik" untuk respons yang mengalir. */
export const StreamingLine: React.FC<{frame: number; appear: number; text: string; scale?: number}> = ({
  frame,
  appear,
  text,
  scale = 1,
}) => {
  // Jangan render kursor saat belum mulai: kursor yatim terlihat seperti bug.
  if (appear <= 0.01) {
    return null;
  }
  const chars = Math.max(0, Math.floor(appear * text.length));
  return (
    <div style={{fontSize: 13 * scale, lineHeight: 1.55, color: C.inkMuted, minHeight: 20 * scale}}>
      {text.slice(0, chars)}
      <Caret frame={frame} />
    </div>
  );
};
