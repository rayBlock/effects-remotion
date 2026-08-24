import {
  AbsoluteFill,
  HtmlInCanvas,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
  type EffectsProp,
} from "remotion";
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { wipe, type WipeDirection } from "@remotion/transitions/wipe";
import { webGpuComputeField } from "./webgpu-signal-effect";
import { sliceBloomTransition } from "./html-gpu-transition";

const SCENE_FRAMES = 170;
const TRANSITION_FRAMES = 30;
const SCENE_COUNT = 7;
const EFFECT_SCALE = 0.5;

export const WEBGPU_PLAYGROUND_FRAMES = SCENE_COUNT * SCENE_FRAMES - (SCENE_COUNT - 1) * TRANSITION_FRAMES;
const transitionTiming = linearTiming({ durationInFrames: TRANSITION_FRAMES });

const fontStack =
  'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const monoStack =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace';

const ease = (frame: number, start: number, end: number) =>
  interpolate(frame, [start, end], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: (t) => 1 - Math.pow(1 - t, 3),
  });

const cycle = (frame: number, duration: number, offset = 0) =>
  0.5 + 0.5 * Math.sin(((frame + offset) / duration) * Math.PI * 2 - Math.PI / 2);

const effect = (
  frame: number,
  variant: 0 | 1 | 2 | 3 | 4 | 5,
  options: {
    seed: number;
    intensity?: number;
    scale?: number;
    mix?: number;
    progress?: number;
    speed?: number;
  },
): EffectsProp => [
  webGpuComputeField({
    time: frame * (options.speed ?? 1) + options.seed * 19,
    progress: options.progress ?? cycle(frame, 124, options.seed * 7),
    intensity: options.intensity ?? 0.92,
    scale: options.scale ?? 0.8,
    seed: options.seed,
    mix: options.mix ?? 0.88,
    variant,
  }),
];

const stageStyle = {
  background: "#05070a",
  color: "#f7f1e8",
  fontFamily: fontStack,
  overflow: "hidden",
} satisfies React.CSSProperties;

const strokeText = {
  WebkitTextStroke: "1.3px #05070a",
  paintOrder: "stroke fill",
  textShadow: "0 4px 0 #05070a, 0 28px 72px rgba(5,7,10,0.9)",
} satisfies React.CSSProperties;

const GpuHtmlSurface: React.FC<{
  effects: EffectsProp;
  children: React.ReactNode;
  opacity?: number;
  style?: React.CSSProperties;
}> = ({ effects, children, opacity = 1, style }) => {
  const { width, height } = useVideoConfig();
  const effectWidth = Math.round(width * EFFECT_SCALE);
  const effectHeight = Math.round(height * EFFECT_SCALE);

  return (
    <HtmlInCanvas
      width={effectWidth}
      height={effectHeight}
      pixelDensity={1}
      effects={effects}
      style={{ width: "100%", height: "100%", opacity, ...style }}
    >
      <div
        style={{
          width: effectWidth,
          height: effectHeight,
          background: "#071015",
          position: "relative",
          overflow: "hidden",
          color: "#f7f1e8",
          fontFamily: fontStack,
        }}
      >
        {children}
      </div>
    </HtmlInCanvas>
  );
};

const RawHtmlPreview: React.FC<{ children: React.ReactNode; label: string }> = ({ children, label }) => {
  const { width, height } = useVideoConfig();
  const effectWidth = Math.round(width * EFFECT_SCALE);
  const effectHeight = Math.round(height * EFFECT_SCALE);

  return (
    <div
      style={{
        position: "absolute",
        left: 118,
        bottom: 118,
        width: 420,
        height: 236,
        overflow: "hidden",
        border: "1px solid rgba(247,241,232,0.28)",
        background: "#071015",
        boxShadow: "0 24px 70px rgba(5,7,10,0.62)",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 14,
          top: 12,
          zIndex: 2,
          color: "#fff07c",
          fontFamily: monoStack,
          fontSize: 15,
          fontWeight: 800,
          textShadow: "0 2px 0 #05070a",
        }}
      >
        {label}
      </div>
      <div
        style={{
          width: effectWidth,
          height: effectHeight,
          position: "relative",
          transformOrigin: "top left",
          transform: `scale(${420 / effectWidth})`,
          opacity: 0.86,
        }}
      >
        {children}
      </div>
    </div>
  );
};

