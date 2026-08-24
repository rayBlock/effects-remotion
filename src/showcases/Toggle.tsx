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
import {
  abs,
  color,
  dot,
  float,
  length,
  max,
  mix,
  mx_fractal_noise_float,
  normalView,
  oneMinus,
  positionLocal,
  positionWorld,
  positionViewDirection,
  pow,
  screenUV,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
} from "three/tsl";

export const TOGGLE_FRAMES = 200;

// ---------------------------------------------------------------------------
// Palette / typography
// ---------------------------------------------------------------------------

const BG = "#141519";
const ACCENT = "#b48bff";

const fontStack =
  'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const monoStack =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace';

// ---------------------------------------------------------------------------
// Camera. Fixed on the X centerline (no yaw) so world-x maps cleanly to
// screen-x — the light boundary sweep stays a vertical plane. ~32° elevation
// (overhead three-quarter view: the track's top face and the seated knob are
// the composition) and a longer throw frame the whole switch with air around
// it; the toggle group itself carries the 3/4-view yaw. Same lookAt-basis
// projection scheme as Button (R3F skips its default lookAt when a rotation
// prop is present).
// ---------------------------------------------------------------------------

const CAM_POS = { x: 0, y: 13.56, z: 18.66 };
const CAM_TARGET = { x: 0, y: 1.9, z: 0 };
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
// Toggle geometry. A REAL toggle proportion: thin flat pill. The track is a
// shallow stadium footprint (top view) extruded into a low shell — a recessed
// groove — with the whole group yawed ~17° for the 3/4 view. The knob is a
// full sphere riding the groove: diameter nearly fills the channel width,
// with a visible dark gap all around it so it reads as sliding in a groove.
// ---------------------------------------------------------------------------

const YAW = -0.3; // 3/4 view: right end of the switch swings toward camera
const TC_Y = 0.06; // body base height above the floor (thin shadow gap)
const TRACK_L = 8.4; // ~3.6x the width — sleek, low-profile pill
const TRACK_W = 2.35;
const BODY_TOP = 1.46; // solid body top = tray floor height (local)
const RING_TOP = 1.68; // nominal rim wall top (local) — total body height 1.62
// Extrude meshes: local extrusion z spans [-bevel, depth+bevel], so the mesh
// y offsets below seat the solid to span local y [0, BODY_TOP] and the rim to
// cap it up to ~RING_TOP (sunk 0.02 to avoid a coplanar z-fight with the
// body's top face).
const BASE_Y = 0.07; // 0.07 + 1.39 (depth 1.32 + bevel 0.07) = BODY_TOP
const RING_Y = 1.49; // 1.49 + 0.17 = 1.66 rim top; bottom sinks into the body
const HOLE_L = 7.7; // tray inner stadium (the groove the knob rides)
const HOLE_W = 1.9; // knob 1.82 + visible dark gap ~0.08
const KNOB_R = 0.91; // diameter 1.82 = track width minus a small even inset
const KNOB_Y = 2.02; // local y: sphere sunk 0.35 into the tray floor — seated
const KNOB_X_MAX = 2.85; // keeps the sphere inside the groove even at overshoot
const BOUNDARY_K = 8.5 / (KNOB_X_MAX * Math.cos(YAW)); // knob x -> world-x boundary
const BOUNDARY_W = 0.95; // soft half-width of the day/night gradient edge

// Screen-space sweep rate for the backdrop gradient, tuned so both rest
// states sit fully off-screen (|uBgB| = 0.39 vs the 0.16 soft edge).
const BG_K = 0.2;

// ---------------------------------------------------------------------------
// Panels — the "page" the theme change affects. Positions are screen-verified:
// all three rest quads live in the upper band (y ~140..360px), clear of the
// knob's full sweep (top ~475px) and inside the 8-10% frame margins. The row
// sits close above the toggle so the whole group centers vertically.
// ---------------------------------------------------------------------------

const PANEL_D = 0.14;

const PANELS = [
  { x: -3.35, y: 3.55, z: -4.0, rotY: 0.24, rotZ: -0.045, w: 2.45, h: 1.55, cycles: 2, ph: 0.0, amp: 0.085 },
  { x: 0.1, y: 3.85, z: -6.4, rotY: -0.07, rotZ: 0.03, w: 3.2, h: 1.8, cycles: 3, ph: 2.1, amp: 0.07 },
  { x: 3.35, y: 3.55, z: -4.0, rotY: -0.24, rotZ: 0.05, w: 2.45, h: 1.55, cycles: 2, ph: 4.2, amp: 0.09 },
] as const;

