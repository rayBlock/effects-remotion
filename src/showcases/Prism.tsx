import * as React from "react";
import {
  AbsoluteFill,
  HtmlInCanvas,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { ThreeWebGPUCanvas } from "@remotion/three/webgpu";
import * as THREE from "three/webgpu";
import {
  abs,
  clamp,
  color,
  dot,
  float,
  hue,
  normalWorld,
  oneMinus,
  pow,
  positionViewDirection,
  sin,
  smoothstep,
  uniform,
} from "three/tsl";

export const PRISM_FRAMES = 270;

// ---------------------------------------------------------------------------
// Palette / typography
// ---------------------------------------------------------------------------

const BG = "#05070a";
const ACCENT = "#7cf7ff";
const INK = "#f4f7fb";

const fontStack =
  'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const monoStack =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace';

// ---------------------------------------------------------------------------
// TSL materials — glassy dielectric crystal with fresnel rim glow in the
// accent color and a subtle iridescent hue shift across facets, driven by
// world normal + frame-driven uniforms (never the TSL `time` node).
// ---------------------------------------------------------------------------

const usePrismMaterials = () => {
  return React.useMemo(() => {
    // Frame-driven uniforms; values are assigned per render in the component
    // body from the current frame (determinism rule 3 of the showcase spec).
    const uTime = uniform(0); // seconds
    const uResolve = uniform(0); // 0..1 brightening across the final 40 frames

    // --- Crystal (physical / dielectric) ----------------------------------
    const crystal = new THREE.MeshPhysicalNodeMaterial({
      color: 0xdff6ff,
      metalness: 0,
      roughness: 0.06,
      transmission: 0.92,
      thickness: 1.6,
      ior: 1.45,
      dispersion: 0.35,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      flatShading: true,
    });

    // Facet coordinate: where this facet's world normal points, 0..1
    const facet = smoothstep(-1, 1, normalWorld.y);

    // Iridescent hue rotation around the luminance axis: per-facet variation
    // plus a slow frame-driven drift. Kept subtle (max ~0.06 rad).
    const hueShift = sin(facet.mul(6).add(uTime.mul(0.4))).mul(0.06);
    crystal.colorNode = hue(color(0xdff6ff), hueShift);

    // Fresnel rim glow in the accent cyan, lifted slightly at the resolve
    const fresnel = pow(
      oneMinus(abs(dot(normalWorld, positionViewDirection))),
      2.5,
    );
    crystal.emissiveNode = color(ACCENT).mul(
      fresnel.mul(1.3).add(uResolve.mul(0.3)),
    );

    // Physical iridescence intensity sweeping across the facets
    crystal.iridescenceNode = clamp(
      facet.mul(0.6).add(sin(uTime.mul(0.5)).mul(0.12)).add(0.2),
      0,
      1,
    );

    // --- Halo ring (thin, emissive, additive) ------------------------------
    const ring = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    // Gentle breathing + resolve lift; view-angle falloff softens the band
    const ringGlow = float(0.5)
      .add(sin(uTime.mul(1.3)).mul(0.08))
      .add(uResolve.mul(0.35));
    ring.colorNode = color(ACCENT).mul(ringGlow);

    return { crystal, ring, uTime, uResolve };
  }, []);
};

// ---------------------------------------------------------------------------
// 3D scene
// ---------------------------------------------------------------------------

const PrismScene: React.FC<{ frame: number; fps: number }> = ({ frame, fps }) => {
  const { crystal, ring, uTime, uResolve } = usePrismMaterials();

  // Frame-pure uniform updates: same frame -> same values, every tab
  uTime.value = frame / fps;
  uResolve.value = interpolate(
    frame,
    [PRISM_FRAMES - 40, PRISM_FRAMES - 1],
    [0, 1],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: (t) => 1 - Math.pow(1 - t, 3),
    },
  );

  // Gentle dolly-in across the full duration, eased. The R3F camera prop is
  // apply-once in this R3F build, so the dolly is realized as an eased
  // world-group translation toward the camera — declarative and frame-pure.
  const dolly = interpolate(frame, [0, PRISM_FRAMES - 1], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: (t) => 1 - Math.pow(1 - t, 3),
  });

  // Crystal: slow deliberate constant rotation + soft float; centered-right
  const spin = frame * 0.02;
  const floatY = Math.sin(frame / 34) * 0.08;

  // Halo ring: slightly tilted, slowly counter-rotating, behind the crystal
  const ringSpin = -frame * 0.014;

  return (
    <>
      {/* Lighting: cool key, faint warm fill, cyan rim from behind */}
      <directionalLight position={[4, 5, 3]} intensity={2.4} color={0x9fd8ff} />
      <directionalLight position={[-5, -2, -4]} intensity={0.5} color={0xffc9a3} />
      <pointLight position={[0, 0, -6]} intensity={30} color={0x7cf7ff} />

      <group position={[0.9, 0, dolly * 1.4]}>
        <mesh
          material={crystal}
          position={[0, floatY, 0]}
          rotation={[0.35, spin, 0.12]}
        >
          <icosahedronGeometry args={[1.15, 0]} />
        </mesh>
        <mesh
          material={ring}
          position={[0, floatY * 0.6, -1.6]}
          rotation={[1.42, ringSpin, 0]}
        >
          <torusGeometry args={[2.1, 0.018, 12, 200]} />
        </mesh>
      </group>
    </>
  );
};

