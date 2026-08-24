import * as React from "react";
import {
  AbsoluteFill,
  HtmlInCanvas,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { ThreeWebGPUCanvas } from "@remotion/three/webgpu";
import { useThree } from "@react-three/fiber";
import * as THREE from "three/webgpu";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { curlNoise } from "three/examples/jsm/tsl/math/curlNoise.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  abs,
  color,
  cos,
  exp,
  float,
  fog,
  fwidth,
  fract,
  hash,
  instanceIndex,
  length,
  max,
  min,
  mix,
  mx_fractal_noise_float,
  normalLocal,
  normalView,
  oneMinus,
  positionLocal,
  positionViewDirection,
  positionWorld,
  pow,
  rangeFogFactor,
  screenUV,
  sin,
  smoothstep,
  sqrt,
  step,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
} from "three/tsl";

export const LIKE_FRAMES = 190;

// ---------------------------------------------------------------------------
// Palette / typography
// ---------------------------------------------------------------------------

const BG = "#04070b";
const ACCENT = "#ff4d6d";

const fontStack =
  'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

// ---------------------------------------------------------------------------
// Camera. Elevated 3/4 vantage (~31 deg elevation, ~14 deg yaw) at a tight
// product-shot distance — the hero keycap spans ~55% of the frame width,
// centered, so the heart commands the middle of the frame while the confetti
// fountain rains around it.
// Same lookAt-basis projection scheme as Button/Toggle (R3F skips its default
// lookAt when a rotation prop is present), so the pure-math screen projection
// used to place the HTML counter matches the R3F camera exactly.
// ---------------------------------------------------------------------------

const CAM_POS = { x: 2.72, y: 6.84, z: 10.82 };
const CAM_TARGET = { x: 0, y: 1.35, z: 0 };
const FOV = (34 * Math.PI) / 180;
const TAN_HALF = Math.tan(FOV / 2);

