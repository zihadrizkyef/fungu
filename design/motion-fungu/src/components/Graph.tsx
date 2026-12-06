import React from 'react';
import {useCurrentFrame} from 'remotion';
import {C, FONT, SHADOW} from '../theme';
import {clamp01} from '../anim';

export type NodeKind = 'root' | 'project' | 'chat' | 'draft';

export type GraphNode = {
  id: string;
  kind: NodeKind;
  x: number;
  y: number;
  title: string;
  sub?: string;
  count?: number;
  unread?: boolean;
  parent?: string;
};

export const NODE_SIZE: Record<NodeKind, {w: number; h: number}> = {
  root: {w: 176, h: 56},
  project: {w: 170, h: 48},
  chat: {w: 236, h: 44},
  draft: {w: 236, h: 44},
};

/** Tata letak dunia kanvas (satuan px aplikasi, kamera yang memperbesar). */
export const GRAPH_NODES: GraphNode[] = [
  {id: 'root', kind: 'root', x: 20, y: 272, title: 'Semua proyek', sub: '7 chat fokus'},

  {id: 'p-a', kind: 'project', x: 250, y: 144, title: 'Klinik Sehat', count: 3, parent: 'root'},
  {id: 'c-a1', kind: 'chat', x: 460, y: 96, title: 'Perbaiki tombol simpan struk', parent: 'p-a'},
  {id: 'c-a2', kind: 'chat', x: 460, y: 146, title: 'Form pendaftaran pasien baru', parent: 'p-a', unread: true},
  {id: 'c-a3', kind: 'chat', x: 460, y: 196, title: 'Revisi jadwal dokter', parent: 'p-a'},

  {id: 'p-b', kind: 'project', x: 250, y: 315, title: 'Toko Roti Arum', count: 2, parent: 'root'},
  {id: 'c-b1', kind: 'chat', x: 460, y: 292, title: 'Rangkuman pesanan minggu ini', parent: 'p-b'},
  {id: 'c-b2', kind: 'chat', x: 460, y: 342, title: 'Foto produk baru untuk katalog', parent: 'p-b'},

  {id: 'p-c', kind: 'project', x: 250, y: 481, title: 'Portofolio', count: 2, parent: 'root'},
  {id: 'c-c1', kind: 'chat', x: 460, y: 458, title: 'Tulis studi kasus Klinik Sehat', parent: 'p-c'},
  {id: 'c-c2', kind: 'chat', x: 460, y: 508, title: 'Perbaiki layout halaman proyek', parent: 'p-c'},
];

/** Node draf hanya hidup selama scene draf. */
export const DRAFT_NODE: GraphNode = {
  id: 'draft-1',
  kind: 'draft',
  x: 460,
  y: 196,
  title: 'Rapikan onboarding minggu depan',
  parent: 'p-a',
};

export const WORLD = {w: 720, h: 584};

export type NodeVisual = {
  appear?: number;
  /** 0..1 — kartu solid brand (terpilih / chat yang dibuka). */
  selected?: number;
  /** 0..1 — "Nanti": putus-putus + redup 0.32. */
  later?: number;
  /** 0..1 — draf: putus-putus + redup 0.6. */
  draft?: number;
  /** 0..1 — pita cahaya berjalan. */
  running?: number;
  /** 0..1 — node menghilang (Selesai). */
  exit?: number;
  /** Redup karena proyek lain yang disorot. */
  dim?: number;
};

const FX = {
  brand: C.amber,
  brandInk: '#241a0b',
  baseShadow: '0 1px 2px rgba(0, 0, 0, 0.18)',
};

const mix = (a: string, b: string, p: number) => `color-mix(in srgb, ${a} ${Math.round(p * 100)}%, ${b})`;

const nodeColor = (kind: NodeKind) =>
  kind === 'root' ? C.root : kind === 'project' ? C.project : C.chat;

const nodeFill = (kind: NodeKind) =>
  kind === 'root' ? C.rootFill : kind === 'project' ? C.projectFill : C.chatFill;

/**
 * Gaya node mengikuti canvas.css Fungu:
 * terpilih = kartu solid brand, Nanti = putus-putus + 0.32, draf = putus-putus + 0.6,
 * Selesai = node keluar (skala turun + memudar).
 */