// ---------------------------------------------------------------------------
// Motion model — pure functions of the frame index (spec determinism rules).
// The loop closes exactly: rest DAY at f0 and f199, every windowed envelope
// (overshoot, squash, bob, breathe) is identically 0 at both seams.
//
//   f0-30    rest DAY (knob left)
//   f30-75   knob slides L->R; boundary sweeps the world; night trails it
//   f75-110  settle NIGHT (violet rims, emissive panels)
//   f110-160 knob slides back; boundary sweeps home
//   f160-199 rest DAY == f0
// ---------------------------------------------------------------------------

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const smooth01 = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// Impact squash: fires AT the landing frame (not before), rises over 2
// frames, peaks at roughly half the old gaussian amplitude, and rebounds
// with a small stretch before dying out — a damped bounce, not a blob.
const landSquash = (f: number, land: number): number => {
  if (f < land || f >= land + 26) return 0;
  const s = f - land;
  const rise = smooth01(0, 2, s);
  const decay = Math.exp(-0.35 * s);
  const rebound = Math.cos(0.6 * s); // negative lobe = stretch rebound
  return rise * decay * rebound * (1 - smooth01(22, 25.9, s));
};

const cleanProgAt = (f: number): number => {
  if (f < 30) return 0;
  if (f < 75) return easeInOutCubic((f - 30) / 45);
  if (f < 110) return 1;
  if (f < 160) return 1 - easeInOutCubic((f - 110) / 50);
  return 0;
};

// Damped arrival wobbles, windowed to exactly 0 before the next phase.
const over1At = (f: number): number => {
  if (f <= 72 || f > 106) return 0;
  const s = (f - 72) / 34;
  return Math.exp(-4.2 * s) * Math.cos(6.2 * s) * 0.04 * (1 - smooth01(0.72, 1, s));
};
const over2At = (f: number): number => {
  if (f <= 157 || f > 193) return 0;
  const s = (f - 157) / 36;
  return -Math.exp(-4.2 * s) * Math.cos(6.2 * s) * 0.04 * (1 - smooth01(0.72, 1, s));
};

const knobXAt = (f: number) =>
  lerp(-KNOB_X_MAX, KNOB_X_MAX, cleanProgAt(f) + over1At(f) + over2At(f));

const boundaryAt = (f: number) => knobXAt(f) * BOUNDARY_K;

// JS twin of the TSL night mask (same edges) so the HTML panel faces flip in
// sync with the 3D slab materials.
const nightAtX = (x: number, boundary: number) =>
  1 - smooth01(boundary - BOUNDARY_W, boundary + BOUNDARY_W, x);

type Motion = {
  t: number;
  env: number;
  breathe: number;
  knobX: number;
  knobNight: number;
  squash: number;
  boundary: number;
  g: number;
  bgB: number;
  panelY: number[];
  panelNight: number[];
};

