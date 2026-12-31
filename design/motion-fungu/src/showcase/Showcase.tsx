import React, {createContext, useContext} from 'react';
import {AbsoluteFill, Sequence, interpolate, useCurrentFrame} from 'remotion';
import {CanvasLayer, HOME, NODE_ORDER, States, View, inWork} from './Canvas';
import {COPY, Copy, Lang} from './copy';
import {APP, C, FULL, HEAD_FONT, HUE, MAP, Shot, UI_FONT, Way, camera, cursorAt, hopPose, pop, ramp} from './kit';
import {Mushroom} from './Mushroom';
import {ChatView, DraftView, PanelFrame, Working} from './Panel';

const CopyContext = createContext<Copy>(COPY.id);
const useCopy = () => useContext(CopyContext);

type TextKey = 'tagline' | 'map' | 'start' | 'parallel' | 'ask' | 'draft' | 'branch' | 'models';
/** Frame saat teks mulai pergi. Makin banyak kata, makin lama; kedua bahasa memakai yang terpanjang. */
const readUntil = (key: TextKey) => 40 + 9 * Math.max(...Object.values(COPY).map((copy) => copy[key].split(' ').length));
/** Teks tampil sendirian selama ini; adegan baru bergerak setelah teksnya hilang. */
const textFrames = (key: TextKey) => readUntil(key) + 13;

const Title: React.FC<{text: string; frame: number; out: number; size?: number}> = ({text, frame, out, size = 132}) => {
  let accent = false;
  let index = 0;
  const lines = text.split(/ (?=\*)/).map((line) =>
    line.split(' ').map((raw) => {
      if (raw.startsWith('*')) accent = true;
      const word = {text: raw.replace(/\*/g, ''), accent, index: index++};
      if (raw.endsWith('*')) accent = false;
      return word;
    }),
  );
  const leave = ramp(frame, out, out + 9);
  return (
    <AbsoluteFill
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: HEAD_FONT,
        fontSize: size,
        fontWeight: 600,
        lineHeight: 1.12,
        letterSpacing: '-0.01em',
        opacity: 1 - leave,
        transform: `translateY(${-50 * leave}px)`,
      }}
    >
      {lines.map((line, i) => (
        <div key={i} style={{display: 'flex', gap: size * 0.25}}>
          {line.map((word) => {
            const t = pop(frame, 3 + word.index * 2.5, 13);
            return (
              <span
                key={word.index}
                style={{
                  color: word.accent ? C.brand : C.text,
                  opacity: Math.min(1, t * 1.5),
                  transform: `translateY(${(1 - t) * 70}px) scale(${0.8 + 0.2 * t})`,
                }}
              >
                {word.text}
              </span>
            );
          })}
        </div>
      ))}
    </AbsoluteFill>
  );
};

const Cursor: React.FC<{frame: number; ways: Way[]; zoom: number}> = ({frame, ways, zoom}) => {
  const c = cursorAt(frame, ways);
  const press = interpolate(c.sinceClick, [0, 3, 9], [1, 0.8, 1], {extrapolateRight: 'clamp'});
  const ring = Math.min(1, c.sinceClick / 14);
  return (
    <div style={{position: 'absolute', left: c.x, top: c.y, transform: `scale(${1.5 / Math.sqrt(zoom)})`, transformOrigin: '0 0', opacity: c.opacity}}>
      <div
        style={{
          position: 'absolute',
          left: -22 * ring,
          top: -22 * ring,
          width: 44 * ring,
          height: 44 * ring,
          borderRadius: 99,
          boxSizing: 'border-box',
          border: `2.5px solid ${C.text}`,
          opacity: 1 - ring,
        }}
      />
      <svg width={24} height={28} viewBox="0 0 24 28" style={{position: 'absolute', transform: `scale(${press})`, transformOrigin: '0 0'}}>
        <path d="M1.5 1.5v20l5.2-4.7 3.4 8 3.8-1.6-3.4-7.8h7.2z" fill="#fff" stroke="#0b130e" strokeWidth={1.6} strokeLinejoin="round" />
      </svg>
    </div>
  );
};