const SceneShell: React.FC<{ children: React.ReactNode; wash?: string }> = ({ children, wash }) => (
  <AbsoluteFill style={stageStyle}>
    <AbsoluteFill
      style={{
        background:
          wash ??
          "radial-gradient(circle at 76% 24%, rgba(244,91,105,0.16), transparent 30%), linear-gradient(100deg, rgba(5,7,10,0.18), rgba(5,7,10,0.76))",
      }}
    />
    <div
      style={{
        position: "absolute",
        inset: 54,
        border: "1px solid rgba(247,241,232,0.14)",
        boxShadow: "inset 0 0 120px rgba(5,7,10,0.58)",
      }}
    />
    {children}
  </AbsoluteFill>
);

const PosterSource: React.FC = () => (
  <>
    <div
      style={{
        position: "absolute",
        inset: 44,
        display: "grid",
        gridTemplateColumns: "1.2fr 0.8fr",
        gridTemplateRows: "1fr 1fr",
        gap: 18,
        fontWeight: 930,
        letterSpacing: -2,
      }}
    >
      {["DOM", "WGSL", "TRACKS", "GPU"].map((label, index) => (
        <div
          key={label}
          style={{
            display: "flex",
            alignItems: index === 1 ? "flex-end" : "center",
            justifyContent: index % 2 === 0 ? "flex-start" : "flex-end",
            padding: 28,
            border: "1px solid rgba(247,241,232,0.22)",
            background:
              index === 2
                ? "linear-gradient(135deg, rgba(255,240,124,0.82), rgba(23,184,144,0.12))"
                : "rgba(247,241,232,0.07)",
            color: index === 2 ? "#05070a" : "#f7f1e8",
            fontSize: index === 2 ? 86 : 108,
            lineHeight: 0.84,
          }}
        >
          {label}
        </div>
      ))}
    </div>
    <div
      style={{
        position: "absolute",
        left: 64,
        right: 64,
        top: 252,
        height: 7,
        background: "#f45b69",
        transform: "rotate(-8deg)",
      }}
    />
  </>
);

const LensSource: React.FC<{ frame: number }> = ({ frame }) => {
  const drift = Math.sin(frame / 30) * 22;

  return (
    <>
      <div
        style={{
          position: "absolute",
          inset: 44,
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: 16,
          transform: `translateX(${drift}px)`,
        }}
      >
        {["React DOM", "captured", "sampled", "warped", "graded", "returned"].map((label, index) => (
          <div
            key={label}
            style={{
              minHeight: 118,
              padding: 22,
              border: "1px solid rgba(247,241,232,0.24)",
              background: index % 2 === 0 ? "rgba(23,184,144,0.22)" : "rgba(255,240,124,0.12)",
              fontSize: 34,
              fontWeight: 850,
              display: "flex",
              alignItems: index > 2 ? "flex-end" : "flex-start",
            }}
          >
            {label}
          </div>
        ))}
      </div>
      <div
        style={{
          position: "absolute",
          width: 300,
          height: 300,
          border: "18px solid rgba(247,241,232,0.62)",
          left: 330 + Math.sin(frame / 28) * 90,
          top: 110 + Math.cos(frame / 34) * 60,
          borderRadius: "50%",
          boxShadow: "0 0 70px rgba(23,184,144,0.6)",
        }}
      />
    </>
  );
};

const SliceSource: React.FC<{ frame: number }> = ({ frame }) => (
  <div
    style={{
      position: "absolute",
      inset: 34,
      display: "grid",
      gridTemplateColumns: "1fr 1.5fr 0.8fr",
      gap: 14,
      transform: `skewY(${Math.sin(frame / 34) * 1.8}deg)`,
    }}
  >
    {[
      ["type", "Captured HTML can be torn like material."],
      ["media", "Each strip keeps layout, edges, and alpha."],
      ["cut", "Progress drives the fracture."],
    ].map(([label, body], index) => (
      <div
        key={label}
        style={{
          padding: 24,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          border: "1px solid rgba(247,241,232,0.22)",
          background: index === 1 ? "rgba(244,91,105,0.24)" : "rgba(247,241,232,0.08)",
          minHeight: 470,
        }}
      >
        <div style={{ fontFamily: monoStack, fontSize: 18, color: "#fff07c" }}>{label}</div>
        <div style={{ fontSize: index === 1 ? 56 : 38, lineHeight: 0.98, fontWeight: 900 }}>{body}</div>
      </div>
    ))}
  </div>
);