const computeMotion = (frame: number, fps: number): Motion => {
  const env = interpolate(frame, [4, 16, 176, 194], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const clean = cleanProgAt(frame);
  const knobX = knobXAt(frame);
  const boundary = boundaryAt(frame);

  return {
    t: frame / fps,
    env,
    breathe: Math.sin((Math.PI * 2 * 3 * frame) / 200) * env,
    knobX,
    knobNight: smooth01(0.35, 0.62, clean),
    squash: 0.8 * (landSquash(frame, 75) + landSquash(frame, 160)),
    boundary,
    g: smooth01(0.3, 0.7, clean),
    bgB: 0.5 + (boundary * BG_K) / 2,
    panelY: PANELS.map(
      (p) =>
        p.y +
        Math.sin((Math.PI * 2 * p.cycles * frame) / 200 + p.ph) * p.amp * env,
    ),
    panelNight: PANELS.map((p) => nightAtX(p.x, boundary)),
  };
};

// ---------------------------------------------------------------------------
// Homography: map each HTML face rectangle onto the projected panel quad
// (proven approach from GlassCard/Button). Panels keep a FIXED rotation
// ([0, rotY, rotZ], Euler XYZ => Ry.Rz applied to local vectors) and only bob
// in y, so the corner projector mirrors the scene graph exactly. Face quad
// order [TL, TR, BR, BL] on the +z face is orientation-preserving under the
// upright camera — text reads left-to-right, right-side up.
// ---------------------------------------------------------------------------

type Pt = { x: number; y: number };

const solveHomography = (src: Pt[], dst: Pt[]): number[] => {
  const n = 8;
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i];
    const X = dst[i].x;
    const Y = dst[i].y;
    A.push([x, y, 1, 0, 0, 0, -X * x, -X * y]);
    b.push(X);
    A.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]);
    b.push(Y);
  }
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    }
    if (Math.abs(A[piv][col]) < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0];
    if (piv !== col) {
      const tmpRow = A[col];
      A[col] = A[piv];
      A[piv] = tmpRow;
      const tmpB = b[col];
      b[col] = b[piv];
      b[piv] = tmpB;
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = A[r][col] / A[col][col];
      for (let c = col; c < n; c++) A[r][c] -= factor * A[col][c];
      b[r] -= factor * b[col];
    }
  }
  const h: number[] = [];
  for (let i = 0; i < n; i++) h.push(b[i] / A[i][i]);
  return h;
};

const projectPanelCorner = (
  lx: number,
  ly: number,
  p: (typeof PANELS)[number],
  oy: number,
): Pt => {
  const lz = PANEL_D / 2;
  const cz = Math.cos(p.rotZ);
  const sz = Math.sin(p.rotZ);
  const cy = Math.cos(p.rotY);
  const sy = Math.sin(p.rotY);
  // Euler XYZ with rx = 0: v' = Ry * Rz * v
  const x1 = lx * cz - ly * sz;
  const y1 = lx * sz + ly * cz;
  const x2 = x1 * cy + lz * sy;
  const z2 = -x1 * sy + lz * cy;
  return projectToScreen(p.x + x2, oy + y1, p.z + z2);
};

// Face attaches to the flat region inside the slab's rounded corners.
const FACE_INSET = 0.09;

const panelQuadScreen = (p: (typeof PANELS)[number], oy: number): Pt[] => {
  const fw = p.w / 2 - FACE_INSET;
  const fh = p.h / 2 - FACE_INSET;
  return [
    projectPanelCorner(-fw, fh, p, oy),
    projectPanelCorner(fw, fh, p, oy),
    projectPanelCorner(fw, -fh, p, oy),
    projectPanelCorner(-fw, -fh, p, oy),
  ];
};

// Rest-pose bbox sizes the HtmlInCanvas surfaces (aspect-true: surface aspect
// equals the face rectangle's world aspect, so text prints on the panel with
// only true perspective foreshortening).
const PANEL_SURFACES = PANELS.map((p, i) => {
  const quad = panelQuadScreen(p, p.y);
  const xs = quad.map((q) => q.x);
  const ys = quad.map((q) => q.y);
  const w = Math.round(Math.max(...xs) - Math.min(...xs));
  const h = Math.round(w / ((p.w - 2 * FACE_INSET) / (p.h - 2 * FACE_INSET)));
  const midY = (Math.min(...ys) + Math.max(...ys)) / 2;
  return {
    w,
    h,
    left: Math.round(Math.min(...xs)),
    top: Math.round(midY - h / 2),
    matrix: (m: Motion): string => {
      const rel = (q: Pt): Pt => ({
        x: q.x - Math.min(...xs),
        y: q.y - (midY - h / 2),
      });
      const dst = panelQuadScreen(p, m.panelY[i]).map(rel);
      const src: Pt[] = [
        { x: 0, y: 0 },
        { x: w, y: 0 },
        { x: w, y: h },
        { x: 0, y: h },
      ];
      const [h11, h12, h13, h21, h22, h23, h31, h32] = solveHomography(src, dst);
      const f = (v: number) => v.toFixed(6);
      return `matrix3d(${f(h11)},${f(h21)},0,${f(h31)},${f(h12)},${f(
        h22,
      )},0,${f(h32)},0,0,1,0,${f(h13)},${f(h23)},0,1)`;
    },
  };
});

// ---------------------------------------------------------------------------
// TSL materials
// ---------------------------------------------------------------------------