const Hud: React.FC<{crumb: number; crumbText: string}> = ({crumb, crumbText}) => (
  <>
    <div style={{position: 'absolute', inset: '0 0 auto', height: 32, background: '#1b2820', display: 'flex', alignItems: 'center', padding: '0 14px', gap: 8, fontSize: 14, fontWeight: 700}}>
      <Mushroom size={20} />
      Fungu
      <span style={{flex: 1}} />
      <svg width={92} height={12} viewBox="0 0 92 12" fill="none" stroke={C.text} strokeWidth={1.2}>
        <path d="M2 6h10M42 1.5h9v9h-9zM81 1l10 10M91 1L81 11" />
      </svg>
    </div>
    <div style={{position: 'absolute', left: 12, top: 42, display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, fontWeight: 650}}>
      <span style={{padding: '6px 14px 8px', borderRadius: 99, color: C.ink, background: 'linear-gradient(#f8c869,#f2b544)', boxShadow: '0 3px 0 #a8621a'}}>+ New chat</span>
      <span style={{padding: '6px 14px 8px', borderRadius: 99, background: C.input, boxShadow: `${C.lit}, 0 3px 0 ${C.lip}`}}>Search</span>
      <span style={{marginLeft: 14, fontSize: 17, opacity: crumb, transform: `translateY(${(1 - crumb) * 10}px)`}}>
        <span style={{color: C.sub}}>Everything&nbsp; ›&nbsp; </span>
        {crumbText}
      </span>
    </div>
  </>
);

type AppState = {
  states: States;
  view?: View;
  shots: Shot[];
  move?: number;
  panel?: number;
  panelActive?: number;
  panelView?: React.ReactNode;
  ways?: Way[];
  crumb?: number;
  note?: number;
};

/** Jendela Fungu tiruan. `a` = frame sejak teks adegan hilang. */
const AppWindow: React.FC<{a: number; s: AppState}> = ({a, s}) => {
  const copy = useCopy();
  const frame = useCurrentFrame();
  const cam = camera(a, s.shots, s.move);
  const panel = s.panel ?? 0;
  // Kamera di panel chat: kanvas meredup supaya hanya ada satu titik perhatian.
  const onPanel = interpolate(cam.x, [720, 960], [0, 0.78], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: C.bg}}>
      <div
        style={{
          position: 'absolute',
          width: APP.w,
          height: APP.h,
          transformOrigin: '0 0',
          transform: `scale(${APP.scale}) translate(${APP.w / 2 - cam.x * cam.z}px, ${APP.h / 2 - cam.y * cam.z}px) scale(${cam.z})`,
          color: C.text,
          fontFamily: UI_FONT,
          fontVariantNumeric: 'lining-nums',
        }}
      >
        <CanvasLayer copy={copy} states={s.states} view={s.view ?? HOME} frame={frame} panel={panel} note={s.note ?? 0} />
        <div style={{position: 'absolute', inset: 0, background: C.bg, opacity: onPanel}} />
        <Hud crumb={s.crumb ?? 0} crumbText={copy.work} />
        {panel > 0.001 && (
          <PanelFrame open={panel} active={s.panelActive ?? 0}>
            {s.panelView}
          </PanelFrame>
        )}
        {s.ways && <Cursor frame={a} ways={s.ways} zoom={cam.z} />}
      </div>
    </AbsoluteFill>
  );
};

const Act: React.FC<{text: TextKey; at: (a: number, copy: Copy) => AppState}> = ({text, at}) => {
  const lead = textFrames(text);
  const frame = useCurrentFrame();
  const copy = useCopy();
  const a = Math.max(0, frame - lead);
  const veil = 1 - ramp(frame, lead - 7, lead + 6);
  const enter = ramp(frame, 0, 7);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{filter: veil > 0.01 ? `blur(${16 * veil}px)` : undefined}}>
        <AppWindow a={a} s={at(a, copy)} />
      </AbsoluteFill>
      <AbsoluteFill style={{background: C.bg, opacity: veil * (1 - 0.06 * enter)}} />
      <Title text={copy[text]} frame={frame} out={readUntil(text)} />
    </AbsoluteFill>
  );
};

const typed = (text: string, a: number, from: number, to: number) =>
  text.slice(0, Math.round(interpolate(a, [from, to], [0, text.length], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})));
