import React from 'react';
import {AbsoluteFill} from 'remotion';
import {C, FONT, SHADOW} from '../theme';
import {AppWindow} from '../components/ChatUI';
import {
  CanvasHud,
  ChatNode,
  Edge,
  GRAPH_NODES,
  GraphNode,
  ProjectNode,
  RootNode,
  WORLD,
} from '../components/Graph';
import {Caption, SceneRail} from '../components/Caption';
import {geometry, Format} from '../layout';
import {lerp, progress, riseIn} from '../anim';

const NODE_BY_ID = Object.fromEntries(GRAPH_NODES.map((n) => [n.id, n])) as Record<string, GraphNode>;

const MENU = ['Selesaikan chat', 'Ganti nama', 'Arsipkan chat'];

/** Kursor panah sederhana: cukup untuk menunjukkan aksi, bukan dekorasi. */
const Cursor: React.FC<{x: number; y: number; opacity: number; click: number}> = ({x, y, opacity, click}) => (
  <div
    style={{
      position: 'absolute',
      left: x,
      top: y,
      opacity,
      transform: `scale(${1 - click * 0.12})`,
      filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.55))',
      zIndex: 8,
    }}
  >
    <svg width="17" height="22" viewBox="0 0 17 22" fill="none">
      <path d="M1.5 1.2 15 12.1H8.6l-2.4 7L1.5 1.2Z" fill={C.cream} stroke="#14110d" strokeWidth="1.1" strokeLinejoin="round" />
    </svg>
    {click > 0.05 ? (
      <div
        style={{
          position: 'absolute',
          left: -9,
          top: -9,
          width: 22,
          height: 22,
          borderRadius: 99,
          border: `1.5px solid rgba(229,154,46,${0.7 * (1 - click)})`,
          transform: `scale(${0.5 + click})`,
          opacity: 1 - click,
        }}
      />
    ) : null}
  </div>
);

/**
 * Scene 4 — menutup pekerjaan.
 * Menu klik kanan pada node chat, lalu node berstatus selesai:
 * garis ke induk memudar, hitungan proyek turun.
 */
