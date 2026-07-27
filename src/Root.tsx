import "./index.css";
import { Composition } from "remotion";
import { EffectsShowcase, TOTAL_FRAMES } from "./Composition";
import { WebGPUPlayground, WEBGPU_PLAYGROUND_FRAMES } from "./WebGPUPlayground";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="LatestEffectsShowcase"
        component={EffectsShowcase}
        durationInFrames={TOTAL_FRAMES}
        fps={30}
        width={1920}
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
    </>
  );
};