const CAM_LOOK_AT = new THREE.Matrix4().lookAt(
  new THREE.Vector3(CAM_POS.x, CAM_POS.y, CAM_POS.z),
  new THREE.Vector3(CAM_TARGET.x, CAM_TARGET.y, CAM_TARGET.z),
  new THREE.Vector3(0, 1, 0),
);
const CAM_EULER_OBJ = new THREE.Euler().setFromRotationMatrix(
  CAM_LOOK_AT,
  "XYZ",
);
const CAM_EULER: [number, number, number] = [
  CAM_EULER_OBJ.x,
  CAM_EULER_OBJ.y,
  CAM_EULER_OBJ.z,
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
// Keycap geometry. Chunky rounded-square pill, top tilted toward the camera.
// ---------------------------------------------------------------------------

const BW = 3.4;
const BH = 1.3;
const BD = 3.4;
const BETA = (12 * Math.PI) / 180; // rotation.x — top tips toward +z (camera)
const CORNER_RAD = 0.5;
const FLOOR_GAP = 0.09;
const CONTACT_GAP = 0.015;

const COS_B = Math.cos(BETA);
const SIN_B = Math.sin(BETA);

const squashSY = (p: number) => 1 - 0.44 * p;
const squashSXZ = (p: number) => 1 + 0.09 * p;

const capCenterY = (p: number) => {
  const gap = FLOOR_GAP + (CONTACT_GAP - FLOOR_GAP) * p;
  return (
    gap + (BH / 2) * squashSY(p) * COS_B + (BD / 2) * squashSXZ(p) * SIN_B
  );
};

const keycapWorld = (lx: number, ly: number, lz: number, cy: number) => ({
  x: lx,
  y: ly * COS_B - lz * SIN_B + cy,
  z: ly * SIN_B + lz * COS_B,
});

// Heart footprint on the cap top (cap-local): ~1.9 wide/tall, extruded proud.
const HEART_SCALE = 0.95;
const HEART_DEPTH = 0.5;
const HEART_BEVEL = 0.09;
const HEART_SEAT_Z = -0.12;
const HEART_LIFT = 0.085;

// World-space anchor of a point on the heart, riding squash + pop.
const heartPointWorld = (
  press: number,
  pop: number,
  dx: number,
  dy: number,
) => {
  const sy = squashSY(press);
  const sxz = squashSXZ(press);
  const cy = capCenterY(press);
  return keycapWorld(
    dx * sxz,
    (BH / 2) * squashSY(press) + dy * sy * pop,
    HEART_SEAT_Z * sxz,
    cy,
  );
};

// ---------------------------------------------------------------------------
// Motion model — pure functions of the frame index (spec determinism rules:
// no wall clock, no Math.random, no TSL time). The loop closes exactly: every
// envelope is identically at its f0 rest value at f189 (and at f0).
//
//   f0-40    rest. Cursor approaches from upper right; heart muted.
//   f40-58   PRESS: cap squashes, heart inflates w/ overshoot, turns glossy
//            crimson, seam flare kicks.
//   f47-~146 CONFETTI DETONATION: 4600 analytic GPU shards (curl + gravity).
//   f57-73   HTML counter rolls 41 -> 42.
//   f112-152 cursor retreats.
//   f168-186 heart dims back to muted; counter rolls back to 41.
//   f186-189 rest == f0.
// ---------------------------------------------------------------------------

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInCubic = (t: number) => t * t * t;
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const smooth01 = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const gauss = (f: number, mu: number, s: number) =>
  Math.exp(-((f - mu) ** 2) / (2 * s * s));

const BURST_F = 47; // detonation frame (uBurstT = (frame - BURST_F) / fps)

// 3 exact cycles per loop, gated by env (0 at the seam).
const breatheAt = (f: number) => Math.sin((Math.PI * 2 * 3 * f) / 190);

const pressAt = (f: number): number => {
  if (f < 40) return 0;
  if (f < 48) return easeInCubic((f - 40) / 8);
  if (f < 58) return 1;
  if (f < 92) {
    const s = (f - 58) / 34;
    return Math.exp(-5 * s) * Math.cos(7.5 * s) * (1 - smooth01(0.78, 1, s));
  }
  return 0;
};

// Heart scale: 1 -> 1.5 (pop) -> damped settle to 1.14 (liked, sits prouder)
// -> back to exactly 1 for the fresh loop.
const popAt = (f: number): number => {
  if (f < 44) return 1;
  if (f < 54) return 1 + 0.5 * easeOutCubic((f - 44) / 10);
  if (f < 84) {
    const s = (f - 54) / 30;
    return (
      1.14 +
      0.28 * Math.exp(-3.2 * s) * Math.cos(4.6 * s) * (1 - smooth01(0.8, 1, s))
    );
  }
  if (f < 168) return 1.14;
  if (f < 186) return 1.14 - 0.14 * easeInOutCubic((f - 168) / 18);
  return 1;
};

// Lit amount: muted graphite -> glossy crimson -> back to muted. Fast ramp
// (46-51) so the heart is already ~90% crimson at the f50 pop crest.
const litAt = (f: number): number => {
  if (f < 46) return 0;
  if (f < 51) return smooth01(46, 51, f);
  if (f < 168) return 1;
  if (f < 186) return 1 - smooth01(168, 186, f);
  return 0;
};

// Impact flash: kicks with the detonation, exponential release.
const flareAt = (f: number): number => {
  if (f < 48) return 0;
  if (f < 52) return 1.25 * smooth01(48, 52, f);
  if (f < 118) {
    const s = (f - 52) / 66;
    return 1.25 * Math.exp(-3.4 * s) * (1 - smooth01(0.72, 0.98, s));
  }
  return 0;
};

// Counter roll: 0 = "41", 1 = "42".
const rollAt = (f: number): number => {
  if (f < 57) return 0;
  if (f < 73) return easeInOutCubic((f - 57) / 16);
  if (f < 167) return 1;
  if (f < 183) return 1 - easeInOutCubic((f - 167) / 16);
  return 0;
};

// Pop only on the FORWARD flip (gauss tail is ~0 at f0 and f189; the reset
// roll stays quiet so the loop seam is exact).
const counterPopAt = (f: number) => gauss(f, 74, 4.5);

// Master particle fade (belt-and-braces on top of per-particle lifetimes).
const burstFadeAt = (f: number) =>
  f < BURST_F ? 0 : 1 - smooth01(146, 158, f);

// --- Cursor ---------------------------------------------------------------
// Tip glued (camera ray-cast onto a fixed z plane) to a point on the heart's
// upper-right flank, riding the squash and the inflation.
const CURSOR_PLANE_Z = 2.4;
const CURSOR_ENTRY = { x: 4.6, y: 6.1 };
const CURSOR_EXIT = { x: 5.0, y: 6.0 };

const rayToCursorPlane = (p: { x: number; y: number; z: number }) => {
  const t = (CURSOR_PLANE_Z - CAM_POS.z) / (p.z - CAM_POS.z);
  return {
    x: CAM_POS.x + t * (p.x - CAM_POS.x),
    y: CAM_POS.y + t * (p.y - CAM_POS.y),
  };
};

const cursorAt = (f: number): { x: number; y: number } => {
  if (f < 40) {
    const t = easeOutCubic(clamp01(f / 40));
    const arc = Math.sin(Math.PI * t) * 0.35;
    const target = rayToCursorPlane(heartPointWorld(0, 1, 0.42, 0.42));
    return {
      x: lerp(CURSOR_ENTRY.x, target.x, t),
      y: lerp(CURSOR_ENTRY.y, target.y, t) - arc,
    };
  }
  if (f < 112) {
    const target = rayToCursorPlane(
      heartPointWorld(pressAt(f), popAt(f), 0.42, 0.42),
    );
    const w = Math.sin((Math.PI * (f - 40)) / 72) ** 2;
    return {
      x: target.x + Math.sin((f - 40) * 0.11) * 0.03 * w,
      y: target.y + Math.sin((f - 40) * 0.07 + 1.2) * 0.028 * w,
    };
  }
  const t = easeInOutCubic(clamp01((f - 112) / 40));
  const start = rayToCursorPlane(
    heartPointWorld(pressAt(112), popAt(112), 0.42, 0.42),
  );
  return {
    x: lerp(start.x, CURSOR_EXIT.x, t),
    y: lerp(start.y, CURSOR_EXIT.y, t),
  };
};

const cursorVis = (f: number) =>
  interpolate(f, [2, 14, 142, 156], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

const TRAIL_COUNT = 6;

type Motion = {
  t: number;
  env: number;
  vis: number;
  cursor: { x: number; y: number };
  trail: { x: number; y: number; a: number; s: number }[];
  press: number;
  pop: number;
  lit: number;
  flare: number;
  roll: number;
  counterPop: number;
  burstT: number;
  burstFade: number;
  origin: { x: number; y: number; z: number };
  halo: { x: number; y: number; z: number };
  breathe: number;
};

const computeMotion = (frame: number, fps: number): Motion => {
  const vis = cursorVis(frame);
  const c = cursorAt(frame);
  const trail: Motion["trail"] = [];
  for (let k = 1; k <= TRAIL_COUNT; k++) {
    const past = cursorAt(frame - k * 2.5);
    trail.push({
      x: past.x,
      y: past.y,
      a: Math.pow(1 - k / (TRAIL_COUNT + 1), 1.6) * 0.9 * vis,
      s: 1 - k / (TRAIL_COUNT * 2.2),
    });
  }
  const env = interpolate(frame, [6, 20, 148, 168], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const origin = heartPointWorld(pressAt(frame), popAt(frame), 0, 0.3);
  // Halo plane sits just toward the camera from the heart center.
  const toCam = {
    x: CAM_POS.x - origin.x,
    y: CAM_POS.y - origin.y,
    z: CAM_POS.z - origin.z,
  };
  const tl = Math.hypot(toCam.x, toCam.y, toCam.z);
  const halo = {
    x: origin.x + (toCam.x / tl) * 0.9,
    y: origin.y + (toCam.y / tl) * 0.9,
    z: origin.z + (toCam.z / tl) * 0.9,
  };
  return {
    t: frame / fps,
    env,
    vis,
    cursor: { x: c.x, y: c.y },
    trail,
    press: pressAt(frame),
    pop: popAt(frame),
    lit: litAt(frame),
    flare: flareAt(frame),
    roll: rollAt(frame),
    counterPop: counterPopAt(frame),
    burstT: (frame - BURST_F) / fps,
    burstFade: burstFadeAt(frame),
    origin,
    halo,
    breathe: breatheAt(frame) * env,
  };
};

// ---------------------------------------------------------------------------
// HTML counter panel — screen-fixed, positioned by projecting a world anchor
// just right of the keycap (camera is fixed, so the placement is exact).
// Bounded surface (200x132) — never viewport-sized (headless-render rule).
// ---------------------------------------------------------------------------

const COUNTER_W = 200;
const COUNTER_H = 132;
const COUNTER_LINE = 64;
const COUNTER_ANCHOR = projectToScreen(2.2, 1.8, 1.7);
const COUNTER_LEFT = Math.round(COUNTER_ANCHOR.x - 20);
const COUNTER_TOP = Math.round(COUNTER_ANCHOR.y - COUNTER_H / 2);

// ---------------------------------------------------------------------------
// TSL materials
// ---------------------------------------------------------------------------

const PARTICLE_COUNT = 4600;

// Fountain cone half-angle (~44.5 deg off +Y): wide enough to frame the hero,
// tight enough that nothing launches flat or downward into it.
const COS_THETA_MAX = 0.713;

const useSceneMaterials = () => {
  return React.useMemo(() => {
    const uVis = uniform(0);
    const uFlare = uniform(0);
    const uLit = uniform(0);
    const uBreathe = uniform(0);
    const uPress = uniform(0);
    const uBurstT = uniform(-10);
    const uFade = uniform(0);
    const uOrigin = uniform(new THREE.Vector3(0, 2.0, 0));
    const uCamRight = uniform(new THREE.Vector3(rt.x, rt.y, rt.z));
    const uCamUp = uniform(new THREE.Vector3(up.x, up.y, up.z));
    const uTrail = Array.from({ length: TRAIL_COUNT }, () => uniform(0));

    // --- Keycap: lifted graphite w/ readable form, inset top panel, and an
    // accent rim wrapping the FULL top perimeter evenly (R2: the two-edge
    // rim read as stray glowing sticks). Rim = every direction whose local
    // normal leans up near the top, so all four sides + corners glow as one
    // continuous light seam.
    const keycap = new THREE.MeshStandardNodeMaterial({
      color: 0x23262d,
      metalness: 0.25,
      roughness: 0.42,
    });

    const topFace = smoothstep(0.55, 0.8, normalLocal.y);
    const insetX = smoothstep(BW / 2 - 0.2, BW / 2 - 0.42, abs(positionLocal.x));
    const insetZ = smoothstep(BD / 2 - 0.2, BD / 2 - 0.42, abs(positionLocal.z));
    const panel = topFace.mul(insetX).mul(insetZ);
    const capBase = mix(color(0x23262d), color(0x394049), panel);
    // Form shading: bright where the surface leans up toward the viewer,
    // darker on the under-slant — the cap reads as a body, not a silhouette.
    keycap.colorNode = capBase.mul(normalView.y.mul(0.35).add(0.85));
    keycap.roughnessNode = mix(float(0.42), float(0.3), panel);

    const edgeX = smoothstep(BW / 2 - 0.1, BW / 2 - 0.02, abs(positionLocal.x));
    const edgeZ = smoothstep(BD / 2 - 0.1, BD / 2 - 0.02, abs(positionLocal.z));
    const sideBand = max(edgeX, edgeZ);
    const rimLean = smoothstep(0.15, 0.75, normalLocal.y);
    const rimBorder = topFace.mul(sideBand);
    const rim = max(rimLean.mul(sideBand), rimBorder.mul(0.75));
    keycap.emissiveNode = color(ACCENT).mul(
      smoothstep(0.05, 0.55, rim).mul(
        float(0.4).add(uFlare.mul(2.4)).add(uBreathe.mul(0.14)),
      ),
    );

    // --- Heart: muted ember (still clearly a heart) -> glossy crimson w/ a
    // hard emissive kick + edge highlight at the pop (R2) --------------------
    const heart = new THREE.MeshPhysicalNodeMaterial({
      metalness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    });
    // Rest tone: desaturated rosewood — dark against the graphite cap, but
    // its own hue, so the silhouette reads as a heart, not a hole. Lit tone
    // sits just UNDER the accent so the lit + highlighted result lands on
    // #ff4d6d crimson instead of washing out to salmon (R4).
    const heartBase = mix(color("#7a4148"), color("#e62a54"), uLit);
    // Dimensional shading from the view normal + a soft edge light. The edge
    // tint is hue-matched to the LIT base (crimson-pink) and its amplitude
    // drops 40% once lit: the old warm-red add peaked at the grazing bottom
    // tip V and read as a different color at the tip after the flip.
    const heartEdge = oneMinus(
      abs(positionViewDirection.dot(normalView)),
    ).pow(float(2.5));
    const edgeTint = mix(vec3(0.34, 0.11, 0.15), vec3(0.36, 0.19, 0.24), uLit);
    const edgeAmt = mix(float(1), float(0.6), uLit);
    heart.colorNode = heartBase
      .mul(normalView.y.mul(0.3).add(0.7))
      .add(edgeTint.mul(heartEdge).mul(edgeAmt));
    heart.roughnessNode = mix(float(0.58), float(0.16), uLit);
    // Always-on dim ember while unliked (fades out as the real crimson takes
    // over; exactly rest-valued at the loop seam). Edge-emissive trimmed
    // (0.35 -> 0.22) so the tip's fresnel peak can't glow past the face.
    const ember = vec3(0.1, 0.035, 0.045).mul(oneMinus(uLit));
    heart.emissiveNode = ember.add(
      color(ACCENT).mul(
        heartEdge
          .mul(uLit.mul(0.22).add(uBreathe.mul(0.06)))
          .add(uFlare.mul(1.6))
          .add(uLit.mul(0.06)),
      ),
    );

    // --- Heart seat occlusion (grounds the extrusion on the cap top) -------
    const seat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
    });
    seat.colorNode = vec3(0);
    seat.opacityNode = smoothstep(0.5, 0.16, length(uv().sub(0.5))).mul(
      float(0.48),
    );

    // --- Floor: near-black, faint grid, detonation glow ---------------------
    const floor = new THREE.MeshStandardNodeMaterial({
      color: 0x0b0d11,
      roughness: 0.58,
      metalness: 0.12,
    });
    const q = positionWorld.xz;
    const fwq = fwidth(q).add(0.0001);
    const gridLine = (cell: number) => {
      const g = abs(fract(q.div(cell).sub(0.5)).sub(0.5)).div(fwq.mul(1.5));
      return oneMinus(min(g.x, g.y)).clamp(0, 1);
    };
    const line = max(gridLine(0.5).mul(0.4), gridLine(2.5));
    const rFloor = length(q);
    const distFade = oneMinus(smoothstep(7, 17, rFloor)).mul(0.7).add(0.3);
    const poolGlow = smoothstep(4.4, 0.4, rFloor).mul(
      uFlare.mul(0.3).add(uLit.mul(0.05)).add(uBreathe.mul(0.012)),
    );
    floor.emissiveNode = color(ACCENT).mul(
      line
        .mul(float(0.05).add(uFlare.mul(0.1)))
        .mul(distFade)
        .add(poolGlow),
    );

    // --- Contact shadow -----------------------------------------------------
    const shadow = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
    });
    shadow.colorNode = vec3(0);
    shadow.opacityNode = smoothstep(0.5, 0.12, length(uv().sub(0.5))).mul(
      float(0.5).add(uPress.mul(0.3)),
    );

    // --- Heart glow halo (additive, camera-facing) --------------------------
    const halo = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloRadial = smoothstep(0.5, 0.06, length(uv().sub(0.5)));
    halo.colorNode = color(ACCENT).mul(
      haloRadial.mul(uLit.mul(0.26).add(uFlare.mul(0.5))),
    );

    // --- Cursor: bright dot + tight accent ring + comet trail ---------------
    const radialCore = smoothstep(0.5, 0.33, length(uv().sub(0.5)));
    const ringMask = smoothstep(0.22, 0.34, length(uv().sub(0.5))).mul(
      smoothstep(0.5, 0.38, length(uv().sub(0.5))),
    );
    const radialTrail = smoothstep(0.5, 0.2, length(uv().sub(0.5)));

    const cursorCore = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    cursorCore.colorNode = color("#fff0f2").mul(radialCore.mul(2.6).mul(uVis));

    const cursorRing = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    cursorRing.colorNode = color(ACCENT).mul(
      ringMask.mul(0.55).mul(uVis).mul(float(1).add(uFlare.mul(0.8))),
    );

    const trailMats = uTrail.map((uA) => {
      const mat = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      mat.colorNode = color(ACCENT).mul(radialTrail.mul(0.6).mul(uA));
      return mat;
    });

    // --- Confetti: 4600 analytic GPU shards ---------------------------------
    // Pure function of (instanceIndex, uBurstT): ballistic launch with linear
    // drag (closed-form integral), gravity, and a curl-noise swirl offset.
    // No buffers, no accumulation — Remotion can render frames in any order.
    const particles = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
    });

    // Per-instance randoms: one PCG stream over consecutive integers
    // (16 slots per instance keeps every seed exactly representable in f32).
    const base = instanceIndex.toFloat().mul(16.0);
    const r = (k: number) => hash(base.add(k));
    const rAz = r(1);
    const rSp = r(2);
    const rV = r(3);
    const rSt = r(4);
    const rLife = r(5);
    const rSize = r(6);
    const rSpin = r(7);
    const rRot0 = r(8);
    const rCol = r(9);
    const rShape = r(10);
    const rTw = r(11);
    const rCurl = r(12);
    const rRing = r(15);

    const tRaw = uBurstT.sub(rSt.mul(0.16));
    const alive = step(0.0001, tRaw);
    const t = max(tRaw, float(0));

    // Launch: upward fountain, CONTAINED (R3). Same +Y cone (uniform over the
    // solid angle), but speeds are ~a third of R2 and the start ring is
    // tighter, so at the f70 peak the confetti stays inside the center ~60%
    // of the frame width with clean black margins. Right-going bearings
    // launch a little steeper, biasing the shell away from the counter side.
    const az = rAz.mul(Math.PI * 2);
    const cTheta = oneMinus(rSp.mul(float(1.0 - COS_THETA_MAX)));
    const sTheta = sqrt(oneMinus(cTheta.mul(cTheta)));
    const azScaleX = mix(float(1.0), float(0.78), step(float(0), cos(az)));
    const dir = vec3(
      cos(az).mul(sTheta).mul(azScaleX),
      cTheta,
      sin(az).mul(sTheta),
    ).normalize();
    // Ring bias: slowest at the axis (u=0), peaking around u~0.62 — the core
    // of the fountain stays sparse, the expanding shell gets the mass.
    const du = rSp.sub(0.62);
    const ringW = float(1.12).sub(du.mul(du).mul(2.4));
    const speed = mix(float(1.5), float(3.5), pow(rV, float(1.5))).mul(ringW);
    const vel = dir.mul(speed);
    // Birth ring: just off the heart's edge (half-width ~1.0-1.15 through
    // the pop), out on the cap top — never in front of the heart's face.
    const birth = vec3(cos(az), 0, sin(az)).mul(
      mix(float(1.2), float(1.6), rRing),
    );

    // Closed-form ballistic trajectory with linear drag k and gravity g:
    //   off  = v/k * (1 - e^{-kt})
    //   drop = g/k * (t - (1 - e^{-kt})/k)
    const K = 1.15;
    const G = 9.6;
    const ekt = exp(t.mul(-K));
    const rise = oneMinus(ekt);
    const off = vel.mul(rise.div(K));
    const drop = float(G).mul(t.sub(rise.div(K)).div(K));
    const pDrag = uOrigin.add(birth).add(vec3(off.x, off.y.sub(drop), off.z));

    // Curl-noise churn, growing over time so the burst starts ballistic and
    // ends swirling.
    const seedVec = vec3(rCurl, r(13), r(14)).sub(0.5).mul(9.0);
    const curl = curlNoise(
      pDrag.mul(0.33).add(seedVec).add(vec3(0, t.mul(-0.35), 0)),
    );
    const swirl = t
      .pow(float(0.65))
      .mul(0.3)
      .mul(smoothstep(0.0, 0.35, t));
    const p = pDrag.add(curl.mul(swirl));

    // Life / fades (R3): shorter staggered lifetimes so the rain dissolves
    // earlier, ground fade, fall-off dimming, a global 0.85 opacity trim so
    // overlaps never blow out into a solid mass, and a screen-space guard
    // that fades any shard entering the counter's box (+26px margin) — the
    // "42 LIKES" readout stays fully legible through the burst.
    const lifeS = mix(float(0.85), float(1.75), rLife);
    const lifeK = oneMinus(smoothstep(lifeS.mul(0.68), lifeS, t));
    const landK = smoothstep(0.02, 0.3, p.y);
    const fallFade = oneMinus(
      smoothstep(0.55, 2.6, p.y.negate().add(uOrigin.y)),
    ).mul(0.35).add(0.65);
    // Project the shard to screen px (fixed camera — pure node math on the
    // same lookAt basis the JS projection uses) and fade inside the guard
    // rect around the HTML counter [816,1016]x[570,702].
    const rel = p.sub(vec3(CAM_POS.x, CAM_POS.y, CAM_POS.z));
    const svx = rel.x.mul(rt.x).add(rel.y.mul(rt.y)).add(rel.z.mul(rt.z));
    const svy = rel.x.mul(up.x).add(rel.y.mul(up.y)).add(rel.z.mul(up.z));
    const svf = rel.x.mul(fwd.x).add(rel.y.mul(fwd.y)).add(rel.z.mul(fwd.z));
    const sxp = svx.div(svf.mul(TAN_HALF)).mul(540).add(540);
    const syp = float(540).sub(svy.div(svf.mul(TAN_HALF)).mul(540));
    const gx = smoothstep(786, 816, sxp).mul(
      oneMinus(smoothstep(1016, 1046, sxp)),
    );
    const gy = smoothstep(540, 570, syp).mul(
      oneMinus(smoothstep(702, 732, syp)),
    );
    const uiGuard = oneMinus(gx.mul(gy));
    const alphaI = alive
      .mul(lifeK)
      .mul(landK)
      .mul(uFade)
      .mul(fallFade)
      .mul(uiGuard)
      .mul(0.85);

    // Size (R3): glitter-scale — most shards 3-5px, largest ~8px. A short
    // birth pop flashes them slightly larger for a couple of frames.
    const popIn = exp(t.mul(-7.0)).mul(0.5);
    const sizeI = mix(float(0.014), float(0.045), rSize)
      .mul(popIn.add(1.0))
      .mul(lifeK.mul(0.55).add(0.45));
    const spinRate = rSpin.sub(0.5).mul(13.0);
    const ang = rRot0.mul(Math.PI * 2).add(t.mul(spinRate));

    // Camera-facing quad (camera basis passed as uniforms; the mesh itself
    // sits untransformed at the scene root, so object space == world space).
    const ca = cos(ang);
    const sa = sin(ang);
    const qx = positionLocal.x.mul(ca).sub(positionLocal.y.mul(sa));
    const qy = positionLocal.x.mul(sa).add(positionLocal.y.mul(ca));
    particles.positionNode = p.add(
      uCamRight.mul(qx).add(uCamUp.mul(qy)).mul(sizeI),
    );

    // Palette (R3): ~70% saturated crimson #ff4d6d, ~20% deep rose for
    // depth, ~10% hot white sparks. No pale pink anywhere; brightness stays
    // <= ~1.0 on the crimson family so overlap can't wash the saturation
    // out (only the white band is allowed to run hot).
    const crimson = vec3(1.0, 0.302, 0.427);
    const deepRose = vec3(0.62, 0.106, 0.208);
    const white = vec3(1.0, 0.955, 0.965);
    const roseSel = smoothstep(0.16, 0.21, rCol);
    const wBand = smoothstep(0.86, 0.91, rCol);
    const colSel = mix(
      mix(deepRose, crimson, roseSel),
      white.mul(1.55),
      wBand,
    );

    // Tumble sparkle (fake catch-light): a gentle glint while rising that
    // dims as the shards fall — capped so crimson never lightens to pink.
    const bright = float(0.84)
      .add(
        pow(
          max(
            sin(t.mul(mix(float(4.0), float(9.0), rTw)).add(rAz.mul(6.283))),
            float(0),
          ),
          float(3.0),
        ).mul(0.18),
      )
      .mul(fallFade.mul(0.3).add(0.7));

    // Per-instance values reach the fragment stage via varyings (computed in
    // the vertex stage where instanceIndex is available).
    const vColor = varying(colSel);
    const vBright = varying(bright);
    const vAlpha = varying(alphaI);
    const vShape = varying(rShape);

    particles.colorNode = vColor.mul(vBright);

    const duv = uv().sub(0.5);
    const mDot = smoothstep(0.5, 0.44, length(duv));
    const mDia = smoothstep(0.5, 0.45, abs(duv.x).add(abs(duv.y)));
    const mSqr = smoothstep(0.5, 0.46, max(abs(duv.x), abs(duv.y)));
    const shapeMask = mix(
      mix(mDot, mDia, smoothstep(0.35, 0.45, vShape)),
      mSqr,
      smoothstep(0.7, 0.8, vShape),
    );
    particles.opacityNode = shapeMask.mul(vAlpha);

    return {
      keycap,
      heart,
      seat,
      floor,
      shadow,
      halo,
      cursorCore,
      cursorRing,
      trailMats,
      particles,
      uVis,
      uFlare,
      uLit,
      uBreathe,
      uPress,
      uBurstT,
      uFade,
      uOrigin,
      uTrail,
    };
  }, []);
};