const CodeSource: React.FC = () => (
  <div
    style={{
      position: "absolute",
      inset: 40,
      display: "grid",
      gridTemplateColumns: "1fr 1fr",
      gap: 18,
      fontFamily: monoStack,
    }}
  >
    <pre
      style={{
        margin: 0,
        padding: 24,
        whiteSpace: "pre-wrap",
        fontSize: 20,
        lineHeight: 1.24,
        border: "1px solid rgba(247,241,232,0.22)",
        background: "rgba(5,7,10,0.72)",
      }}
    >{`effects={[
  webGpuComputeField({
    variant: "heat",
    progress,
    mix: track.opacity
  })
]}`}</pre>
    <div
      style={{
        padding: 24,
        display: "grid",
        alignContent: "space-between",
        border: "1px solid rgba(247,241,232,0.22)",
        background: "rgba(255,240,124,0.16)",
      }}
    >
      <div style={{ fontSize: 18, color: "#fff07c" }}>AnimationTrackResult</div>
      <div style={{ fontSize: 44, lineHeight: 0.98, fontWeight: 900, fontFamily: fontStack }}>
        opacity, scale, translate, rotate, blur
      </div>
      <div style={{ fontSize: 22, color: "rgba(247,241,232,0.82)" }}>
        mapped into progress and absolute shader params
      </div>
    </div>
  </div>
);

const PortalSource: React.FC = () => (
  <div
    style={{
      position: "absolute",
      inset: 32,
      display: "grid",
      placeItems: "center",
      background:
        "repeating-linear-gradient(90deg, rgba(247,241,232,0.12) 0 2px, transparent 2px 44px), repeating-linear-gradient(0deg, rgba(247,241,232,0.1) 0 2px, transparent 2px 44px)",
    }}
  >
    <div
      style={{
        width: 520,
        height: 520,
        borderRadius: "50%",
        border: "1px solid rgba(247,241,232,0.64)",
        display: "grid",
        placeItems: "center",
        fontSize: 92,
        fontWeight: 930,
        lineHeight: 0.84,
        textAlign: "center",
        color: "#fff07c",
      }}
    >
      TRANSITION
    </div>
  </div>
);

const RegistrySource: React.FC<{ frame: number }> = ({ frame }) => (
  <div
    style={{
      position: "absolute",
      inset: 38,
      display: "grid",
      gridTemplateColumns: "repeat(3, 1fr)",
      gridTemplateRows: "repeat(2, 1fr)",
      gap: 14,
    }}
  >
    {["liquid", "slice", "compute", "mosaic", "portal", "track bridge"].map((name, index) => (
      <div
        key={name}
        style={{
          padding: 22,
          border: "1px solid rgba(247,241,232,0.22)",
          background:
            index === 5
              ? "linear-gradient(135deg, rgba(255,240,124,0.72), rgba(23,184,144,0.28))"
              : "rgba(247,241,232,0.08)",
          color: index === 5 ? "#05070a" : "#f7f1e8",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          transform: `translateY(${Math.sin(frame / 22 + index) * 10}px)`,
        }}
      >
        <div style={{ fontFamily: monoStack, fontSize: 16 }}>{`effect.${name.replace(" ", "_")}`}</div>
        <div style={{ fontSize: 36, lineHeight: 0.94, fontWeight: 900 }}>{name}</div>
      </div>
    ))}
  </div>
);

