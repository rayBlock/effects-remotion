import "./index.css";
import { Composition } from "remotion";
import { EffectsShowcase, TOTAL_FRAMES } from "./Composition";
import { WebGPUPlayground, WEBGPU_PLAYGROUND_FRAMES } from "./WebGPUPlayground";
import { Prism, PRISM_FRAMES } from "./showcases/Prism";
import { GlassCard, GLASS_CARD_FRAMES } from "./showcases/GlassCard";
import { Toggle, TOGGLE_FRAMES } from "./showcases/Toggle";
import { Like, LIKE_FRAMES } from "./showcases/Like";
import { Slider, SLIDER_FRAMES } from "./showcases/Slider";
export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="LatestEffectsShowcase"
        component={EffectsShowcase}
        durationInFrames={TOTAL_FRAMES}
        fps={30}
        width={1420}
        height={1080}
      />
      <Composition
        id="WebGPUPlayground"
        component={WebGPUPlayground}
        durationInFrames={WEBGPU_PLAYGROUND_FRAMES}
        fps={30}
        width={1920}
        height={1080}
      />
      <Composition
        id="ShowcasePrism"
        component={Prism}
        durationInFrames={PRISM_FRAMES}
        fps={30}
        width={1080}
        height={1080}
      />
      <Composition
        id="ShowcaseGlassCard"
        component={GlassCard}
        durationInFrames={GLASS_CARD_FRAMES}
        fps={30}
        width={1080}
        height={1080}
      />
      <Composition
        id="ShowcaseToggle"
        component={Toggle}
        durationInFrames={TOGGLE_FRAMES}
        fps={30}
        width={1080}
        height={1080}
      />
      <Composition
        id="ShowcaseLike"
        component={Like}
        durationInFrames={LIKE_FRAMES}
        fps={30}
        width={1080}
        height={1080}
      />
      <Composition
        id="ShowcaseSlider"
        component={Slider}
        durationInFrames={SLIDER_FRAMES}
        fps={30}
        width={1080}
        height={1080}
      />
    </>
  );
};