type ScalarNode = ReturnType<typeof length>;

const useSceneMaterials = () => {
  return React.useMemo(() => {
    const uB = uniform(-8.5); // world-x light boundary
    const uG = uniform(0); // global night mix (light rigs / pool)
    const uKnob = uniform(0); // knob night mix (whole-object)
    const uBreathe = uniform(0); // night glow breathe (env-gated)
    const uBgB = uniform(-0.37); // boundary in background screen-uv

    // The world-x night mask: 1 left of the boundary, 0 right of it, soft
    // gradient edge. EVERYTHING thematic keys off this one mask.
    const nightAt = (x: ScalarNode) =>
      oneMinus(smoothstep(uB.sub(BOUNDARY_W), uB.add(BOUNDARY_W), x));

    // --- Base (solid body): light gray day / graphite night. The top face
    //     (visible through the ring hole) is the tray floor: darker, with
    //     baked wall AO so the groove reads recessed. -------------------------
    const base = new THREE.MeshStandardNodeMaterial({
      roughness: 0.5,
      metalness: 0.1,
    });
    // Extrude geometry space: x = length, y = width, z = up (mesh is rotated).
    // Body extrusion spans local z [-0.07, 1.39]; the top face (the tray
    // floor seen through the ring hole) picks up the darker tray color.
    const topZ = smoothstep(1.29, 1.385, positionLocal.z);
    const proxX = smoothstep(2.9, 3.8, abs(positionLocal.x));
    const proxY = smoothstep(0.55, 0.95, abs(positionLocal.y));
    const trayAO = oneMinus(max(proxX, proxY).mul(0.42));
    const nBase = nightAt(positionWorld.x);
    const bodyC = mix(color("#dfe3e8"), color("#101014"), nBase);
    const trayC = mix(color("#c2c6cd"), color("#0a0a0e"), nBase)
      .mul(trayAO);
    base.colorNode = mix(bodyC, trayC, topZ);
    base.roughnessNode = mix(float(0.5), float(0.38), nBase);

    // --- Ring (rim wall): the groove's lip. Graphite at night with ONLY a
    //     violet edge accent — outer silhouette + the thin top hairline. ----
    const ring = new THREE.MeshStandardNodeMaterial({
      roughness: 0.42,
      metalness: 0.14,
    });
    ring.colorNode = mix(color("#d2d6dc"), color("#131318"), nBase);
    const beX = smoothstep(3.9, 4.16, abs(positionLocal.x));
    const beY = smoothstep(1.0, 1.15, abs(positionLocal.y));
    const beZ = smoothstep(0.1, 0.2, positionLocal.z);
    ring.emissiveNode = color(ACCENT).mul(
      max(beX, max(beY, beZ))
        .mul(nBase)
        .mul(float(0.14).add(uBreathe.mul(0.05))),
    );

    // --- Knob: polished dome, clearcoat specular; violet fresnel @ night ---
    const knob = new THREE.MeshPhysicalNodeMaterial({
      roughness: 0.2,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.07,
    });
    knob.colorNode = mix(color("#f7f8fa"), color("#15141b"), uKnob);
    knob.roughnessNode = mix(float(0.2), float(0.3), uKnob);
    const fresnel = pow(
      oneMinus(abs(dot(normalView, positionViewDirection))),
      2.6,
    );
    knob.emissiveNode = color(ACCENT).mul(
      fresnel.mul(uKnob).mul(float(0.4).add(uBreathe.mul(0.15))),
    );

    // --- Panels: the page. Surface polarity flips with the boundary; thin
    //     violet emissive edges ignite in its wake. KEEP (approved). ---------
    const panelMats = PANELS.map((p) => {
      const mat = new THREE.MeshStandardNodeMaterial({
        roughness: 0.5,
        metalness: 0.05,
      });
      mat.colorNode = mix(
        color("#e9ebee"),
        color("#121118"),
        nightAt(positionWorld.x),
      );
      mat.roughnessNode = mix(float(0.52), float(0.38), nightAt(positionWorld.x));
      const edgeX = smoothstep(p.w / 2 - 0.16, p.w / 2 - 0.04, abs(positionLocal.x));
      const edgeY = smoothstep(p.h / 2 - 0.16, p.h / 2 - 0.04, abs(positionLocal.y));
      mat.emissiveNode = color(ACCENT).mul(
        max(edgeX, edgeY)
          .mul(nightAt(positionWorld.x))
          .mul(float(0.5).add(uBreathe.mul(0.18))),
      );
      return mat;
    });

    // --- Floor: soft studio plane, fades into the void; moon pool @ night --
    const floor = new THREE.MeshStandardNodeMaterial({
      roughness: 0.62,
      metalness: 0.06,
    });
    const nf = nightAt(positionWorld.x);
    const rFloor = length(positionWorld.xz);
    const dayC = mix(color("#2e3034"), color("#1a1b1f"), smoothstep(2, 12, rFloor));
    const nightC = mix(color("#0d0d12"), color("#040406"), smoothstep(2, 12, rFloor));
    const bgApprox = mix(color("#232529"), color("#030304"), nf);
    floor.colorNode = mix(mix(dayC, nightC, nf), bgApprox, smoothstep(9, 21, rFloor));
    floor.roughnessNode = mix(float(0.66), float(0.4), nf);
    const poolMask = smoothstep(4.6, 1.4, length(positionWorld.xz.sub(vec2(0, 0.5))));
    floor.emissiveNode = color(ACCENT).mul(
      poolMask.mul(uG).mul(float(0.05).add(uBreathe.mul(0.02))),
    );

    // --- Contact shadow (grounds the hovering track) ------------------------
    const shadow = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
    });
    shadow.colorNode = vec3(0);
    shadow.opacityNode = smoothstep(0.5, 0.12, length(uv().sub(0.5))).mul(
      float(0.55).sub(uG.mul(0.16)),
    );

    // --- Knob seat occlusion: a soft dark disc on the tray floor where the
    //     sphere meets the groove, so the knob reads SEATED, not stuck on.
    //     Depth-tested (unlike the halo) so the sphere's own girth masks it.
    const seat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
    });
    seat.colorNode = vec3(0);
    seat.opacityNode = smoothstep(0.5, 0.16, length(uv().sub(0.5))).mul(
      float(0.5).sub(uKnob.mul(0.12)),
    );

    // --- Sweep seam: REMOVED (rendered as a stray vertical beam at the frame
    //     edge). The boundary reads through the material/bg crossfade alone. --

    // --- Knob night halo (soft violet bleed around the knob) ---------------
    const halo = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });
    halo.colorNode = color(ACCENT).mul(
      smoothstep(0.5, 0.08, length(uv().sub(0.5))).mul(
        uKnob.mul(float(0.3).add(uBreathe.mul(0.1))),
      ),
    );

    // --- Background: day/night gradients mixed by the sweeping boundary ----
    const makeBackgroundNode = () => {
      const r = length(screenUV.sub(vec2(0.5, 0.55)));
      const nightBg = oneMinus(
        smoothstep(uBgB.sub(0.16), uBgB.add(0.16), screenUV.x),
      );
      const dayG = mix(color("#3b3e44"), color("#17181c"), smoothstep(0.08, 0.6, r));
      const nightG = mix(color("#08080b"), color("#020203"), smoothstep(0.08, 0.6, r));
      const warm = color("#e8ecf2").mul(oneMinus(screenUV.x).mul(0.016));
      const cool = color(ACCENT).mul(screenUV.x.mul(0.008));
      const grain = mx_fractal_noise_float(screenUV.mul(150));
      return mix(dayG.add(warm), nightG.add(cool), nightBg).add(
        vec3(grain.mul(0.009)),
      );
    };

    return {
      base,
      ring,
      knob,
      panelMats,
      floor,
      shadow,
      seat,
      halo,
      bgNode: makeBackgroundNode(),
      uB,
      uG,
      uKnob,
      uBreathe,
      uBgB,
    };
  }, []);
};