const LabPanel: React.FC<{
  title: string;
  body: string;
  accent: string;
  layout: "bands" | "code" | "poster";
}> = ({ title, body, accent, layout }) => (
  <AbsoluteFill style={{ background: "#071015", color: "#f7f1e8", fontFamily: fontStack, overflow: "hidden" }}>
    {layout === "bands" ? (
      <div
        style={{
          position: "absolute",
          inset: 70,
          display: "grid",
          gridTemplateColumns: "1.2fr 0.7fr 1fr",
          gap: 18,
          transform: "rotate(-4deg)",
        }}
      >
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            style={{
              border: "1px solid rgba(247,241,232,0.22)",
              background: index === 1 ? accent : "rgba(247,241,232,0.08)",
              opacity: index === 1 ? 0.82 : 1,
            }}
          />
        ))}
      </div>
    ) : null}
    {layout === "code" ? (
      <pre
        style={{
          position: "absolute",
          right: 88,
          top: 94,
          width: 680,
          margin: 0,
          padding: 28,
          fontFamily: monoStack,
          fontSize: 28,
          lineHeight: 1.26,
          color: "#f7f1e8",
          background: "rgba(5,7,10,0.78)",
          border: "1px solid rgba(247,241,232,0.24)",
          whiteSpace: "pre-wrap",
        }}
      >{`makeHtmlInCanvasPresentation(shader)

TransitionSeries.Transition({
  presentation,
  timing
})`}</pre>
    ) : null}
    {layout === "poster" ? (
      <div
        style={{
          position: "absolute",
          right: 120,
          bottom: 118,
          width: 620,
          height: 360,
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 14,
        }}
      >
        {["outgoing DOM", "incoming DOM", "canvas draw", "WebGPU pass"].map((item, index) => (
          <div
            key={item}
            style={{
              display: "grid",
              placeItems: "center",
              textAlign: "center",
              padding: 20,
              fontSize: 34,
              lineHeight: 0.95,
              fontWeight: 900,
              background: index === 3 ? accent : "rgba(247,241,232,0.08)",
              color: index === 3 ? "#05070a" : "#f7f1e8",
              border: "1px solid rgba(247,241,232,0.22)",
            }}
          >
            {item}
          </div>
        ))}
      </div>
    ) : null}
    <div
      style={{
        position: "absolute",
        left: 92,
        bottom: 90,
        width: 860,
      }}
    >
      <div style={{ color: accent, fontSize: 24, fontWeight: 850, marginBottom: 18 }}>actual custom transition</div>
      <div style={{ fontSize: 96, lineHeight: 0.88, fontWeight: 930, ...strokeText }}>{title}</div>
      <div style={{ marginTop: 22, fontSize: 27, lineHeight: 1.16, fontWeight: 700, maxWidth: 760 }}>{body}</div>
    </div>
  </AbsoluteFill>
);

const labTransition = (accent: string, variant: 0 | 1 | 2 | 3 | 4 | 5, seed: number) => (
  <TransitionSeries.Transition
    timing={linearTiming({ durationInFrames: 24 })}
    presentation={sliceBloomTransition({
      accent,
      slices: 12,
      slant: 0.2,
      softness: 0.16,
      effects: transitionEffects(variant, seed),
    })}
  />
);

const TransitionLabScene: React.FC = () => (
  <AbsoluteFill style={{ background: "#05070a", overflow: "hidden" }}>
    <TransitionSeries>
      <TransitionSeries.Sequence durationInFrames={64} name="Custom Transition Source">
        <LabPanel
          title="TransitionSeries captures DOM"
          body="Outgoing and incoming React layouts are captured into offscreen canvases at the cut point."
          accent="#17b890"
          layout="bands"
        />
      </TransitionSeries.Sequence>
      {labTransition("#f45b69", 2, 71)}
      <TransitionSeries.Sequence durationInFrames={64} name="Custom Transition Shader">
        <LabPanel
          title="The transition draws both scenes"
          body="A custom shader decides where old pixels and new pixels live during the overlap."
          accent="#f45b69"
          layout="code"
        />
      </TransitionSeries.Sequence>
      {labTransition("#fff07c", 4, 73)}
      <TransitionSeries.Sequence durationInFrames={64} name="Custom Transition WebGPU">
        <LabPanel
          title="Then effects process the transition"
          body="The transition canvas is fed through Remotion effects, including the WebGPU backend."
          accent="#fff07c"
          layout="poster"
        />
      </TransitionSeries.Sequence>
    </TransitionSeries>
  </AbsoluteFill>
);