// ---------------------------------------------------------------------------
// Background + fog
// ---------------------------------------------------------------------------

const makeBackgroundNode = () => {
  const r = length(screenUV.sub(vec2(0.5, 0.52)));
  const base = mix(color("#070a0f"), color("#010203"), smoothstep(0.1, 0.62, r));
  const coreGlow = color(ACCENT).mul(smoothstep(0.42, 0.0, r).mul(0.014));
  const grain = mx_fractal_noise_float(screenUV.mul(150));
  return base.add(coreGlow).add(vec3(grain.mul(0.008)));
};

const SceneEnvironment: React.FC = () => {
  const scene = useThree((s) => s.scene);
  const bgNode = React.useMemo(makeBackgroundNode, []);
  const fogNode = React.useMemo(
    () => fog(color(BG), rangeFogFactor(20, 42)),
    [],
  );
  React.useLayoutEffect(() => {
    const anyScene = scene as unknown as {
      backgroundNode: unknown;
      fogNode: unknown;
    };
    const prevBg = anyScene.backgroundNode;
    const prevFog = anyScene.fogNode;
    anyScene.backgroundNode = bgNode;
    anyScene.fogNode = fogNode;
    return () => {
      anyScene.backgroundNode = prevBg;
      anyScene.fogNode = prevFog;
    };
  }, [scene, bgNode, fogNode]);
  return null;
};