// ---------------------------------------------------------------------------
// Background node attach
// ---------------------------------------------------------------------------

const SceneBackground: React.FC<{ node: unknown }> = ({ node }) => {
  const scene = useThree((s) => s.scene);
  React.useLayoutEffect(() => {
    const anyScene = scene as unknown as { backgroundNode: unknown };
    const prev = anyScene.backgroundNode;
    anyScene.backgroundNode = node;
    return () => {
      anyScene.backgroundNode = prev;
    };
  }, [scene, node]);
  return null;
};

// ---------------------------------------------------------------------------
// Stadium geometry helpers (track footprint + rim ring with hole)
// ---------------------------------------------------------------------------

const stadiumPath = (
  path: THREE.Shape | THREE.Path,
  trackL: number,
  width: number,
  cw: boolean,
) => {
  const r = width / 2;
  const hl = trackL / 2 - r;
  if (!cw) {
    path.moveTo(-hl, -r);
    path.lineTo(hl, -r);
    path.absarc(hl, 0, r, -Math.PI / 2, Math.PI / 2, false);
    path.lineTo(-hl, r);
    path.absarc(-hl, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  } else {
    path.moveTo(hl, r);
    path.lineTo(-hl, r);
    path.absarc(-hl, 0, r, Math.PI / 2, -Math.PI / 2, true);
    path.lineTo(hl, -r);
    path.absarc(hl, 0, r, Math.PI * 1.5, Math.PI / 2, true);
  }
};

const stadiumShape = (
  trackL: number,
  width: number,
  holeL?: number,
  holeW?: number,
): THREE.Shape => {
  const shape = new THREE.Shape();
  stadiumPath(shape, trackL, width, false);
  if (holeL !== undefined && holeW !== undefined) {
    const hole = new THREE.Path();
    stadiumPath(hole, holeL, holeW, true);
    shape.holes.push(hole);
  }
  return shape;
};

// ---------------------------------------------------------------------------
// 3D scene
// ---------------------------------------------------------------------------

const hexMix = (
  d: [number, number, number],
  n: [number, number, number],
  t: number,
  a = 1,
): string => {
  const c = d.map((v, i) => Math.round(v + (n[i] - v) * t));
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
};

const ToggleScene: React.FC<{ m: Motion }> = ({ m }) => {
  const mats = useSceneMaterials();

  // Frame-pure uniform updates (spec determinism rule 3).
  mats.uB.value = m.boundary;
  mats.uG.value = m.g;
  mats.uKnob.value = m.knobNight;
  mats.uBreathe.value = m.breathe;
  mats.uBgB.value = m.bgB;

  const geos = React.useMemo(
    () => ({
      // Solid body: stadium extruded up to the tray floor (top face visible
      // through the ring hole = the groove the knob rides).
      base: new THREE.ExtrudeGeometry(
        stadiumShape(TRACK_L, TRACK_W),
        {
          depth: BODY_TOP - 0.14,
          bevelEnabled: true,
          bevelThickness: 0.07,
          bevelSize: 0.07,
          bevelSegments: 3,
          curveSegments: 40,
        },
      ),
      // Rim wall: stadium ring (outer track, inner hole) capping the body.
      ring: new THREE.ExtrudeGeometry(
        stadiumShape(TRACK_L, TRACK_W, HOLE_L, HOLE_W),
        {
          depth: RING_TOP - BODY_TOP - 0.1,
          bevelEnabled: true,
          bevelThickness: 0.05,
          bevelSize: 0.05,
          bevelSegments: 2,
          curveSegments: 40,
        },
      ),
      knob: new THREE.SphereGeometry(KNOB_R, 56, 36),
      floor: new THREE.PlaneGeometry(46, 46),
      shadow: new THREE.PlaneGeometry(9.8, 3.6),
      seat: new THREE.PlaneGeometry(2.2, 2.2),
      halo: new THREE.PlaneGeometry(2.3, 2.3),
      panels: PANELS.map(
        (p) => new RoundedBoxGeometry(p.w, p.h, PANEL_D, 4, 0.05),
      ),
    }),
    [],
  );

  const dayAmt = 1 - m.g;
  const knobScaleX = 1 - 0.17 * m.squash;
  const knobScaleYZ = 1 + 0.08 * m.squash;

  return (
    <>
      <SceneBackground node={mats.bgNode} />

      {/* Two lighting rigs, crossfaded by the global night mix. Day: warm
          upper-left key in a dimmed studio. Night: cool dim key + two violet
          rim lights from behind. */}
      <ambientLight
        intensity={0.55 - 0.29 * m.g}
        color={hexMix([72, 74, 80], [15, 15, 20], m.g)}
      />
      <directionalLight
        position={[-5.5, 8, 6.5]}
        intensity={2.0 * dayAmt}
        color="#eef2f8"
      />
      <directionalLight
        position={[6, 3, 5]}
        intensity={0.55 * dayAmt}
        color="#c9d3e2"
      />
      <directionalLight
        position={[-4.5, 6.5, 5]}
        intensity={0.5 * m.g}
        color="#8b93c4"
      />
      <directionalLight
        position={[4, 2, 6]}
        intensity={0.25 * m.g}
        color="#33384d"
      />
      <pointLight
        position={[6.5, 3.2, -7]}
        intensity={30 * m.g}
        color="#b48bff"
        distance={22}
        decay={2}
      />
      <pointLight
        position={[-7, 4.5, -6]}
        intensity={16 * m.g}
        color="#7a6bdd"
        distance={20}
        decay={2}
      />

      {/* Studio floor + contact shadow */}
      <mesh
        geometry={geos.floor}
        material={mats.floor}
        rotation={[-Math.PI / 2, 0, 0]}
      />
      <mesh
        geometry={geos.shadow}
        material={mats.shadow}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.012, 0]}
        scale={[1, Math.cos(YAW), 1]}
        renderOrder={1}
      />

      {/* The floating panels (the "page") */}
      {PANELS.map((p, i) => (
        <group
          key={i}
          position={[p.x, m.panelY[i], p.z]}
          rotation={[0, p.rotY, p.rotZ]}
        >
          <mesh geometry={geos.panels[i]} material={mats.panelMats[i]} />
        </group>
      ))}

      {/* The monumental toggle — thin pill yawed for the 3/4 view. Extrusion
          meshes are seated so the body spans y [0.06, 1.46] and the rim caps
          it to 1.66: a genuinely low-profile pill. */}
      <group position={[0, TC_Y, 0]} rotation={[0, YAW, 0]}>
        <mesh
          geometry={geos.base}
          material={mats.base}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, BASE_Y, 0]}
        />
        <mesh
          geometry={geos.ring}
          material={mats.ring}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, RING_Y, 0]}
        />
        {/* Knob seat occlusion: soft dark disc on the tray floor, travels
            with the knob (it must sit under the sphere's contact point). */}
        <mesh
          geometry={geos.seat}
          material={mats.seat}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[m.knobX, BODY_TOP + 0.012, 0]}
          scale={[1, 0.62, 1]}
          renderOrder={2}
        />
        <mesh
          geometry={geos.knob}
          material={mats.knob}
          position={[m.knobX, KNOB_Y, 0]}
          scale={[knobScaleX, knobScaleYZ, knobScaleYZ]}
        />
      </group>

      {/* Knob night halo (billboarded, tracks the knob in world space) */}
      <mesh
        geometry={geos.halo}
        material={mats.halo}
        rotation={CAM_EULER}
        position={[m.knobX * Math.cos(YAW), TC_Y + KNOB_Y, -m.knobX * Math.sin(YAW)]}
        renderOrder={4}
      />
    </>
  );
};