const RegistryCards: React.FC = () => {
  const frame = useCurrentFrame();
  const cards = [
    ["liquid", "progress + bend"],
    ["slice", "progress + count"],
    ["compute", "time + intensity"],
    ["mosaic", "cells + threshold"],
    ["portal", "radius + turbulence"],
    ["track bridge", "plain numbers in"],
  ];

  return (
    <div
      style={{
        position: "absolute",
        left: 104,
        right: 104,
        bottom: 128,
        display: "grid",
        gridTemplateColumns: "repeat(6, 1fr)",
        gap: 12,
      }}
    >
      {cards.map(([name, params], index) => (
        <div
          key={name}
          style={{
            minHeight: 170,
            padding: 18,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            background: index === 5 ? "rgba(255,240,124,0.9)" : "rgba(5,7,10,0.72)",
            color: index === 5 ? "#05070a" : "#f7f1e8",
            border: "1px solid rgba(247,241,232,0.2)",
            boxShadow: "0 24px 60px rgba(5,7,10,0.45)",
            transform: `translateY(${Math.sin(frame / 24 + index) * 8}px)`,
          }}
        >
          <div style={{ fontFamily: monoStack, fontSize: 15, color: index === 5 ? "#05070a" : "#fff07c" }}>
            {params}
          </div>
          <div style={{ fontSize: 30, lineHeight: 0.94, fontWeight: 900 }}>{name}</div>
        </div>
      ))}
    </div>
  );
};

const TitleBlock: React.FC<{
  label?: string;
  title: string;
  body: string;
  accent?: string;
  left?: number;
  top?: number;
  bottom?: number;
  width?: number;
}> = ({ label, title, body, accent = "#fff07c", left = 96, top, bottom = 96, width = 900 }) => {
  const frame = useCurrentFrame();
  const inP = ease(frame, 8, 34);

  return (
    <div
      style={{
        position: "absolute",
        left,
        top,
        bottom: top === undefined ? bottom : undefined,
        width,
        opacity: inP,
        transform: `translateY(${(1 - inP) * 42}px)`,
      }}
    >
      {label ? (
        <div
          style={{
            color: accent,
            fontSize: 24,
            lineHeight: 1,
            fontWeight: 850,
            marginBottom: 18,
            textShadow: "0 2px 0 #05070a",
          }}
        >
          {label}
        </div>
      ) : null}
      <div
        style={{
          color: "#f7f1e8",
          fontSize: title.length > 24 ? 82 : 112,
          lineHeight: 0.88,
          fontWeight: 930,
          letterSpacing: 0,
          ...strokeText,
        }}
      >
        {title}
      </div>
      <div
        style={{
          marginTop: 22,
          maxWidth: 780,
          color: "rgba(247,241,232,0.9)",
          fontSize: 25,
          lineHeight: 1.16,
          fontWeight: 680,
          textShadow: "0 2px 0 #05070a",
        }}
      >
        {body}
      </div>
    </div>
  );
};

const SpecList: React.FC<{ items: string[]; accent?: string; right?: number; bottom?: number }> = ({
  items,
  accent = "#17b890",
  right = 92,
  bottom = 92,
}) => {
  const frame = useCurrentFrame();

  return (
    <div
      style={{
        position: "absolute",
        right,
        bottom,
        width: 520,
        display: "grid",
        gap: 12,
      }}
    >
      {items.map((item, index) => (
        <div
          key={item}
          style={{
            minHeight: 62,
            padding: "14px 18px",
            display: "flex",
            alignItems: "center",
            gap: 14,
            border: "1px solid rgba(247,241,232,0.18)",
            background: "rgba(5,7,10,0.58)",
            transform: `translateX(${Math.sin(frame / 26 + index) * 8}px)`,
          }}
        >
          <div style={{ width: 28, height: 3, background: accent }} />
          <strong style={{ color: "#f7f1e8", fontSize: 22, lineHeight: 1.06, fontWeight: 780 }}>{item}</strong>
        </div>
      ))}
    </div>
  );
};

const OpeningScene: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <SceneShell wash="linear-gradient(100deg, rgba(5,7,10,0.1), rgba(5,7,10,0.6))">
      <GpuHtmlSurface effects={effect(frame, 0, { seed: 8, intensity: 0.66, scale: 0.54, mix: 0.56 })}>
        <PosterSource />
      </GpuHtmlSurface>
      <TitleBlock
        label="@remotion/effects"
        title="HTML becomes GPU material"
        body="DOM is captured into canvas, uploaded as a texture, then shaped with WGSL and compute passes."
        accent="#fff07c"
        width={1040}
      />
      <SpecList items={["HTML in canvas", "WebGPU backend", "storage texture pass"]} accent="#fff07c" />
    </SceneShell>
  );
};

