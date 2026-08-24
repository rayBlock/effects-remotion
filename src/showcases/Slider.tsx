import * as React from "react";
import {
  AbsoluteFill,
  HtmlInCanvas,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { ThreeWebGPUCanvas } from "@remotion/three/webgpu";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three/webgpu";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { bloom } from "three/examples/jsm/tsl/display/BloomNode.js";
import {
  abs,
  color,
  cos,
  dot,
  float,
  floor,
  fog,
  fract,
  fwidth,
  hash,
  instanceIndex,
  length,
  max,
  min,
  mix,
  mx_fractal_noise_float,
  oneMinus,
  pass,
  positionLocal,
  positionWorld,
  pow,
  rangeFogFactor,
  screenUV,
  sin,
  smoothstep,
  step,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
} from "three/tsl";

export const SLIDER_FRAMES = 200;

// ---------------------------------------------------------------------------
// Palette / typography
// ---------------------------------------------------------------------------

const BG = "#04060a";
const ACCENT = "#ffcf5c";

const fontStack =
  'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

// ---------------------------------------------------------------------------
// Camera. Fixed on a vertical plane (no yaw) at ~28 deg elevation so world-x
// maps cleanly to screen-x; the slider GROUP carries the 3/4 yaw (Toggle's
// proven scheme). The pure-math lookAt-basis projection below then matches
// the R3F camera exactly, which is what places the HTML tooltip on the knob.
// ---------------------------------------------------------------------------

// Recentred on the slider group (tooltip included): same 28-deg direction
// vector (pure translation of the old rig), but the rail + tooltip now fill
// the frame symmetrically at both ends of the drag.
const CAM_POS = { x: 0.22, y: 9.15, z: 16.42 };
const CAM_TARGET = { x: 0.22, y: 0.42, z: 0 };
const FOV = (34 * Math.PI) / 180;
const TAN_HALF = Math.tan(FOV / 2);
const CAM_EULER: [number, number, number] = [
  -Math.atan2(CAM_POS.y - CAM_TARGET.y, CAM_POS.z - CAM_TARGET.z),
  0,
  0,
];

const fwd0 = {
  x: CAM_TARGET.x - CAM_POS.x,
  y: CAM_TARGET.y - CAM_POS.y,
  z: CAM_TARGET.z - CAM_POS.z,
};
const flen = Math.hypot(fwd0.x, fwd0.y, fwd0.z);
const fwd = { x: fwd0.x / flen, y: fwd0.y / flen, z: fwd0.z / flen };
const rt0 = { x: -fwd.z, y: 0, z: fwd.x };
const rtLen = Math.hypot(rt0.x, rt0.y, rt0.z);
const rt = { x: rt0.x / rtLen, y: rt0.y / rtLen, z: rt0.z / rtLen };
const up = {
  x: rt.y * fwd.z - rt.z * fwd.y,
  y: rt.z * fwd.x - rt.x * fwd.z,
  z: rt.x * fwd.y - rt.y * fwd.x,
};

const projectToScreen = (x: number, y: number, z: number) => {
  const dx = x - CAM_POS.x;
  const dy = y - CAM_POS.y;
  const dz = z - CAM_POS.z;
  const vx = dx * rt.x + dy * rt.y + dz * rt.z;
  const vy = dx * up.x + dy * up.y + dz * up.z;
  const vf = dx * fwd.x + dy * fwd.y + dz * fwd.z;
  const s = 1 / (TAN_HALF * vf);
  return { x: 540 + vx * s * 540, y: 540 - vy * s * 540 };
};

// ---------------------------------------------------------------------------
// Slider geometry. A STRAIGHT machined rail assembled from constant-
// cross-section primitives (no curves along the axis, so it cannot bend,
// taper or flare): a rounded-box base slab, two straight side walls forming
// a recessed channel, and rounded end-stop caps at the rail ends. THE RAIL
// AXIS IS LOCAL +X (world direction CAX/CAZ): the knob travels it and every
// fill/glow mask keys off that same axis. The FILL is a thin emissive bar
// on the channel floor, masked at the knob position. The knob is a solid
// machined CYLINDER puck riding IN the channel, one thin accent ring band.
// ---------------------------------------------------------------------------

const YAW = -0.3; // 3/4 view: right end of the rail swings toward camera
const CAX = Math.cos(YAW); // world direction of the rail's local +x (xz)
const CAZ = -Math.sin(YAW);

const TRACK_L = 8.6; // total rail length (axis is local x of the parts)
const TRACK_W = 1.9; // base slab width
const BASE_H = 0.36; // base slab thickness (sinks 0.05 into the floor)
const CHANNEL_Y = 0.31; // channel floor = top face of the slab
const BASE_Y = 0.13; // slab center (top face lands exactly at CHANNEL_Y)
const WALL_W = 0.3; // side-wall thickness
const WALL_H = 0.63; // walls rise from inside the slab to the crest
const WALL_X = 0.8; // wall centers: boxes span 0.65-0.95, outer face flush w/ slab
const WALL_TOP = 0.83; // machined crest height
const WALL_Y = WALL_TOP - WALL_H / 2; // wall-box center height
const WALL_RUN = TRACK_L - 0.6; // walls stop where the end caps begin
const CAP_D = 0.3; // end-cap length along the rail
const CAP_W = 1.96; // slightly proud of the slab edge — reads machined
const CAP_X = TRACK_L / 2 - CAP_D / 2; // end-cap centers
const FILL_L = 7.8;
const FILL_H = 0.12;
const FILL_W = 1.14;
const FILL_TOP = CHANNEL_Y + 0.01 + FILL_H; // 0.44
// Knob: SOLID machined puck seated IN the channel — a chunky cylinder,
// same radius top and bottom (~1.3x the channel half-width), small chamfer
// step stacked on top. Base rides the glowing bar; the body stands proud
// of the wall crests. One thin accent band around the side wall.
const KNOB_R = 0.85; // Ø1.7: overhangs the 1.3 channel opening, inside the 1.9 track
const KNOB_BASE = FILL_TOP - 0.005; // 0.435
const KNOB_BODY_H = 0.62; // main cylinder height (group space)
const KNOB_STEP_H = 0.16; // chamfer step height, radius -0.07
const KNOB_H = KNOB_BODY_H + KNOB_STEP_H; // 0.78 = 0.92x radius — chunky puck
const KNOB_TOP = KNOB_BASE + KNOB_H; // 1.215, wall crest at 0.83
const KNOB_RING_Y = 0.52; // accent band: above the crest, below the step
const KNOB_X_MAX = 3.0; // at 100% the puck edge (3.85) stops 0.15 short of the cap face (4.0)

// ---------------------------------------------------------------------------
// Motion model — pure functions of the frame index (spec determinism rules).
// The loop closes exactly: every animated quantity is identically its f0
// value at f199, and all periodic (sine) motion uses integer cycles per
// LOOPW=199 frames so f199 == f0 analytically.
//
//   f0-25    rest at LOW value (8%). Scene dim, ember at the track start,
//            a few motes.
//   f25-40   GRAB: knob presses down, rim brightens.
//   f40-110  DRAG RIGHT — the money shot: knob travels the rail, the fill
//            extends behind it, the world lights up (point light, floor
//            pool, motes, bloom all scale with the value). Tooltip 8 -> 92.
//   f110-150 hold at high value; motes drift and twinkle.
//   f150-185 drag back; the light recedes with the knob.
//   f185-199 release; settle EXACTLY to the f0 state.
// ---------------------------------------------------------------------------

const LOOPW = 199;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const smooth01 = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const V_MIN = 8;
const V_MAX = 92;

// Drag progress with a small damped arrival overshoot at the high end.
const progAt = (f: number): number => {
  if (f < 40) return 0;
  if (f < 110) return easeInOutCubic((f - 40) / 70);
  if (f < 150) {
    const s = (f - 110) / 25;
    return (
      1 +
      0.013 * Math.exp(-3.5 * s) * Math.cos(5.5 * s) * (1 - smooth01(0.8, 1, s))
    );
  }
  if (f < 185) return 1 - easeInOutCubic((f - 150) / 35);
  return 0;
};

const valueAt = (f: number) => V_MIN + (V_MAX - V_MIN) * progAt(f);
const knobXAt = (f: number) => lerp(-KNOB_X_MAX, KNOB_X_MAX, valueAt(f) / 100);
const grabAt = (f: number) =>
  smooth01(25, 36, f) * (1 - smooth01(184, 192, f));


type Motion = {
  t: number;
  env: number;
  vn: number;
  value: number;
  knobX: number;
  grab: number;
  breathe: number;
  phase: number;
  knobWorld: { x: number; y: number; z: number };
  fillLight: { x: number; y: number; z: number };
  tooltip: { x: number; y: number };
  guard: [number, number, number, number];
};

const computeMotion = (frame: number, fps: number): Motion => {
  const value = valueAt(frame);
  const vn = clamp01((value - V_MIN) / (V_MAX - V_MIN));
  const knobX = knobXAt(frame);
  const grab = grabAt(frame);
  // Warm light at the knob (the world responds to the drag) + a broader one
  // at the centroid of the filled portion of the track. The knob light sits
  // just OFF the puck, camera-side at rail height: it grazes the flank,
  // washes the channel at the contact point and spills onto the floor —
  // no floating orb above the knob.
  const knobWorld = {
    x: knobX * CAX,
    y: 1.05,
    z: knobX * CAZ + 1.1,
  };
  const fillMid = (-KNOB_X_MAX + knobX) / 2;
  const fillLight = { x: fillMid * CAX, y: 1.35, z: fillMid * CAZ };
  const anchor = projectToScreen(knobX * CAX, KNOB_TOP + 0.55, knobX * CAZ);
  const env = interpolate(frame, [4, 18, 176, 194], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return {
    t: frame / fps,
    env,
    vn,
    value,
    knobX,
    grab,
    breathe: Math.sin((Math.PI * 2 * 3 * frame) / LOOPW) * env,
    // frame % LOOPW (not frame/LOOPW): at f199 the uniform is EXACTLY 0.0f,
    // matching f0 bit-for-bit in the GPU's float32 sin/cos — 2π·199/199
    // would land on float32 6.2831855, whose sin(k·6.2831855 + φ) differs
    // from sin(φ) in the last bits and breaks byte-identical looping.
    phase: (Math.PI * 2 * (frame % LOOPW)) / LOOPW,
    knobWorld,
    fillLight,
    tooltip: anchor,
    // Screen-space guard rect around the tooltip chip (motes fade inside).
    guard: [anchor.x - 104, anchor.y - 122, anchor.x + 104, anchor.y - 6],
  };
};

// ---------------------------------------------------------------------------
// TSL materials
// ---------------------------------------------------------------------------

type ScalarNode = ReturnType<typeof length>;

const MOTE_COUNT = 1400;

const useSceneMaterials = () => {
  return React.useMemo(() => {
    const uVn = uniform(0); // value 0..1 (8% -> 92%)
    const uFillX = uniform(-KNOB_X_MAX); // knob position along the rail (local x)
    const uGrab = uniform(0);
    const uEnv = uniform(0);
    const uPhase = uniform(0); // 2*pi*frame/199 — exact loop phase
    const uGuard = uniform(new THREE.Vector4(0, 0, 0, 0));
    const uCamPos = uniform(
      new THREE.Vector3(CAM_POS.x, CAM_POS.y, CAM_POS.z),
    );
    const uCamRight = uniform(new THREE.Vector3(rt.x, rt.y, rt.z));
    const uCamUp = uniform(new THREE.Vector3(up.x, up.y, up.z));

    // Rail-local fill mask: lit behind the knob, dark ahead of it.
    const fillMaskOf = (x: ScalarNode) =>
      oneMinus(smoothstep(uFillX.sub(0.3), uFillX.add(0.08), x));

    // --- Base slab: the rail body. Graphite with a soft sheen; the channel
    //     floor (top face, seen between the walls) reads slightly darker and
    //     picks up a whisper of the fill's warm bounce. ----------------------
    const body = new THREE.MeshStandardNodeMaterial({
      roughness: 0.5,
      metalness: 0.3,
    });
    const topZ = smoothstep(0.05, 0.14, positionLocal.y);
    const nearAxis = oneMinus(
      smoothstep(0.72, 0.95, abs(positionLocal.z)),
    );
    body.colorNode = mix(color(0x1b1f26), color(0x111319), topZ.mul(0.55)).add(
      color(0x050304).mul(fillMaskOf(positionLocal.x).mul(topZ).mul(0.12)),
    );
    // Warm bounce from the glowing bar onto the channel floor.
    body.emissiveNode = color(0x1a0e04).mul(
      topZ.mul(nearAxis).mul(fillMaskOf(positionLocal.x)).mul(0.028),
    );

    // --- Walls + end stops: the machined rim of the channel. The faces
    //     looking into the channel catch the fill's glow. Keyed in world
    //     space off the rail basis (same trick as the floor) so one
    //     material serves walls AND stops. -----------------------------------
    const wall = new THREE.MeshStandardNodeMaterial({
      roughness: 0.45,
      metalness: 0.3,
    });
    wall.colorNode = color(0x232830);
    const latW = dot(positionWorld.xz, vec2(-CAZ, CAX));
    const wallFill = fillMaskOf(dot(positionWorld.xz, vec2(CAX, CAZ)));
    const innerSide = oneMinus(smoothstep(0.7, 0.98, abs(latW)));
    const lowPart = oneMinus(smoothstep(0.5, 0.78, positionWorld.y));
    wall.emissiveNode = color(ACCENT).mul(
      innerSide
        .mul(lowPart)
        .mul(wallFill)
        .mul(float(0.05).add(uVn.mul(0.3)))
        .add(float(0.02)),
    );

    // --- Fill bar: the light itself. Dark warm metal when unlit; the
    //     portion behind the knob glows GOLD with a hot (but never
    //     clipping) core at the knob's leading edge and a faint ember at
    //     the track's start. Levels tuned to sit just under ACES shoulder
    //     at vn=1 so the bar keeps gradient and form. ------------------------
    const fill = new THREE.MeshStandardNodeMaterial({
      color: 0x191309,
      roughness: 0.4,
      metalness: 0,
    });
    const xL = positionLocal.x; // box x = along the rail
    const fillMask = fillMaskOf(xL);
    // Hot leading edge, peaked just BEHIND the puck so the glow visibly
    // terminates AT the knob — they read as one mechanism.
    const core = oneMinus(smoothstep(0, 1.05, abs(xL.sub(uFillX.sub(0.5)))));
    const endGlow = oneMinus(smoothstep(0, 0.8, xL.add(FILL_L / 2)));
    // Faint ember on the UNFILLED remainder so the full rail length reads.
    const ghost = oneMinus(fillMask);
    fill.emissiveNode = color(ACCENT).mul(
      fillMask
        .mul(float(0.82).add(uVn.mul(0.25)))
        .add(core.mul(fillMask).mul(float(0.35).add(uVn.mul(0.5))))
        .add(endGlow.mul(fillMask).mul(float(0.22).add(uVn.mul(0.28))))
        .add(ghost.mul(float(0.035).add(uVn.mul(0.03)))),
    );

    // --- Knob: SOLID opaque graphite puck — MeshStandard, moderate
    //     roughness, crisp warm specular off the rail-height light. NO
    //     emissive of its own: the accent band ring is the only glow on
    //     the knob. -------------------------------------------------------
    const knob = new THREE.MeshStandardNodeMaterial({
      color: 0x20242b,
      metalness: 0.6,
      roughness: 0.42,
    });

    // --- Knob rim ring: crisp gold band around the puck's circumference ---
    const knobRing = new THREE.MeshStandardNodeMaterial({
      color: 0x2a1e08,
      roughness: 0.35,
      metalness: 0.4,
    });
    knobRing.emissiveNode = color(ACCENT).mul(
      float(0.24).add(uVn.mul(0.7)).add(uGrab.mul(0.4)),
    );

    // --- Floor: near-black glossy plane, faint grid, warm pool that washes
    //     under the FILLED portion of the rail and brightens with value. ----
    const floorMat = new THREE.MeshStandardNodeMaterial({
      color: 0x0a0c10,
      roughness: 0.55,
      metalness: 0.15,
    });
    const q = positionWorld.xz;
    const fwq = fwidth(q).add(0.0001);
    const gridLine = (cell: number) => {
      const g = abs(fract(q.div(cell).sub(0.5)).sub(0.5)).div(fwq.mul(1.5));
      return oneMinus(min(g.x, g.y)).clamp(0, 1);
    };
    const line = max(gridLine(0.5).mul(0.4), gridLine(2.5));
    const progF = dot(q, vec2(CAX, CAZ));
    const latF = dot(q, vec2(-CAZ, CAX));
    const rFloor = length(q);
    const distFade = oneMinus(smoothstep(7, 16, rFloor)).mul(0.7).add(0.3);
    const fillFloor = oneMinus(
      smoothstep(uFillX.sub(0.5), uFillX.add(0.15), progF),
    ).mul(oneMinus(smoothstep(4.6, 5.2, abs(progF))));
    const pool = fillFloor.mul(smoothstep(2.6, 0.7, abs(latF)));
    floorMat.colorNode = mix(color(0x0a0c10), color(0x14171d), uVn.mul(0.6));
    floorMat.emissiveNode = color(ACCENT).mul(
      line
        .mul(float(0.03).add(uVn.mul(0.05)))
        .mul(distFade)
        .add(pool.mul(float(0.1).add(uVn.mul(0.38)))),
    );

    // --- Contact shadow under the rail -------------------------------------
    const shadow = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
    });
    shadow.colorNode = vec3(0);
    shadow.opacityNode = smoothstep(0.5, 0.14, length(uv().sub(0.5))).mul(0.55);

    // --- Knob contact shadow: soft occlusion where the puck meets the
    //     channel, laid on the slot floor around the puck's base. ----------
    const seat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
    });
    seat.colorNode = vec3(0);
    seat.opacityNode = smoothstep(0.5, 0.16, length(uv().sub(0.5))).mul(0.48);

    // --- Motes: fine glitter, world-anchored, gently swaying. Density and
    //     brightness ride the value; they never enter the hero exclusion
    //     zone around the rail nor the tooltip guard rect. All periodic
    //     motion uses integer cycles of uPhase => f199 == f0 exactly. -------
    const motes = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const base = instanceIndex.toFloat().mul(16);
    const r = (k: number) => hash(base.add(k));
    const anchorR = mix(float(2), float(8), pow(r(1), float(1.35)));
    const ang = r(2).mul(Math.PI * 2);
    const ax = cos(ang).mul(anchorR);
    const az = sin(ang).mul(anchorR);
    const ay = mix(float(0.55), float(4.4), r(3));
    const k1 = floor(mix(float(1), float(3), r(10))); // 1 or 2 cycles
    const ph1 = r(4).mul(6.283);
    const swayA = mix(float(0.22), float(0.5), r(12));
    const swayX = sin(uPhase.mul(k1).add(ph1)).mul(swayA);
    const swayY = sin(uPhase.mul(k1).add(ph1).add(r(13).mul(6.283)))
      .mul(swayA)
      .mul(0.6);
    const swayZ = cos(uPhase.mul(k1).add(ph1)).mul(swayA).mul(0.7);
    const p = vec3(ax.add(swayX), ay.add(swayY), az.add(swayZ));

    // Hero exclusion: a soft box around the rail keeps motes off the knob.
    const progM = dot(p.xz, vec2(CAX, CAZ));
    const latM = dot(p.xz, vec2(-CAZ, CAX));
    const nearLat = oneMinus(smoothstep(1.05, 1.75, abs(latM)));
    const nearProg = oneMinus(smoothstep(4.7, 5.3, abs(progM)));
    const near = step(p.y, float(2)).mul(nearLat).mul(nearProg);

    // Tooltip guard: project to screen px and fade inside the chip rect.
    const rel = p.sub(uCamPos);
    const svx = rel.x.mul(rt.x).add(rel.y.mul(rt.y)).add(rel.z.mul(rt.z));
    const svy = rel.x.mul(up.x).add(rel.y.mul(up.y)).add(rel.z.mul(up.z));
    const svf = rel.x.mul(fwd.x).add(rel.y.mul(fwd.y)).add(rel.z.mul(fwd.z));
    const sxp = svx.div(svf.mul(TAN_HALF)).mul(540).add(540);
    const syp = float(540).sub(svy.div(svf.mul(TAN_HALF)).mul(540));
    const gx = smoothstep(uGuard.x.sub(22), uGuard.x.add(12), sxp).mul(
      oneMinus(smoothstep(uGuard.z.sub(12), uGuard.z.add(22), sxp)),
    );
    const gy = smoothstep(uGuard.y.sub(22), uGuard.y.add(12), syp).mul(
      oneMinus(smoothstep(uGuard.w.sub(12), uGuard.w.add(22), syp)),
    );
    const guardMask = oneMinus(gx.mul(gy));

    // Ignite: each mote has its own threshold; low value lights a few,
    // high value lights (and brightens) all of them.
    const thr = r(6).mul(1.15).sub(0.04);
    const ignite = smoothstep(thr, thr.add(0.1), uVn);
    const k4 = floor(mix(float(4), float(9), r(11))); // twinkle speed
    const twink = float(0.78).add(
      sin(uPhase.mul(k4).add(r(7).mul(6.283))).mul(0.22),
    );
    const bright = float(0.35).add(uVn.mul(0.75)).mul(twink);
    const farFade = oneMinus(smoothstep(6.8, 8.2, anchorR));
    const alphaI = ignite
      .mul(oneMinus(near))
      .mul(guardMask)
      .mul(farFade)
      .mul(0.9);

    const gold = vec3(1, 0.812, 0.36);
    const white = vec3(1.15, 1.08, 0.95);
    const colSel = mix(gold, white, step(0.88, r(9)));

    const sizeI = mix(float(0.016), float(0.05), pow(r(8), float(1.6))).mul(
      float(0.85).add(uVn.mul(0.35)),
    );
    motes.positionNode = p.add(
      uCamRight.mul(positionLocal.x).add(uCamUp.mul(positionLocal.y)).mul(
        sizeI,
      ),
    );
    const vColor = varying(colSel.mul(bright));
    const vAlpha = varying(alphaI);
    motes.colorNode = vColor;
    motes.opacityNode = smoothstep(0.5, 0.16, length(uv().sub(0.5))).mul(
      vAlpha,
    );


    // --- Background: deep void, whisper of warm core that grows with the
    //     value, fine grain. Blacks stay black. -----------------------------
    const makeBackgroundNode = () => {
      const rBg = length(screenUV.sub(vec2(0.5, 0.52)));
      const baseBg = mix(color("#07080b"), color("#010203"), smoothstep(0.1, 0.62, rBg));
      const coreGlow = color(ACCENT).mul(
        smoothstep(0.42, 0, rBg).mul(float(0.012).add(uVn.mul(0.05))),
      );
      const grain = mx_fractal_noise_float(screenUV.mul(150));
      return baseBg.add(coreGlow).add(vec3(grain.mul(0.008)));
    };

    return {
      body,
      wall,
      fill,
      knob,
      knobRing,
      floorMat,
      shadow,
      seat,
      motes,
      bgNode: makeBackgroundNode(),
      uVn,
      uFillX,
      uGrab,
      uEnv,
      uPhase,
      uGuard,
    };
  }, []);
};

