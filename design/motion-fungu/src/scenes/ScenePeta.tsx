import React from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import {C, FONT} from '../theme';
import {
  ChatNode,
  DraftNode,
  DRAFT_NODE,
  Edge,
  GRAPH_NODES,
  GraphNode,
  MenuItem,
  NodeMenu,
  NodeVisual,
  ProjectNode,
  RootNode,
  WORLD,
} from '../components/Graph';
import {ChatCard, Composer, Bubble, ToolRow, StreamingLine} from '../components/ChatUI';
import {Stage, CanvasToast} from '../components/Stage';
import {Caption, SceneRail, StatusRail, ChipState} from '../components/Caption';
import {Cursor} from '../components/Cursor';
import {geometry, Format} from '../layout';
import {clamp01, lerp, popSpring, progress} from '../anim';

const BY_ID = Object.fromEntries(GRAPH_NODES.map((n) => [n.id, n])) as Record<string, GraphNode>;

const CHAT_MENU: MenuItem[] = [
  {label: 'Selesaikan chat', icon: 'check'},
  {label: 'Tandai nanti', icon: 'clock'},
  {label: 'Ganti nama', icon: 'pencil'},
  {label: 'Arsipkan chat', icon: 'archive'},
];

const APPEAR: Record<string, number> = {
  root: 2,
  'p-a': 8,
  'p-b': 14,
  'p-c': 20,
  'c-a1': 26,
  'c-a2': 32,
  'c-a3': 38,
  'c-b1': 44,
  'c-b2': 49,
  'c-c1': 54,
  'c-c2': 59,
};

const PROMPT = 'Tambahkan test untuk tombol simpan.';
const DRAFT_PROMPT = 'Rapikan onboarding minggu depan';

type CamKey = {at: number; zoom: number; cx: number; cy: number};

const CAM: CamKey[] = [
  {at: 0, zoom: 1.18, cx: 360, cy: 268},
  {at: 100, zoom: 1.28, cx: 360, cy: 262},
  {at: 140, zoom: 1.24, cx: 360, cy: 292},
  {at: 282, zoom: 1.24, cx: 360, cy: 292},
  {at: 334, zoom: 1.95, cx: 515, cy: 180},
  {at: 380, zoom: 2.0, cx: 540, cy: 168},
  {at: 420, zoom: 2.0, cx: 540, cy: 168},
  {at: 460, zoom: 2.0, cx: 540, cy: 180},
  {at: 516, zoom: 2.05, cx: 540, cy: 180},
  {at: 560, zoom: 2.0, cx: 530, cy: 190},
  {at: 600, zoom: 1.8, cx: 500, cy: 192},
  {at: 630, zoom: 1.68, cx: 470, cy: 196},
  {at: 690, zoom: 1.24, cx: 360, cy: 292},
  {at: 716, zoom: 1.24, cx: 360, cy: 292},
];

const camAt = (frame: number) => {
  if (frame <= CAM[0].at) return {...CAM[0]};
  for (let i = 0; i < CAM.length - 1; i++) {
    const a = CAM[i];
    const b = CAM[i + 1];
    if (frame >= a.at && frame <= b.at) {
      const p = clamp01((frame - a.at) / Math.max(1, b.at - a.at));
      const e = 1 - Math.pow(1 - p, 3);
      return {
        zoom: lerp(e, [0, 1], [a.zoom, b.zoom]),
        cx: lerp(e, [0, 1], [a.cx, b.cx]),
        cy: lerp(e, [0, 1], [a.cy, b.cy]),
      };
    }
  }
  return {...CAM[CAM.length - 1]};
};

const pulse = (frame: number, at: number, duration = 9) =>
  frame >= at ? 1 - clamp01((frame - at) / duration) : 0;

/** Satu beat copy: masuk 12 frame, keluar 8 frame sebelum beat berikutnya. */
const Beat: React.FC<{
  frame: number;
  start: number;
  end: number;
  eyebrow: string;
  headline: React.ReactNode;
  sub: string;
  g: ReturnType<typeof geometry>;
}> = ({frame, start, end, eyebrow, headline, sub, g}) => {
  const enter = progress(frame, start, 12);
  const exit = progress(frame, end - 8, 8);
  const local = frame - start;
  return (
    <div
      style={{
        position: 'absolute',
        left: g.copyX,
        top: g.copyY,
        width: g.copyWidth,
        opacity: enter * (1 - exit),
        transform: `translateY(${(1 - enter) * 14 - exit * 8}px)`,
        pointerEvents: 'none',
      }}
    >
      <Caption
        frame={local}
        eyebrow={eyebrow}
        headline={headline}
        sub={sub}
        width={g.copyWidth}
        scale={g.copyScale}
      />
    </div>
  );
};