// ---------------------------------------------------------------------------
// Heart geometry: classic bezier heart (the MDN canvas path normalized to a
// 1.9 x 1.9 footprint), extruded proud of the keycap's top face.
// ---------------------------------------------------------------------------

const makeHeartGeometry = () => {
  const S = HEART_SCALE;
  const s = new THREE.Shape();
  s.moveTo(0, 0.684 * S);
  s.bezierCurveTo(0, 0.737 * S, -0.091 * S, 1.0 * S, -0.455 * S, 1.0 * S);
  s.bezierCurveTo(-1.0 * S, 1.0 * S, -1.0 * S, 0.211 * S, -1.0 * S, 0.211 * S);
  s.bezierCurveTo(
    -1.0 * S,
    -0.168 * S,
    -0.636 * S,
    -0.632 * S,
    0,
    -1.0 * S,
  );
  s.bezierCurveTo(0.636 * S, -0.632 * S, 1.0 * S, -0.168 * S, 1.0 * S, 0.211 * S);
  s.bezierCurveTo(1.0 * S, 0.211 * S, 1.0 * S, 1.0 * S, 0.455 * S, 1.0 * S);
  s.bezierCurveTo(0.091 * S, 1.0 * S, 0, 0.737 * S, 0, 0.684 * S);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: HEART_DEPTH,
    bevelEnabled: true,
    bevelThickness: HEART_BEVEL,
    bevelSize: 0.06,
    bevelSegments: 3,
    curveSegments: 28,
  });
  // ExtrudeGeometry is non-indexed, so its vertex normals are per-face flat:
  // the curved lobes and the wall around the bottom tip shade as discrete
  // bands, which reads as a hard dark wedge on the front face (R4).
  // toCreasedNormals smooths adjacent faces under 45deg while keeping the
  // crisp creases that make the extrusion read — lid/wall seam, top cusp,
  // bottom V. (Do NOT call computeVertexNormals after: on non-indexed
  // geometry it would restore the flat normals.)
  return toCreasedNormals(geo, Math.PI / 4);
};