export const SceneSelesai: React.FC<{frame: number; duration: number; format: Format}> = ({
  frame,
  duration,
  format,
}) => {
  const g = geometry(format);
  const {stage} = g;
  const canvasH = stage.h - 40;

  // Framing: akar + subtree Klinik Sehat + sedikit node lain sebagai konteks.
  const zoom = lerp(frame, [0, duration], [1.48, 1.58]);
  const bounds = {x: 0, y: 78, w: 736, h: 456};
  const camX = stage.w / 2 - (bounds.x + bounds.w / 2) * zoom;
  const camY = canvasH / 2 - (bounds.y + bounds.h / 2) * zoom;

  const cursorP = progress(frame, 8, 30);
  const cursorToItem = progress(frame, 54, 14);
  const cursorX = lerp(cursorToItem, [0, 1], [lerp(cursorP, [0, 1], [700, 620]), 516]);
  const cursorY = lerp(cursorToItem, [0, 1], [lerp(cursorP, [0, 1], [282, 112]), 146]);
  const rightClick = progress(frame, 40, 8);
  const clickItem = progress(frame, 72, 8);
  const menuOpen = progress(frame, 44, 12) * (1 - progress(frame, 80, 10));

  const doneProgress = progress(frame, 82, 22);


  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: stage.x, top: stage.y, width: stage.w, height: stage.h}}>
        <AppWindow width={stage.w} height={stage.h} breadcrumb="Klinik Sehat / Perbaiki tombol simpan struk">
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
            <svg width={WORLD.w} height={WORLD.h} style={{position: 'absolute', overflow: 'visible'}}>
              {GRAPH_NODES.filter((n) => n.parent).map((n) => (
                <Edge
                  key={`e-${n.id}`}
                  parent={NODE_BY_ID[n.parent!]}
                  child={n}
                  draw={1}
                  faded={n.id === 'c-a1' ? doneProgress : 0}
                  opacity={0.9}
                />
              ))}
            </svg>

            {GRAPH_NODES.map((n) => {
              if (n.kind === 'root') return <RootNode key={n.id} node={n} appear={1} />;
              if (n.kind === 'project')
                return (
                  <ProjectNode
                    key={n.id}
                    node={n}
                    appear={1}
                    count={n.id === 'p-a' && doneProgress > 0.55 ? 2 : n.count}
                  />
                );
              return (
                <ChatNode
                  key={n.id}
                  node={n}
                  appear={1}
                  done={n.id === 'c-a1'}
                  doneProgress={n.id === 'c-a1' ? doneProgress : 0}
                  selected={n.id === 'c-a1' && frame > 30 && doneProgress < 0.2}
                />
              );
            })}

            {/* Menu klik kanan. */}
            <div
              style={{
                position: 'absolute',
                left: 500,
                top: 130,
                width: 196,
                borderRadius: 9,
                border: `1px solid ${C.borderStrong}`,
                background: C.panel,
                boxShadow: SHADOW.pop,
                overflow: 'hidden',
                opacity: menuOpen,
                transform: `translateY(${(1 - menuOpen) * -6}px) scale(${0.97 + 0.03 * menuOpen})`,
                transformOrigin: 'top left',
                padding: '4px 0',
                zIndex: 4,
              }}
            >
              {MENU.map((label, i) => {
                const active = i === 0 && clickItem > 0.2;
                return (
                  <div
                    key={label}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '6px 10px',
                      fontSize: 12,
                      fontWeight: 500,
                      color: active ? C.ink : C.inkMuted,
                      background: active ? 'rgba(229,154,46,0.14)' : 'transparent',
                      borderTop: i === 2 ? `1px solid ${C.border}` : 'none',
                      marginTop: i === 2 ? 4 : 0,
                      paddingTop: i === 2 ? 8 : 6,
                    }}
                  >
                    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke={active ? C.amber : C.inkFaint} strokeWidth="1.5">
                      {i === 0 ? <path d="M2 6.4 4.6 9 10 3.4" /> : null}
                      {i === 1 ? <path d="M3 9.5 3.6 7l5-5 1.4 1.4-5 5L3 9.5Z" /> : null}
                      {i === 2 ? <path d="M2 4h8M4.5 4V2.6h3V4M3 4l.5 6h5L9 4" /> : null}
                    </svg>
                    {label}
                  </div>
                );
              })}
            </div>

            <Cursor
              x={cursorX}
              y={cursorY}
              opacity={progress(frame, 6, 12) * (1 - progress(frame, 88, 10))}
              click={Math.max(rightClick * (1 - progress(frame, 48, 6)), clickItem * (1 - progress(frame, 78, 6)))}
            />
          </div>

          <CanvasHud appear={1} />
        </AppWindow>
      </div>

      <div style={{position: 'absolute', left: g.copyX, top: g.copyY, width: g.copyWidth}}>
        <Caption
          frame={frame}
          eyebrow="Progress"
          headline={
            <>
              Tandai selesai.
              <br />
              Lihat sisanya.
            </>
          }
          sub="Status tiap chat jelas: berjalan, belum dibaca, selesai."
          width={g.copyWidth}
          scale={g.copyScale}
        />
      </div>

      <div
        style={{
          position: 'absolute',
          left: g.copyX,
          top: g.copyY + 330,
          ...riseIn(frame, 96, 18),
          opacity: progress(frame, 96, 18),
          fontFamily: FONT.ui,
        }}
      >
        <div style={{display: 'flex', alignItems: 'center', gap: 18}}>
          {[
            {dot: C.amber, label: 'Berjalan'},
            {dot: C.amber, label: 'Belum dibaca'},
            {dot: C.success, label: 'Selesai'},
          ].map((s, i) => (
            <div key={s.label} style={{display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.inkFaint}}>
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 99,
                  background: s.dot,
                  boxShadow: i === 0 ? '0 0 0 3px rgba(229,154,46,0.14)' : 'none',
                }}
              />
              {s.label}
            </div>
          ))}
        </div>
      </div>

      <SceneRail frame={frame} index="04" label="Selesai" width={g.copyWidth} scale={format === 'wide' ? 1 : 1.05} />
    </AbsoluteFill>
  );
};
