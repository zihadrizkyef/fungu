import React from 'react';
import {AbsoluteFill} from 'remotion';
import {C} from '../theme';
import {AppWindow, Bubble, ChatCard, Composer, DiffStat, ModelPicker, PermissionCard, StreamingLine, ToolRow} from '../components/ChatUI';
import {ChatNode, Edge, GRAPH_NODES, GraphNode, ProjectNode, RootNode, WORLD} from '../components/Graph';
import {Caption, SceneRail} from '../components/Caption';
import {geometry, Format} from '../layout';
import {progress, riseIn} from '../anim';

const NODE_BY_ID = Object.fromEntries(GRAPH_NODES.map((n) => [n.id, n])) as Record<string, GraphNode>;

const PROMPT = 'Perbaiki bug simpan struk, lalu tambahkan test-nya.';

/**
 * Scene 3 — langganan Claude di composer.
 * Pilih model dari CLI, tulis prompt, kirim. Kanvas di belakang diredupkan
 * supaya fokus tunggal jatuh pada pemilih model dan respons.
 */
export const SceneClaude: React.FC<{frame: number; duration: number; format: Format}> = ({
  frame,
  duration,
  format,
}) => {
  const g = geometry(format);
  const {stage} = g;
  const canvasH = stage.h - 40;
  const cardW = Math.min(Math.round(stage.w * 0.56), 780);
  const cardH = canvasH - 24;
  const cs = 1.12; // skala isi kartu

  const fit = Math.min((stage.w - 60) / WORLD.w, (canvasH - 90) / WORLD.h);

  const cardIn = progress(frame, 0, 18);
  const pickerOpen = progress(frame, 26, 14) * (1 - progress(frame, 62, 10));
  const highlight = frame > 44 ? 0 : 1;
  const picked = frame > 54;

  const typedCount = Math.round(progress(frame, 66, 40) * PROMPT.length);
  const typed = PROMPT.slice(0, typedCount);
  const sendPulse = progress(frame, 108, 6) * (1 - progress(frame, 114, 12));
  const sent = frame >= 114;


  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: stage.x, top: stage.y, width: stage.w, height: stage.h}}>
        <AppWindow width={stage.w} height={stage.h}>
          {/* Kanvas statis dan diredupkan: konteks, bukan subjek. */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              opacity: 0.34,
              backgroundImage: `radial-gradient(circle, ${C.dot} 0 1.1px, transparent 1.2px)`,
              backgroundSize: '24px 24px',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: WORLD.w,
              height: WORLD.h,
              opacity: 0.2,
              transformOrigin: '0 0',
              transform: `translate(${(stage.w - WORLD.w * 0.62) / 2 - 120}px, ${(canvasH - WORLD.h * 0.62) / 2}px) scale(0.62)`,
            }}
          >
            <svg width={WORLD.w} height={WORLD.h} style={{position: 'absolute', overflow: 'visible'}}>
              {GRAPH_NODES.filter((n) => n.parent).map((n) => (
                <Edge key={`e-${n.id}`} parent={NODE_BY_ID[n.parent!]} child={n} draw={1} opacity={0.7} />
              ))}
            </svg>
            {GRAPH_NODES.map((n) => {
              if (n.kind === 'root') return <RootNode key={n.id} node={n} appear={1} />;
              if (n.kind === 'project') return <ProjectNode key={n.id} node={n} appear={1} count={n.count} />;
              return <ChatNode key={n.id} node={n} appear={1} />;
            })}
          </div>

          <div style={{position: 'absolute', right: 12, top: 12, height: cardH, display: 'flex'}}>
            <ChatCard
              width={cardW}
              height={cardH}
              title="Perbaiki bug simpan struk"
              model={picked ? 'Claude Opus 4.8' : 'Model'}
              appear={cardIn}
              scale={cs}
              composer={
                <Composer
                  frame={frame}
                  typed={sent ? '' : typed}
                  showCaret={!sent}
                  model={picked ? 'Claude Opus 4.8' : 'Pilih model'}
                  focusRing={picked ? 0.6 : 0.15}
                  sendActive={typedCount > 8 ? 1 : 0}
                  scale={cs}
                  placeholder="Tulis instruksi…"
                  picker={
                    <ModelPicker
                      frame={frame}
                      open={pickerOpen}
                      highlight={highlight}
                      scale={cs}
                      width={cardW - 40}
                    />
                  }
                />
              }
            >
              {/* Riwayat dari scene sebelumnya: chat yang sama, bukan percakapan baru. */}
              <Bubble role="user" appear={progress(frame, 6, 12)} scale={cs}>
                Tombol simpan tidak reaktif setelah upload struk.
              </Bubble>
              <Bubble role="assistant" appear={progress(frame, 14, 12)} scale={cs}>
                Saya cek handler submit-nya dulu.
              </Bubble>
              <ToolRow
                label="Membaca"
                detail="src/struk/FormStruk.tsx"
                state="done"
                appear={progress(frame, 22, 12)}
                scale={cs}
              />
              <Bubble role="assistant" appear={progress(frame, 32, 14)} scale={cs}>
                Ketemu: tombol di-disable sebelum upload selesai.
              </Bubble>

              {sent ? (
                <>
                  <Bubble role="user" appear={progress(frame, 116, 12)} scale={cs}>
                    {PROMPT}
                  </Bubble>
                  <Bubble role="assistant" appear={progress(frame, 126, 12)} scale={cs}>
                    Saya mulai dari handler submit-nya.
                  </Bubble>
                  <PermissionCard
                    appear={progress(frame, 138, 14)}
                    path="src/struk/FormStruk.tsx"
                    approve={progress(frame, 154, 8)}
                    scale={cs}
                  />
                  <ToolRow
                    label="Mengubah"
                    detail="FormStruk.tsx · 12 baris"
                    state={frame > 182 ? 'done' : 'running'}
                    appear={progress(frame, 166, 12)}
                    scale={cs}
                  />
                  <DiffStat appear={progress(frame, 178, 14)} scale={cs} />
                  <StreamingLine
                    frame={frame}
                    appear={progress(frame, 186, 22)}
                    text="Beres. Deploy ulang, lalu test baru menutupi kasus klik ganda."
                    scale={cs}
                  />
                  <ToolRow
                    label="Menjalankan"
                    detail="pnpm test:struk"
                    state={frame > 212 ? 'done' : 'running'}
                    appear={progress(frame, 198, 12)}
                    scale={cs}
                  />
                </>
              ) : null}
            </ChatCard>
          </div>
        </AppWindow>
      </div>

      <div style={{position: 'absolute', left: g.copyX, top: g.copyY, width: g.copyWidth}}>
        <Caption
          frame={frame}
          eyebrow="Langganan Claude"
          headline={
            <>
              Bawa langganan
              <br />
              Claude-mu.
            </>
          }
          sub="Tanpa API key. Fungu menjalankan Claude CLI yang sudah login di komputermu."
          width={g.copyWidth}
          scale={g.copyScale}
        />
      </div>

      <div
        style={{
          position: 'absolute',
          left: g.copyX,
          top: g.copyY + 334,
          ...riseIn(frame, 66, 18),
        }}
      >
        <div style={{display: 'flex', flexDirection: 'column', gap: 10, fontFamily: "'Inter', sans-serif"}}>
          {['Login sekali lewat Claude CLI', 'Model mengikuti akunmu', 'Kuota tetap milik langgananmu'].map((line, i) => (
            <div
              key={line}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 9,
                fontSize: 13.5,
                color: C.inkMuted,
                opacity: progress(frame, 70 + i * 5, 14),
              }}
            >
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                <path d="M2 6.4 4.6 9 10 3.4" stroke={C.amber} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {line}
            </div>
          ))}
        </div>
      </div>

      <SceneRail frame={frame} index="03" label="Claude" width={g.copyWidth} scale={format === 'wide' ? 1 : 1.05} />
    </AbsoluteFill>
  );
};