// ---------------------------------------------------------------------------
// HTML layer — spec panel on the left, wordmark bottom-left.
// Rendered as three bounded HtmlInCanvas surfaces rather than one
// viewport-covering layer: a full-viewport layoutSubtree capture wedges
// Chromium's paint pipeline and R3F's renderer init never resolves
// (delayRender "Waiting for <ThreeCanvas/> to be created" timeout) in
// chrome-headless-shell 149. Keep each surface's height < ~700px.
// ---------------------------------------------------------------------------

const SPECS: Array<{ label: string; value: string }> = [
  { label: "IOR", value: "1.45" },
  { label: "FACETS", value: "20" },
  { label: "DISPERSION", value: "0.82" },
];

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

const entryAt = (frame: number, i: number) =>
  interpolate(frame, [10 + i * 8, 42 + i * 8], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: easeOutCubic,
  });

const TitlePanel: React.FC<{ frame: number }> = ({ frame }) => {
  const e0 = entryAt(frame, 0);
  const e1 = entryAt(frame, 1);
  return (
    <div style={{ fontFamily: fontStack, color: INK }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          fontFamily: monoStack,
          fontSize: 21,
          fontWeight: 600,
          letterSpacing: 5,
          color: ACCENT,
          opacity: e0,
          transform: `translateX(${(1 - e0) * -36}px)`,
        }}
      >
        <span
          style={{ width: 46, height: 2, background: ACCENT, display: "block" }}
        />
        REFRACTION STUDY — 01
      </div>
      <div
        style={{
          marginTop: 24,
          fontSize: 148,
          lineHeight: 0.9,
          fontWeight: 800,
          letterSpacing: -4,
          color: INK,
          opacity: e1,
          transform: `translateX(${(1 - e1) * -36}px)`,
        }}
      >
        PRISM
      </div>
    </div>
  );
};

const SpecPanelBody: React.FC<{ frame: number }> = ({ frame }) => {
  const specFade = interpolate(
    frame,
    [PRISM_FRAMES - 40, PRISM_FRAMES - 8],
    [1, 0],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: (t) => t * t,
    },
  );

  return (
    <div style={{ fontFamily: fontStack, color: INK, opacity: specFade }}>
      {SPECS.map((spec, i) => {
        const p = entryAt(frame, i + 2);
        return (
          <div
            key={spec.label}
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: 28,
              opacity: p,
              transform: `translateX(${(1 - p) * -30}px)`,
              borderBottom: "1px solid rgba(244,247,251,0.14)",
              paddingBottom: 14,
              width: 420,
              marginBottom: 12,
            }}
          >
            <span
              style={{
                fontFamily: monoStack,
                fontSize: 19,
                fontWeight: 600,
                letterSpacing: 3,
                color: "rgba(244,247,251,0.55)",
                width: 190,
              }}
            >
              {spec.label}
            </span>
            <span
              style={{
                fontFamily: monoStack,
                fontSize: 30,
                fontWeight: 600,
                letterSpacing: 1,
                color: INK,
              }}
            >
              {spec.value}
            </span>
          </div>
        );
      })}
    </div>
  );
};

const WordmarkPanel: React.FC<{ frame: number }> = ({ frame }) => {
  const p = entryAt(frame, 5);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        fontFamily: monoStack,
        fontSize: 17,
        fontWeight: 600,
        letterSpacing: 4,
        color: "rgba(244,247,251,0.45)",
        opacity: p,
      }}
    >
      <span
        style={{
          width: 8,
          height: 8,
          background: ACCENT,
          borderRadius: "50%",
          display: "block",
        }}
      />
      3D SHOWCASE — PRISM / 01
    </div>
  );
};

// ---------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------

export const Prism: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();

  // Bounded HTML surfaces (see comment above the HTML layer section).
  // Left column: title block (top-left) and spec lines beneath it; the
  // wordmark sits bottom-left. Each stays well under the paint-wedge limit.
  const titleW = 560;
  const titleH = 320;
  const specW = 480;
  const specH = 300;
  const markW = 420;
  const markH = 40;

  return (
    <AbsoluteFill style={{ backgroundColor: BG }}>
      {/* Soft radial vignette so the background is never flat black */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(ellipse 62% 55% at 62% 46%, rgba(124,199,255,0.10), transparent 70%), radial-gradient(ellipse 90% 90% at 50% 50%, transparent 45%, rgba(0,0,0,0.6) 100%)",
        }}
      />
      <ThreeWebGPUCanvas width={width} height={height}>
        <PrismScene frame={frame} fps={fps} />
      </ThreeWebGPUCanvas>
      <HtmlInCanvas
        width={titleW}
        height={titleH}
        pixelDensity={1}
        style={{ position: "absolute", left: 110, top: 150 }}
      >
        <TitlePanel frame={frame} />
      </HtmlInCanvas>
      <HtmlInCanvas
        width={specW}
        height={specH}
        pixelDensity={1}
        style={{ position: "absolute", left: 114, top: 470 }}
      >
        <SpecPanelBody frame={frame} />
      </HtmlInCanvas>
      <HtmlInCanvas
        width={markW}
        height={markH}
        pixelDensity={1}
        style={{ position: "absolute", left: 114, bottom: 74 }}
      >
        <WordmarkPanel frame={frame} />
      </HtmlInCanvas>
    </AbsoluteFill>
  );
};