// ---------------------------------------------------------------------------
// HTML panel faces — transparent surfaces printed on the 3D slabs; only the
// TEXT polarity crossfades (the slab material owns the surface color).
// ---------------------------------------------------------------------------

const inkColor = (n: number) => hexMix([37, 37, 45], [217, 213, 230], n);
const subInk = (n: number) => hexMix([37, 37, 45], [217, 213, 230], n, 0.55);
const hairline = (n: number) =>
  hexMix([0, 0, 0], [180, 139, 255], n, n > 0.5 ? 0.3 : 0.14);

const PanelFaceBox: React.FC<{ n: number; children: React.ReactNode }> = ({
  n,
  children,
}) => (
  <div
    style={{
      width: "100%",
      height: "100%",
      boxSizing: "border-box",
      position: "relative",
      fontFamily: fontStack,
      color: inkColor(n),
    }}
  >
    <div
      style={{
        position: "absolute",
        inset: 5,
        borderRadius: 7,
        border: `1px solid ${hairline(n)}`,
      }}
    />
    {children}
  </div>
);

const PanelHeader: React.FC<{ n: number; label: string }> = ({ n, label }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      gap: 6,
      fontFamily: monoStack,
      fontSize: 10,
      fontWeight: 600,
      letterSpacing: 2.2,
      color: subInk(n),
      whiteSpace: "nowrap",
    }}
  >
    <span
      style={{
        width: 5,
        height: 5,
        borderRadius: "50%",
        background: ACCENT,
        boxShadow: `0 0 6px ${ACCENT}`,
        display: "block",
        flexShrink: 0,
      }}
    />
    {label}
  </div>
);