function visualStyle(kind: NodeKind, v: NodeVisual): React.CSSProperties {
  const appearRaw = v.appear ?? 1;
  const appear = clamp01(appearRaw);
  const sel = clamp01(v.selected ?? 0);
  const later = clamp01(v.later ?? 0) * (1 - sel);
  const draft = clamp01(v.draft ?? 0) * (1 - sel);
  const exit = clamp01(v.exit ?? 0);
  const dim = clamp01(v.dim ?? 0);

  const opacity = appear * (1 - 0.68 * later) * (1 - 0.4 * draft) * (1 - exit) * (1 - 0.66 * dim);
  const dashed = later > 0.02 || draft > 0.02;

  return {
    opacity,
    borderStyle: dashed ? 'dashed' : 'solid',
    borderColor: mix(FX.brand, nodeColor(kind), sel),
    background: sel > 0.01 ? mix(FX.brand, nodeFill(kind), sel) : nodeFill(kind),
    color: mix(FX.brandInk, C.ink, sel),
    boxShadow: sel > 0.01 ? `0 6px 22px rgba(229, 154, 46, ${0.34 * sel}), ${FX.baseShadow}` : FX.baseShadow,
    transform: `translateY(${(1 - appear) * 12}px) scale(${(0.92 + 0.08 * appearRaw) * (1 - 0.18 * exit)})`,
    filter: exit > 0.01 ? `blur(${1.4 * exit}px)` : undefined,
  };
}

const Shell: React.FC<{
  node: GraphNode;
  visual: NodeVisual;
  children: React.ReactNode;
  sweep?: React.ReactNode;
}> = ({node, visual, children, sweep}) => {
  const size = NODE_SIZE[node.kind];
  const isRoot = node.kind === 'root';
  return (
    <div
      style={{
        position: 'absolute',
        left: node.x,
        top: node.y,
        width: size.w,
        height: size.h,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: isRoot ? 'column' : 'row',
        alignItems: isRoot ? 'flex-start' : 'center',
        justifyContent: isRoot ? 'center' : 'flex-start',
        gap: isRoot ? 1 : 7,
        padding: isRoot ? '0 12px' : '0 10px',
        border: `2px solid ${nodeColor(node.kind)}`,
        borderRadius: 7,
        fontFamily: FONT.ui,
        overflow: 'visible',
        zIndex: visual.selected && visual.selected > 0.4 ? 3 : 1,
        ...visualStyle(node.kind, visual),
      }}
    >
      {children}
      {sweep}
    </div>
  );
};

/**
 * Pita cahaya node berjalan: empat rect pathLength=100 dengan dashoffset turun 100 per 2 dtk,
 * persis keyframes fungu-canvas-sweep-1..4 di canvas.css.
 */
export const RunningSweep: React.FC<{width: number; height: number; selected?: number; strength?: number}> = ({
  width,
  height,
  selected = 0,
  strength = 1,
}) => {
  const frame = useCurrentFrame();
  const CYCLE = 60;
  const t = (frame % CYCLE) / CYCLE;
  const ink = selected > 0.5 ? '#ffd479' : C.amber;
  const layers = [
    {dash: '25 75', from: 112.5, to: 12.5, opacity: 1},
    {dash: '29 71', from: 114.5, to: 14.5, opacity: 0.5},
    {dash: '33 67', from: 116.5, to: 16.5, opacity: 0.25},
    {dash: '38 62', from: 119, to: 19, opacity: 0.12},
  ];
  return (
    <svg
      width={width + 4}
      height={height + 4}
      style={{
        position: 'absolute',
        left: -3,
        top: -3,
        overflow: 'visible',
        pointerEvents: 'none',
        opacity: strength,
        filter:
          selected > 0.5
            ? 'drop-shadow(0 0 3px #ffc35c) drop-shadow(0 0 12px rgba(255,170,50,0.75)) drop-shadow(0 0 22px rgba(255,150,30,0.4))'
            : 'drop-shadow(0 0 4px rgba(229,154,46,0.9))',
      }}
    >
      {layers.map((layer) => (
        <rect
          key={layer.dash}
          x="2"
          y="2"
          width={width}
          height={height}
          rx="6"
          fill="none"
          stroke={ink}
          strokeWidth="2"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={layer.dash}
          strokeDashoffset={layer.from + (layer.to - layer.from) * t}
          opacity={layer.opacity}
        />
      ))}
    </svg>
  );
};