// ---------------------------------------------------------------------------
// Background + fog attach
// ---------------------------------------------------------------------------

const SceneEnvironment: React.FC<{ node: unknown }> = ({ node }) => {
  const scene = useThree((s) => s.scene);
  const fogNode = React.useMemo(
    () => fog(color(BG), rangeFogFactor(24, 38)),
    [],
  );
  React.useLayoutEffect(() => {
    const anyScene = scene as unknown as {
      backgroundNode: unknown;
      fogNode: unknown;
    };
    const prevBg = anyScene.backgroundNode;
    const prevFog = anyScene.fogNode;
    anyScene.backgroundNode = node;
    anyScene.fogNode = fogNode;
    return () => {
      anyScene.backgroundNode = prevBg;
      anyScene.fogNode = prevFog;
    };
  }, [scene, node, fogNode]);
  return null;
};

// ---------------------------------------------------------------------------
// Post: uniform-driven bloom. useFrame(priority 1) takes rendering into its
// own hands (R3F then skips its own gl.render), so the RenderPipeline below
// is what actually paints the canvas each frame — scene pass into bloom,
// composited back over the clean pass. Strength scales with the value;
// threshold keeps it selective (fill bar, motes, knob ring) so blacks
// stay deep.
// ---------------------------------------------------------------------------

