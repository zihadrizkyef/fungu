import React from 'react';
import {C, FONT, SHADOW} from '../theme';

export type NodeKind = 'root' | 'project' | 'chat';
export type NodeStatus = 'idle' | 'running' | 'unread' | 'done';

export type GraphNode = {
  id: string;
  kind: NodeKind;
  x: number;
  y: number;
  title: string;
  sub?: string;
  count?: number;
  status?: NodeStatus;
  parent?: string;
};

export const NODE_SIZE: Record<NodeKind, {w: number; h: number}> = {
  root: {w: 176, h: 56},
  project: {w: 170, h: 48},
  chat: {w: 236, h: 44},
};

export const GRAPH_NODES: GraphNode[] = [
  {id: 'root', kind: 'root', x: 20, y: 272, title: 'Semua proyek', sub: '7 chat fokus'},

  {id: 'p-a', kind: 'project', x: 250, y: 144, title: 'Klinik Sehat', count: 3, parent: 'root'},
  {id: 'c-a1', kind: 'chat', x: 460, y: 96, title: 'Perbaiki tombol simpan struk', parent: 'p-a', status: 'running'},
  {id: 'c-a2', kind: 'chat', x: 460, y: 146, title: 'Form pendaftaran pasien baru', parent: 'p-a', status: 'unread'},
  {id: 'c-a3', kind: 'chat', x: 460, y: 196, title: 'Revisi jadwal dokter', parent: 'p-a'},

  {id: 'p-b', kind: 'project', x: 250, y: 315, title: 'Toko Roti Arum', count: 2, parent: 'root'},
  {id: 'c-b1', kind: 'chat', x: 460, y: 292, title: 'Rangkuman pesanan minggu ini', parent: 'p-b'},
  {id: 'c-b2', kind: 'chat', x: 460, y: 342, title: 'Foto produk baru untuk katalog', parent: 'p-b'},

  {id: 'p-c', kind: 'project', x: 250, y: 481, title: 'Portofolio', count: 2, parent: 'root'},
  {id: 'c-c1', kind: 'chat', x: 460, y: 458, title: 'Tulis studi kasus Klinik Sehat', parent: 'p-c'},
  {id: 'c-c2', kind: 'chat', x: 460, y: 508, title: 'Perbaiki layout halaman proyek', parent: 'p-c'},
];

export const WORLD = {w: 720, h: 584};

const statusColor = (s?: NodeStatus) => (s === 'unread' || s === 'running' ? C.amber : C.inkFaint);

const NodeShell: React.FC<{
  node: GraphNode;
  /** 0..1 progres muncul. */
  appear: number;
  selected?: boolean;
  done?: boolean;
  doneProgress?: number;
  opacity?: number;
  scale?: number;
  children?: React.ReactNode;
}> = ({node, appear, selected = false, done = false, doneProgress = 0, opacity = 1, scale = 1, children}) => {
  const size = NODE_SIZE[node.kind];
  const isRoot = node.kind === 'root';
  const borderColor = done
    ? `rgba(250,247,242,${0.18 + 0.12 * (1 - doneProgress)})`
    : node.kind === 'root'
      ? C.root
      : node.kind === 'project'
        ? C.project
        : C.chat;
  const fill = node.kind === 'root' ? C.rootFill : node.kind === 'project' ? C.projectFill : C.chatFill;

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
        border: `2px solid ${borderColor}`,
        borderRadius: 7,
        background: fill,
        boxShadow: selected ? `0 0 0 3px rgba(229,154,46,0.22), 0 4px 16px rgba(0,0,0,0.42)` : SHADOW.node,
        opacity: appear * opacity * (1 - 0.55 * doneProgress),
        transform: `translateY(${(1 - appear) * 10}px) scale(${(0.94 + 0.06 * appear) * scale})`,
        filter: done ? `grayscale(${0.7 * doneProgress})` : undefined,
        fontFamily: FONT.ui,
        overflow: 'hidden',
      }}
    >
      {children}
    </div>
  );
};