export const ChatNode: React.FC<{node: GraphNode; visual: NodeVisual}> = ({node, visual}) => {
  const size = NODE_SIZE.chat;
  const running = (visual.running ?? 0) > 0.01;
  return (
    <Shell
      node={node}
      visual={visual}
      sweep={
        running ? (
          <RunningSweep
            width={size.w}
            height={size.h}
            selected={visual.selected}
            strength={visual.running}
          />
        ) : null
      }
    >
      <div
        style={{
          flex: 1,
          minWidth: 0,
          overflow: 'hidden',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          fontSize: 12.4,
          fontWeight: 600,
          lineHeight: 1.22,
          color: 'inherit',
        }}
      >
        {node.title}
      </div>
      {node.unread ? (
        <div
          style={{
            position: 'absolute',
            top: 6,
            right: 6,
            width: 5,
            height: 5,
            borderRadius: 99,
            background: (visual.selected ?? 0) > 0.5 ? FX.brandInk : C.amber,
          }}
        />
      ) : null}
    </Shell>
  );
};

export const DraftNode: React.FC<{node: GraphNode; visual: NodeVisual}> = ({node, visual}) => (
  <Shell node={node} visual={{...visual, draft: visual.draft ?? 1}}>
    <div
      style={{
        flex: 1,
        minWidth: 0,
        overflow: 'hidden',
        display: '-webkit-box',
        WebkitLineClamp: 2,
        WebkitBoxOrient: 'vertical',
        fontSize: 12.4,
        fontWeight: 600,
        lineHeight: 1.22,
        color: 'inherit',
      }}
    >
      {node.title}
    </div>
  </Shell>
);

export const ProjectNode: React.FC<{
  node: GraphNode;
  visual: NodeVisual;
  count?: number;
  countPop?: number;
}> = ({node, visual, count, countPop = 0}) => (
  <Shell node={node} visual={visual}>
    <div
      style={{
        flex: 1,
        minWidth: 0,
        overflow: 'hidden',
        whiteSpace: 'nowrap',
        textOverflow: 'ellipsis',
        fontSize: 13,
        fontWeight: 620,
        color: 'inherit',
      }}
    >
      {node.title}
    </div>
    {count !== undefined ? (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          flex: 'none',
          marginLeft: 'auto',
          padding: '2px 5px',
          borderRadius: 99,
          background: 'rgba(250,247,242,0.08)',
          color: (visual.selected ?? 0) > 0.5 ? 'rgba(36,26,11,0.6)' : C.inkFaint,
          fontSize: 10,
          lineHeight: 1,
          transform: `scale(${1 + 0.4 * countPop})`,
        }}
      >
        <span>{count}</span>
        <svg width="9" height="9" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 6l4 4 4-4" />
        </svg>
      </div>
    ) : null}
  </Shell>
);

export const RootNode: React.FC<{node: GraphNode; visual: NodeVisual}> = ({node, visual}) => (
  <Shell node={node} visual={visual}>
    <div style={{fontSize: 14, fontWeight: 650, lineHeight: 1.15, color: 'inherit'}}>{node.title}</div>
    {node.sub ? (
      <div style={{fontSize: 10, lineHeight: 1.2, color: 'rgba(236,231,223,0.55)', marginTop: 1}}>
        {node.sub}
      </div>
    ) : null}
  </Shell>
);

/** Garis relasi: bezier dari tepi kanan induk ke tepi kiri anak. */
export const Edge: React.FC<{
  parent: GraphNode;
  child: GraphNode;
  draw?: number;
  /** 0..1 — garis putus-putus (Nanti / draf). */
  dashed?: number;
  /** 0..1 — garis menghilang bersama node. */
  faded?: number;
  dim?: number;
}> = ({parent, child, draw = 1, dashed = 0, faded = 0, dim = 0}) => {
  const ps = NODE_SIZE[parent.kind];
  const cs = NODE_SIZE[child.kind];
  const x1 = parent.x + ps.w;
  const y1 = parent.y + ps.h / 2;
  const x2 = child.x;
  const y2 = child.y + cs.h / 2;
  const dx = Math.max(28, (x2 - x1) * 0.5);
  const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
  const isDashed = dashed > 0.02;

  return (
    <path
      d={d}
      fill="none"
      stroke={C.edge}
      strokeWidth={1.6}
      pathLength={1}
      strokeDasharray={isDashed ? '0.035 0.028' : 1}
      strokeDashoffset={isDashed ? 0 : 1 - draw + faded}
      opacity={(1 - faded) * (1 - 0.75 * dim) * (isDashed ? 0.45 : 0.9)}
      strokeLinecap="round"
    />
  );
};