const PostFX: React.FC<{ m: Motion }> = ({ m }) => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const fx = React.useMemo(() => {
    const scenePass = pass(scene, camera, { samples: 4 });
    const scenePassColor = scenePass.getTextureNode("output");
    const bloomPass = bloom(scenePassColor, 0.2, 0.3, 0.55);
    const pipeline = new THREE.RenderPipeline(gl as unknown as never);
    pipeline.outputNode = scenePassColor.add(bloomPass);
    return { pipeline, bloomPass };
  }, [gl, scene, camera]);
  React.useEffect(() => () => fx.pipeline.dispose(), [fx]);
  fx.bloomPass.strength.value = 0.18 + m.vn * 0.85;
  useFrame(() => {
    fx.pipeline.render();
  }, 1);
  return null;
};

// ---------------------------------------------------------------------------
// HTML surfaces
// ---------------------------------------------------------------------------

const TIP_W = 180;
const TIP_H = 86;

const Tooltip: React.FC<{ m: Motion }> = ({ m }) => {
  const pop = 1 + m.grab * 0.05;
  const glow = 0.12 + m.vn * 0.55 + Math.max(0, m.breathe) * 0.06;
  const left = Math.round(
    Math.min(1070 - TIP_W, Math.max(10, m.tooltip.x - TIP_W / 2)),
  );
  const top = Math.round(Math.max(14, m.tooltip.y - TIP_H - 18));
  return (
    <HtmlInCanvas
      width={TIP_W}
      height={TIP_H}
      pixelDensity={1}
      style={{ position: "absolute", left, top }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          boxSizing: "border-box",
          position: "relative",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          transform: `scale(${pop.toFixed(4)})`,
          transformOrigin: "50% 100%",
          background: "rgba(9,10,13,0.92)",
          border: "1px solid rgba(255,207,92,0.32)",
          borderRadius: 12,
          boxShadow: `0 0 ${10 + m.vn * 30}px rgba(255,207,92,${(
            0.1 +
            m.vn * 0.3
          ).toFixed(3)})`,
          fontFamily: fontStack,
        }}
      >
        {/* pointer caret */}
        <div
          style={{
            position: "absolute",
            left: "50%",
            bottom: -5,
            width: 10,
            height: 10,
            marginLeft: -5,
            background: "rgba(9,10,13,0.92)",
            borderRight: "1px solid rgba(255,207,92,0.32)",
            borderBottom: "1px solid rgba(255,207,92,0.32)",
            transform: "rotate(45deg)",
          }}
        />
        <div
          style={{
            fontSize: 40,
            fontWeight: 800,
            fontVariantNumeric: "tabular-nums",
            letterSpacing: -1,
            lineHeight: 1,
            color: "rgba(255,240,214,0.97)",
            textShadow: `0 0 ${10 + m.vn * 22}px rgba(255,207,92,${glow.toFixed(
              3,
            )})`,
            whiteSpace: "nowrap",
          }}
        >
          {Math.round(m.value)}%
        </div>
        <div
          style={{
            marginTop: 7,
            display: "flex",
            alignItems: "center",
            gap: 7,
            fontSize: 10,
            fontWeight: 600,
            letterSpacing: 3.5,
            color: "rgba(255,220,160,0.5)",
            whiteSpace: "nowrap",
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: ACCENT,
              boxShadow: `0 0 ${5 + m.vn * 12}px ${ACCENT}`,
              display: "block",
              opacity: 0.5 + m.vn * 0.5,
            }}
          />
          LIGHT
        </div>
      </div>
    </HtmlInCanvas>
  );
};