/** Node chat dengan status: berjalan, belum dibaca, atau selesai. */
export const ChatNode: React.FC<{
  node: GraphNode;
  appear: number;
  selected?: boolean;
  done?: boolean;
  doneProgress?: number;
  opacity?: number;
}> = ({node, appear, selected, done, doneProgress = 0, opacity = 1}) => {
  const running = node.status === 'running' && !done;
  const unread = node.status === 'unread' && !done;
  return (
    <NodeShell
      node={node}
      appear={appear}
      selected={selected}
      done={done}
      doneProgress={doneProgress}
      opacity={opacity}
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
          color: done ? C.inkFaint : C.ink,
          textDecoration: done ? `line-through rgba(236,231,223,${0.35})` : undefined,
        }}
      >
        {node.title}
      </div>
      {running ? (
        <div
          style={{
            width: 7,
            height: 7,
            flex: 'none',
            borderRadius: 99,
            background: C.amber,
            boxShadow: '0 0 0 3px rgba(229,154,46,0.18)',
          }}
        />
      ) : null}
      {unread ? (
        <div
          style={{
            position: 'absolute',
            top: 6,
            right: 6,
            width: 5,
            height: 5,
            borderRadius: 99,
            background: C.amber,
          }}
        />
      ) : null}
      {done && doneProgress > 0.4 ? (
        <div
          style={{
            width: 14,
            height: 14,
            flex: 'none',
            borderRadius: 99,
            background: C.success,
            display: 'grid',
            placeItems: 'center',
            opacity: doneProgress,
            transform: `scale(${0.6 + 0.4 * doneProgress})`,
          }}
        >
          <svg width="8" height="8" viewBox="0 0 10 10" fill="none">
            <path d="M1.6 5.2 4 7.4 8.4 2.6" stroke="#14110d" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      ) : null}
    </NodeShell>
  );
};

/** Node proyek: nama + jumlah chat fokus. */
export const ProjectNode: React.FC<{
  node: GraphNode;
  appear: number;
  selected?: boolean;
  count?: number;
  showCount?: number;
  /** 0..1 untuk animasi angka turun saat satu chat diselesaikan. */
  opacity?: number;
}> = ({node, appear, selected, count, showCount = 1, opacity = 1}) => (
  <NodeShell node={node} appear={appear} selected={selected} opacity={opacity}>
    <div
      style={{
        flex: 1,
        minWidth: 0,
        overflow: 'hidden',
        whiteSpace: 'nowrap',
        textOverflow: 'ellipsis',
        fontSize: 13,
        fontWeight: 620,
        color: C.ink,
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
          background: 'color-mix(in srgb, #faf7f2 8%, transparent)',
          color: C.inkFaint,
          fontSize: 10,
          lineHeight: 1,
          opacity: showCount,
        }}
      >
        <span>{count}</span>
        <svg width="9" height="9" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M4 6l4 4 4-4" />
        </svg>
      </div>
    ) : null}
  </NodeShell>
);

export const RootNode: React.FC<{node: GraphNode; appear: number; opacity?: number}> = ({
  node,
  appear,
  opacity = 1,
}) => (
  <NodeShell node={node} appear={appear} opacity={opacity}>
    <div style={{fontSize: 14, fontWeight: 650, lineHeight: 1.15, color: C.ink}}>{node.title}</div>
    {node.sub ? <div style={{fontSize: 10, lineHeight: 1.2, color: C.inkFaint, marginTop: 1}}>{node.sub}</div> : null}
  </NodeShell>
);

/** Garis relasi: bezier halus dari tepi kanan induk ke tepi kiri anak. */
export const Edge: React.FC<{
  parent: GraphNode;
  child: GraphNode;
  draw: number;
  opacity?: number;
  faded?: number;
}> = ({parent, child, draw, opacity = 1, faded = 0}) => {
  const ps = NODE_SIZE[parent.kind];
  const cs = NODE_SIZE[child.kind];
  const x1 = parent.x + ps.w;
  const y1 = parent.y + ps.h / 2;
  const x2 = child.x;
  const y2 = child.y + cs.h / 2;
  const dx = Math.max(28, (x2 - x1) * 0.5);
  const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

  return (
    <path
      d={d}
      fill="none"
      stroke={C.edge}
      strokeWidth={1.6}
      pathLength={1}
      strokeDasharray={1}
      strokeDashoffset={1 - draw + faded}
      opacity={opacity * (1 - faded)}
      strokeLinecap="round"
    />
  );
};

/** HUD kanvas: chrome mengambang yang selalu ada di Fungu. */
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
          backdropFilter: 'blur(8px)',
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