const loopHop = (a: number) => hopPose(((a % 34) / 34) * 1.25, 330);
const press = (a: number, at: number) => interpolate(a, [at, at + 3, at + 9], [0, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

/** Menahan adegan di frame `at` selama `length`, supaya isi layar sempat dibaca. */
const hold = (a: number, at: number, length: number) => (a < at ? a : Math.max(at, a - length));

const PLACEHOLDER = 'Ask Fungu anything…';
const FOLLOW_UP = 'Ask for follow-up changes';
const SEND_DRAFT = {x: 1209, y: 512};
const MODEL = {x: 1113, y: 512};
const COMPOSER = {x: 1068, y: 440, z: 2.1};

/** Keadaan peta setelah chat QRIS dibuat; dipakai adegan-adegan berikutnya. */
const busy = (more: States = {}): States => ({
  shopNew: {show: 1, running: 1},
  run2: {running: 1},
  blog2: {running: 1},
  recipe1: {running: 1},
  ...more,
});

const mapAct = (a: number): AppState => {
  const states: States = {};
  NODE_ORDER.forEach((id, i) => {
    states[id] = {show: id === 'shopNew' || id === 'blogDraft' ? 0 : pop(a, 4 + i * 4)};
  });
  return {
    states,
    note: pop(a, 84),
    move: 74,
    shots: [
      {at: 0, x: 427, y: 250, z: 1.5},
      {at: 16, ...MAP},
    ],
  };
};

const startAct = (a: number, copy: Copy): AppState => {
  const sent = a >= 132;
  // Node draf muncul saat mengetik, lalu mengerut sedikit dan menjadi chat setelah dikirim.
  const born = pop(a, 90) * (1 - 0.08 * press(a, 208));
  return {
    states: {
      shop: {plusHot: ramp(a, 36, 44) - ramp(a, 50, 58)},
      shopNew: {show: born, draft: a < 211, running: ramp(a, 211, 219), active: ramp(a, 198, 206)},
    },
    shots: [
      {at: 0, ...MAP},
      {at: 6, x: 430, y: 150, z: 2.6},
      {at: 52, ...COMPOSER},
      {at: 134, x: 1068, y: 220, z: 2.1},
      {at: 178, x: 640, y: 225, z: 2.2},
    ],
    ways: [{at: 18, x: 530, y: 230}, {at: 44, x: 449, y: 141, click: true}, {at: 104, x: 1130, y: 580}, {at: 128, ...SEND_DRAFT, click: true}, {at: 160, x: 1150, y: 600}],
    panel: pop(a, 48, 18),
    panelActive: sent ? ramp(a, 198, 206) : 0,
    panelView: sent ? (
      <ChatView title={copy.shopNew} prompt={copy.shopNew} composer={{placeholder: FOLLOW_UP, stop: true}}>
        <Working top={140} pose={loopHop(a - 134)} />
      </ChatView>
    ) : (
      <DraftView
        greeting={copy.greeting}
        project={copy.shop}
        hue={HUE.amber}
        mushroom={hopPose((a - 80) / 24, 260)}
        composer={{
          placeholder: PLACEHOLDER,
          text: typed(copy.shopNew, a, 80, 108),
          caret: a > 66,
          ready: pop(a, 84),
          press: press(a, 128),
        }}
      />
    ),
  };
};

const parallelAct = (a: number): AppState => ({
  states: {
    shopNew: {show: 1, running: 1},
    run2: {running: ramp(a, 14, 22)},
    blog2: {running: ramp(a, 26, 34)},
    recipe1: {running: ramp(a, 38, 46)},
  },
  move: 70,
  shots: [
    {at: 0, ...MAP},
    {at: 4, x: 470, y: 370, z: 1.24},
  ],
});

const AskCard: React.FC<{a: number}> = ({a}) => {
  const copy = useCopy();
  const gone = ramp(a, 134, 146);
  const options = [copy.askA, copy.askB, copy.askC];
  return (
    <div
      style={{
        position: 'absolute',
        left: 16,
        right: 16,
        top: 150,
        padding: 18,
        opacity: 1 - gone,
        transform: `scale(${1 - 0.06 * gone})`,
        borderRadius: 26,
        border: `2px solid color-mix(in oklab, ${C.brand} 70%, ${C.input})`,
        background: `linear-gradient(in oklab, color-mix(in oklab, ${C.bubble} 90%, ${C.text}), ${C.bubble})`,
        boxShadow: `${C.lit}, 0 0 30px -4px rgba(242,181,68,.4)`,
      }}
    >
      <div style={{fontSize: 16, fontWeight: 700, marginBottom: 12}}>{copy.askTitle}</div>
      {options.map((option, i) => {
        const on = i === 1 ? ramp(a, 124, 128) : 0;
        return (
          <div
            key={option}
            style={{
              marginTop: 8,
              padding: '9px 16px',
              borderRadius: 99,
              fontSize: 15,
              fontWeight: 600,
              color: on > 0.5 ? C.ink : C.text,
              background: on > 0.5 ? C.brand : C.input,
              boxShadow: `${C.lit}, inset 0 -3px 0 ${on > 0.5 ? '#a8621a' : C.lip}`,
            }}
          >
            {option}
          </div>
        );
      })}
    </div>
  );
};

const askAct = (raw: number, copy: Copy): AppState => {
  const a = hold(raw, 100, 40);
  const ask = pop(a, 10) * (1 - ramp(a, 126, 134));
  const active = ramp(a, 66, 76);
  return {
    states: busy({blog1: {attention: ask, active, running: ramp(a, 218, 226)}}),
    shots: [
      {at: 0, ...MAP},
      {at: 26, x: 640, y: 431, z: 2.4},
      {at: 70, x: 1068, y: 250, z: 2},
      {at: 196, x: 640, y: 431, z: 2.2},
    ],
    ways: [{at: 44, x: 760, y: 510}, {at: 64, x: 690, y: 438, click: true}, {at: 100, x: 1010, y: 400}, {at: 124, x: 1060, y: 307, click: true}, {at: 146, x: 1100, y: 420}],
    panel: pop(a, 66, 18),
    panelActive: active,
    panelView: (
      <ChatView title={copy.blog1} prompt={copy.askPrompt} composer={{placeholder: FOLLOW_UP, stop: a > 134}}>
        {a < 146 && <AskCard a={a} />}
        <div style={{position: 'absolute', left: 20, top: 150, fontSize: 15, opacity: ramp(a, 146, 152)}}>{copy.askDone}</div>
        <Working top={180} pose={loopHop(a - 146)} opacity={ramp(a, 146, 152)} />
      </ChatView>
    ),
  };
};

const draftAct = (a: number, copy: Copy): AppState => ({
  states: busy({blogDraft: {show: pop(a, 100), draft: true, active: ramp(a, 112, 120)}}),
  shots: [
    {at: 0, ...FULL},
    {at: 6, ...COMPOSER},
    {at: 76, x: 610, y: 505, z: 2.2},
  ],
  panel: 1,
  panelActive: ramp(a, 112, 120),
  panelView: (
    <DraftView
      greeting={copy.greeting}
      project={copy.blog}
      hue={HUE.purple}
      mushroom={hopPose((a - 32) / 24, 260)}
      composer={{
        placeholder: PLACEHOLDER,
        text: typed(copy.blogDraft, a, 32, 58),
        caret: true,
        ready: pop(a, 36),
      }}
    />
  ),
});

/** Kamera diam: yang terlihat adalah cabang lain menghilang, baru cabang ini mengisi kanvas. */
const branchAct = (a: number): AppState => {
  const inside = ramp(a, 104, 134);
  const states = busy({blogDraft: {show: 1, draft: true}});
  const others = NODE_ORDER.filter((id) => !inWork(id)).reverse();
  others.forEach((id, i) => {
    states[id] = {...states[id], gone: ramp(a, 50 + i * 4, 62 + i * 4)};
  });
  states.work = {enter: ramp(a, 22, 30) * (1 - ramp(a, 94, 102)), plusHot: ramp(a, 34, 42) - ramp(a, 56, 64)};
  return {
    states,
    view: {s: 1 + 0.35 * inside, x: 18 * inside, y: 50 * inside},
    crumb: ramp(a, 128, 138),
    shots: [{at: 0, ...MAP}],
    ways: [{at: 10, x: 300, y: 380}, {at: 44, x: 153, y: 251, click: true}, {at: 76, x: 110, y: 420}],
  };
};

const MODEL_ROWS = [
  {name: 'Claude', at: 120},
  {name: 'GLM', at: 100},
  {name: 'Qwen', at: 80},
  {name: 'opencode', at: 60},
];

const ModelMenu: React.FC<{a: number}> = ({a}) => {
  const copy = useCopy();
  const open = pop(a, 40, 16) * (1 - ramp(a, 136, 142));
  return (
    <div
      style={{
        position: 'absolute',
        left: 44,
        top: 228,
        width: 312,
        padding: 8,
        boxSizing: 'border-box',
        borderRadius: 22,
        background: C.input,
        boxShadow: `${C.lit}, 0 0 0 1px rgba(237,245,236,.12), 0 24px 50px rgba(0,0,0,.6)`,
        opacity: Math.min(1, open * 1.4),
        transform: `scale(${0.85 + 0.15 * open})`,
        transformOrigin: '50% 100%',
      }}
    >
      {MODEL_ROWS.map((row, i) => {
        const next = MODEL_ROWS[i - 1]?.at ?? 999;
        const hot = ramp(a, row.at - 5, row.at) * (1 - ramp(a, next - 5, next));
        return (
          <div
            key={row.name}
            style={{
              display: 'flex',
              alignItems: 'center',
              height: 48,
              padding: '0 16px',
              borderRadius: 15,
              fontSize: 18,
              fontWeight: 700,
              background: `rgba(242,181,68,${0.95 * hot})`,
              color: hot > 0.5 ? C.ink : C.text,
            }}
          >
            {row.name}
            <span style={{marginLeft: 'auto', fontSize: 14.5, fontWeight: 600, opacity: 0.75}}>
              {row.name === 'opencode' ? copy.free : copy.subscription}
            </span>
          </div>
        );
      })}
    </div>
  );
};

const modelsAct = (a: number, copy: Copy): AppState => ({
  states: busy({blogDraft: {show: 1, draft: true}}),
  shots: [
    {at: 0, ...FULL},
    {at: 6, x: 1068, y: 425, z: 2},
  ],
  ways: [
    {at: 16, x: 980, y: 590},
    {at: 38, ...MODEL, click: true},
    ...MODEL_ROWS.slice()
      .reverse()
      .map((row, i) => ({at: row.at, x: 1040, y: 456 - i * 48})),
    {at: 132, x: 1040, y: 312, click: true},
    {at: 164, x: 1010, y: 580},
  ],
  panel: 1,
  panelView: (
    <>
      <DraftView
        greeting={copy.greeting}
        project={copy.shop}
        hue={HUE.amber}
        mushroom={hopPose((a - 144) / 24, 260)}
        composer={{
          placeholder: PLACEHOLDER,
          model: a >= 136 ? 'Claude Opus' : 'GLM',
          modelHot: a > 36 && a < 136 ? 1 : ramp(a, 136, 140) - ramp(a, 156, 164),
        }}
      />
      {a >= 40 && a < 143 && <ModelMenu a={a} />}
    </>
  ),
});

const Spores: React.FC<{frame: number; at: number; size: number}> = ({frame, at, size}) => {
  const t = (frame - at) / 26;
  if (t <= 0 || t >= 1) return null;
  return (
    <>
      {Array.from({length: 12}, (_, i) => {
        const angle = Math.PI * (1.04 + (i / 11) * 0.92);
        const reach = size * (0.55 + 0.25 * ((i * 7) % 5) * 0.4);
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: size / 2 + Math.cos(angle) * reach * (1 - (1 - t) ** 2),
              top: size * 0.85 + Math.sin(angle) * reach * 0.8 * (1 - (1 - t) ** 2) + 120 * t * t,
              width: 20,
              height: 20,
              borderRadius: 99,
              background: i % 2 ? '#f7b740' : '#ffe3a3',
              transform: `scale(${1 - t})`,
            }}
          />
        );
      })}
    </>
  );
};