const DomLensScene: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <SceneShell>
      <div
        style={{
          position: "absolute",
          left: 76,
          top: 86,
          width: 1110,
          height: 820,
          overflow: "hidden",
          border: "1px solid rgba(247,241,232,0.18)",
          transform: `rotate(${Math.sin(frame / 52) * 1.3}deg)`,
        }}
      >
        <GpuHtmlSurface effects={effect(frame, 1, { seed: 14, intensity: 0.9, scale: 0.42, mix: 0.9, speed: 0.86 })}>
          <LensSource frame={frame} />
        </GpuHtmlSurface>
      </div>
      <RawHtmlPreview label="source DOM before shader">
        <LensSource frame={frame} />
      </RawHtmlPreview>
      <TitleBlock
        label="source texture"
        title="Warp the actual layout"
        body="The shader reads the captured DOM texture. Text, boxes, alpha, and transforms become sampleable pixels."
        accent="#17b890"
        left={1230}
        top={190}
        width={570}
      />
      <SpecList items={["UV displacement", "source-aware blend", "no raster export step"]} right={120} bottom={118} accent="#17b890" />
    </SceneShell>
  );
};

const SliceScene: React.FC = () => {
  const frame = useCurrentFrame();
  const progress = ease(frame, 20, 118);

  return (
    <SceneShell wash="radial-gradient(circle at 25% 30%, rgba(244,91,105,0.22), transparent 34%), linear-gradient(100deg, rgba(5,7,10,0.76), rgba(5,7,10,0.28))">
      <GpuHtmlSurface effects={effect(frame, 2, { seed: 22, progress, intensity: 0.84, scale: 0.82, mix: 0.68 })}>
        <SliceSource frame={frame} />
      </GpuHtmlSurface>
      <TitleBlock
        label="custom transition"
        title="Slice it without flattening it first"
        body="HTML layouts can be treated like a live texture, then pulled into strips, color offsets, and fracture wipes."
        accent="#f45b69"
        left={104}
        top={108}
        width={780}
      />
      <div
        style={{
          position: "absolute",
          right: 118,
          top: 124,
          width: 460,
          fontFamily: monoStack,
          fontSize: 24,
          lineHeight: 1.35,
          color: "#f7f1e8",
          textShadow: "0 2px 0 #05070a",
        }}
      >
        {`progress ${progress.toFixed(2)}
source: HTMLElement
backend: webgpu
pass: render + sample`}
      </div>
    </SceneShell>
  );
};

const ComputeScene: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <SceneShell wash="radial-gradient(circle at 54% 42%, rgba(255,240,124,0.18), transparent 34%), linear-gradient(90deg, rgba(5,7,10,0.42), rgba(5,7,10,0.72))">
      <GpuHtmlSurface effects={effect(frame, 3, { seed: 33, intensity: 0.9, scale: 1.05, mix: 0.76, speed: 1.08 })}>
        <CodeSource />
      </GpuHtmlSurface>
      <TitleBlock
        label="compute shader"
        title="Generate pixels before compositing"
        body="A compute pass writes a storage texture. The render pass then samples both the field and the captured source."
        accent="#fff07c"
        left={92}
        bottom={94}
        width={860}
      />
      <SpecList items={["dispatch workgroups", "write storage texture", "composite over source"]} accent="#fff07c" />
    </SceneShell>
  );
};