// ---------------------------------------------------------------------------
// HTML surfaces
// ---------------------------------------------------------------------------

const Counter: React.FC<{ m: Motion }> = ({ m }) => {
  const y = -m.roll * COUNTER_LINE;
  const pop = 1 + m.counterPop * 0.12;
  const glow = 0.3 + m.lit * 0.35 + m.flare * 0.35;
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        justifyContent: "center",
        transform: `scale(${pop.toFixed(4)})`,
        transformOrigin: "100% 50%",
        fontFamily: fontStack,
      }}
    >
      <div
        style={{
          height: COUNTER_LINE,
          overflow: "hidden",
          display: "flex",
          justifyContent: "flex-end",
        }}
      >
        <div style={{ transform: `translateY(${y.toFixed(2)}px)` }}>
          {["41", "42"].map((n) => (
            <div
              key={n}
              style={{
                height: COUNTER_LINE,
                lineHeight: `${COUNTER_LINE}px`,
                fontSize: 58,
                fontWeight: 700,
                fontVariantNumeric: "tabular-nums",
                letterSpacing: 1,
                color: "rgba(244,246,250,0.95)",
                textShadow: `0 0 ${12 + glow * 26}px rgba(255,77,109,${(
                  0.1 +
                  glow * 0.4
                ).toFixed(3)})`,
                whiteSpace: "nowrap",
                textAlign: "right",
                minWidth: 120,
              }}
            >
              {n}
            </div>
          ))}
        </div>
      </div>
      <div
        style={{
          marginTop: 10,
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: 4,
          color: "rgba(163,172,184,0.55)",
          textTransform: "uppercase",
          whiteSpace: "nowrap",
        }}
      >
        <span
          style={{
            width: 7,
            height: 7,
            background: ACCENT,
            display: "block",
            boxShadow: `0 0 ${6 + glow * 14}px ${ACCENT}`,
            opacity: 0.55 + glow * 0.45,
          }}
        />
        likes
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 3D scene
// ---------------------------------------------------------------------------

