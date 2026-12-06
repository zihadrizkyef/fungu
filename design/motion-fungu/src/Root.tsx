import React from 'react';
import {AbsoluteFill, Composition, Still} from 'remotion';
import './fonts';
import {FunguDemo, FunguLogoOnly, totalFrames} from './FunguDemo';
import {SceneLogo} from './scenes/SceneLogo';
import {SceneKanvas} from './scenes/SceneKanvas';
import {SceneClaude} from './scenes/SceneClaude';
import {SceneSelesai} from './scenes/SceneSelesai';
import {SceneOutro} from './scenes/SceneOutro';
import {Backdrop} from './components/Backdrop';
import {Format} from './layout';

const FPS = 30;

const Wide: React.FC = () => <FunguDemo format="wide" />;
const Tall: React.FC = () => <FunguDemo format="tall" />;
const Logo: React.FC = () => <FunguLogoOnly />;

const Frame: React.FC<{
  scene: React.FC<{frame: number; duration: number; format: Format}>;
  at: number;
  duration: number;
  format: Format;
}> = ({scene: Scene, at, duration, format}) => (
  <AbsoluteFill>
    <Backdrop />
    <Scene frame={at} duration={duration} format={format} />
  </AbsoluteFill>
);

/** Still untuk audit visual per scene tanpa render video penuh. */
const StillLogo: React.FC = () => <Frame scene={SceneLogo} at={70} duration={108} format="wide" />;
const StillKanvas: React.FC = () => <Frame scene={SceneKanvas} at={190} duration={225} format="wide" />;
const StillClaude: React.FC = () => <Frame scene={SceneClaude} at={206} duration={225} format="wide" />;
const StillSelesai: React.FC = () => <Frame scene={SceneSelesai} at={66} duration={154} format="wide" />;
const StillOutro: React.FC = () => <Frame scene={SceneOutro} at={120} duration={160} format="wide" />;
const StillKanvasTall: React.FC = () => <Frame scene={SceneKanvas} at={190} duration={225} format="tall" />;
const StillClaudeTall: React.FC = () => <Frame scene={SceneClaude} at={206} duration={225} format="tall" />;

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="FunguDemo"
      component={Wide}
      durationInFrames={totalFrames}
      fps={FPS}
      width={1920}
      height={1080}
    />
    <Composition
      id="FunguDemoVertical"
      component={Tall}
      durationInFrames={totalFrames}
      fps={FPS}
      width={1080}
      height={1920}
    />
    <Composition id="FunguLogo" component={Logo} durationInFrames={108} fps={FPS} width={1920} height={1080} />

    <Still id="still-logo" component={StillLogo} width={1920} height={1080} />
    <Still id="still-kanvas" component={StillKanvas} width={1920} height={1080} />
    <Still id="still-claude" component={StillClaude} width={1920} height={1080} />
    <Still id="still-selesai" component={StillSelesai} width={1920} height={1080} />
    <Still id="still-outro" component={StillOutro} width={1920} height={1080} />
    <Still id="still-kanvas-tall" component={StillKanvasTall} width={1080} height={1920} />
    <Still id="still-claude-tall" component={StillClaudeTall} width={1080} height={1920} />
  </>
);
