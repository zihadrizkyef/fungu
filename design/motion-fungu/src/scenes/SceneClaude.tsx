import React from 'react';
import {AbsoluteFill} from 'remotion';
import {C} from '../theme';
import {AppWindow} from '../components/AppShell';
import {Bubble, ChatCard, Composer, ModelPicker, StreamingLine, ToolRow} from '../components/ChatUI';
import {Caption, SceneRail} from '../components/Caption';
import {geometry, Format} from '../layout';
import {progress} from '../anim';

const PROMPT = 'Tambahkan test untuk tombol simpan.';

/**
 * Scene pendek: mesinnya langganan Claude.
 * Tidak mengulang cerita peta; hanya menunjukkan pemilih model dan satu giliran kerja.
 */
export const SceneClaude: React.FC<{frame: number; duration: number; format: Format}> = ({
  frame,
  format,
}) => {
  const g = geometry(format);
  const stage = g.stage;
  const canvasH = stage.h - 40;
  const cardW = Math.round(stage.w * 0.66);
  const cs = 1.2;

  const cardIn = progress(frame, 0, 16);
  const pickerOpen = progress(frame, 14, 12) * (1 - progress(frame, 40, 10));
  const picked = frame > 30;
  const typed = PROMPT.slice(0, Math.round(progress(frame, 44, 26) * PROMPT.length));
  const sent = frame >= 74;

  return (
    <AbsoluteFill>
      <div style={{position: 'absolute', left: stage.x, top: stage.y, width: stage.w, height: stage.h}}>
        <AppWindow width={stage.w} height={stage.h} breadcrumb="Klinik Sehat / Perbaiki tombol simpan struk">
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `radial-gradient(circle, ${C.dot} 0 1.1px, transparent 1.2px)`,
              backgroundSize: '26px 26px',
              opacity: 0.6,
            }}
          />
          <div
            style={{
              position: 'absolute',
              right: 12,
              top: 12,
              height: canvasH - 24,
              display: 'flex',
            }}
          >
            <ChatCard
              width={cardW}
              height={canvasH - 24}
              title="Perbaiki tombol simpan struk"
              model={picked ? 'Claude Opus 4.8' : 'Model'}
              appear={cardIn}
              scale={cs}
              composer={
                <Composer
                  frame={frame}
                  typed={sent ? '' : typed}
                  showCaret={!sent}
                  model={picked ? 'Claude Opus 4.8' : 'Pilih model'}
                  focusRing={picked ? 0.7 : 0.2}
                  sendActive={typed.length > 8 ? 1 : 0}
                  scale={cs}
                  placeholder="Tulis instruksi…"
                  picker={
                    <ModelPicker
                      frame={frame}
                      open={pickerOpen}
                      highlight={frame > 26 ? 0 : 1}
                      scale={cs}
                      width={cardW - 46}
                    />
                  }
                />
              }
            >
              <Bubble role="user" appear={progress(frame, 6, 12)} scale={cs}>
                Tombol simpan tidak reaktif setelah upload struk.
              </Bubble>
              <Bubble role="assistant" appear={progress(frame, 14, 12)} scale={cs}>
                Saya cek handler submit-nya dulu.
              </Bubble>
              {sent ? (
                <>
                  <Bubble role="user" appear={progress(frame, 76, 12)} scale={cs}>
                    {PROMPT}
                  </Bubble>
                  <Bubble role="assistant" appear={progress(frame, 86, 12)} scale={cs}>
                    Siap. Saya jalankan test-nya sekarang.
                  </Bubble>
                  <ToolRow
                    label="Menjalankan"
                    detail="pnpm test:struk"
                    state={frame > 112 ? 'done' : 'running'}
                    appear={progress(frame, 96, 12)}
                    scale={cs}
                  />
                  <StreamingLine
                    frame={frame}
                    appear={progress(frame, 104, 20)}
                    text="Beres: test baru menutupi kasus klik ganda."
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
              Mesinnya?
              <br />
              Langgananmu.
            </>
          }
          sub="Pilih model dari akunmu sendiri. Tanpa API key."
          width={g.copyWidth}
          scale={g.copyScale}
        />
      </div>

      <SceneRail
        frame={frame}
        index="03"
        label="Langganan Claude"
        width={g.copyWidth}
        scale={format === 'wide' ? 1 : 1.05}
      />
    </AbsoluteFill>
  );
};