const FLOOR_SIZE = 44;
const FLOOR_SEGS = 8;

const LikeScene: React.FC<{ m: Motion }> = ({ m }) => {
  const mats = useSceneMaterials();

  // Frame-pure uniform updates (spec determinism rule 3).
  mats.uVis.value = m.vis;
  mats.uFlare.value = m.flare;
  mats.uLit.value = m.lit;
  mats.uBreathe.value = m.breathe;
  mats.uPress.value = clamp01(m.press);
  mats.uBurstT.value = m.burstT;
  mats.uFade.value = m.burstFade;
  mats.uOrigin.value.set(m.origin.x, m.origin.y, m.origin.z);
  for (let k = 0; k < TRAIL_COUNT; k++) {
    mats.uTrail[k].value = m.trail[k].a;
  }

  const geos = React.useMemo(
    () => ({
      keycap: new RoundedBoxGeometry(BW, BH, BD, 7, CORNER_RAD),
      heart: makeHeartGeometry(),
      floor: new THREE.PlaneGeometry(
        FLOOR_SIZE,
        FLOOR_SIZE,
        FLOOR_SEGS,
        FLOOR_SEGS,
      ),
      shadow: new THREE.PlaneGeometry(5.4, 4.6),
      seat: new THREE.PlaneGeometry(2.35, 2.35),
      halo: new THREE.PlaneGeometry(3.1, 3.1),
      particle: new THREE.PlaneGeometry(1, 1),
      core: new THREE.PlaneGeometry(0.21, 0.21),
      ring: new THREE.PlaneGeometry(0.44, 0.44),
      trail: new THREE.PlaneGeometry(0.17, 0.17),
    }),
    [],
  );

  const cy = capCenterY(m.press);
  const sxz = squashSXZ(m.press);
  const sy = squashSY(m.press);
  const pop = m.pop;
  const shadowScale = 1 - 0.1 * clamp01(m.press);

  return (
    <>
      <SceneEnvironment />

      {/* Lighting: neutral cool key from upper right, faint neutral fill.
          The accent point light lives at the heart and only exists during
          the press/detonation. */}
      <ambientLight intensity={0.18} color={0x3a3f46} />
      <directionalLight position={[5, 8, 6]} intensity={1.5} color={0xe6edf4} />
      <directionalLight
        position={[-5, 3, -4]}
        intensity={0.32}
        color={0x2c3138}
      />
      <pointLight
        position={[m.origin.x, m.origin.y, m.origin.z]}
        intensity={m.lit * 2.2 + m.flare * 15}
        color={0xff4d6d}
        distance={9}
        decay={2}
      />

      {/* Floor (grid + detonation glow live in its material) */}
      <mesh
        geometry={geos.floor}
        material={mats.floor}
        rotation={[-Math.PI / 2, 0, 0]}
      />

      {/* Contact shadow */}
      <mesh
        geometry={geos.shadow}
        material={mats.shadow}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.001, 0]}
        scale={shadowScale}
        renderOrder={1}
      />

      {/* Confetti: analytic instanced shards at the scene root (identity
          transform — the positionNode emits world coordinates directly). */}
      <instancedMesh
        args={[geos.particle, mats.particles, PARTICLE_COUNT]}
        frustumCulled={false}
        renderOrder={5}
      />

      {/* The keycap + heart */}
      <group position={[0, cy, 0]} rotation={[BETA, 0, 0]}>
        <mesh
          geometry={geos.keycap}
          material={mats.keycap}
          scale={[sxz, sy, sxz]}
        />
        {/* Seat occlusion under the heart, riding the squash */}
        <mesh
          geometry={geos.seat}
          material={mats.seat}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, sy * (BH / 2) + 0.004, HEART_SEAT_Z * sxz]}
          scale={[sxz, sxz, 1]}
          renderOrder={2}
        />
        {/* The heart: extruded, proud of the face. rotation.x=-PI/2 lays the
            shape flat on the cap's top face (lobes away from camera — reads
            upright from the elevated vantage), extrusion pointing up. */}
        <mesh
          geometry={geos.heart}
          material={mats.heart}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, sy * (BH / 2 + HEART_LIFT), HEART_SEAT_Z * sxz]}
          scale={[sxz * pop, sy * pop, sxz * pop]}
        />
      </group>

      {/* Heart glow halo (camera-facing, additive) */}
      <mesh
        geometry={geos.halo}
        material={mats.halo}
        rotation={CAM_EULER}
        position={[m.halo.x, m.halo.y, m.halo.z]}
        renderOrder={3}
      />

      {/* Cursor: bright dot + tight ring + comet trail, tip glued to the
          heart's flank */}
      {m.vis > 0.003 && (
        <group>
          <group position={[m.cursor.x, m.cursor.y, CURSOR_PLANE_Z]}>
            <mesh
              geometry={geos.ring}
              material={mats.cursorRing}
              rotation={CAM_EULER}
            />
            <mesh
              geometry={geos.core}
              material={mats.cursorCore}
              rotation={CAM_EULER}
            />
          </group>
          {m.trail.map((p, k) => (
            <mesh
              key={k}
              geometry={geos.trail}
              material={mats.trailMats[k]}
              rotation={CAM_EULER}
              position={[p.x, p.y, CURSOR_PLANE_Z]}
              scale={p.s}
            />
          ))}
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------

export const Like: React.FC = () => {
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
        <LikeScene m={m} />
      </ThreeWebGPUCanvas>
      <HtmlInCanvas
        width={COUNTER_W}
        height={COUNTER_H}
        pixelDensity={1}
        style={{
          position: "absolute",
          left: COUNTER_LEFT,
          top: COUNTER_TOP,
        }}
      >
        <Counter m={m} />
      </HtmlInCanvas>
    </AbsoluteFill>
  );
};