const TransitionScene: React.FC = () => {
  const frame = useCurrentFrame();
  const progress = ease(frame, 8, 126);

  return (
    <SceneShell wash="radial-gradient(circle at 50% 50%, rgba(23,184,144,0.22), transparent 42%), linear-gradient(90deg, rgba(5,7,10,0.72), rgba(5,7,10,0.34))">
      <GpuHtmlSurface effects={effect(frame, 4, { seed: 45, progress, intensity: 1, scale: 1.12, mix: 0.96 })}>
        <PortalSource />
      </GpuHtmlSurface>
      <TitleBlock
        label="transition matter"
        title="A wipe can be a shader scene"
        body="The transition is not only a CSS clip. It can be a procedural tunnel that still samples the outgoing DOM."
        accent="#17b890"
        left={106}
        top={116}
        width={840}
      />
      <div
        style={{
          position: "absolute",
          left: 112,
          bottom: 96,
          width: 720,
          height: 22,
          border: "1px solid rgba(247,241,232,0.28)",
          background: "rgba(5,7,10,0.58)",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${progress * 100}%`,
            background: "linear-gradient(90deg, #17b890, #fff07c)",
          }}
        />
      </div>
    </SceneShell>
  );
};

const RegistryScene: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <SceneShell wash="radial-gradient(circle at 78% 36%, rgba(255,240,124,0.18), transparent 38%), linear-gradient(100deg, rgba(5,7,10,0.3), rgba(5,7,10,0.78))">
      <GpuHtmlSurface effects={effect(frame, 5, { seed: 61, intensity: 0.68, scale: 0.64, mix: 0.48, speed: 0.92 })}>
        <RegistrySource frame={frame} />
      </GpuHtmlSurface>
      <TitleBlock
        label="driffs registry fit"
        title="Track values become effect params"
        body="Progress-like values bind directly. Absolute values map through ranges for pixels, angles, cells, and intensity."
        accent="#fff07c"
        left={104}
        top={116}
        width={920}
      />
      <RegistryCards />
    </SceneShell>
  );
};

const ChapterProgress: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: 54,
          right: 54,
          bottom: 44,
          height: 4,
          background: "rgba(247,241,232,0.14)",
        }}
      >
        <div
          style={{
            width: `${(frame / (WEBGPU_PLAYGROUND_FRAMES - 1)) * 100}%`,
            height: "100%",
            background: "linear-gradient(90deg, #fff07c, #17b890, #f45b69)",
          }}
        />
      </div>
    </AbsoluteFill>
  );
};

const transitionEffects = (variant: 0 | 1 | 2 | 3 | 4 | 5, seed: number): EffectsProp => [
  webGpuComputeField({
    time: seed * 31,
    progress: 0.5,
    intensity: 0.46,
    scale: 0.62,
    seed,
    mix: 0.14,
    variant,
  }),
];

const transitionCut = ({
  accent,
  direction,
}: {
  accent: string;
  direction: WipeDirection;
}) => (
  <TransitionSeries.Transition
    timing={transitionTiming}
    presentation={wipe({
      direction,
      outerEnterStyle: { background: "#05070a" },
      innerEnterStyle: { boxShadow: `0 0 80px ${accent}` },
    })}
  />
);

export const WebGPUPlayground: React.FC = () => {
  return (
    <AbsoluteFill style={{ background: "#05070a" }}>
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={SCENE_FRAMES} name="HTML as GPU Material">
          <OpeningScene />
        </TransitionSeries.Sequence>
        {transitionCut({ accent: "#17b890", direction: "from-right" })}
        <TransitionSeries.Sequence durationInFrames={SCENE_FRAMES} name="Source Texture Sampling">
          <DomLensScene />
        </TransitionSeries.Sequence>
        {transitionCut({ accent: "#f45b69", direction: "from-bottom-left" })}
        <TransitionSeries.Sequence durationInFrames={SCENE_FRAMES} name="Custom Slice Transition">
          <SliceScene />
        </TransitionSeries.Sequence>
        {transitionCut({ accent: "#fff07c", direction: "from-top" })}
        <TransitionSeries.Sequence durationInFrames={SCENE_FRAMES} name="Compute Field">
          <ComputeScene />
        </TransitionSeries.Sequence>
        {transitionCut({ accent: "#17b890", direction: "from-top-right" })}
        <TransitionSeries.Sequence durationInFrames={SCENE_FRAMES} name="Portal Transition Matter">
          <TransitionScene />
        </TransitionSeries.Sequence>
        {transitionCut({ accent: "#f45b69", direction: "from-left" })}
        <TransitionSeries.Sequence durationInFrames={SCENE_FRAMES} name="HTML Transition Lab">
          <TransitionLabScene />
        </TransitionSeries.Sequence>
        {transitionCut({ accent: "#fff07c", direction: "from-bottom" })}
        <TransitionSeries.Sequence durationInFrames={SCENE_FRAMES} name="driffs Effect Registry">
          <RegistryScene />
        </TransitionSeries.Sequence>
      </TransitionSeries>
      <ChapterProgress />
    </AbsoluteFill>
  );
};
