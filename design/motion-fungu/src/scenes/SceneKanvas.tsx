import React from 'react';
import {AbsoluteFill} from 'remotion';
import {C, FONT} from '../theme';
import {AppWindow, Bubble, ChatCard, Composer, StreamingLine, ToolRow} from '../components/ChatUI';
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

const APPEAR: Record<string, number> = {
  root: 6,
  'p-a': 16,
  'p-b': 22,
  'p-c': 28,
  'c-a1': 36,
  'c-a2': 42,
  'c-a3': 48,
  'c-b1': 54,
  'c-b2': 59,
  'c-c1': 64,
  'c-c2': 69,
};

/**
 * Scene 2 — kanvas sebagai wajah Fungu.
 * Kamera menyusut saat panel chat terbuka, meniru perilaku aplikasi
 * (kanvas bergeser, bukan tertutup).
 */
export const SceneKanvas: React.FC<{frame: number; duration: number; format: Format}> = ({
  frame,
  duration,
  format,
}) => {
  const g = geometry(format);
  const {stage} = g;
  const canvasH = stage.h - 40;
  const cardW = Math.round(Math.min(stage.w * 0.31, 420));
  const cardH = canvasH - 24;
  const cardScale = format === 'tall' ? 1 : 0.92;

  const fit = Math.min((stage.w - 60) / WORLD.w, (canvasH - 90) / WORLD.h);

  const cardStart = 118;
  const openAmount = progress(frame, cardStart, 26);

  // Saat kartu terbuka, kanvas menyusut ke ruang yang tersisa — bukan tertutup kartu.
  const availW = stage.w - (cardW + 40);
  const openScale = Math.min(fit, availW / WORLD.w);
  const openX = (availW - WORLD.w * openScale) / 2 + 6;

  const scaleIdle = fit * (0.985 + 0.015 * progress(frame, 0, 110));
  const scale = lerp(openAmount, [0, 1], [scaleIdle, openScale]);
  const camX = lerp(openAmount, [0, 1], [(stage.w - WORLD.w * fit) / 2, openX]);
  const camY = (canvasH - WORLD.h * scale) / 2 + 10;


  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: stage.x, top: stage.y, width: stage.w, height: stage.h}}>
        <AppWindow width={stage.w} height={stage.h}>
          {/* Kanvas: grid mengikuti kamera. */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `radial-gradient(circle, ${C.dot} 0 1.1px, transparent 1.2px)`,
              backgroundSize: `${24 * scale}px ${24 * scale}px`,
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
              transform: `translate(${camX}px, ${camY}px) scale(${scale})`,
            }}
          >
            <svg width={WORLD.w} height={WORLD.h} style={{position: 'absolute', overflow: 'visible'}}>
              {GRAPH_NODES.filter((n) => n.parent).map((n) => {
                const parent = NODE_BY_ID[n.parent!];
                const childStart = APPEAR[n.id] ?? 40;
                return (
                  <Edge
                    key={`e-${n.id}`}
                    parent={parent}
                    child={n}
                    draw={progress(frame, childStart + 4, 18)}
                    opacity={0.9}
                  />
                );
              })}
            </svg>

            {GRAPH_NODES.map((n) => {
              const appear = progress(frame, APPEAR[n.id] ?? 40, 16);
              if (n.kind === 'root') return <RootNode key={n.id} node={n} appear={appear} />;
              if (n.kind === 'project')
                return (
                  <ProjectNode
                    key={n.id}
                    node={n}
                    appear={appear}
                    count={n.count}
                  />
                );
              return (
                <ChatNode
                  key={n.id}
                  node={n}
                  appear={appear}
                  selected={n.id === 'c-a1' && progress(frame, 96, 14) > 0.4}
                />
              );
            })}
          </div>

          <CanvasHud appear={progress(frame, 12, 18)} />

          {/* Panel chat mengambang di kanan, seperti di aplikasi. */}
          <div style={{position: 'absolute', right: 12, top: 12, height: cardH, display: 'flex'}}>
            <ChatCard
              width={cardW}
              height={cardH}
              title="Perbaiki tombol simpan struk"
              model="Claude Max"
              appear={progress(frame, cardStart + 6, 20)}
              scale={cardScale}
              composer={
                <Composer
                  frame={frame}
                  typed=""
                  model="Claude Max"
                  focusRing={0.5 + 0.5 * Math.sin(frame / 26)}
                  sendActive={0}
                  scale={cardScale}
                />
              }
            >
              <Bubble role="user" appear={progress(frame, cardStart + 24, 14)} scale={cardScale}>
                Tombol simpan tidak reaktif setelah upload struk.
              </Bubble>
              <Bubble role="assistant" appear={progress(frame, cardStart + 34, 14)} scale={cardScale}>
                Saya cek handler submit-nya dulu.
              </Bubble>
              <ToolRow
                label="Membaca"
                detail="src/struk/FormStruk.tsx"
                state={frame > cardStart + 66 ? 'done' : 'running'}
                appear={progress(frame, cardStart + 44, 12)}
                scale={cardScale}
              />
              <StreamingLine
                frame={frame}
                appear={progress(frame, cardStart + 62, 22)}
                text="Ketemu: tombol di-disable sebelum upload selesai."
                scale={cardScale}
              />
              <ToolRow
                label="Menjalankan"
                detail="pnpm test:struk"
                state={frame > cardStart + 88 ? 'done' : 'running'}
                appear={progress(frame, cardStart + 68, 12)}
                scale={cardScale}
              />
            </ChatCard>
          </div>
        </AppWindow>
      </div>

      <div style={{position: 'absolute', left: g.copyX, top: g.copyY, width: g.copyWidth}}>
        <Caption
          frame={frame}
          eyebrow="Kanvas"
          headline={
            <>
              Semua proyek,
              <br />
              satu peta.
            </>
          }
          sub="Node proyek dan chat terlihat — bukan tenggelam di daftar."
          width={g.copyWidth}
          scale={g.copyScale}
        />
      </div>

      <div
        style={{
          position: 'absolute',
          left: g.copyX,
          top: g.copyY + 286,
          ...riseIn(frame, 70, 18),
        }}
      >
        <div style={{display: 'flex', alignItems: 'center', gap: 10, fontFamily: FONT.ui}}>
          <div style={{display: 'flex', gap: 4}}>
            {[C.root, C.project, C.chat].map((color) => (
              <span
                key={color}
                style={{width: 14, height: 3, borderRadius: 2, background: color, opacity: 0.9}}
              />
            ))}
          </div>
          <span style={{fontSize: 12, letterSpacing: '0.04em', color: C.inkFaint}}>
            akar · proyek · chat
          </span>
        </div>
      </div>

      <SceneRail frame={frame} index="02" label="Kanvas" width={g.copyWidth} scale={format === 'wide' ? 1 : 1.05} />
    </AbsoluteFill>
  );
};