const Dots: React.FC = () => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(60% 65% at 90% 0%, color-mix(in oklab, ${C.brand} 16%, ${C.bg}), transparent), radial-gradient(50% 50% at 42% 105%, color-mix(in oklab, ${HUE.blue} 13%, ${C.bg}), transparent), ${C.bg}`,
    }}
  >
    <AbsoluteFill style={{backgroundImage: 'radial-gradient(circle, rgba(237,245,236,.1) 0 2px, transparent 2.3px)', backgroundSize: '40px 40px'}} />
  </AbsoluteFill>
);

const INTRO = 56 + readUntil('tagline') + 9;
const Intro: React.FC = () => {
  const f = useCurrentFrame();
  const copy = useCopy();
  const drop = interpolate(f, [0, 12], [-1500, 0], {extrapolateRight: 'clamp', easing: (t) => t * t});
  const land = f < 12 ? {y: drop, sx: 0.95, sy: 1.06} : hopPose((f - 11) / 26, 240);
  const leave = ramp(f, 48, 57);
  return (
    <AbsoluteFill>
      <Dots />
      <AbsoluteFill style={{opacity: 1 - leave, transform: `scale(${1 - 0.12 * leave})`}}>
        <div style={{position: 'absolute', left: 770, top: 190}}>
          <Mushroom size={380} {...land} />
          <Spores frame={f} at={12} size={380} />
        </div>
        <div style={{position: 'absolute', left: 0, right: 0, top: 610, textAlign: 'center', fontFamily: HEAD_FONT, fontWeight: 600, fontSize: 190, color: C.text}}>
          {'Fungu'.split('').map((ch, i) => {
            const t = pop(f, 20 + i * 2, 11);
            return (
              <span key={i} style={{display: 'inline-block', opacity: Math.min(1, t * 2), transform: `translateY(${(1 - t) * 120}px)`}}>
                {ch}
              </span>
            );
          })}
        </div>
      </AbsoluteFill>
      {f >= 56 && <Title text={copy.tagline} frame={f - 56} out={readUntil('tagline')} />}
    </AbsoluteFill>
  );
};

const OUTRO = 180;
const Outro: React.FC = () => {
  const f = useCurrentFrame();
  const copy = useCopy();
  const shrink = ramp(f, 14, 40);
  const spin = ramp(f, 40, 58, 0, 360);
  const pose = hopPose((f - 36) / 26, 420);
  const name = pop(f, 64, 12);
  const line = pop(f, 80, 14);
  const link = pop(f, 92, 14);
  return (
    <AbsoluteFill>
      <Dots />
      <AbsoluteFill
        style={{
          opacity: 1 - ramp(f, 32, 40),
          transform: `translateY(${-170 * shrink}px) scale(${1 - 0.92 * shrink})`,
          borderRadius: 160 * shrink,
          overflow: 'hidden',
        }}
      >
        <AppWindow a={0} s={{states: busy({blogDraft: {show: 1, draft: true}}), note: 1, shots: [{at: 0, ...MAP}]}} />
      </AbsoluteFill>
      <div style={{position: 'absolute', left: 790, top: 150, transform: `scale(${pop(f, 34, 11)})`}}>
        <Mushroom size={340} {...pose} rot={spin} />
        <Spores frame={f} at={58} size={340} />
      </div>
      <div style={{position: 'absolute', left: 0, right: 0, top: 510, textAlign: 'center', fontFamily: HEAD_FONT, fontWeight: 600, color: C.text}}>
        <div style={{fontSize: 180, lineHeight: 1.1, opacity: Math.min(1, name * 1.5), transform: `translateY(${(1 - name) * 80}px)`}}>Fungu</div>
        <div style={{fontSize: 66, color: C.brand, opacity: Math.min(1, line * 1.5), transform: `translateY(${(1 - line) * 50}px)`}}>{copy.outro}</div>
        <div style={{marginTop: 22, fontSize: 42, fontWeight: 500, color: C.sub, opacity: Math.min(1, link * 1.5), transform: `translateY(${(1 - link) * 40}px)`}}>github.com/zihadrizkyef/fungu</div>
      </div>
    </AbsoluteFill>
  );
};

const ACTS: {text: TextKey; length: number; at: (a: number, copy: Copy) => AppState}[] = [
  {text: 'map', length: 112, at: mapAct},
  {text: 'start', length: 236, at: startAct},
  {text: 'parallel', length: 82, at: parallelAct},
  {text: 'ask', length: 286, at: askAct},
  {text: 'draft', length: 148, at: draftAct},
  {text: 'branch', length: 170, at: branchAct},
  {text: 'models', length: 176, at: modelsAct},
];

export const SHOWCASE_FRAMES = INTRO + OUTRO + ACTS.reduce((sum, act) => sum + textFrames(act.text) + act.length, 0);

export const FunguShowcase: React.FC<{lang: Lang}> = ({lang}) => {
  const copy = COPY[lang];
  let from = INTRO;
  return (
    <CopyContext.Provider value={copy}>
      <AbsoluteFill style={{background: C.bg}}>
        <Sequence durationInFrames={INTRO}>
          <Intro />
        </Sequence>
        {ACTS.map((act) => {
          const start = from;
          const length = textFrames(act.text) + act.length;
          from += length;
          return (
            <Sequence key={act.text} from={start} durationInFrames={length}>
              <Act text={act.text} at={act.at} />
            </Sequence>
          );
        })}
        <Sequence from={from} durationInFrames={OUTRO}>
          <Outro />
        </Sequence>
      </AbsoluteFill>
    </CopyContext.Provider>
  );
};