const PanelPad: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      position: "absolute",
      left: 13,
      right: 13,
      top: 11,
      bottom: 11,
      display: "flex",
      flexDirection: "column",
      gap: 9,
    }}
  >
    {children}
  </div>
);

const NavFace: React.FC<{ n: number }> = ({ n }) => (
  <PanelFaceBox n={n}>
    <PanelPad>
      <PanelHeader n={n} label="NAVIGATION" />
      <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: "nowrap" }}>
        Session replay
      </div>
      <div style={{ fontSize: 12.5, color: subInk(n), whiteSpace: "nowrap" }}>
        Cohorts · retention
      </div>
      <div style={{ marginTop: "auto", display: "flex", gap: 5 }}>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            style={{
              width: 14,
              height: 3,
              borderRadius: 2,
              background: hexMix([60, 60, 68], [96, 90, 116], n, 0.5),
              display: "block",
            }}
          />
        ))}
      </div>
    </PanelPad>
  </PanelFaceBox>
);

const CHART_BARS = [0.42, 0.62, 0.34, 0.72, 0.5, 0.84];

const ChartFace: React.FC<{ n: number }> = ({ n }) => (
  <PanelFaceBox n={n}>
    <PanelPad>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
        }}
      >
        <PanelHeader n={n} label="WEEKLY ACTIVE" />
        <span
          style={{
            fontFamily: monoStack,
            fontSize: 11,
            fontWeight: 700,
            whiteSpace: "nowrap",
          }}
        >
          12.8K
        </span>
      </div>
      <div
        style={{
          marginTop: "auto",
          display: "flex",
          alignItems: "flex-end",
          gap: 8,
          height: 62,
        }}
      >
        {CHART_BARS.map((v, i) => {
          const last = i === CHART_BARS.length - 1;
          return (
            <span
              key={i}
              style={{
                width: 20,
                height: Math.round(v * 62),
                borderRadius: 3,
                background: last
                  ? ACCENT
                  : hexMix([96, 96, 106], [104, 98, 128], n),
                boxShadow: last ? `0 0 10px ${ACCENT}` : "none",
                display: "block",
              }}
            />
          );
        })}
      </div>
      <div
        style={{
          height: 1,
          background: hairline(n),
        }}
      />
    </PanelPad>
  </PanelFaceBox>
);

