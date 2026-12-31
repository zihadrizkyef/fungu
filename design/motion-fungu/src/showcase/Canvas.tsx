import React from 'react';
import type {Copy} from './copy';
import {C, HUE, PANEL} from './kit';

type NodeDef = {id: keyof Copy; kind: 'group' | 'project' | 'chat'; hue?: string; parent?: keyof Copy};

const DEFS: NodeDef[] = [
  {id: 'work', kind: 'group'},
  {id: 'shop', kind: 'project', hue: HUE.amber, parent: 'work'},
  {id: 'shop1', kind: 'chat', hue: HUE.amber, parent: 'shop'},
  {id: 'shop2', kind: 'chat', hue: HUE.amber, parent: 'shop'},
  {id: 'shop3', kind: 'chat', hue: HUE.amber, parent: 'shop'},
  {id: 'shopNew', kind: 'chat', hue: HUE.amber, parent: 'shop'},
  {id: 'run', kind: 'project', hue: HUE.blue, parent: 'work'},
  {id: 'run1', kind: 'chat', hue: HUE.blue, parent: 'run'},
  {id: 'run2', kind: 'chat', hue: HUE.blue, parent: 'run'},
  {id: 'run3', kind: 'chat', hue: HUE.blue, parent: 'run'},
  {id: 'fun', kind: 'group'},
  {id: 'blog', kind: 'project', hue: HUE.purple, parent: 'fun'},
  {id: 'blog1', kind: 'chat', hue: HUE.purple, parent: 'blog'},
  {id: 'blog2', kind: 'chat', hue: HUE.purple, parent: 'blog'},
  {id: 'blogDraft', kind: 'chat', hue: HUE.purple, parent: 'blog'},
  {id: 'recipe', kind: 'project', hue: HUE.lime, parent: 'fun'},
  {id: 'recipe1', kind: 'chat', hue: HUE.lime, parent: 'recipe'},
  {id: 'recipe2', kind: 'chat', hue: HUE.lime, parent: 'recipe'},
];

export const NODE_ORDER = DEFS.map((d) => d.id);
export const inWork = (id: keyof Copy) =>
  id === 'work' || id === 'shop' || id === 'run' || id.startsWith('shop') || id.startsWith('run');

export type NodeState = {
  show?: number;
  /** 0..1: node menyusut dan hilang tanpa menggeser tetangganya. */
  gone?: number;
  running?: number;
  attention?: number;
  draft?: boolean;
  active?: number;
  enter?: number;
  plusHot?: number;
};
export type States = Partial<Record<keyof Copy, NodeState>>;
/** Zoom kanvas di dalam aplikasi (bukan kamera video). */
export type View = {s: number; x: number; y: number};
export const HOME: View = {s: 1, x: 0, y: 0};

type Box = {x: number; y: number; w: number; h: number};
const ROW = 45;
const W = {group: 128, project: 168, chat: 236};
const X = {group: 44, project: 262, chat: 540};
const H = {group: 36, project: 42, chat: 36};

/** Dua node ini lahir di tengah cerita; yang lain selalu punya tempat walau belum tampil. */
const share = (id: keyof Copy, states: States) =>
  id === 'shopNew' || id === 'blogDraft' ? Math.min(1, states[id]?.show ?? 0) : 1;

/** Baris dihitung dari `share`, jadi node baru mendorong tetangga dan induknya dengan halus. */
export const layout = (states: States): Record<string, Box> => {
  const boxes: Record<string, Box> = {};
  let y = 78;
  for (const d of DEFS) {
    if (d.kind !== 'chat') continue;
    boxes[d.id] = {x: X.chat, y, w: W.chat, h: H.chat};
    y += ROW * share(d.id, states);
    if (d.id === 'shopNew' || d.id === 'run3' || d.id === 'blogDraft') y += 10;
  }
  for (const kind of ['project', 'group'] as const)
    for (const d of DEFS) {
      if (d.kind !== kind) continue;
      const kids = DEFS.filter((k) => k.parent === d.id).map((k) => ({...boxes[k.id], part: share(k.id, states)}));
      const mid = kids.reduce((sum, b) => sum + (b.y + b.h / 2) * b.part, 0) / kids.reduce((sum, b) => sum + b.part, 0);
      boxes[d.id] = {x: X[kind], y: mid - H[kind] / 2, w: W[kind], h: H[kind]};
    }
  return boxes;
};

