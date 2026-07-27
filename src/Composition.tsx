import { barrelDistortion } from "@remotion/effects/barrel-distortion";
import { blur } from "@remotion/effects/blur";
import { brightness } from "@remotion/effects/brightness";
import { burlap } from "@remotion/effects/burlap";
import { checkerboard } from "@remotion/effects/checkerboard";
import { chromaticAberration } from "@remotion/effects/chromatic-aberration";
import { colorKey } from "@remotion/effects/color-key";
import { contourLines } from "@remotion/effects/contour-lines";
import { contrast } from "@remotion/effects/contrast";
import { cornerPin } from "@remotion/effects/corner-pin";
import { dotGrid } from "@remotion/effects/dot-grid";
import { dropShadow } from "@remotion/effects/drop-shadow";
import { duotone } from "@remotion/effects/duotone";
import { emboss } from "@remotion/effects/emboss";
import { evolve } from "@remotion/effects/evolve";
import { fisheye } from "@remotion/effects/fisheye";
import { glow } from "@remotion/effects/glow";
import { grayscale } from "@remotion/effects/grayscale";
import { gridlines } from "@remotion/effects/gridlines";
import { halftone } from "@remotion/effects/halftone";
import { halftoneLinearGradient } from "@remotion/effects/halftone-linear-gradient";
import { hue } from "@remotion/effects/hue";
import { invert } from "@remotion/effects/invert";
import { lightTrail } from "@remotion/effects/light-trail";
import { linearGradient } from "@remotion/effects/linear-gradient";
import { linearGradientTint } from "@remotion/effects/linear-gradient-tint";
import { linearProgressiveBlur } from "@remotion/effects/linear-progressive-blur";
import { lines } from "@remotion/effects/lines";
import { mirror } from "@remotion/effects/mirror";
import { noise } from "@remotion/effects/noise";
import { noiseDisplacement } from "@remotion/effects/noise-displacement";
import { pattern } from "@remotion/effects/pattern";
import { pixelDissolve } from "@remotion/effects/pixel-dissolve";
import { pixelate } from "@remotion/effects/pixelate";
import { radialProgressiveBlur } from "@remotion/effects/radial-progressive-blur";
import { rings } from "@remotion/effects/rings";
import { saturation } from "@remotion/effects/saturation";
import { scale } from "@remotion/effects/scale";
import { scanlines } from "@remotion/effects/scanlines";
import { shine } from "@remotion/effects/shine";
import { shrinkwrap } from "@remotion/effects/shrinkwrap";
import { speckle } from "@remotion/effects/speckle";
import { thermalVision } from "@remotion/effects/thermal-vision";
import { tint } from "@remotion/effects/tint";
import { xyTranslate } from "@remotion/effects/translate";
import { tvSignalOff } from "@remotion/effects/tv-signal-off";
import { venetianBlinds } from "@remotion/effects/venetian-blinds";
import { vignette } from "@remotion/effects/vignette";
import { wave } from "@remotion/effects/wave";
import { waves } from "@remotion/effects/waves";
import { whiteNoise } from "@remotion/effects/white-noise";
import { zigzag } from "@remotion/effects/zigzag";
import { zoomBlur } from "@remotion/effects/zoom-blur";
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import {
  AbsoluteFill,
  createEffect,
  EffectApplyParams,
  EffectDescriptor,
  interpolate,
  Solid,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

const allEffects = [
  "barrel-distortion",
  "blur",
  "brightness",
  "burlap",
  "checkerboard",
  "chromatic-aberration",
  "color-key",
  "contrast",
  "contour-lines",
  "corner-pin",
  "dot-grid",
  "drop-shadow",
  "duotone",
  "emboss",
  "evolve",
  "fisheye",
  "glow",
  "grayscale",
  "gridlines",
  "halftone",
  "halftone-linear-gradient",
  "hue",
  "invert",
  "light-trail",
  "linear-gradient",
  "linear-gradient-tint",
  "linear-progressive-blur",
  "lines",
  "mirror",
  "noise",
  "noise-displacement",
  "pattern",
  "pixel-dissolve",
  "pixelate",
  "radial-progressive-blur",
  "rings",
  "saturation",
  "scale",
  "scanlines",
  "shine",
  "shrinkwrap",
  "speckle",
  "thermal-vision",
  "tint",
  "translate",
  "tv-signal-off",
  "venetian-blinds",
  "vignette",
  "wave",
  "waves",
  "white-noise",
  "zoom-blur",
  "zigzag",
] as const;

const clamp = (
  value: number,
  input: [number, number],
  output: [number, number],
) =>
  interpolate(value, input, output, {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

const CHAPTER_DURATIONS = {
  intro: 132,
  architecture: 196,
  generators: 270,
  color: 240,
  optics: 240,
  texture: 240,
  temporal: 220,
  transform: 220,
  custom: 252,
  htmlCanvas: 456,
  atlas: 270,
  finale: 360,
};

const TOP_LEVEL_TRANSITION_DURATIONS = [18, 16, 20, 18, 16, 20, 16, 18, 22, 20, 14, 14, 14, 14, 24] as const;
const ACTIVE_TOP_LEVEL_TRANSITION_DURATIONS = TOP_LEVEL_TRANSITION_DURATIONS.filter((_, index) => index !== 1);
const sumFrames = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const ATLAS_CHAPTER_DURATION = CHAPTER_DURATIONS.atlas;

export const TOTAL_FRAMES =
  sumFrames(Object.values(CHAPTER_DURATIONS)) +
  CHAPTER_DURATIONS.atlas * 4 -
  sumFrames(ACTIVE_TOP_LEVEL_TRANSITION_DURATIONS);

type SignalShardsParams = {
  phase?: number;
  color?: string;
};

type RadarSweepParams = {
  phase?: number;
  accent?: string;
};

type SliceMapParams = {
  phase?: number;
  slices?: number;
};

type PanelCascadeParams = {
  phase?: number;
  panels?: number;
  accent?: string;
};

const signalShards = createEffect<SignalShardsParams, null>({
  type: "custom-signal-shards",
  label: "Custom Signal Shards",
  documentationLink: null,
  backend: "2d",
  schema: {},
  calculateKey: (params) => JSON.stringify(params),
  setup: () => null,
  cleanup: () => undefined,
  validateParams: () => undefined,
  apply: ({ source, target, width, height, params }: EffectApplyParams<SignalShardsParams, null>) => {
    const context = target.getContext("2d");

    if (!context) {
      throw new Error("Could not create 2D context");
    }

    const phase = params.phase ?? 0;
    const color = params.color ?? "#fff3b0";

    context.clearRect(0, 0, width, height);
    context.drawImage(source, 0, 0, width, height);
    context.save();
    context.globalCompositeOperation = "screen";

    for (let index = 0; index < 15; index++) {
      const local = (phase + index * 0.083) % 1;
      const row = index % 5;
      const column = Math.floor(index / 5);
      const x = width * (-0.12 + column * 0.39 + local * 0.3);
      const y = height * (0.1 + row * 0.16 + Math.sin(local * Math.PI * 2 + index) * 0.05);
      const shardWidth = width * (0.18 + (index % 3) * 0.055);
      const shardHeight = height * (0.048 + (index % 2) * 0.026);
      const skew = width * (0.035 + local * 0.05);

      context.globalAlpha = 0.34 + 0.46 * (1 - local);
      context.fillStyle = index % 3 === 0 ? color : index % 3 === 1 ? "#17b890" : "#f45b69";
      context.strokeStyle = "rgba(247, 241, 232, 0.74)";
      context.lineWidth = Math.max(3, width * 0.0032);
      context.beginPath();
      context.moveTo(x + skew, y);
      context.lineTo(x + shardWidth + skew, y);
      context.lineTo(x + shardWidth - skew, y + shardHeight);
      context.lineTo(x - skew, y + shardHeight);
      context.closePath();
      context.fill();
      context.stroke();
    }

    context.restore();
  },
});

const radarSweep = createEffect<RadarSweepParams, null>({
  type: "custom-radar-sweep",
  label: "Custom Radar Sweep",
  documentationLink: null,
  backend: "2d",
  schema: {},
  calculateKey: (params) => JSON.stringify(params),
  setup: () => null,
  cleanup: () => undefined,
  validateParams: () => undefined,
  apply: ({ source, target, width, height, params }: EffectApplyParams<RadarSweepParams, null>) => {
    const context = target.getContext("2d");

    if (!context) {
      throw new Error("Could not create 2D context");
    }

    const phase = params.phase ?? 0;
    const accent = params.accent ?? "#17b890";
    const centerX = width * 0.58;
    const centerY = height * 0.46;
    const maxRadius = Math.max(width, height) * 0.62;

    context.clearRect(0, 0, width, height);
    context.drawImage(source, 0, 0, width, height);
    context.save();
    context.globalCompositeOperation = "screen";
    context.lineCap = "round";

    for (let ring = 1; ring <= 7; ring++) {
      context.globalAlpha = 0.08 + ring * 0.025;
      context.strokeStyle = ring % 2 === 0 ? accent : "#fff07c";
      context.lineWidth = Math.max(1.5, width * 0.0018);
      context.beginPath();
      context.arc(centerX, centerY, (maxRadius * ring) / 7, 0, Math.PI * 2);
      context.stroke();
    }

    for (let spoke = 0; spoke < 18; spoke++) {
      const angle = (spoke / 18) * Math.PI * 2 + phase * Math.PI * 0.25;
      context.globalAlpha = spoke % 3 === 0 ? 0.22 : 0.08;
      context.strokeStyle = "#f7f1e8";
      context.lineWidth = Math.max(1, width * 0.0012);
      context.beginPath();
      context.moveTo(centerX, centerY);
      context.lineTo(centerX + Math.cos(angle) * maxRadius, centerY + Math.sin(angle) * maxRadius);
      context.stroke();
    }

    const sweepAngle = phase * Math.PI * 2;
    const gradient = context.createRadialGradient(centerX, centerY, 0, centerX, centerY, maxRadius);
    gradient.addColorStop(0, `${accent}88`);
    gradient.addColorStop(0.48, `${accent}36`);
    gradient.addColorStop(1, `${accent}00`);
    context.globalAlpha = 0.62;
    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(centerX, centerY);
    context.arc(centerX, centerY, maxRadius, sweepAngle - 0.28, sweepAngle + 0.04);
    context.closePath();
    context.fill();

    for (let blip = 0; blip < 22; blip++) {
      const local = (phase + blip * 0.071) % 1;
      const angle = blip * 2.27 + local * 0.55;
      const radius = maxRadius * (0.16 + ((blip * 37) % 72) / 100);
      const x = centerX + Math.cos(angle) * radius;
      const y = centerY + Math.sin(angle) * radius;
      context.globalAlpha = 0.24 + (1 - local) * 0.5;
      context.fillStyle = blip % 4 === 0 ? "#fff07c" : accent;
      context.beginPath();
      context.arc(x, y, width * (0.004 + (blip % 3) * 0.0017), 0, Math.PI * 2);
      context.fill();
    }

    context.restore();
  },
});

const sliceMap = createEffect<SliceMapParams, null>({
  type: "custom-slice-map",
  label: "Custom Slice Map",
  documentationLink: null,
  backend: "2d",
  schema: {},
  calculateKey: (params) => JSON.stringify(params),
  setup: () => null,
  cleanup: () => undefined,
  validateParams: () => undefined,
  apply: ({ source, target, width, height, params }: EffectApplyParams<SliceMapParams, null>) => {
    const context = target.getContext("2d");

    if (!context) {
      throw new Error("Could not create 2D context");
    }

    const phase = params.phase ?? 0;
    const slices = params.slices ?? 18;

    context.clearRect(0, 0, width, height);
    context.fillStyle = "#05070a";
    context.fillRect(0, 0, width, height);

    for (let index = 0; index < slices; index++) {
      const sliceHeight = height / slices;
      const y = index * sliceHeight;
      const drift = Math.sin(phase * Math.PI * 2 + index * 0.78) * width * 0.045;
      const scaleX = 1 + Math.sin(phase * Math.PI * 2 + index) * 0.02;

      context.save();
      context.globalAlpha = 0.82 + (index % 4) * 0.035;
      context.translate(drift, 0);
      context.scale(scaleX, 1);
      context.drawImage(source, 0, y, width, sliceHeight + 2, 0, y, width, sliceHeight + 2);
      context.restore();

      if (index % 3 === 0) {
        context.globalAlpha = 0.38;
        context.fillStyle = index % 2 === 0 ? "#fff07c" : "#f45b69";
        context.fillRect(Math.max(0, drift), y + sliceHeight - 2, width * 0.72, 2);
      }
    }

    context.save();
    context.globalCompositeOperation = "screen";
    context.globalAlpha = 0.24;
    context.drawImage(source, width * 0.018, 0, width, height);
    context.globalAlpha = 0.18;
    context.drawImage(source, -width * 0.02, 0, width, height);
    context.restore();
  },
});

const panelCascade = createEffect<PanelCascadeParams, null>({
  type: "custom-panel-cascade",
  label: "Custom Panel Cascade",
  documentationLink: null,
  backend: "2d",
  schema: {},
  calculateKey: (params) => JSON.stringify(params),
  setup: () => null,
  cleanup: () => undefined,
  validateParams: () => undefined,
  apply: ({ source, target, width, height, params }: EffectApplyParams<PanelCascadeParams, null>) => {
    const context = target.getContext("2d");

    if (!context) {
      throw new Error("Could not create 2D context");
    }

    const phase = params.phase ?? 0;
    const panels = params.panels ?? 8;
    const accent = params.accent ?? "#fff07c";

    context.clearRect(0, 0, width, height);
    context.fillStyle = "#05070a";
    context.fillRect(0, 0, width, height);
    context.save();
    context.globalAlpha = 0.24;
    context.filter = "blur(10px) saturate(1.2)";
    context.drawImage(source, -width * 0.04, -height * 0.04, width * 1.08, height * 1.08);
    context.restore();

    for (let index = 0; index < panels; index++) {
      const local = (phase + index / panels) % 1;
      const panelWidth = width * (0.18 + (index % 3) * 0.035);
      const panelHeight = height * (0.62 + (index % 2) * 0.2);
      const x = width * (-0.1 + local * 1.2);
      const y = height * (0.16 + Math.sin(phase * Math.PI * 2 + index) * 0.08);
      const rotate = -0.28 + (index % 4) * 0.08 + Math.sin(phase * Math.PI * 2 + index) * 0.04;

      context.save();
      context.translate(x, y);
      context.rotate(rotate);
      context.beginPath();
      context.moveTo(panelWidth * 0.08, 0);
      context.lineTo(panelWidth, panelHeight * 0.05);
      context.lineTo(panelWidth * 0.88, panelHeight);
      context.lineTo(0, panelHeight * 0.92);
      context.closePath();
      context.clip();
      context.globalAlpha = 0.58 + (index % 3) * 0.11;
      context.drawImage(
        source,
        width * ((index * 0.11 + phase * 0.16) % 0.62),
        height * ((index * 0.09) % 0.28),
        width * 0.5,
        height * 0.68,
        -panelWidth * 0.24,
        -panelHeight * 0.08,
        panelWidth * 1.42,
        panelHeight * 1.18,
      );
      context.globalCompositeOperation = "screen";
      context.globalAlpha = 0.22;
      context.fillStyle = index % 2 === 0 ? accent : "#17b890";
      context.fillRect(0, 0, panelWidth, panelHeight);
      context.globalAlpha = 0.68;
      context.strokeStyle = index % 2 === 0 ? "rgba(255, 240, 124, 0.7)" : "rgba(247, 241, 232, 0.5)";
      context.lineWidth = Math.max(2, width * 0.002);
      context.stroke();
      context.restore();
    }
  },
});

type CaptureTransitionProps = {
  bands?: number;
  twist?: number;
  bloom?: number;
  seed?: number;
};

const prismShred = ({ seed = 1 }: CaptureTransitionProps) =>
  wipe({
    direction: seed % 2 === 0 ? "from-top-right" : "from-bottom-left",
    innerEnterStyle: {
      filter: "contrast(1.2) saturate(1.35)",
      boxShadow: "inset 0 0 0 8px rgba(255, 240, 124, 0.36)",
    },
    innerExitStyle: {
      filter: "contrast(1.1) saturate(1.2)",
    },
  });

const ribbonFold = ({ seed = 1 }: CaptureTransitionProps) =>
  wipe({
    direction: seed % 2 === 0 ? "from-right" : "from-left",
    innerEnterStyle: {
      filter: "saturate(1.25)",
    },
    innerExitStyle: {
      filter: "brightness(0.86)",
    },
  });

const pixelStorm = ({ seed = 1 }: CaptureTransitionProps) =>
  slide({
    direction: seed % 2 === 0 ? "from-bottom" : "from-top",
    enterStyle: {
      filter: "contrast(1.18) saturate(1.35)",
    },
    exitStyle: {
      filter: "brightness(0.72) contrast(1.22)",
    },
  });

const SectionTitle: React.FC<{
  eyebrow: string;
  title: string;
  note: string;
  align?: "left" | "right";
}> = ({ eyebrow, title, note, align = "left" }) => (
  <div className={`section-title section-title-${align}`}>
    <span>{eyebrow}</span>
    <strong>{title}</strong>
    <em>{note}</em>
  </div>
);

const EffectCanvas: React.FC<{
  label: string;
  detail: string;
  effects: EffectDescriptor<unknown>[];
  className?: string;
}> = ({ label, detail, effects, className }) => (
  <div className={`effect-canvas ${className ?? ""}`}>
    <Solid width={960} height={540} color="#111318" effects={effects} style={{ width: "100%", height: "100%" }} />
    <div className="canvas-caption">
      <span>{label}</span>
      <em>{detail}</em>
    </div>
  </div>
);

const EffectTile: React.FC<{
  name: EffectName;
  index: number;
  compact?: boolean;
}> = ({ name, index, compact = false }) => {
  const frame = useCurrentFrame();
  const float = Math.sin((frame + index * 19) / 38);
  const rotateY = compact ? float * 2.5 : -7 + (index % 3) * 7 + float * 2;
  const rotateX = compact ? float * -1.5 : 3 + float * 1.8;
  const lift = compact ? float * 4 : float * 12;

  return (
    <div
      className={`effect-tile ${compact ? "compact" : ""}`}
      style={{
        transform: `perspective(1200px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(${lift}px)`,
      }}
    >
      <Solid
        width={480}
        height={270}
        color="#101216"
        effects={[...effectPreview(name, frame, index), ...tilePresentationEffects(frame, index, compact)]}
        style={{ width: "100%", height: "100%" }}
      />
      <span>{name}</span>
    </div>
  );
};

const EffectAtlas: React.FC<{ group: (typeof effectGroups)[number]; startIndex: number }> = ({ group, startIndex }) => {
  const frame = useCurrentFrame();
  const pageSize = 3;
  const pageCount = Math.ceil(group.names.length / pageSize);
  const pageDuration = Math.ceil(ATLAS_CHAPTER_DURATION / pageCount);
  const page = Math.min(pageCount - 1, Math.floor(frame / pageDuration));
  const names = group.names.slice(page * pageSize, page * pageSize + pageSize);

  return (
    <div className={`effect-atlas layout-${page}`}>
      <div className="atlas-heading">
        <span>{group.title}</span>
        <b>
          {page + 1} / {pageCount}
        </b>
      </div>
      <div className="atlas-grid">
        {names.map((name, index) => (
          <EffectTile key={name} name={name} index={startIndex + page * pageSize + index} />
        ))}
      </div>
    </div>
  );
};

const baseGradient = (frame: number, palette = 0) =>
  linearGradient({
    start: [0, 0],
    end: [1, 1],
    startColor: palette % 2 === 0 ? "#17b890" : "#f45b69",
    endColor: palette % 3 === 0 ? "#fff07c" : "#315c47",
  });

const materialPlate = (frame: number, index: number): EffectDescriptor<unknown>[] => {
  switch (index % 7) {
    case 0:
      return [
        baseGradient(frame, index),
        lines({
          colors: ["#101216", "#17b890", "#fff07c"],
          thickness: 24,
          gap: 10,
          angle: -18,
          offset: frame * 2.4,
        }),
        gridlines({
          gridSize: 78,
          lineWidth: 2,
          lineColor: "#f7f1e8",
          perspective: 760,
          rotationX: 54,
          offsetY: frame,
        }),
      ];
    case 1:
      return [
        checkerboard({
          colors: ["#101216", "#315c47", "#fff07c"],
          cellSize: 62,
          gap: 6,
          angle: -12,
          offsetX: frame * 1.8,
        }),
        scanlines({ amount: 0.14, spacing: 7, thickness: 2, offset: frame }),
      ];
    case 2:
      return [
        baseGradient(frame, index + 4),
        zigzag({
          colors: ["#101216", "#17b890", "#f45b69"],
          thickness: 22,
          gap: 20,
          amplitude: 42,
          wavelength: 210,
          offset: frame * 1.4,
        }),
        wave({ phase: frame / 18, amplitude: 12, wavelength: 240 }),
      ];
    case 3:
      return [
        baseGradient(frame, index + 2),
        pattern({ scale: 0.19, gapX: 12, gapY: 18, rowOffset: 54, offsetU: frame / 220 }),
        dotGrid({ dotSize: 4 + (index % 3) * 2, gridSize: 32 }),
      ];
    case 4:
      return [
        baseGradient(frame, index + 6),
        contourLines({
          lineColor: "#f7f1e8",
          spacing: 28,
          scale: 170,
          complexity: 0.72,
          seed: index,
          offsetX: frame,
          opacity: 0.62,
        }),
        scanlines({ amount: 0.12, spacing: 5, thickness: 1, offset: frame }),
      ];
    case 5:
      return [
        linearGradient({ startColor: "#14213d", endColor: "#f45b69", start: [0, 0], end: [1, 1] }),
        venetianBlinds({ progress: (frame % 100) / 100, slats: 28, direction: index % 2 === 0 ? "vertical" : "horizontal" }),
        lines({
          colors: ["#00000000", "#fff07c"],
          thickness: 14,
          gap: 34,
          angle: 22,
          offset: frame * 2,
        }),
      ];
    default:
      return [
        baseGradient(frame, index + 8),
        waves({
          colors: ["#101216", "#17b890", "#f7f1e8"],
          thickness: 18,
          gap: 22,
          amplitude: 34,
          wavelength: 260,
          phase: frame * 1.3,
        }),
        gridlines({
          gridSize: 90,
          lineWidth: 2,
          lineColor: "#05070a",
          perspective: 620,
          rotationX: 48,
          offsetY: frame * 0.8,
        }),
      ];
  }
};

type EffectName = (typeof allEffects)[number];

const effectGroups: { title: string; names: EffectName[] }[] = [
  {
    title: "source",
    names: [
      "checkerboard",
      "gridlines",
      "rings",
      "contour-lines",
      "dot-grid",
      "lines",
      "zigzag",
      "waves",
      "pattern",
      "linear-gradient",
    ],
  },
  {
    title: "grade",
    names: [
      "brightness",
      "contrast",
      "saturation",
      "hue",
      "tint",
      "duotone",
      "grayscale",
      "invert",
      "linear-gradient-tint",
      "thermal-vision",
      "color-key",
    ],
  },
  {
    title: "lens",
    names: [
      "blur",
      "glow",
      "drop-shadow",
      "chromatic-aberration",
      "fisheye",
      "barrel-distortion",
      "linear-progressive-blur",
      "radial-progressive-blur",
      "zoom-blur",
      "vignette",
    ],
  },
  {
    title: "texture",
    names: [
      "burlap",
      "emboss",
      "halftone",
      "halftone-linear-gradient",
      "noise",
      "white-noise",
      "speckle",
      "scanlines",
      "pixelate",
      "pixel-dissolve",
      "tv-signal-off",
    ],
  },
  {
    title: "motion",
    names: [
      "evolve",
      "light-trail",
      "noise-displacement",
      "shine",
      "shrinkwrap",
      "venetian-blinds",
      "wave",
      "mirror",
      "corner-pin",
      "scale",
      "translate",
    ],
  },
];

const effectPreview = (name: EffectName, frame: number, index: number): EffectDescriptor<unknown>[] => {
  const p = clamp(Math.sin((frame + index * 13) / 34), [-1, 1], [0, 1]);
  const movingPlate = materialPlate(frame, index);
  const softPlate = [
    ...materialPlate(frame, index + 2),
    vignette({ amount: 0.42, color: "#101216" }),
  ];

  switch (name) {
    case "barrel-distortion":
      return [...movingPlate, barrelDistortion({ amount: 0.18 + p * 0.28 })];
    case "blur":
      return [...movingPlate, blur({ radius: 1 + p * 8 }), glow({ radius: 22, intensity: 0.16 })];
    case "brightness":
      return [...movingPlate, brightness({ amount: -0.14 + p * 0.5 })];
    case "burlap":
      return [...softPlate, burlap({ amount: 0.64, size: 5, roughness: 0.86, seed: index, color: "#101216" })];
    case "checkerboard":
      return [
        checkerboard({
          colors: ["#101216", "#17b890", "#fff07c"],
          cellSize: 46,
          gap: 6,
          angle: -14,
          offsetX: frame * 2,
        }),
        glow({ radius: 18, intensity: 0.18 }),
      ];
    case "chromatic-aberration":
      return [...movingPlate, chromaticAberration({ amount: 10 + p * 14, angle: frame * 2 })];
    case "color-key":
      return [
        linearGradient({ startColor: "#00ff00", endColor: "#101216", start: [0, 0], end: [1, 1] }),
        checkerboard({
          colors: ["#00ff00", "#101216"],
          cellSize: 42,
          gap: 8,
          angle: -16,
          offsetX: frame * 2,
        }),
        lines({ colors: ["#00000000", "#17b890"], thickness: 16, gap: 28, angle: 18, offset: frame * 2.4 }),
        colorKey({ keyColor: "#00ff00", similarity: 0.18, smoothness: 0.08, spillSuppression: 0.42 }),
        glow({ radius: 20, intensity: 0.18 }),
      ];
    case "contour-lines":
      return [
        baseGradient(frame, 5),
        contourLines({ lineColor: "#f7f1e8", spacing: 24, scale: 150, complexity: 0.8, seed: 12, offsetX: frame, opacity: 0.7 }),
      ];
    case "contrast":
      return [...softPlate, contrast({ amount: 1.1 + p * 0.9 })];
    case "corner-pin":
      return [
        ...movingPlate,
        cornerPin({
          topLeft: [0.08 + p * 0.06, 0.08],
          topRight: [0.95, 0.12 + p * 0.05],
          bottomRight: [0.88 - p * 0.05, 0.92],
          bottomLeft: [0.14, 0.82 - p * 0.05],
        }),
      ];
    case "dot-grid":
      return [baseGradient(frame, 4), dotGrid({ dotSize: 6 + p * 7, gridSize: 27 })];
    case "drop-shadow":
      return [...softPlate, scale({ scale: 0.78 }), dropShadow({ radius: 28, offsetX: 28, offsetY: 26, opacity: 0.54, color: "#05070a" })];
    case "duotone":
      return [...movingPlate, duotone({ darkColor: "#101216", lightColor: "#fff07c", threshold: 0.34 + p * 0.22 })];
    case "emboss":
      return [...softPlate, emboss({ amount: 0.55, size: 22, lineWidth: 7, depth: 0.9, offset: frame, lightAngle: 130 })];
    case "evolve":
      return [...movingPlate, evolve({ progress: p, direction: "right", feather: 0.26 })];
    case "fisheye":
      return [...movingPlate, fisheye({ fieldOfView: 2.2 + p * 0.72, radius: 0.98, zoom: 0.9 })];
    case "glow":
      return [...softPlate, glow({ radius: 40, intensity: 0.44, threshold: 0.18, color: "#fff3b0" })];
    case "grayscale":
      return [...movingPlate, grayscale({ amount: 0.88 })];
    case "gridlines":
      return [baseGradient(frame, 6), gridlines({ gridSize: 50, lineWidth: 3, lineColor: "#f7f1e8", perspective: 840, rotationX: 58, offsetY: frame * 1.5 })];
    case "halftone":
      return [...movingPlate, halftone({ dotSize: 9, dotSpacing: 16, rotation: frame, colorMode: "source" })];
    case "halftone-linear-gradient":
      return [
        baseGradient(frame, 7),
        halftoneLinearGradient({
          firstStopDotSize: 0,
          secondStopDotSize: 34,
          firstStopPosition: [0, 0.12],
          secondStopPosition: [1, 0.88],
          gridSize: 25,
          dotColor: "#101216",
        }),
      ];
    case "hue":
      return [...movingPlate, hue({ degrees: frame * 2.4 })];
    case "invert":
      return [...softPlate, invert({ amount: 0.18 + p * 0.72 })];
    case "light-trail":
      return [...movingPlate, lightTrail({ direction: -28, distance: 150, intensity: 1.35, decay: 0.9, threshold: 0.2, color: "#fff3b0" })];
    case "linear-gradient":
      return [linearGradient({ startColor: "#17b890", endColor: "#f45b69", start: [0, 0], end: [1, 1] })];
    case "linear-gradient-tint":
      return [...movingPlate, linearGradientTint({ startColor: "#101216", endColor: "#f45b69", amount: 0.46 })];
    case "linear-progressive-blur":
      return [...movingPlate, linearProgressiveBlur({ start: [0, 0.25], end: [1, 0.82], endBlur: 34 })];
    case "lines":
      return [lines({ colors: ["#101216", "#17b890", "#fff07c"], thickness: 28, gap: 8, angle: -18, offset: frame * 2.2 })];
    case "mirror":
      return [...softPlate, pattern({ scale: 0.2, gapX: 14, gapY: 14, rowOffset: 48, offsetV: frame / 180 }), mirror({ direction: index % 2 === 0 ? "vertical" : "horizontal", position: 0.5 })];
    case "noise":
      return [...movingPlate, noise({ amount: 0.22, seed: frame, premultiply: true })];
    case "noise-displacement":
      return [
        ...movingPlate,
        noiseDisplacement({ center: [0.5, 0.5], radius: 0.56, strength: 26, grainSize: 12, passes: 6, seed: index, biasDirection: frame, biasAmount: 0.26 }),
      ];
    case "pattern":
      return [baseGradient(frame, 8), pattern({ scale: 0.18, gapX: 10, gapY: 10, rowOffset: 46, offsetU: frame / 240 })];
    case "pixel-dissolve":
      return [...softPlate, pixelDissolve({ progress: 0.18 + p * 0.66, columns: 48, rows: 28, feather: 0.2 })];
    case "pixelate":
      return [...movingPlate, pixelate({ blockSize: 5 + p * 22 })];
    case "radial-progressive-blur":
      return [...movingPlate, radialProgressiveBlur({ center: [0.58, 0.46], width: 0.9, height: 0.68, endBlur: 32 })];
    case "rings":
      return [rings({ colors: ["#101216", "#f45b69", "#fff07c"], thickness: 28, gap: 8, offset: frame * 1.6 })];
    case "saturation":
      return [...movingPlate, saturation({ amount: 0.2 + p * 1.8 })];
    case "scale":
      return [...movingPlate, scale({ scale: 0.68 + p * 0.44 }), glow({ radius: 20, intensity: 0.14 })];
    case "scanlines":
      return [...softPlate, scanlines({ amount: 0.28, spacing: 6, thickness: 2, offset: frame })];
    case "shine":
      return [...movingPlate, shine({ progress: (frame % 90) / 90, angle: -20, haloIntensity: 0.44, coreIntensity: 0.78 })];
    case "shrinkwrap":
      return [...movingPlate, shrinkwrap({ phase: frame / 28, displacement: 8, highlightIntensity: 0.74 })];
    case "speckle":
      return [...movingPlate, speckle({ density: 0.18, size: 5, randomness: 0.92 })];
    case "thermal-vision":
      return [...movingPlate, thermalVision({ amount: 0.76 })];
    case "tint":
      return [...movingPlate, tint({ color: "#f45b69", amount: 0.4 })];
    case "translate":
      return [...movingPlate, xyTranslate({ x: -90 + p * 180, y: 46 - p * 92 })];
    case "tv-signal-off":
      return [...movingPlate, tvSignalOff({ amount: 0.08 + p * 0.3 }), scanlines({ amount: 0.18, spacing: 5, offset: frame })];
    case "venetian-blinds":
      return [...movingPlate, venetianBlinds({ progress: p, slats: 24, direction: index % 2 === 0 ? "vertical" : "horizontal" })];
    case "vignette":
      return [...movingPlate, vignette({ amount: 0.72, radius: 0.6, color: "#101216" })];
    case "wave":
      return [...movingPlate, wave({ phase: frame / 14, amplitude: 18, wavelength: 220 })];
    case "waves":
      return [waves({ colors: ["#101216", "#17b890", "#fff07c"], thickness: 18, gap: 20, amplitude: 38, wavelength: 220, phase: frame * 1.5 })];
    case "white-noise":
      return [...movingPlate, whiteNoise({ amount: 0.2, seed: frame })];
    case "zoom-blur":
      return [...movingPlate, zoomBlur({ center: [0.54, 0.48], amount: 18 + p * 24 })];
    case "zigzag":
      return [zigzag({ colors: ["#101216", "#17b890", "#fff07c"], thickness: 18, gap: 24, amplitude: 46, wavelength: 190, offset: frame })];
  }
};

const tilePresentationEffects = (frame: number, index: number, compact: boolean): EffectDescriptor<unknown>[] => {
  const p = clamp(Math.sin((frame + index * 17) / 42), [-1, 1], [0, 1]);
  const bend = compact ? 0.018 : 0.038;

  return [
    cornerPin({
      topLeft: [0.015 + bend * p, 0.02],
      topRight: [0.985, 0.03 + bend * (1 - p)],
      bottomRight: [0.965 - bend * p, 0.985],
      bottomLeft: [0.025, 0.955 - bend * (1 - p)],
    }),
    shine({
      progress: ((frame + index * 9) % 104) / 104,
      angle: -26 + (index % 3) * 9,
      haloIntensity: compact ? 0.2 : 0.34,
      coreIntensity: compact ? 0.34 : 0.58,
    }),
    glow({
      radius: compact ? 12 : 26,
      intensity: compact ? 0.08 : 0.16,
      threshold: 0.22,
      color: "#fff3b0",
    }),
    dropShadow({
      radius: compact ? 10 : 24,
      offsetX: compact ? 8 : 22,
      offsetY: compact ? 10 : 26,
      opacity: compact ? 0.2 : 0.42,
      color: "#05070a",
    }),
    vignette({ amount: compact ? 0.16 : 0.24, radius: 0.74, color: "#101216" }),
  ];
};

const IntroChapter: React.FC = () => {
  const frame = useCurrentFrame();
  const enter = clamp(frame, [0, 76], [0, 1]);
  const sweep = clamp(frame, [16, 136], [0, 1]);
  const drift = Math.sin(frame / 34);
  const { width, height } = useVideoConfig();
  const words = ["HTML", "CANVAS", "EFFECTS"];
  const chips = ["capture", "stack", "2D FX", "canvas", "motion", "source", "transition", "custom"];

  return (
    <AbsoluteFill className="chapter intro intro-kinetic">
      <Solid
        width={width}
        height={height}
        color="#101216"
        effects={[
          linearGradient({ startColor: "#101216", endColor: "#173753", start: [0, 0], end: [1, 1] }),
          checkerboard({
            colors: ["#101216", "#315c47", "#fff07c"],
            cellSize: 78,
            gap: 12,
            angle: -24,
            offsetX: frame * 1.6,
          }),
          lines({
            colors: ["#00000000", "#17b890", "#f7f1e8"],
            thickness: 12,
            gap: 38,
            angle: 24,
            offset: frame * 2.2,
          }),
          venetianBlinds({ progress: sweep, slats: 38, direction: "vertical" }),
          radarSweep({ phase: (frame % 180) / 180, accent: "#17b890" }),
          sliceMap({ phase: frame / 160, slices: 22 }),
          vignette({ amount: 0.55, color: "#101216" }),
        ]}
      />
      <div className="topline">
        <span>@remotion/effects</span>
        <b>HTML captured to canvas</b>
      </div>
      <div className="intro-material-wall">
        {chips.map((chip, index) => (
          <span
            key={chip}
            className={`intro-chip chip-${index % 4}`}
            style={{
              transform: `translate(${Math.sin(frame / 28 + index) * 18}px, ${
                (1 - enter) * 120 + Math.cos(frame / 36 + index) * 12
              }px) rotate(${-14 + index * 4 + drift * 2}deg)`,
              opacity: 0.16 + enter * (0.45 + (index % 3) * 0.12),
            }}
          >
            {chip}
          </span>
        ))}
      </div>
      <div className="intro-source-frame">
        <span>source</span>
        <b>DOM plate</b>
        <i style={{ transform: `scaleX(${0.38 + sweep * 0.62})` }} />
        <em>checkerboard / sliceMap / radarSweep / vignette</em>
      </div>
      <div
        className="intro-poster"
        style={{
          transform: `translateY(${(1 - enter) * 90}px) skewX(${-5 + drift * 1.2}deg)`,
        }}
      >
        <i />
        {words.map((word, index) => (
          <strong
            key={word}
            style={{
              transform: `translateX(${(1 - enter) * (index % 2 === 0 ? -120 : 120) + drift * 16}px)`,
            }}
          >
            {word}
          </strong>
        ))}
        <em>Source HTML. Stack effects. Transition the capture.</em>
      </div>
    </AbsoluteFill>
  );
};

const ArchitectureChapter: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const p = clamp(frame, [18, 190], [0, 1]);
  const pulse = clamp(Math.sin(frame / 30), [-1, 1], [0, 1]);

  return (
    <AbsoluteFill className="chapter architecture">
      <div className="topline">
        <span>how it is structured</span>
        <b>source, stack, backend</b>
      </div>
      <Solid
        width={width}
        height={height}
        color="#101216"
        effects={[
          baseGradient(frame, 1),
          gridlines({
            gridSize: 72,
            lineWidth: 2,
            lineColor: "#f7f1e8",
            perspective: 900,
            rotationX: 58,
            offsetY: frame,
          }),
          radialProgressiveBlur({ center: [0.72, 0.48], width: 1, height: 0.8, endBlur: 34 }),
          tint({ color: "#101216", amount: 0.18 }),
        ]}
      />
      <div className="architecture-machine">
        <div className="source-document" style={{ transform: `translateY(${(1 - p) * 80}px) rotate(${-2 + pulse * 1.4}deg)` }}>
          <b>HTML source</b>
          <span className="source-title">hero layout</span>
          <i />
          <span>CSS grid</span>
          <span>live text</span>
          <span>glass panel</span>
          <span>data strip</span>
        </div>
        <div className="effect-chain-rail">
          {["capture", "grade", "distort", "slice", "compose"].map((label, index) => (
            <div
              key={label}
              style={{
                transform: `translateX(${(1 - p) * -90 + Math.sin(frame / 26 + index) * 12}px)`,
              }}
            >
              <span>{label}</span>
              <i style={{ transform: `scaleX(${0.3 + ((frame + index * 17) % 80) / 115})` }} />
            </div>
          ))}
        </div>
        <EffectCanvas
          className="machine-output"
          label="captured canvas"
          detail="DOM becomes pixels, then the chain can treat it like footage"
          effects={[
            baseGradient(frame, 11),
            checkerboard({ colors: ["#101216", "#315c47", "#fff07c"], cellSize: 72, gap: 9, angle: -16, offsetX: frame * 1.6 }),
            gridlines({ gridSize: 64, lineWidth: 2, lineColor: "#f7f1e8", perspective: 820, rotationX: 56, offsetY: frame }),
            radarSweep({ phase: frame / 160, accent: "#fff07c" }),
            sliceMap({ phase: frame / 180, slices: 18 }),
            signalShards({ phase: frame / 130, color: "#fff3b0" }),
            chromaticAberration({ amount: 8 + pulse * 8, angle: frame }),
            glow({ radius: 28, intensity: 0.18, threshold: 0.2 }),
          ]}
        />
        <div className="backend-console">
          <strong>effect descriptors are the edit</strong>
          <span>One ordered array can generate, stylize, transform and transition the same captured frame.</span>
          <code>effects = [source, 2d pass, transition material]</code>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const GeneratorsChapter: React.FC = () => {
  const frame = useCurrentFrame();
  const p = frame / 30;

  return (
    <AbsoluteFill className="chapter generators">
      <div className="topline">
        <span>generators</span>
        <b>source material, masks, overlays</b>
      </div>
      <div className="generator-arena">
        <EffectCanvas
          className="generator-hero"
          label="living source plate"
          detail="pattern, grid, contour, scan and mirror become the footage"
          effects={[
            checkerboard({
              colors: ["#111318", "#17b890", "#fff07c"],
              cellSize: 74,
              gap: 8,
              angle: -12,
              offsetX: frame * 2.2,
            }),
            gridlines({
              gridSize: 58,
              lineWidth: 3,
              lineColor: "#f7f1e8",
              perspective: 840,
              rotationX: 58,
              offsetY: frame * 1.7,
            }),
            contourLines({ lineColor: "#101216", spacing: 28, scale: 160, complexity: 0.74, seed: 11, offsetX: frame, opacity: 0.44 }),
            radarSweep({ phase: (frame % 170) / 170, accent: "#fff07c" }),
            mirror({ direction: "vertical", position: 0.52 }),
            glow({ radius: 22, intensity: 0.18 }),
          ]}
        />
        <div className="generator-type">
          <strong>generate before you animate</strong>
          <span>Every background here is procedural. No stock plate, no imported texture.</span>
        </div>
        <div className="generator-ribbons">
          {["checkerboard", "gridlines", "contour", "waves", "pattern"].map((label, index) => (
            <b key={label} style={{ transform: `translateX(${Math.sin(frame / 28 + index) * 38}px)` }}>
              {label}
            </b>
          ))}
        </div>
        <div className="generator-side">
          <EffectCanvas
            label="topographic mask"
            detail="contour and scanlines carve depth"
            effects={[
              baseGradient(frame, 5),
              contourLines({
                lineColor: "#f7f1e8",
                spacing: 30,
                scale: 190,
                complexity: 0.84,
                seed: 8,
                offsetX: frame,
                opacity: 0.66,
              }),
              scanlines({ amount: 0.16, spacing: 6, thickness: 2, offset: frame }),
              sliceMap({ phase: frame / 150, slices: 16 }),
            ]}
          />
          <EffectCanvas
            label="repeat instrument"
            detail="lines, zigzag and waves as typography support"
            effects={[
              lines({
                colors: ["#14213d", "#17b890", "#f7f1e8"],
                thickness: 34,
                gap: 8,
                angle: 18,
                offset: frame * 3,
              }),
              zigzag({
                colors: ["#00000000", "#f45b69"],
                thickness: 20,
                gap: 24,
                amplitude: 46,
                wavelength: 180,
                offset: frame,
              }),
              waves({
                colors: ["#00000000", "#fff07c"],
                thickness: 18,
                gap: 26,
                amplitude: 44,
                wavelength: 240,
                phase: p * 80,
              }),
              mirror({ direction: "horizontal", position: 0.5 }),
            ]}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};

const ColorChapter: React.FC = () => {
  const frame = useCurrentFrame();
  const sweep = clamp(Math.sin(frame / 36), [-1, 1], [0, 1]);

  return (
    <AbsoluteFill className="chapter color">
      <div className="topline">
        <span>color pipeline</span>
        <b>grade, key, tint, duotone</b>
      </div>
      <div className="color-surgery">
        <EffectCanvas
          className="color-main"
          label="look builder"
          detail="brightness, contrast, saturation, hue and tint animated as one look"
          effects={[
            baseGradient(frame, 3),
            lines({
              colors: ["#101216", "#17b890", "#fff07c"],
              thickness: 26,
              gap: 12,
              angle: -16,
              offset: frame * 2,
            }),
            contourLines({ lineColor: "#f7f1e8", spacing: 26, scale: 170, complexity: 0.72, seed: 13, offsetX: frame, opacity: 0.34 }),
            gridlines({
              gridSize: 70,
              lineWidth: 2,
              lineColor: "#f7f1e8",
              perspective: 720,
              rotationX: 54,
              offsetY: frame,
            }),
            brightness({ amount: -0.12 + sweep * 0.24 }),
            contrast({ amount: 1.18 + sweep * 0.62 }),
            saturation({ amount: 0.7 + sweep * 1.55 }),
            hue({ degrees: frame * 1.8 }),
            tint({ color: "#f45b69", amount: 0.22 }),
            sliceMap({ phase: frame / 170, slices: 14 }),
            scanlines({ amount: 0.12, spacing: 6, offset: frame }),
          ]}
        />
        <div className="grade-dials">
          {[
            ["brightness", -0.12 + sweep * 0.24],
            ["contrast", 0.32 + sweep * 0.56],
            ["saturation", 0.26 + sweep * 0.68],
            ["hue", ((frame * 1.8) % 360) / 360],
          ].map(([label, value]) => (
            <div key={label as string}>
              <span>{label}</span>
              <i style={{ transform: `scaleX(${typeof value === "number" ? Math.max(0.08, Math.min(1, value)) : 0.5})` }} />
            </div>
          ))}
        </div>
        <div className="matte-stack">
          <EffectCanvas
            label="key matte"
            detail="colorKey isolates generated green"
            effects={[
              linearGradient({ startColor: "#00ff00", endColor: "#111318", start: [0, 0], end: [1, 1] }),
              checkerboard({
                colors: ["#00ff00", "#101216"],
                cellSize: 54,
                gap: 9,
                angle: -14,
                offsetX: frame * 2,
              }),
              lines({ colors: ["#00000000", "#17b890"], thickness: 18, gap: 30, angle: 18, offset: frame * 2 }),
              colorKey({ keyColor: "#00ff00", similarity: 0.16, smoothness: 0.1, spillSuppression: 0.4 }),
              thermalVision({ amount: 0.72 }),
              linearGradientTint({
                startColor: "#14213d",
                endColor: "#f45b69",
                amount: 0.38,
              }),
            ]}
          />
          <EffectCanvas
            label="duotone cut"
            detail="grayscale, invert and threshold"
            effects={[
              baseGradient(frame, 4),
              pattern({ scale: 0.2, gapX: 12, gapY: 18, rowOffset: 44, offsetU: frame / 210 }),
              grayscale({ amount: 0.7 }),
              duotone({ darkColor: "#101216", lightColor: "#fff07c", threshold: 0.36 + sweep * 0.18 }),
              invert({ amount: sweep * 0.24 }),
              glow({ radius: 22, intensity: 0.14 }),
            ]}
          />
        </div>
        <div className="look-notes">
          <strong>color is structure</strong>
          <span>Use grade effects as masks, maps and scene changes, not just correction.</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const OpticsChapter: React.FC = () => {
  const frame = useCurrentFrame();
  const sweep = clamp(Math.sin(frame / 42), [-1, 1], [0, 1]);

  return (
    <AbsoluteFill className="chapter optics">
      <div className="topline">
        <span>optics</span>
        <b>distortion and depth</b>
      </div>
      <div className="optics-rig">
        <EffectCanvas
          className="optics-main"
          label="lens field"
          detail="fisheye, barrel distortion, blur and RGB offset bend one generated plate"
          effects={[
            baseGradient(frame, 1),
            gridlines({
              gridSize: 86,
              lineWidth: 2,
              lineColor: "#f7f1e8",
              perspective: 1100,
              rotationX: 62,
              offsetY: frame * 2,
            }),
            radarSweep({ phase: frame / 190, accent: "#17b890" }),
            fisheye({ fieldOfView: 2.25 + sweep * 0.45, radius: 1, zoom: 0.9 }),
            barrelDistortion({ amount: 0.14 + sweep * 0.22 }),
            chromaticAberration({ amount: 6 + sweep * 16, angle: frame }),
            blur({ radius: 1.2 + sweep * 2.4 }),
            linearProgressiveBlur({ start: [0, 0.4], end: [1, 0.7], endBlur: 30 }),
            radialProgressiveBlur({ center: [0.62, 0.44], width: 0.95, height: 0.68, endBlur: 24 }),
            zoomBlur({ center: [0.62, 0.44], amount: 12 + sweep * 22 }),
            vignette({ amount: 0.55, radius: 0.68, color: "#101216" }),
          ]}
        />
        <div className="optics-iris">
          {["fov", "rgb", "blur", "depth"].map((item, index) => (
            <span
              key={item}
              style={{
                transform: `rotate(${index * 90 + frame * 0.18}deg) translateX(${120 + index * 22}px) rotate(${-index * 90 - frame * 0.18}deg)`,
              }}
            >
              {item}
            </span>
          ))}
          <i />
        </div>
        <div className="optics-readout">
          <strong>break the clean frame</strong>
          <span>Optics are not polish. They can be the whole camera language.</span>
        </div>
        <div className="optics-lenses">
          <EffectCanvas
            label="progressive blur"
            detail="directional focus"
            effects={[
              baseGradient(frame, 4),
              pattern({ scale: 0.24, gapX: 14, gapY: 18, rowOffset: 54, offsetU: frame / 180 }),
              linearProgressiveBlur({ start: [0, 0.08], end: [1, 0.9], endBlur: 42 }),
              shine({ progress: (frame % 90) / 90, angle: -20, haloIntensity: 0.34 }),
            ]}
          />
          <EffectCanvas
            label="radial pull"
            detail="zoom and radial blur"
            effects={[
              baseGradient(frame, 7),
              rings({ colors: ["#101216", "#f45b69", "#fff07c"], thickness: 22, gap: 10, offset: frame * 2 }),
              zoomBlur({ center: [0.5, 0.5], amount: 18 + sweep * 22 }),
              radialProgressiveBlur({ center: [0.5, 0.5], width: 0.9, height: 0.9, endBlur: 30 }),
              glow({ radius: 26, intensity: 0.16 }),
            ]}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};

const TextureChapter: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill className="chapter texture">
      <div className="topline">
        <span>texture and stylization</span>
        <b>print, signal, fabric, pixels</b>
      </div>
      <div className="texture-studio">
        <div className="texture-title">
          <strong>make pixels tactile</strong>
          <span>Halftone, fabric, emboss, signal damage and dissolve can turn flat UI into a physical print process.</span>
          <div className="texture-press">
            {["paper", "ink", "screen"].map((item, index) => (
              <b key={item} style={{ transform: `translateX(${Math.sin(frame / 24 + index) * 18}px)` }}>
                {item}
              </b>
            ))}
          </div>
        </div>
        <EffectCanvas
          className="texture-print"
          label="halftone print"
          detail="dot-size gradient, sliced and relit"
          effects={[
            baseGradient(frame, 5),
            halftone({ dotSize: 8, dotSpacing: 18, rotation: frame * 0.8, colorMode: "source" }),
            halftoneLinearGradient({
              firstStopDotSize: 0,
              secondStopDotSize: 32,
              firstStopPosition: [0, 0.2],
              secondStopPosition: [1, 0.8],
              gridSize: 26,
              dotColor: "#101216",
            }),
            sliceMap({ phase: frame / 160, slices: 20 }),
            shine({ progress: (frame % 110) / 110, angle: -18, haloIntensity: 0.28, coreIntensity: 0.42 }),
          ]}
        />
        <EffectCanvas
          className="texture-fabric"
          label="burlap + emboss"
          detail="woven relief"
          effects={[
            baseGradient(frame, 6),
            burlap({ amount: 0.55, size: 5, roughness: 0.82, seed: 12, color: "#101216" }),
            emboss({ amount: 0.45, size: 26, lineWidth: 7, depth: 0.8, offset: frame, lightAngle: 130 }),
            vignette({ amount: 0.3, radius: 0.72, color: "#101216" }),
          ]}
        />
        <EffectCanvas
          className="texture-damage"
          label="pixel damage"
          detail="digital breakup"
          effects={[
            baseGradient(frame, 2),
            pixelate({ blockSize: 8 + clamp(Math.sin(frame / 16), [-1, 1], [0, 16]) }),
            pixelDissolve({ progress: clamp(Math.sin(frame / 24), [-1, 1], [0.2, 0.72]), columns: 64, rows: 36, feather: 0.16 }),
            noise({ amount: 0.16, seed: frame, premultiply: true }),
            speckle({ density: 0.16, size: 5, randomness: 0.9 }),
            chromaticAberration({ amount: 6, angle: frame }),
          ]}
        />
        <EffectCanvas
          className="texture-signal"
          label="signal stack"
          detail="broadcast texture"
          effects={[
            baseGradient(frame, 7),
            dotGrid({ dotSize: 5, gridSize: 24 }),
            scanlines({ amount: 0.22, spacing: 6, thickness: 2, offset: frame }),
            whiteNoise({ amount: 0.18, seed: frame }),
            tvSignalOff({ amount: clamp(Math.sin(frame / 30), [-1, 1], [0, 0.28]) }),
            radarSweep({ phase: frame / 140, accent: "#f45b69" }),
          ]}
        />
        <div className="texture-proof">
          {["ink", "fiber", "signal", "dither"].map((item, index) => (
            <b key={item} style={{ transform: `translateY(${Math.sin(frame / 24 + index) * 12}px)` }}>
              {item}
            </b>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const TemporalChapter: React.FC = () => {
  const frame = useCurrentFrame();
  const progress = clamp(frame, [0, 180], [0, 1]);
  const pulse = clamp(Math.sin(frame / 22), [-1, 1], [0, 1]);

  return (
    <AbsoluteFill className="chapter temporal">
      <div className="topline">
        <span>temporal effects</span>
        <b>progress, phase, offset</b>
      </div>
      <div className="temporal-lab">
        <EffectCanvas
          className="temporal-main"
          label="phase sequencer"
          detail="one clock drives evolve, blinds, trails, displacement"
          effects={[
            baseGradient(frame, 8),
            checkerboard({ colors: ["#101216", "#17b890", "#fff07c"], cellSize: 86, gap: 12, offsetX: frame * 1.8 }),
            venetianBlinds({ progress, slats: 34, direction: frame % 120 < 60 ? "vertical" : "horizontal" }),
            evolve({ progress, direction: "right", feather: 0.26 }),
            shrinkwrap({ phase: frame / 22, displacement: 9, highlightIntensity: 0.82 }),
            lightTrail({ direction: -26, distance: 160, intensity: 1.5, decay: 0.88, threshold: 0.2, color: "#fff3b0" }),
            noiseDisplacement({
              center: [0.5 + (pulse - 0.5) * 0.18, 0.5],
              radius: 0.58,
              strength: 28,
              grainSize: 12,
              passes: 6,
              seed: 4,
              biasDirection: frame * 1.4,
              biasAmount: 0.28,
            }),
            wave({ phase: frame / 14, amplitude: 14, wavelength: 260 }),
            shine({ progress: (frame % 86) / 86, angle: -18, haloIntensity: 0.46, coreIntensity: 0.7 }),
            vignette({ amount: 0.38, radius: 0.7, color: "#101216" }),
          ]}
        />
        <div className="temporal-stack">
          <EffectCanvas
            label="windowed progress"
            detail="venetian blinds as animated reveal logic"
            effects={[
              linearGradient({ startColor: "#101216", endColor: "#f45b69", start: [0, 0], end: [1, 1] }),
              rings({ colors: ["#101216", "#f45b69", "#fff07c"], thickness: 22, gap: 10, offset: frame * 2 }),
              venetianBlinds({ progress: clamp(Math.sin(frame / 30), [-1, 1], [0.08, 0.92]), slats: 28, direction: "vertical" }),
              glow({ radius: 24, intensity: 0.18 }),
            ]}
          />
          <EffectCanvas
            label="trail threshold"
            detail="light trails become graphic structure"
            effects={[
              baseGradient(frame, 12),
              lines({ colors: ["#101216", "#17b890", "#f7f1e8"], thickness: 18, gap: 20, angle: -22, offset: frame * 3 }),
              lightTrail({ direction: 18, distance: 210, intensity: 1.42, decay: 0.91, threshold: 0.18, color: "#fff3b0" }),
              scanlines({ amount: 0.12, spacing: 6, offset: frame }),
              glow({ radius: 30, intensity: 0.16, threshold: 0.22, color: "#fff3b0" }),
            ]}
          />
        </div>
        <div className="temporal-readout">
          {[
            ["progress", progress],
            ["phase", (frame % 96) / 96],
            ["bias", pulse],
          ].map(([label, value]) => (
            <div key={label as string}>
              <span>{label}</span>
              <i style={{ transform: `scaleX(${value as number})` }} />
            </div>
          ))}
        </div>
        <div className="temporal-clock">
          {Array.from({ length: 10 }).map((_, index) => (
            <i
              key={index}
              style={{
                transform: `scaleY(${0.28 + (((frame + index * 9) % 90) / 90) * 1.45})`,
              }}
            />
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const TransformChapter: React.FC = () => {
  const frame = useCurrentFrame();
  const p = clamp(Math.sin(frame / 32), [-1, 1], [0, 1]);

  return (
    <AbsoluteFill className="chapter transforms">
      <div className="topline">
        <span>spatial effects</span>
        <b>spatial transforms</b>
      </div>
      <div className="spatial-rig">
        <EffectCanvas
          className="spatial-main"
          label="projected canvas rig"
          detail="corner-pin turns generated HTML plates into staged geometry"
          effects={[
            baseGradient(frame, 4),
            checkerboard({ colors: ["#101216", "#315c47", "#fff07c"], cellSize: 84, gap: 9, angle: -12, offsetX: frame * 1.4 }),
            gridlines({ gridSize: 72, lineWidth: 3, lineColor: "#f7f1e8", perspective: 980, rotationX: 56, offsetY: frame * 1.3 }),
            mirror({ direction: "vertical", position: 0.5 }),
            noiseDisplacement({
              center: [0.5, 0.5],
              radius: 0.65,
              strength: 16,
              grainSize: 16,
              passes: 5,
              seed: 11,
              biasDirection: frame,
              biasAmount: 0.16,
            }),
            cornerPin({
              topLeft: [0.1 + p * 0.05, 0.07],
              topRight: [0.93, 0.1 + p * 0.06],
              bottomRight: [0.88 - p * 0.04, 0.92],
              bottomLeft: [0.14, 0.86 - p * 0.05],
            }),
            glow({ radius: 26, intensity: 0.16, threshold: 0.2, color: "#fff3b0" }),
          ]}
        />
        <div className="spatial-side">
          <EffectCanvas
            label="UV drift"
            detail="scale and translate move the generated surface"
            effects={[
              baseGradient(frame, 6),
              zigzag({
                colors: ["#101216", "#fff07c", "#17b890"],
                thickness: 24,
                gap: 22,
                amplitude: 42,
                wavelength: 210,
                offset: frame * 1.7,
              }),
              gridlines({ gridSize: 68, lineWidth: 2, lineColor: "#f7f1e8", offsetY: frame }),
              scale({ scale: 0.78 + p * 0.36 }),
              xyTranslate({ x: -96 + p * 192, y: 38 - p * 76 }),
              chromaticAberration({ amount: 8 + p * 8, angle: frame * 1.2 }),
            ]}
          />
          <EffectCanvas
            label="repeat mirror"
            detail="pattern becomes a kaleidoscopic material"
            effects={[
              baseGradient(frame, 9),
              pattern({ scale: 0.22, gapX: 10, gapY: 10, rowOffset: 50, offsetV: frame / 220, offsetU: frame / 280 }),
              mirror({ direction: "horizontal", position: 0.52 }),
              mirror({ direction: "vertical", position: 0.48 }),
              shine({ progress: (frame % 100) / 100, angle: 16, haloIntensity: 0.32, coreIntensity: 0.52 }),
            ]}
          />
        </div>
        <div className="spatial-title">
          <strong>map the frame like material</strong>
          <span>Generated plates can be warped, duplicated, offset and relit before they ever become pixels in the edit.</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};

const CustomChapter: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();

  return (
    <AbsoluteFill className="chapter custom">
      <div className="topline">
        <span>custom</span>
        <b>custom 2D backend</b>
      </div>
      <Solid
        width={width}
        height={height}
        color="#101216"
        effects={[
          baseGradient(frame, 10),
          scanlines({ amount: 0.14, spacing: 7, thickness: 2, offset: frame }),
          vignette({ amount: 0.58, radius: 0.7, color: "#101216" }),
        ]}
      />
      <div className="custom-stage">
        <div className="custom-title">
          <span>custom effect</span>
          <strong>Signal shards</strong>
          <em>Draw a bespoke 2D pass after the source render, then grade it like any other effect.</em>
          <div className="custom-draw-list">
            <b>drawImage(source)</b>
            <b>clip polygon</b>
            <b>screen composite</b>
          </div>
        </div>
        <EffectCanvas
          className="custom-source"
          label="source render"
          detail="DOM or generated plate"
          effects={[
            baseGradient(frame, 3),
            gridlines({ gridSize: 78, lineWidth: 2, lineColor: "#f7f1e8", perspective: 820, rotationX: 58, offsetY: frame }),
            contourLines({ lineColor: "#101216", spacing: 30, scale: 180, complexity: 0.7, seed: 7, offsetX: frame, opacity: 0.46 }),
          ]}
        />
        <EffectCanvas
          className="custom-pass"
          label="custom 2D pass"
          detail="canvas draw calls"
          effects={[
            linearGradient({ startColor: "#101216", endColor: "#173753", start: [0, 0], end: [1, 1] }),
            signalShards({ phase: (frame % 120) / 120, color: "#fff3b0" }),
            glow({ radius: 34, intensity: 0.2, threshold: 0.18, color: "#fff3b0" }),
          ]}
        />
        <EffectCanvas
          className="custom-final"
          label="finished composite"
          detail="custom effect, color, shine, aberration"
          effects={[
            baseGradient(frame, 10),
            gridlines({
              gridSize: 84,
              lineWidth: 2,
              lineColor: "#f7f1e8",
              perspective: 780,
              rotationX: 56,
              offsetY: frame * 1.2,
            }),
            signalShards({ phase: (frame % 120) / 120, color: "#fff3b0" }),
            shine({ progress: (frame % 90) / 90, angle: -24, haloIntensity: 0.4, coreIntensity: 0.64 }),
            duotone({ darkColor: "#101216", lightColor: "#fff07c", threshold: 0.4 }),
            chromaticAberration({ amount: 9 + clamp(Math.sin(frame / 20), [-1, 1], [0, 10]), angle: frame }),
            glow({ radius: 32, intensity: 0.18 }),
          ]}
        />
      </div>
      <div className="custom-notes custom-notes-wide">
        <span>createEffect</span>
        <i />
        <span>2D apply()</span>
        <i />
        <span>composite output</span>
      </div>
    </AbsoluteFill>
  );
};

const HtmlMaterialScene: React.FC<{ variant: "kinetic" | "glass" | "interface" | "poster" }> = ({ variant }) => {
  const frame = useCurrentFrame();
  const drift = Math.sin(frame / 24);
  const sweep = ((frame % 120) / 120) * 100;

  if (variant === "kinetic") {
    return (
      <AbsoluteFill className="html-scene html-kinetic">
        <div className="html-scale" style={{ transform: `translateX(${drift * 34}px) rotate(${drift * 1.5}deg)` }}>
          <span>HTML</span>
          <span>CAPTURE</span>
          <span>CANVAS</span>
        </div>
        <div className="type-orbit" style={{ transform: `rotate(${frame * 1.2}deg)` }}>
          {["DOM", "CSS", "TEXT", "LAYOUT", "MASK", "EFFECT"].map((item, index) => (
            <i key={item} style={{ transform: `rotate(${index * 60}deg) translateX(260px) rotate(${-index * 60}deg)` }}>
              {item}
            </i>
          ))}
        </div>
        <div className="html-code-rack">
          {["<div />", "capture()", "effects[]", "transition"].map((item, index) => (
            <b key={item} style={{ transform: `translateX(${Math.sin(frame / 26 + index) * 22}px)` }}>
              {item}
            </b>
          ))}
        </div>
      </AbsoluteFill>
    );
  }

  if (variant === "glass") {
    return (
      <AbsoluteFill className="html-scene html-glass">
        <div className="glass-deck" style={{ transform: `perspective(1200px) rotateY(${drift * -7}deg) rotateX(${4 + drift * 2}deg)` }}>
          {["hero", "modal", "caption"].map((item, index) => (
            <div key={item} className={`glass-pane pane-${index}`}>
              <b>{item}</b>
              <span>{index === 0 ? "blurred DOM" : index === 1 ? "captured as texture" : "transitioned as canvas"}</span>
              <i style={{ transform: `scaleX(${0.24 + (((frame + index * 21) % 90) / 90) * 0.76})` }} />
            </div>
          ))}
        </div>
        <div className="glass-inspector">
          <strong>live layout, then material</strong>
          <span>Backdrops, borders and typography survive the capture.</span>
        </div>
        <div className="light-sweep" style={{ left: `${sweep}%` }} />
      </AbsoluteFill>
    );
  }

  if (variant === "interface") {
    const labelEnter = clamp(frame, [22, 48], [0, 1]);

    return (
      <AbsoluteFill className="html-scene html-interface">
        <div className="interface-workbench">
          <div className="workbench-timeline">
            {Array.from({ length: 24 }).map((_, index) => (
              <i
                key={index}
                style={{
                  opacity: 0.28 + (((frame + index * 5) % 60) / 60) * 0.62,
                  transform: `scaleY(${0.34 + (((frame + index * 7) % 70) / 70) * 1.5})`,
                }}
              />
            ))}
          </div>
          <div className="workbench-preview">
            <b>preview DOM</b>
            <span style={{ transform: `translateX(${drift * 28}px)` }} />
            <em>capture target</em>
          </div>
          <div className="workbench-code">
            <span>const transition = capture(source)</span>
            <span>apply([sliceMap, glow, wipe])</span>
            <span>return canvasFrame</span>
          </div>
        </div>
        <div className="interface-capture-field">
          {Array.from({ length: 8 }).map((_, index) => (
            <span
              key={index}
              style={{
                transform: `translate(${Math.sin(frame / 24 + index) * 18}px, ${Math.cos(frame / 30 + index) * 16}px) rotate(${
                  -10 + index * 3
                }deg)`,
              }}
            />
          ))}
        </div>
        <div
          className="interface-label"
          style={{
            opacity: labelEnter,
            transform: `translateY(${(1 - labelEnter) * 36}px)`,
          }}
        >
          <strong>UI as footage</strong>
          <em>Bars, type, panels and code become animated material.</em>
        </div>
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill className="html-scene html-poster">
      <div className="poster-stack" style={{ transform: `translateY(${drift * 18}px)` }}>
        <b>CSS is source material.</b>
        <span>Transitions can sample real HTML.</span>
        <i>TransitionSeries + captured DOM concepts</i>
      </div>
      <div className="poster-samples">
        {["layout", "type", "glass", "data"].map((item, index) => (
          <b key={item} style={{ transform: `translateY(${Math.sin(frame / 22 + index) * 18}px)` }}>
            {item}
          </b>
        ))}
      </div>
      <div className="poster-strips">
        {["capture", "mask", "slice", "distort", "compose"].map((item, index) => (
          <span key={item} style={{ transform: `translateX(${Math.sin(frame / 28 + index) * 42}px)` }}>
            {item}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};

const HtmlCanvasChapter: React.FC = () => (
  <AbsoluteFill className="chapter transitions html-material">
    <div className="topline">
      <span>@remotion/transitions</span>
      <b>HTML becomes transition material</b>
    </div>
    <TransitionSeries>
      <TransitionSeries.Sequence durationInFrames={126}>
        <HtmlMaterialScene variant="kinetic" />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        presentation={wipe({ direction: "from-bottom-left" })}
        timing={linearTiming({ durationInFrames: 16 })}
      />
      <TransitionSeries.Sequence durationInFrames={126}>
        <HtmlMaterialScene variant="glass" />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        presentation={wipe({ direction: "from-top-right" })}
        timing={linearTiming({ durationInFrames: 16 })}
      />
      <TransitionSeries.Sequence durationInFrames={126}>
        <HtmlMaterialScene variant="interface" />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        presentation={slide({ direction: "from-bottom" })}
        timing={linearTiming({ durationInFrames: 16 })}
      />
      <TransitionSeries.Sequence durationInFrames={126}>
        <HtmlMaterialScene variant="poster" />
      </TransitionSeries.Sequence>
    </TransitionSeries>
  </AbsoluteFill>
);

const AtlasWorld: React.FC<{ title: string }> = ({ title }) => {
  const frame = useCurrentFrame();

  if (title === "source") {
    return (
      <div className="atlas-world source-world">
        {Array.from({ length: 18 }).map((_, index) => (
          <span
            key={index}
            style={{
              transform: `translate(${Math.sin(frame / 28 + index) * 18}px, ${Math.cos(frame / 31 + index) * 16}px) skewX(${
                -14 + (index % 5) * 5
              }deg)`,
            }}
          />
        ))}
      </div>
    );
  }

  if (title === "grade") {
    return (
      <div className="atlas-world grade-world">
        {["brightness", "contrast", "saturation", "hue", "tint", "key"].map((item, index) => (
          <div key={item} style={{ transform: `translateY(${Math.sin(frame / 24 + index) * 18}px)` }}>
            <b>{item}</b>
            <i style={{ transform: `scaleX(${0.2 + (((frame + index * 19) % 100) / 100) * 0.8})` }} />
          </div>
        ))}
      </div>
    );
  }

  if (title === "lens") {
    return (
      <div className="atlas-world lens-world">
        {Array.from({ length: 9 }).map((_, index) => (
          <span
            key={index}
            style={{
              transform: `translateX(${Math.sin(frame / 26 + index) * 22}px) rotate(${-18 + index * 5}deg)`,
            }}
          />
        ))}
      </div>
    );
  }

  if (title === "texture") {
    return (
      <div className="atlas-world texture-world">
        {["ink bed", "dither", "fiber", "signal"].map((item, index) => (
          <b key={item} style={{ transform: `translateX(${Math.sin(frame / 22 + index) * 24}px)` }}>
            {item}
          </b>
        ))}
      </div>
    );
  }

  return (
    <div className="atlas-world motion-world">
      {Array.from({ length: 22 }).map((_, index) => (
        <span
          key={index}
          style={{
            transform: `scaleX(${0.24 + (((frame + index * 11) % 80) / 80) * 1.6})`,
          }}
        />
      ))}
    </div>
  );
};

const AtlasChapter: React.FC<{ group: (typeof effectGroups)[number]; startIndex: number }> = ({ group, startIndex }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const groupIndex = effectGroups.findIndex((item) => item.title === group.title);
  const heroNames = group.names.slice(0, 5);

  return (
    <AbsoluteFill className={`chapter coverage atlas-chapter atlas-${group.title}`}>
      <Solid
        width={width}
        height={height}
        color="#101216"
        effects={[
          baseGradient(frame, groupIndex + 2),
          lines({
            colors: ["#00000000", "#17b890", "#fff07c"],
            thickness: 12 + groupIndex * 3,
            gap: 34,
            angle: -18 + groupIndex * 9,
            offset: frame * (1.6 + groupIndex * 0.2),
          }),
          radarSweep({ phase: (frame + groupIndex * 31) / 210, accent: groupIndex % 2 === 0 ? "#17b890" : "#f45b69" }),
          sliceMap({ phase: frame / 190, slices: 14 + groupIndex * 2 }),
          vignette({ amount: 0.56, radius: 0.74, color: "#101216" }),
        ]}
      />
      <div className="topline">
        <span>effect atlas</span>
        <b>{allEffects.length} default modules</b>
      </div>
      <AtlasWorld title={group.title} />
      <SectionTitle
        eyebrow={group.title}
        title={`${group.title} effects`}
        note="Every tile is rendered by the effect itself."
      />
      <div className="atlas-signal-strip">
        {heroNames.map((name, index) => (
          <b
            key={name}
            style={{
              transform: `translateX(${Math.sin(frame / 28 + index) * 28}px) skewX(${-10 + index * 4}deg)`,
            }}
          >
            {name}
          </b>
        ))}
      </div>
      <div className="atlas-proofline">
        <span>{group.names.length} modules</span>
        <i />
        <span>animated params</span>
        <i />
        <span>live canvas output</span>
      </div>
      <EffectCanvas
        className="atlas-composite"
        label={`${group.title} composite`}
        detail="group effects stacked into one plate"
        effects={[
          ...effectPreview(group.names[groupIndex % group.names.length], frame, startIndex + groupIndex),
          panelCascade({ phase: frame / 170, panels: 6 + groupIndex, accent: groupIndex % 2 === 0 ? "#fff07c" : "#f45b69" }),
          glow({ radius: 18, intensity: 0.1, threshold: 0.22 }),
        ]}
      />
      <EffectAtlas group={group} startIndex={startIndex} />
    </AbsoluteFill>
  );
};

const FinaleChapter: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const progress = clamp(frame, [0, CHAPTER_DURATIONS.finale - 1], [0, 1]);
  const pulse = clamp(Math.sin(frame / 24), [-1, 1], [0, 1]);
  const stack = ["HTML", "DEFAULT FX", "CUSTOM 2D", "TRANSITION"];

  return (
    <AbsoluteFill className="chapter finale">
      <Solid
        width={width}
        height={height}
        color="#101216"
        effects={[
          linearGradient({ startColor: "#101216", endColor: "#173753", start: [0, 0], end: [1, 1] }),
          checkerboard({
            colors: ["#101216", "#315c47", "#fff07c"],
            cellSize: 92,
            gap: 12,
            angle: -18,
            offsetX: frame * 1.8,
          }),
          panelCascade({ phase: frame / 180, panels: 10, accent: "#f45b69" }),
          sliceMap({ phase: frame / 210, slices: 22 }),
          scanlines({ amount: 0.12, spacing: 7, thickness: 2, offset: frame }),
          vignette({ amount: 0.64, radius: 0.72, color: "#101216" }),
        ]}
      />
      <div className="topline">
        <span>final composition</span>
        <b>capture, effect, transition, compose</b>
      </div>
      <div className="finale-headline" style={{ transform: `translateY(${(1 - progress) * 60}px)` }}>
        <span>HTML is no longer a screenshot.</span>
        <strong>It is footage.</strong>
      </div>
      <EffectCanvas
        className="finale-hero"
        label="one source, many materials"
        detail="procedural source plus custom passes plus default effects"
        effects={[
          baseGradient(frame, 14),
          gridlines({
            gridSize: 78,
            lineWidth: 2,
            lineColor: "#f7f1e8",
            perspective: 920,
            rotationX: 58,
            offsetY: frame * 1.2,
          }),
          contourLines({ lineColor: "#101216", spacing: 32, scale: 210, complexity: 0.74, seed: 19, offsetX: frame, opacity: 0.4 }),
          panelCascade({ phase: frame / 150, panels: 9, accent: "#fff07c" }),
          radarSweep({ phase: frame / 190, accent: "#17b890" }),
          signalShards({ phase: frame / 120, color: "#fff3b0" }),
          shine({ progress: (frame % 96) / 96, angle: -22, haloIntensity: 0.4, coreIntensity: 0.62 }),
          chromaticAberration({ amount: 7 + pulse * 12, angle: frame * 1.4 }),
          glow({ radius: 34, intensity: 0.18, threshold: 0.18, color: "#fff3b0" }),
        ]}
      />
      <div className="finale-stack">
        {stack.map((item, index) => (
          <div
            key={item}
            style={{
              transform: `translateX(${Math.sin(frame / 30 + index) * 24}px)`,
            }}
          >
            <span>{`0${index + 1}`}</span>
            <strong>{item}</strong>
            <i style={{ transform: `scaleX(${0.22 + (((frame + index * 25) % 120) / 120) * 0.78})` }} />
          </div>
        ))}
      </div>
      <div className="finale-code">
        <span>const source = &lt;HeroLayout /&gt;</span>
        <span>const effects = [gridlines(), panelCascade(), glow()]</span>
        <span>&lt;TransitionSeries&gt;compose captured frames&lt;/TransitionSeries&gt;</span>
      </div>
      <div className="finale-index">
        {effectGroups.map((group, index) => (
          <b key={group.title} style={{ transform: `translateY(${Math.sin(frame / 22 + index) * 12}px)` }}>
            {group.title} / {group.names.length}
          </b>
        ))}
      </div>
    </AbsoluteFill>
  );
};

const ImpactOverlay: React.FC<{ label: string }> = ({ label }) => {
  const frame = useCurrentFrame();
  const p = clamp(frame, [0, 10], [0, 1]);

  return (
    <AbsoluteFill className="impact-overlay">
      <div className="impact-slab slab-a" style={{ transform: `translateX(${(1 - p) * -120}%) skewX(-18deg)` }} />
      <div className="impact-slab slab-b" style={{ transform: `translateX(${(1 - p) * 120}%) skewX(-18deg)` }} />
      <strong style={{ transform: `scale(${0.92 + p * 0.08})`, opacity: 0.55 + p * 0.45 }}>{label}</strong>
    </AbsoluteFill>
  );
};

export const EffectsShowcase: React.FC = () => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill className="showcase">
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={CHAPTER_DURATIONS.intro}>
          <IntroChapter />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={prismShred({ bands: 20, twist: 230, bloom: 0.5, seed: 1 })}
          timing={linearTiming({ durationInFrames: TOP_LEVEL_TRANSITION_DURATIONS[0] })}
        />
        <TransitionSeries.Sequence durationInFrames={CHAPTER_DURATIONS.architecture}>
          <ArchitectureChapter />
        </TransitionSeries.Sequence>
        <TransitionSeries.Overlay durationInFrames={14} offset={0}>
          <ImpactOverlay label="generate source plates" />
        </TransitionSeries.Overlay>
        <TransitionSeries.Sequence durationInFrames={CHAPTER_DURATIONS.generators}>
          <GeneratorsChapter />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={ribbonFold({ bands: 18, twist: 210, bloom: 0.46, seed: 3 })}
          timing={linearTiming({ durationInFrames: TOP_LEVEL_TRANSITION_DURATIONS[2] })}
        />
        <TransitionSeries.Sequence durationInFrames={CHAPTER_DURATIONS.color}>
          <ColorChapter />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={pixelStorm({ bands: 22, bloom: 0.58, seed: 4 })}
          timing={linearTiming({ durationInFrames: TOP_LEVEL_TRANSITION_DURATIONS[3] })}
        />
        <TransitionSeries.Sequence durationInFrames={CHAPTER_DURATIONS.optics}>
          <OpticsChapter />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={wipe({ direction: "from-top-left" })}
          timing={linearTiming({ durationInFrames: TOP_LEVEL_TRANSITION_DURATIONS[4] })}
        />
        <TransitionSeries.Sequence durationInFrames={CHAPTER_DURATIONS.texture}>
          <TextureChapter />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={prismShred({ bands: 26, twist: 180, bloom: 0.46, seed: 6 })}
          timing={linearTiming({ durationInFrames: TOP_LEVEL_TRANSITION_DURATIONS[5] })}
        />
        <TransitionSeries.Sequence durationInFrames={CHAPTER_DURATIONS.temporal}>
          <TemporalChapter />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={ribbonFold({ bands: 14, twist: 260, bloom: 0.38, seed: 7 })}
          timing={linearTiming({ durationInFrames: TOP_LEVEL_TRANSITION_DURATIONS[6] })}
        />
        <TransitionSeries.Sequence durationInFrames={CHAPTER_DURATIONS.transform}>
          <TransformChapter />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={ribbonFold({ bands: 20, twist: 220, bloom: 0.42, seed: 8 })}
          timing={linearTiming({ durationInFrames: TOP_LEVEL_TRANSITION_DURATIONS[7] })}
        />
        <TransitionSeries.Sequence durationInFrames={CHAPTER_DURATIONS.custom}>
          <CustomChapter />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={pixelStorm({ bands: 28, bloom: 0.7, seed: 9 })}
          timing={linearTiming({ durationInFrames: TOP_LEVEL_TRANSITION_DURATIONS[8] })}
        />
        <TransitionSeries.Sequence durationInFrames={CHAPTER_DURATIONS.htmlCanvas}>
          <HtmlCanvasChapter />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={prismShred({ bands: 22, twist: 280, bloom: 0.54, seed: 10 })}
          timing={linearTiming({ durationInFrames: TOP_LEVEL_TRANSITION_DURATIONS[9] })}
        />
        <TransitionSeries.Sequence durationInFrames={ATLAS_CHAPTER_DURATION}>
          <AtlasChapter group={effectGroups[0]} startIndex={0} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={ribbonFold({ bands: 12, twist: 180, bloom: 0.34, seed: 11 })}
          timing={linearTiming({ durationInFrames: TOP_LEVEL_TRANSITION_DURATIONS[10] })}
        />
        <TransitionSeries.Sequence durationInFrames={ATLAS_CHAPTER_DURATION}>
          <AtlasChapter group={effectGroups[1]} startIndex={10} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={prismShred({ bands: 12, twist: 150, bloom: 0.32, seed: 12 })}
          timing={linearTiming({ durationInFrames: TOP_LEVEL_TRANSITION_DURATIONS[11] })}
        />
        <TransitionSeries.Sequence durationInFrames={ATLAS_CHAPTER_DURATION}>
          <AtlasChapter group={effectGroups[2]} startIndex={21} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={pixelStorm({ bands: 20, bloom: 0.46, seed: 13 })}
          timing={linearTiming({ durationInFrames: TOP_LEVEL_TRANSITION_DURATIONS[12] })}
        />
        <TransitionSeries.Sequence durationInFrames={ATLAS_CHAPTER_DURATION}>
          <AtlasChapter group={effectGroups[3]} startIndex={31} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={ribbonFold({ bands: 18, twist: 240, bloom: 0.42, seed: 14 })}
          timing={linearTiming({ durationInFrames: TOP_LEVEL_TRANSITION_DURATIONS[13] })}
        />
        <TransitionSeries.Sequence durationInFrames={ATLAS_CHAPTER_DURATION}>
          <AtlasChapter group={effectGroups[4]} startIndex={42} />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={prismShred({ bands: 30, twist: 320, bloom: 0.62, seed: 15 })}
          timing={linearTiming({ durationInFrames: TOP_LEVEL_TRANSITION_DURATIONS[14] })}
        />
        <TransitionSeries.Sequence durationInFrames={CHAPTER_DURATIONS.finale}>
          <FinaleChapter />
        </TransitionSeries.Sequence>
      </TransitionSeries>
      <div className="progress" style={{ transform: `scaleX(${frame / (TOTAL_FRAMES - 1)})` }} />
    </AbsoluteFill>
  );
};