const StatsFace: React.FC<{ n: number }> = ({ n }) => (
  <PanelFaceBox n={n}>
    <PanelPad>
      <PanelHeader n={n} label="METRICS" />
      <div
        style={{
          fontSize: 31,
          fontWeight: 800,
          letterSpacing: -1,
          lineHeight: 1,
          whiteSpace: "nowrap",
        }}
      >
        84.2%
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          marginTop: "auto",
          whiteSpace: "nowrap",
        }}
      >
        <span
          style={{
            fontFamily: monoStack,
            fontSize: 10,
            fontWeight: 700,
            padding: "2px 7px",
            borderRadius: 999,
            color: ACCENT,
            border: `1px solid ${hexMix([180, 139, 255], [180, 139, 255], 1, 0.45)}`,
          }}
        >
          +3.1%
        </span>
        <span style={{ fontSize: 11, color: subInk(n) }}>conversion</span>
      </div>
    </PanelPad>
  </PanelFaceBox>
);

const PANEL_FACES = [NavFace, ChartFace, StatsFace];

// ---------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------

export const Toggle: React.FC = () => {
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
        <ToggleScene m={m} />
      </ThreeWebGPUCanvas>
      {PANELS.map((_, i) => {
        const Face = PANEL_FACES[i];
        const s = PANEL_SURFACES[i];
        return (
          <HtmlInCanvas
            key={i}
            width={s.w}
            height={s.h}
            pixelDensity={1}
            style={{
              position: "absolute",
              left: s.left,
              top: s.top,
              transform: s.matrix(m),
              transformOrigin: "0 0",
            }}
          >
            <Face n={m.panelNight[i]} />
          </HtmlInCanvas>
        );
      })}
    </AbsoluteFill>
  );
};