/** HUD kanvas: chrome mengambang Fungu. */
export const CanvasHud: React.FC<{appear: number; scale?: number}> = ({appear, scale = 1}) => (
  <div
    style={{
      position: 'absolute',
      left: 18,
      top: 16,
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      opacity: appear,
      transform: `translateY(${(1 - appear) * -8}px)`,
      fontFamily: FONT.ui,
    }}
  >
    {['Chat baru', 'Cari', 'Proyek baru', 'Fokus'].map((label, i) => (
      <div
        key={label}
        style={{
          height: 26 * scale,
          padding: `0 ${10 * scale}px`,
          borderRadius: 7,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          fontSize: 11.5 * scale,
          fontWeight: 500,
          color: i === 0 ? C.ink : C.inkMuted,
          background: i === 0 ? C.amberSoft : 'rgba(250,247,242,0.05)',
          border: `1px solid ${i === 0 ? 'rgba(229,154,46,0.28)' : C.border}`,
        }}
      >
        {i === 0 ? (
          <svg width={11 * scale} height={11 * scale} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            <path d="M8 3v10M3 8h10" />
          </svg>
        ) : null}
        {label}
      </div>
    ))}
  </div>
);

/** Ikon menu kanvas (lucide set yang dipakai aplikasi). */
export const MenuIcon: React.FC<{name: 'check' | 'clock' | 'pencil' | 'archive' | 'play' | 'trash'; color: string}> = ({
  name,
  color,
}) => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {name === 'check' ? <path d="M20 6 9 17l-5-5" /> : null}
    {name === 'clock' ? <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l2.5 2" /></> : null}
    {name === 'pencil' ? <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /> : null}
    {name === 'archive' ? <><path d="M3 6h18v4H3zM5 10v9h14v-9M10 14h4" /></> : null}
    {name === 'play' ? <path d="M7 4l13 8-13 8V4Z" /> : null}
    {name === 'trash' ? <path d="M3 6h18M8 6V3h8v3M6 6l1 15h10l1-15" /> : null}
  </svg>
);

export type MenuItem = {label: string; icon: 'check' | 'clock' | 'pencil' | 'archive' | 'play' | 'trash'};

/** Menu klik kanan node chat / draf, 196 px seperti MENU_WIDTH_PX di aplikasi. */
export const NodeMenu: React.FC<{
  x: number;
  y: number;
  open: number;
  items: MenuItem[];
  highlight: number;
  width?: number;
  scale?: number;
}> = ({x, y, open, items, highlight, width = 196, scale = 1}) => {
  if (open <= 0.001) {
    return null;
  }
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width,
        borderRadius: 9,
        border: `1px solid ${C.borderStrong}`,
        background: C.panel,
        boxShadow: SHADOW.pop,
        overflow: 'hidden',
        padding: '4px 0',
        opacity: open,
        transform: `translateY(${(1 - open) * -6}px) scale(${0.94 + 0.06 * open})`,
        transformOrigin: 'top left',
        zIndex: 6,
        fontFamily: FONT.ui,
      }}
    >
      {items.map((item, i) => {
        const active = i === highlight;
        const separated = item.icon === 'archive' || item.icon === 'trash';
        return (
          <div
            key={item.label}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: `${6 * scale}px ${10 * scale}px`,
              marginTop: separated ? 4 * scale : 0,
              paddingTop: separated ? 8 * scale : 6 * scale,
              borderTop: separated ? `1px solid ${C.border}` : 'none',
              fontSize: 12 * scale,
              fontWeight: 500,
              color: active ? C.ink : C.inkMuted,
              background: active ? 'rgba(229,154,46,0.14)' : 'transparent',
            }}
          >
            <MenuIcon name={item.icon} color={active ? C.amber : C.inkFaint} />
            {item.label}
          </div>
        );
      })}
    </div>
  );
};