/**
 * Scene inti: satu peta yang hidup.
 * Fokus → bekerja → Nanti → Selesai (node hilang) → Draf (lahir jadi chat).
 * Semua keadaan menumpuk di peta yang sama supaya kanvas terbaca sebagai sistem
 * kerja, bukan kumpulan fitur terpisah.
 */
export const ScenePeta: React.FC<{frame: number; duration: number; format: Format}> = ({
  frame,
  duration,
  format,
}) => {
  const g = geometry(format);
  const cam = camAt(frame);
  const fps = useVideoConfig().fps;
  const tall = format === 'tall';
  // Vertikal lebih sempit: kamera diskalakan dan kartu chat dipersempit supaya
  // kanvas tidak tertutup panel (proporsi jendela tetap seperti aplikasi).
  const zoomFactor = tall ? 0.8 : 1;
  const cardWidth = tall ? 356 : 384;
  const cs = tall ? 0.8 : 0.92;

  // --- Panel chat ---------------------------------------------------------
  let cardOpen = 0;
  if (frame >= 116) cardOpen = progress(frame, 116, 24);
  if (frame >= 282) cardOpen *= 1 - progress(frame, 282, 22);
  if (frame >= 580) cardOpen = Math.max(cardOpen, progress(frame, 580, 24));

  // --- Keadaan node -------------------------------------------------------
  const focusSel = progress(frame, 118, 20) * (1 - progress(frame, 282, 16));
  const focusRun = progress(frame, 218, 12);
  const laterA2 = progress(frame, 384, 14);
  const exitA3 = progress(frame, 502, 18);

  const draftAppear = frame >= 544 ? clamp01(popSpring(frame, fps, 544)) : 0;
  const draftExit = progress(frame, 576, 12);

  const newChatAppear = frame >= 608 ? clamp01(popSpring(frame, fps, 608)) : 0;
  const newChatRun = progress(frame, 618, 12);

  const countPop = Math.max(pulse(frame, 518, 12), pulse(frame, 614, 12));
  const countA = frame < 516 ? 3 : frame < 610 ? 2 : 3;

  // --- Kursor & menu ------------------------------------------------------
  const cursorIn = progress(frame, 92, 14) * (1 - progress(frame, 690, 16));

  let curX = lerp(progress(frame, 96, 22), [0, 1], [770, 578]);
  let curY = lerp(progress(frame, 96, 22), [0, 1], [330, 118]);
  if (frame >= 336) {
    const p = progress(frame, 336, 20);
    curX = lerp(p, [0, 1], [578, 650]);
    curY = lerp(p, [0, 1], [118, 176]);
  }
  if (frame >= 456) {
    const p = progress(frame, 456, 20);
    curX = lerp(p, [0, 1], [650, 650]);
    curY = lerp(p, [0, 1], [176, 232]);
  }
  if (frame >= 552) {
    const p = progress(frame, 552, 18);
    curX = lerp(p, [0, 1], [650, 578]);
    curY = lerp(p, [0, 1], [232, 268]);
  }

  const click = Math.max(pulse(frame, 118), pulse(frame, 360), pulse(frame, 500), pulse(frame, 574));

  const laterMenuOpen = progress(frame, 362, 10) * (1 - progress(frame, 382, 8));
  const laterHighlight = frame >= 372 ? 1 : -1;
  const doneMenuOpen = progress(frame, 482, 10) * (1 - progress(frame, 500, 8));
  const doneHighlight = frame >= 490 ? 0 : -1;

  const toast = progress(frame, 520, 10) * (1 - progress(frame, 556, 10));

  const typedCount = Math.round(progress(frame, 156, 30) * PROMPT.length);
  const sentFocus = frame >= 194;

  const focusContent = (
    <>
      <Bubble role="user" appear={progress(frame, 126, 12)} scale={cs}>
        Tombol simpan tidak reaktif setelah upload struk.
      </Bubble>
      <Bubble role="assistant" appear={progress(frame, 134, 12)} scale={cs}>
        Saya cek handler submit-nya dulu.
      </Bubble>
      <ToolRow
        label="Membaca"
        detail="src/struk/FormStruk.tsx"
        state="done"
        appear={progress(frame, 142, 12)}
        scale={cs}
      />
      {sentFocus ? (
        <>
          <Bubble role="user" appear={progress(frame, 196, 12)} scale={cs}>
            {PROMPT}
          </Bubble>
          <Bubble role="assistant" appear={progress(frame, 206, 12)} scale={cs}>
            Saya cek handler dan tambahkan test-nya.
          </Bubble>
          <ToolRow
            label="Menjalankan"
            detail="pnpm test:struk"
            state={frame > 244 ? 'done' : 'running'}
            appear={progress(frame, 226, 12)}
            scale={cs}
          />
          <StreamingLine
            frame={frame}
            appear={progress(frame, 234, 24)}
            text="Test baru menutupi kasus klik ganda."
            scale={cs}
          />
        </>
      ) : null}
    </>
  );

  const draftContent = (
    <>
      {frame >= 612 ? (
        <>
          <Bubble role="user" appear={progress(frame, 614, 12)} scale={cs}>
            {DRAFT_PROMPT}
          </Bubble>
          <Bubble role="assistant" appear={progress(frame, 624, 12)} scale={cs}>
            Saya mulai dari alur onboarding-nya.
          </Bubble>
          <StreamingLine
            frame={frame}
            appear={progress(frame, 632, 20)}
            text="Tiga langkah pertama sudah bisa dilewati."
            scale={cs}
          />
        </>
      ) : null}
    </>
  );

  const chips: Partial<Record<'Fokus' | 'Bekerja' | 'Nanti' | 'Selesai' | 'Draf', ChipState>> = {
    Fokus: frame < 118 ? 'idle' : frame < 214 ? 'active' : 'done',
    Bekerja: frame < 218 ? 'idle' : 'active',
    Nanti: frame < 384 ? 'idle' : frame < 424 ? 'active' : 'done',
    Selesai: frame < 502 ? 'idle' : frame < 516 ? 'active' : 'done',
    Draf: frame < 544 ? 'idle' : frame < 614 ? 'active' : 'done',
  };

  return (
    <AbsoluteFill>
      <Stage
        format={format}
        zoom={cam.zoom * zoomFactor}
        cx={cam.cx}
        cy={cam.cy}
        cardW={cardWidth * cardOpen}
        breadcrumb={
          cardOpen > 0.5
            ? frame >= 610
              ? 'Klinik Sehat / Rapikan onboarding minggu depan'
              : 'Klinik Sehat / Perbaiki tombol simpan struk'
            : 'Klinik Sehat'
        }
        card={
          cardOpen > 0.01 ? (
            <ChatCard
              width={cardWidth}
              height={g.stage.h - 64}
              title={frame >= 610 ? DRAFT_PROMPT : 'Perbaiki tombol simpan struk'}
              model="Claude Max"
              appear={cardOpen}
              scale={tall ? 0.84 : 0.9}
              composer={
                <Composer
                  frame={frame}
                  typed={
                    frame >= 580
                      ? frame >= 612
                        ? ''
                        : DRAFT_PROMPT
                      : sentFocus
                        ? ''
                        : PROMPT.slice(0, typedCount)
                  }
                  showCaret={!(frame >= 194 && frame < 580) && !(frame >= 612)}
                  model="Claude Max"
                  focusRing={0.7}
                  sendActive={frame >= 580 ? 1 : typedCount > 8 ? 1 : 0}
                  scale={tall ? 0.84 : 0.9}
                />
              }
            >
              {frame >= 580 ? draftContent : focusContent}
            </ChatCard>
          ) : undefined
        }
        overlay={
          <CanvasToast appear={toast} width={250}>
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
              <path d="M2 6.4 4.6 9 10 3.4" stroke={C.success} strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <span>Chat selesai</span>
            <span style={{marginLeft: 'auto', color: C.amber, fontWeight: 600}}>Urungkan</span>
          </CanvasToast>
        }
      >
        <svg width={WORLD.w} height={WORLD.h} style={{position: 'absolute', overflow: 'visible'}}>
          {GRAPH_NODES.filter((n) => n.parent).map((n) => (
            <Edge
              key={`e-${n.id}`}
              parent={BY_ID[n.parent!]}
              child={n}
              draw={progress(frame, (APPEAR[n.id] ?? 30) + 3, 18)}
              dashed={n.id === 'c-a2' ? laterA2 : 0}
              faded={n.id === 'c-a3' ? exitA3 : 0}
            />
          ))}
          <Edge
            parent={BY_ID['p-a']}
            child={DRAFT_NODE}
            draw={progress(frame, 544, 16)}
            dashed={1}
            faded={draftExit}
          />
          <Edge
            parent={BY_ID['p-a']}
            child={{...DRAFT_NODE, id: 'c-new', kind: 'chat', title: DRAFT_PROMPT}}
            draw={newChatAppear}
            faded={0}
          />
        </svg>

        {GRAPH_NODES.map((n) => {
          const appear = clamp01(popSpring(frame, fps, APPEAR[n.id] ?? 30));
          if (n.kind === 'root') return <RootNode key={n.id} node={n} visual={{appear}} />;
          if (n.kind === 'project')
            return (
              <ProjectNode
                key={n.id}
                node={n}
                visual={{appear}}
                count={n.id === 'p-a' ? countA : n.count}
                countPop={n.id === 'p-a' ? countPop : 0}
              />
            );
          const visual: NodeVisual = {appear};
          if (n.id === 'c-a1') {
            visual.selected = focusSel;
            visual.running = focusRun;
          }
          if (n.id === 'c-a2') visual.later = laterA2;
          if (n.id === 'c-a3') visual.exit = exitA3;
          return <ChatNode key={n.id} node={n} visual={visual} />;
        })}

        {draftExit < 1 && draftAppear > 0 ? (
          <DraftNode node={DRAFT_NODE} visual={{appear: draftAppear, draft: 1, exit: draftExit}} />
        ) : null}

        {newChatAppear > 0 ? (
          <ChatNode
            node={{...DRAFT_NODE, id: 'c-new', kind: 'chat', title: DRAFT_PROMPT}}
            visual={{appear: newChatAppear, selected: 1, running: newChatRun}}
          />
        ) : null}

        <NodeMenu
          x={648}
          y={178}
          open={laterMenuOpen}
          items={CHAT_MENU}
          highlight={laterHighlight}
          scale={0.95}
        />
        <NodeMenu
          x={648}
          y={236}
          open={doneMenuOpen}
          items={CHAT_MENU}
          highlight={doneHighlight}
          scale={0.95}
        />

        <Cursor x={curX} y={curY} opacity={cursorIn} click={click} />
      </Stage>

      <Beat
        frame={frame}
        start={0}
        end={110}
        eyebrow="Peta proyek"
        headline={
          <>
            Semua proyek.
            <br />
            Satu peta.
          </>
        }
        sub="Node proyek dan chat, semua kelihatan."
        g={g}
      />
      <Beat
        frame={frame}
        start={108}
        end={286}
        eyebrow="Fokus · bekerja"
        headline={
          <>
            Klik. Fokus.
            <br />
            Lalu bekerja.
          </>
        }
        sub="Pita cahaya menandai chat yang sedang bekerja."
        g={g}
      />
      <Beat
        frame={frame}
        start={282}
        end={428}
        eyebrow="Nanti"
        headline={
          <>
            Tunda dulu.
            <br />
            Jangan hilang.
          </>
        }
        sub="Node redup dan putus-putus, tetap di peta."
        g={g}
      />
      <Beat
        frame={frame}
        start={424}
        end={520}
        eyebrow="Selesai"
        headline={
          <>
            Selesai.
            <br />
            Hilang.
          </>
        }
        sub="Node keluar dari peta, hitungan proyek ikut turun."
        g={g}
      />
      <Beat
        frame={frame}
        start={516}
        end={630}
        eyebrow="Draf"
        headline={
          <>
            Ide sekarang.
            <br />
            Jalan nanti.
          </>
        }
        sub="Simpan prompt sebagai draf, jalankan saat siap."
        g={g}
      />
      <Beat
        frame={frame}
        start={628}
        end={duration + 12}
        eyebrow="Satu peta"
        headline={
          <>
            Semua keadaan.
            <br />
            Satu peta.
          </>
        }
        sub="Fokus, bekerja, nanti, selesai, draf."
        g={g}
      />

      <div
        style={{
          position: 'absolute',
          left: g.copyX,
          top: g.copyY + (format === 'wide' ? 296 : 302),
          width: g.copyWidth,
          opacity: progress(frame, 20, 16),
        }}
      >
        <StatusRail states={chips} scale={format === 'wide' ? 1 : 1.05} />
      </div>

      <div
        style={{
          position: 'absolute',
          right: g.copyX,
          bottom: 52,
          fontFamily: FONT.ui,
          fontSize: 11,
          letterSpacing: '0.16em',
          textTransform: 'uppercase',
          color: C.inkGhost,
          opacity: progress(frame, 40, 20) * 0.8,
        }}
      >
        Kanvas Fungu
      </div>

      <SceneRail
        frame={frame}
        index="02"
        label="Peta & status"
        width={g.copyWidth}
        scale={format === 'wide' ? 1 : 1.05}
      />
    </AbsoluteFill>
  );
};
