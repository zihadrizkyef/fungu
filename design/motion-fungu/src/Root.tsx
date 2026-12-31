import React from 'react';
import {AbsoluteFill, Composition, Still} from 'remotion';
import './fonts';
import {FunguDemo, FunguLogoOnly, totalFrames} from './FunguDemo';
import {SceneLogo} from './scenes/SceneLogo';
import {ScenePeta} from './scenes/ScenePeta';
import {SceneClaude} from './scenes/SceneClaude';
import {SceneOutro} from './scenes/SceneOutro';
import {Backdrop} from './components/Backdrop';
import {Format} from './layout';
import {FunguShowcase, SHOWCASE_FRAMES} from './showcase/Showcase';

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
const StillLogo: React.FC = () => <Frame scene={SceneLogo} at={62} duration={90} format="wide" />;
const StillPetaAwal: React.FC = () => <Frame scene={ScenePeta} at={80} duration={720} format="wide" />;
const StillPetaFokus: React.FC = () => <Frame scene={ScenePeta} at={236} duration={720} format="wide" />;
const StillPetaNanti: React.FC = () => <Frame scene={ScenePeta} at={430} duration={720} format="wide" />;
const StillPetaSelesai: React.FC = () => <Frame scene={ScenePeta} at={572} duration={720} format="wide" />;
const StillPetaDraf: React.FC = () => <Frame scene={ScenePeta} at={700} duration={720} format="wide" />;
const StillClaude: React.FC = () => <Frame scene={SceneClaude} at={108} duration={135} format="wide" />;
const StillOutro: React.FC = () => <Frame scene={SceneOutro} at={104} duration={135} format="wide" />;
const StillPetaTall: React.FC = () => <Frame scene={ScenePeta} at={236} duration={720} format="tall" />;
const StillPetaSelesaiTall: React.FC = () => <Frame scene={ScenePeta} at={572} duration={720} format="tall" />;

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="FunguShowcase"
      component={FunguShowcase}
      durationInFrames={SHOWCASE_FRAMES}
      fps={FPS}
      width={1920}
      height={1080}
      defaultProps={{lang: 'id' as const}}
    />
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
    <Still id="still-peta-awal" component={StillPetaAwal} width={1920} height={1080} />
    <Still id="still-peta-fokus" component={StillPetaFokus} width={1920} height={1080} />
    <Still id="still-peta-nanti" component={StillPetaNanti} width={1920} height={1080} />
    <Still id="still-peta-selesai" component={StillPetaSelesai} width={1920} height={1080} />
    <Still id="still-peta-draf" component={StillPetaDraf} width={1920} height={1080} />
    <Still id="still-claude" component={StillClaude} width={1920} height={1080} />
    <Still id="still-outro" component={StillOutro} width={1920} height={1080} />
    <Still id="still-peta-tall" component={StillPetaTall} width={1080} height={1920} />
    <Still id="still-peta-selesai-tall" component={StillPetaSelesaiTall} width={1080} height={1920} />
  </>
);