const Sweep: React.FC<{frame: number; hue: string; w: number; h: number}> = ({frame, hue, w, h}) => {
  const shift = ((frame / 60) % 1) * 100;
  return (
    <svg width={w} height={h} style={{position: 'absolute', left: -2, top: -2, overflow: 'visible'}}>
      {[
        [25, 112.5, 1],
        [29, 114.5, 0.5],
        [33, 116.5, 0.25],
        [38, 119, 0.12],
      ].map(([len, from, opacity]) => (
        <rect
          key={len}
          x={1.2}
          y={1.2}
          width={w - 2.4}
          height={h - 2.4}
          rx={17}
          fill="none"
          stroke={hue}
          strokeWidth={2.6}
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${len} ${100 - len}`}
          strokeDashoffset={from - shift}
          opacity={opacity}
        />
      ))}
    </svg>
  );
};

const capFill = (hue: string) =>
  `radial-gradient(circle at calc(100% - 24px) 14px, rgba(255,255,255,.53) 7px, transparent 7.5px),
   radial-gradient(circle at calc(100% - 39px) 8.5px, rgba(255,255,255,.53) 3.6px, transparent 4.1px),
   radial-gradient(130% 150% at 35% 0 in oklab, color-mix(in oklab, ${hue} 55%, #fff), ${hue} 55%, color-mix(in oklab, ${hue} 88%, #000))`;

const NodeView: React.FC<{def: NodeDef; box: Box; st: NodeState; label: string; frame: number}> = ({
  def,
  box,
  st,
  label,
  frame,
}) => {
  const hue = def.hue ?? C.sub;
  const show = st.show ?? 1;
  const gone = st.gone ?? 0;
  const run = st.running ?? 0;
  const ask = st.attention ?? 0;
  const active = st.active ?? 0;
  const base: React.CSSProperties = {
    position: 'absolute',
    left: box.x,
    top: box.y,
    width: box.w,
    height: box.h,
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    transform: `scale(${show * (1 - 0.6 * gone)})`,
    transformOrigin: '0% 50%',
    opacity: Math.min(1, show * 1.6) * (1 - gone),
    fontSize: 15,
    fontWeight: 650,
    whiteSpace: 'nowrap',
  };
  if (def.kind === 'project')
    return (
      <div
        style={{
          ...base,
          padding: '0 16px 5px 18px',
          borderRadius: '44px 44px 16px 16px',
          background: capFill(hue),
          color: C.ink,
          boxShadow: `inset 0 1px #ffffff90, inset 0 -5px color-mix(in oklab, ${hue} 52%, #000), 0 8px 14px -8px ${C.shade}`,
        }}
      >
        {label}
        <div
          style={{
            position: 'absolute',
            left: 'calc(100% + 9px)',
            top: 11,
            width: 20,
            height: 20,
            boxSizing: 'border-box',
            borderRadius: 99,
            border: `1.5px solid color-mix(in oklab, ${C.ink} 55%, ${hue})`,
            background: `color-mix(in oklab, ${hue} ${100 - 60 * (st.plusHot ?? 0)}%, #fff)`,
            boxShadow: `0 0 0 ${3 + 2 * (st.plusHot ?? 0)}px ${C.bg}`,
            transform: `scale(${1 + 0.25 * (st.plusHot ?? 0)})`,
          }}
        >
          <svg viewBox="0 0 17 17" style={{display: 'block'}}>
            <path d="M8.5 4.2v8.6M4.2 8.5h8.6" stroke={C.ink} strokeWidth={1.8} strokeLinecap="round" />
          </svg>
        </div>
      </div>
    );
  if (def.kind === 'group')
    return (
      <div
        style={{
          ...base,
          padding: '0 8px 3px 16px',
          borderRadius: 18,
          background: `color-mix(in srgb, ${C.text} 13%, ${C.bg})`,
          color: C.text,
          fontSize: 14.5,
          boxShadow: `${C.lit}, inset 0 -4px rgba(0,0,0,.35), 0 8px 14px -8px ${C.shade}`,
        }}
      >
        <span style={{flex: 1}}>{label}</span>
        <div
          style={{
            width: 22,
            height: 22,
            borderRadius: 99,
            opacity: st.enter ?? 0,
            transform: `scale(${1 + 0.35 * (st.plusHot ?? 0)})`,
            background: `rgba(237,245,236,${0.16 + 0.3 * (st.plusHot ?? 0)})`,
          }}
        >
          <svg viewBox="0 0 22 22" style={{display: 'block'}}>
            <path d="M6.5 11h9M11.5 7l4 4-4 4" fill="none" stroke={C.text} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
    );
  const lift = Math.max(run, ask);
  return (
    <div
      style={{
        ...base,
        gap: 8,
        padding: '0 14px',
        opacity: (base.opacity as number) * (st.draft ? 0.85 : 1),
        borderRadius: 18,
        border: `2px ${st.draft ? 'dashed' : 'solid'} color-mix(in oklab, ${hue} ${st.draft ? 60 : 30 * run + 75 * ask}%, transparent)`,
        background: `linear-gradient(in oklab, color-mix(in oklab, ${hue} ${27 * ask}%, color-mix(in oklab, ${C.panel} ${94 - 7 * lift}%, ${C.text})), color-mix(in oklab, ${hue} ${13 * ask}%, ${C.panel}))`,
        color: `color-mix(in oklab, ${C.text} ${78 + 22 * Math.max(lift, active)}%, ${C.panel})`,
        boxShadow: [
          C.lit,
          active > 0 ? `0 0 0 ${3 * active}px ${C.text}, 0 0 32px 6px rgba(237,245,236,${0.36 * active})` : '',
          ask > 0 ? `0 0 ${34 * ask}px ${3 * ask}px color-mix(in oklab, ${hue} ${62 * ask}%, transparent)` : '',
          lift > 0 ? `0 6px 12px -5px ${C.shade}` : '',
        ]
          .filter(Boolean)
          .join(', '),
      }}
    >
      {ask > 0.02 && (
        <span style={{width: 7 * ask, height: 7 * ask, borderRadius: 9, background: hue, marginLeft: -3, flex: 'none'}} />
      )}
      {label}
      {run > 0.02 && (
        <div style={{position: 'absolute', inset: -2, opacity: run}}>
          <div style={{position: 'absolute', left: 2, top: 2}}>
            <Sweep frame={frame} hue={hue} w={box.w} h={box.h} />
          </div>
        </div>
      )}
    </div>
  );
};

export const CanvasLayer: React.FC<{
  copy: Copy;
  states: States;
  view: View;
  frame: number;
  /** Seberapa jauh panel sudah masuk; tali ke chat aktif mengikutinya. */
  panel: number;
  note: number;
}> = ({copy, states, view, frame, panel, note}) => {
  const boxes = layout(states);
  const activeId = DEFS.find((d) => (states[d.id]?.active ?? 0) > 0.01)?.id;
  const rope = activeId && boxes[activeId];
  const ropeOn = activeId ? (states[activeId]?.active ?? 0) * Math.max(0, panel * 3 - 2) : 0;
  let ropePath = '';
  if (rope) {
    const x1 = (rope.x + rope.w * (states[activeId]?.show ?? 1) + 3) * view.s + view.x;
    const y1 = (rope.y + rope.h / 2) * view.s + view.y;
    const x2 = PANEL.x;
    const y2 = PANEL.y + PANEL.h / 2;
    ropePath = `M${x1} ${y1}C${x1 + (x2 - x1) * 0.55} ${y1} ${x2 - (x2 - x1) * 0.55} ${y2} ${x2} ${y2}`;
  }
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: `radial-gradient(60% 65% at 90% 0%, color-mix(in oklab, ${C.brand} 20%, ${C.bg}), transparent), radial-gradient(50% 50% at 42% 105%, color-mix(in oklab, ${HUE.blue} 15%, ${C.bg}), transparent), ${C.bg}`,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: 'radial-gradient(circle, rgba(237,245,236,.1) 0 1px, transparent 1.15px)',
          backgroundSize: `${18 * view.s}px ${18 * view.s}px`,
          backgroundPosition: `${view.x}px ${view.y}px`,
        }}
      />
      {ropeOn > 0 && (
        <svg style={{position: 'absolute', inset: 0, overflow: 'visible', opacity: ropeOn}} width="100%" height="100%">
          {[
            [34, 0.04],
            [22, 0.07],
            [11, 0.14],
            [3.5, 1],
          ].map(([w, o]) => (
            <path key={w} d={ropePath} fill="none" stroke={C.text} strokeWidth={w} opacity={o} strokeLinecap="round" />
          ))}
        </svg>
      )}
      <div style={{position: 'absolute', transformOrigin: '0 0', transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`}}>
        <svg style={{position: 'absolute', overflow: 'visible'}} width={1} height={1}>
          {DEFS.filter((d) => d.parent).map((d) => {
            const from = boxes[d.parent as string];
            const to = boxes[d.id];
            const st = states[d.id] ?? defaultState(d.id);
            // Tali tumbuh dari induk ke anak, dan tergulung kembali saat anaknya hilang.
            const grown = Math.max(0, Math.min(1, st.show ?? 1)) * (1 - (st.gone ?? 0));
            // Ikut pantulan induknya, supaya pangkal tali tidak mengintip di sela tombol +.
            const x1 = from.x + (from.w + (d.kind === 'chat' ? 29 : 0)) * (states[d.parent as keyof Copy]?.show ?? 1);
            const y1 = from.y + from.h / 2;
            const y2 = to.y + to.h / 2;
            const mid = (x1 + to.x) / 2;
            return (
              <path
                key={d.id}
                d={`M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${to.x - 3} ${y2}`}
                fill="none"
                stroke={`color-mix(in oklab, ${d.hue} 26%, color-mix(in oklab, ${C.edge} 70%, ${C.bg}))`}
                strokeWidth={1.8}
                pathLength={st.draft || grown === 1 ? undefined : 1}
                strokeDasharray={st.draft ? '5 4' : grown === 1 ? undefined : `${grown} 2`}
                opacity={st.draft ? grown : Math.min(1, grown * 4)}
              />
            );
          })}
        </svg>
        {DEFS.map((d) => (
          <NodeView key={d.id} def={d} box={boxes[d.id]} st={states[d.id] ?? defaultState(d.id)} label={copy[d.id]} frame={frame} />
        ))}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 850,
          top: 500,
          width: 150,
          minHeight: 60,
          boxSizing: 'border-box',
          padding: '12px 13px 14px',
          borderRadius: '4px 5px 10px 4px',
          background: 'linear-gradient(180deg,#f0e1a2,#e2cd7e)',
          color: '#40372a',
          fontSize: 13,
          fontWeight: 600,
          lineHeight: 1.3,
          opacity: note,
          transform: `rotate(2deg) scale(${0.6 + 0.4 * note})`,
          boxShadow: '0 2px 4px rgba(0,0,0,.45), 0 10px 18px -12px rgba(0,0,0,.45)',
        }}
      >
        <div style={{position: 'absolute', left: 52, top: -7, width: 48, height: 15, background: 'rgba(244,238,222,.3)', transform: 'rotate(-2deg)'}} />
        {copy.note}
      </div>
    </div>
  );
};

const defaultState = (id: keyof Copy): NodeState => (id === 'shopNew' || id === 'blogDraft' ? {show: 0} : {});