// ---------------------------------------------------------------------------
// 3D scene
// ---------------------------------------------------------------------------

const FLOOR_SIZE = 44;
const FLOOR_SEGS = 8;

const SliderScene: React.FC<{ m: Motion }> = ({ m }) => {
  const mats = useSceneMaterials();

  // Frame-pure uniform updates (spec determinism rule 3).
  mats.uVn.value = m.vn;
  mats.uFillX.value = m.knobX;
  mats.uGrab.value = m.grab;
  mats.uEnv.value = m.env;
  mats.uPhase.value = m.phase;
  mats.uGuard.value.set(m.guard[0], m.guard[1], m.guard[2], m.guard[3]);

  const geos = React.useMemo(
    () => ({
      // Straight, constant-cross-section rail (long axis = local x): one
      // rounded-box slab, two straight wall boxes along the axis, two end
      // caps. No curves along the axis — it cannot bend, taper or flare.
      base: new RoundedBoxGeometry(TRACK_L, BASE_H, TRACK_W, 3, 0.07),
      wallL: new THREE.BoxGeometry(WALL_RUN, WALL_H, WALL_W),
      wallR: new THREE.BoxGeometry(WALL_RUN, WALL_H, WALL_W),
      capL: new RoundedBoxGeometry(CAP_D, WALL_H, CAP_W, 2, 0.09),
      capR: new RoundedBoxGeometry(CAP_D, WALL_H, CAP_W, 2, 0.09),
      fill: new THREE.BoxGeometry(FILL_L, FILL_H, FILL_W),
      // Solid machined puck: chunky cylinder — SAME radius top and bottom,
      // no flare, no taper, no dome — with a small chamfer step stacked on
      // top. Rides the rail at local z = 0 (centerline).
      knob: new THREE.CylinderGeometry(KNOB_R, KNOB_R, KNOB_BODY_H, 48),
      knobStep: new THREE.CylinderGeometry(
        KNOB_R - 0.07,
        KNOB_R - 0.07,
        KNOB_STEP_H,
        48,
      ),
      // Thin accent band around the puck's side wall
      knobRing: new THREE.TorusGeometry(KNOB_R, 0.04, 12, 64),
      floor: new THREE.PlaneGeometry(
        FLOOR_SIZE,
        FLOOR_SIZE,
        FLOOR_SEGS,
        FLOOR_SEGS,
      ),
      shadow: new THREE.PlaneGeometry(11.6, 3.5),
      seat: new THREE.PlaneGeometry(2.5, 1.7),
      mote: new THREE.PlaneGeometry(1, 1),
    }),
    [],
  );

  const pressY = -0.028 * m.grab;
  const knobSy = 1 - 0.055 * m.grab;
  const knobSxz = 1 + 0.022 * m.grab;

  return (
    <>
      <SceneEnvironment node={mats.bgNode} />
      <PostFX m={m} />

      {/* Neutral base rig (dim at rest, lifts with the value) + the two
          warm lights that ARE the concept: one riding the knob, one at the
          centroid of the filled rail. */}
      <ambientLight intensity={0.1 + m.vn * 0.12} color={0x343941} />
      <directionalLight
        position={[4, 7, 5]}
        intensity={0.85 + m.vn * 0.75}
        color={0xdfe8f2}
      />
      <directionalLight
        position={[-5, 3, -3]}
        intensity={0.3}
        color={0x2e3440}
      />
      <pointLight
        position={[m.knobWorld.x, m.knobWorld.y, m.knobWorld.z]}
        intensity={0.25 + m.vn * 4.2}
        color={0xffcf5c}
        distance={9}
        decay={2}
      />
      <pointLight
        position={[m.fillLight.x, m.fillLight.y, m.fillLight.z]}
        intensity={m.vn * 3}
        color={0xffb84d}
        distance={14}
        decay={2}
      />

      {/* Floor (grid + value-driven warm pool live in its material) */}
      <mesh
        geometry={geos.floor}
        material={mats.floorMat}
        rotation={[-Math.PI / 2, 0, 0]}
      />

      {/* The rail, yawed for the 3/4 view. Straight assembly: slab + two
          wall boxes + two end caps — constant cross-section end to end. */}
      <group rotation={[0, YAW, 0]}>
        <mesh geometry={geos.base} material={mats.body} position={[0, BASE_Y, 0]} />
        <mesh
          geometry={geos.wallL}
          material={mats.wall}
          position={[0, WALL_Y, -WALL_X]}
        />
        <mesh
          geometry={geos.wallR}
          material={mats.wall}
          position={[0, WALL_Y, WALL_X]}
        />
        <mesh
          geometry={geos.capL}
          material={mats.wall}
          position={[-CAP_X, WALL_Y, 0]}
        />
        <mesh
          geometry={geos.capR}
          material={mats.wall}
          position={[CAP_X, WALL_Y, 0]}
        />
        {/* Contact shadow */}
        <mesh
          geometry={geos.shadow}
          material={mats.shadow}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.012, 0]}
          renderOrder={1}
        />
        {/* The glowing fill bar on the channel floor */}
        <mesh
          geometry={geos.fill}
          material={mats.fill}
          position={[0, CHANNEL_Y + 0.01 + FILL_H / 2, 0]}
        />
        {/* Knob contact shadow + the puck itself */}
        <mesh
          geometry={geos.seat}
          material={mats.seat}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[m.knobX, FILL_TOP + 0.007, 0]}
          renderOrder={2}
        />
        <group
          position={[m.knobX, KNOB_BASE + pressY, 0]}
          scale={[knobSxz, knobSy, knobSxz]}
        >
          <mesh
            geometry={geos.knob}
            material={mats.knob}
            position={[0, KNOB_BODY_H / 2, 0]}
          />
          <mesh
            geometry={geos.knobStep}
            material={mats.knob}
            position={[0, KNOB_BODY_H + KNOB_STEP_H / 2, 0]}
          />
          <mesh
            geometry={geos.knobRing}
            material={mats.knobRing}
            position={[0, KNOB_RING_Y, 0]}
            rotation={[Math.PI / 2, 0, 0]}
          />
        </group>
      </group>

      {/* Motes: analytic instanced glitter at the scene root (identity
          transform — positionNode emits world coordinates directly). */}
      <instancedMesh
        args={[geos.mote, mats.motes, MOTE_COUNT]}
        frustumCulled={false}
        renderOrder={5}
      />


    </>
  );
};

// ---------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------

export const Slider: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();

  const m = computeMotion(frame, fps);

  return (
    <AbsoluteFill style={{ backgroundColor: BG }}>
      <ThreeWebGPUCanvas
        width={width}
        height={height}
        camera={{
          position: [CAM_POS.x, CAM_POS.y, CAM_POS.z],
          rotation: CAM_EULER,
          fov: 34,
        }}
      >
        <SliderScene m={m} />
      </ThreeWebGPUCanvas>
      <Tooltip m={m} />
    </AbsoluteFill>
  );
};
