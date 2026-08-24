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
  positionViewDirection,
  pow,
  screenUV,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
} from "three/tsl";

export const GLASS_CARD_FRAMES = 210;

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
// Camera / layout math. The camera is FIXED at (0, 0, CAM_Z) looking at the
// origin, fov 34deg, square 1080x1080 frame. The HTML card face is attached to
// the 3D slab by solving the homography between the face rectangle and the
// four projected card corners every frame (matrix3d carries the full planar
// perspective warp, so the HTML reads as physically ON the glass through any
// spring tilt / hover lift).
// ---------------------------------------------------------------------------

// Camera pulled back ~10% (was 8) so the slab has breathing room on all four
// sides of the square frame instead of nearly touching the left/right edges.
const CAM_Z = 8.8;
const FOV = (34 * Math.PI) / 180;
const FOCAL = 1 / Math.tan(FOV / 2);
const CARD_W = 4.2;
const CARD_H = 2.8;
const CURSOR_Z = 2.4;

// Cursor trail pips: a short comet that only stretches while the cursor
// moves fast (enter/exit); during the dwell it collapses into the dot.
const TRAIL_COUNT = 6;

const FACE_W = Math.round(CARD_W * (FOCAL / CAM_Z) * 540); // 843 px
const FACE_H = Math.round(CARD_H * (FOCAL / CAM_Z) * 540); // 562 px
const FACE_LEFT = 540 - FACE_W / 2;
const FACE_TOP = 540 - FACE_H / 2;

const screenToCursorWorld = (sx: number, sy: number) => ({
  x: ((sx - 540) / 540) * (CAM_Z - CURSOR_Z) * Math.tan(FOV / 2),
  y: ((540 - sy) / 540) * (CAM_Z - CURSOR_Z) * Math.tan(FOV / 2),
});

// ---------------------------------------------------------------------------
// Motion model — pure functions of the frame. NOTHING here depends on wall
// clock, Math.random or render order. The loop closes exactly: every animated
// quantity is gated by envelopes that are identically 0 at frames 0 and 209
// (rest state), so f0 and f209 render the same world.
// ---------------------------------------------------------------------------

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const smooth01 = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const CURSOR_ENTER = { x: 1180, y: 1040 };
const CURSOR_HOVER = { x: 812, y: 646 };
const CURSOR_EXIT = { x: -150, y: 588 };

const cursorScreen = (f: number): { x: number; y: number } => {
  if (f < 14) return CURSOR_ENTER;
  if (f < 56) {
    const t = easeOutCubic(clamp01((f - 14) / 42));
    return {
      x: lerp(CURSOR_ENTER.x, CURSOR_HOVER.x, t),
      y: lerp(CURSOR_ENTER.y, CURSOR_HOVER.y, t),
    };
  }
  if (f <= 126) {
    // dwell: tiny idle wobble, windowed so it is exactly 0 at both seams
    const s = (f - 56) / 70;
    const win = Math.sin(Math.PI * s) ** 2;
    return {
      x: CURSOR_HOVER.x + Math.sin((f - 56) * ((Math.PI * 2) / 44)) * 16 * win,
      y:
        CURSOR_HOVER.y +
        Math.sin((f - 56) * ((Math.PI * 2) / 29) + 1.3) * 11 * win,
    };
  }
  if (f < 164) {
    const t = easeInOutCubic(clamp01((f - 126) / 38));
    return {
      x: lerp(CURSOR_HOVER.x, CURSOR_EXIT.x, t),
      y: lerp(CURSOR_HOVER.y, CURSOR_EXIT.y, t),
    };
  }
  return CURSOR_EXIT;
};

const cursorVis = (f: number) =>
  interpolate(f, [14, 30, 140, 162], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

// How strongly the cursor "grabs" the card: distance-based, gated by presence.
const proximity = (f: number) => {
  const c = cursorScreen(f);
  const d = Math.hypot(c.x - 540, c.y - 540);
  return smooth01(0.06, 0.5, clamp01(1 - d / 620)) * cursorVis(f);
};

// Hover-card tilt targets (spring will chase these).
// rotY > 0 tips the surface normal toward +x, rotX > 0 toward screen-down:
// the face turns to look at the cursor.
const tiltTargetAt = (f: number) => {
  const p = proximity(f);
  const c = cursorScreen(f);
  const nx = Math.min(1, Math.max(-1, (c.x - 540) / 440));
  const ny = Math.min(1, Math.max(-1, (c.y - 540) / 320));
  return { rx: 0.29 * ny * p, ry: 0.47 * nx * p, lift: 0.5 * p };
};

// Closed re-integration of an underdamped spring from frame 0 up to `frame`.
// Pure function of the frame index => deterministic under out-of-order render.
const integrateSpring = (
  frame: number,
  fps: number,
  key: "rx" | "ry" | "lift",
  omega: number,
  zeta: number,
): number => {
  let pos = 0;
  let vel = 0;
  const dt = 1 / fps;
  for (let f = 0; f < frame; f++) {
    const target = tiltTargetAt(f)[key];
    const acc = omega * omega * (target - pos) - 2 * zeta * omega * vel;
    vel += acc * dt;
    pos += vel * dt;
  }
  return pos;
};

type TrailPoint = { x: number; y: number; a: number; s: number };

type Motion = {
  t: number;
  env: number;
  vis: number;
  cursor: { x: number; y: number };
  trail: TrailPoint[];
  rx: number;
  ry: number;
  lift: number;
  hover: number;
};

const computeMotion = (frame: number, fps: number): Motion => {
  // Settle window: guarantees the spring output is EXACTLY the rest state at
  // both loop endpoints (f <= 8 and f >= 192).
  const settle = interpolate(frame, [8, 24, 170, 192], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const rx = integrateSpring(frame, fps, "rx", 6.4, 0.3) * settle;
  const ry = integrateSpring(frame, fps, "ry", 6.4, 0.3) * settle;
  const lift = integrateSpring(frame, fps, "lift", 5.2, 0.4) * settle;

  const vis = cursorVis(frame);
  const cursor = cursorScreen(frame);
  const trail: TrailPoint[] = [];
  for (let k = 1; k <= TRAIL_COUNT; k++) {
    const past = cursorScreen(frame - k * 2.5);
    trail.push({
      x: past.x,
      y: past.y,
      a: Math.pow(1 - k / (TRAIL_COUNT + 1), 1.6) * 0.9 * vis,
      s: 1 - k / (TRAIL_COUNT * 2.2),
    });
  }

  // Ambient life (bar bob/pulse, rim breathe) fades in/out at the loop seams.
  const env = interpolate(frame, [6, 26, 180, 200], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return {
    t: frame / fps,
    env,
    vis,
    cursor,
    trail,
    rx,
    ry,
    lift,
    hover: clamp01(lift / 0.5),
  };
};

// ---------------------------------------------------------------------------
// Homography: map the HTML face rectangle onto the projected card quad.
// ---------------------------------------------------------------------------

type Pt = { x: number; y: number };

const CARD_DEPTH = 0.34;

const projectCardCorner = (
  lx: number,
  ly: number,
  rx: number,
  ry: number,
  lift: number,
): Pt => {
  // Project a point on the card FRONT FACE (local z = depth/2). The HTML
  // overlay must land on the visible surface, not the mid-plane.
  const lz = CARD_DEPTH / 2;
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  // Euler XYZ (rz = 0): world = Rx * Ry * local, then translate by the lift.
  const x = lx * cy + lz * sy;
  const y = ly * cx + lx * sy * sx - lz * cy * sx;
  const z = ly * sx - lx * sy * cx + lz * cy * cx + lift;
  const denom = CAM_Z - z;
  return {
    x: 540 + ((x * FOCAL) / denom) * 540,
    y: 540 - ((y * FOCAL) / denom) * 540,
  };
};

// Solve the 8-dof homography src -> dst (Gauss-Jordan, partial pivoting).
// Returns [h11,h12,h13,h21,h22,h23,h31,h32] with h33 = 1.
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

const faceMatrix = (m: { rx: number; ry: number; lift: number }): string => {
  const hw = CARD_W / 2;
  const hh = CARD_H / 2;
  const rel = (p: Pt): Pt => ({
    x: p.x - FACE_LEFT,
    y: p.y - FACE_TOP,
  });
  const dst = [
    rel(projectCardCorner(-hw, hh, m.rx, m.ry, m.lift)), // top-left
    rel(projectCardCorner(hw, hh, m.rx, m.ry, m.lift)), // top-right
    rel(projectCardCorner(hw, -hh, m.rx, m.ry, m.lift)), // bottom-right
    rel(projectCardCorner(-hw, -hh, m.rx, m.ry, m.lift)), // bottom-left
  ];
  const src: Pt[] = [
    { x: 0, y: 0 },
    { x: FACE_W, y: 0 },
    { x: FACE_W, y: FACE_H },
    { x: 0, y: FACE_H },
  ];
  const [h11, h12, h13, h21, h22, h23, h31, h32] = solveHomography(src, dst);
  const f = (v: number) => v.toFixed(6);
  return `matrix3d(${f(h11)},${f(h21)},0,${f(h31)},${f(h12)},${f(h22)},0,${f(
    h32,
  )},0,0,1,0,${f(h13)},${f(h23)},0,1)`;
};

// ---------------------------------------------------------------------------
// Neon bars — OPAQUE emissive cores (they must live in the opaque framebuffer
// so the glass refracts them) + additive glow halos (visible only around the
// slab, which is correct: the frost does the smearing behind the glass).
// One warm contrast bar on the right; three ice-cyan.
// ---------------------------------------------------------------------------

const BARS = [
  { x: -1.58, y: 0.3, z: -2.75, h: 6.8, w: 0.14, rotZ: 0.09, rotY: 0.1, color: "#7cf7ff", core: 1.75, halo: 0.34, phase: 0.0 },
  { x: 0.55, y: -0.22, z: -3.35, h: 5.0, w: 0.11, rotZ: -0.06, rotY: -0.05, color: "#8fd4ee", core: 1.3, halo: 0.2, phase: 2.1 },
  { x: -2.78, y: 0.5, z: -2.6, h: 5.2, w: 0.13, rotZ: 0.15, rotY: 0.12, color: "#7cf7ff", core: 1.85, halo: 0.36, phase: 4.2 },
  { x: 2.62, y: -0.05, z: -2.85, h: 5.8, w: 0.12, rotZ: -0.13, rotY: -0.1, color: "#ffab6e", core: 1.55, halo: 0.24, phase: 1.2 },
] as const;

// ---------------------------------------------------------------------------
// TSL materials
// ---------------------------------------------------------------------------

const useSceneMaterials = () => {
  return React.useMemo(() => {
    const uTime = uniform(0);
    const uEnv = uniform(0);
    const uHover = uniform(0);
    const uVis = uniform(0);
    const uTrail = Array.from({ length: TRAIL_COUNT }, () => uniform(0));

    // --- The slab: real physical glass -------------------------------------
    const glass = new THREE.MeshPhysicalNodeMaterial({
      color: 0xeaf6ff,
      metalness: 0,
      roughness: 0.05,
      transmission: 1,
      thickness: 1.15,
      ior: 1.5,
      dispersion: 0.32,
      clearcoat: 0.7,
      clearcoatRoughness: 0.14,
      specularIntensity: 1.15,
      attenuationColor: 0xdcf4ff,
      attenuationDistance: 2.6,
    });

    // Frost band: object-space y gradient — sharp refraction on top,
    // frosted (rough) blur on the lower third. Roughness drives the
    // transmission mip LOD, so this is a real physical blur, not paint.
    const frost = oneMinus(smoothstep(-0.85, -0.4, positionLocal.y));
    glass.roughnessNode = mix(
      float(0.05),
      float(0.62).add(uHover.mul(0.12)),
      frost,
    );

    // Living fresnel rim in the accent color. The hover lift keys the RIM
    // (more edge-on surface catching light as the card tilts toward the
    // cursor) — never a flat wash across the face.
    const fresnel = pow(
      oneMinus(abs(dot(normalView, positionViewDirection))),
      3.0,
    );
    const rimBreathe = float(1).add(sin(uTime.mul(1.2)).mul(0.07).mul(uEnv));
    // Crisp accent outline hugging the slab silhouette. Emissive is immune to
    // the frost roughness, so the outline (including the bottom edge) stays
    // sharp where the frosted transmission alone would dissolve into the void.
    const edgeX = smoothstep(
      CARD_W / 2 - 0.09,
      CARD_W / 2 - 0.02,
      abs(positionLocal.x),
    );
    const edgeY = smoothstep(
      CARD_H / 2 - 0.09,
      CARD_H / 2 - 0.02,
      abs(positionLocal.y),
    );
    const outline = max(edgeX, edgeY);
    glass.emissiveNode = color(ACCENT).mul(
      fresnel
        .mul(rimBreathe.mul(1.5).add(uHover.mul(0.9)))
        .add(outline.mul(rimBreathe.mul(0.4).add(uHover.mul(0.35)))),
    );

    // --- Neon bar cores (opaque => present in the transmission backdrop) ---
    const barMats = BARS.map((b) => {
      const mat = new THREE.MeshBasicNodeMaterial();
      mat.colorNode = color(b.color).mul(
        float(b.core).add(
          sin(uTime.mul(0.9).add(b.phase)).mul(0.1).mul(uEnv),
        ),
      );
      return mat;
    });

    // --- Neon halos (additive, outside the slab only) -----------------------
    const haloMats = BARS.map((b) => {
      const mat = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const radial = smoothstep(0.5, 0.07, length(uv().sub(0.5)));
      const pulse = float(1).add(
        sin(uTime.mul(0.9).add(b.phase)).mul(0.15).mul(uEnv),
      );
      mat.colorNode = color(b.color).mul(radial.mul(b.halo).mul(pulse));
      return mat;
    });

    // --- Cursor: crisp bright dot + tight accent ring + short trail ---------
    // A cursor, not a ghost light: ~16px solid core, a tight ring halo and a
    // comet trail that only appears while the pointer is moving.
    const radialCore = smoothstep(0.5, 0.33, length(uv().sub(0.5)));
    const ringMask = smoothstep(0.24, 0.36, length(uv().sub(0.5))).mul(
      smoothstep(0.5, 0.36, length(uv().sub(0.5))),
    );
    const radialTrail = smoothstep(0.5, 0.22, length(uv().sub(0.5)));

    const cursorCore = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    cursorCore.colorNode = color("#eaffff").mul(radialCore.mul(2.6).mul(uVis));

    const cursorRing = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    cursorRing.colorNode = color(ACCENT).mul(ringMask.mul(0.5).mul(uVis));

    const trailMats = uTrail.map((uA) => {
      const mat = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      mat.colorNode = color(ACCENT).mul(radialTrail.mul(0.6).mul(uA));
      return mat;
    });

    return {
      glass,
      barMats,
      haloMats,
      cursorCore,
      cursorRing,
      trailMats,
      uTime,
      uEnv,
      uHover,
      uVis,
      uTrail,
    };
  }, []);
};

// ---------------------------------------------------------------------------
// Background — an opaque, screen-space TSL gradient (deep void, faint cyan
// core, vignette, whisper of grain). Opaque matters: the transmission
// framebuffer then contains the background, so the glass refracts it and the
// fresnel rim composites over a solid buffer.
// ---------------------------------------------------------------------------

const makeBackgroundNode = () => {
  const r = length(screenUV.sub(vec2(0.5, 0.52)));
  const base = mix(color("#0a141d"), color("#020406"), smoothstep(0.1, 0.62, r));
  const coreGlow = color(ACCENT).mul(smoothstep(0.42, 0.0, r).mul(0.03));
  const grain = mx_fractal_noise_float(screenUV.mul(150));
  return base.add(coreGlow).add(vec3(grain.mul(0.012)));
};

const SceneBackground: React.FC = () => {
  const scene = useThree((s) => s.scene);
  const node = React.useMemo(makeBackgroundNode, []);
  React.useLayoutEffect(() => {
    const prev = scene.backgroundNode;
    scene.backgroundNode = node;
    return () => {
      scene.backgroundNode = prev;
    };
  }, [scene, node]);
  return null;
};

// ---------------------------------------------------------------------------
// 3D scene
// ---------------------------------------------------------------------------

const GlassCardScene: React.FC<{ m: Motion }> = ({ m }) => {
  const mats = useSceneMaterials();

  // Frame-pure uniform updates (determinism rule 3).
  mats.uTime.value = m.t;
  mats.uEnv.value = m.env;
  mats.uHover.value = m.hover;
  mats.uVis.value = m.vis;
  for (let k = 0; k < TRAIL_COUNT; k++) {
    mats.uTrail[k].value = m.trail[k].a;
  }

  const geos = React.useMemo(
    () => ({
      card: new RoundedBoxGeometry(CARD_W, CARD_H, CARD_DEPTH, 6, 0.16),
      bars: BARS.map(
        (b) => new RoundedBoxGeometry(b.w, b.h, b.w, 3, b.w * 0.4),
      ),
      halos: BARS.map((b) => new THREE.PlaneGeometry(b.w * 8.5, b.h * 1.02)),
      core: new THREE.PlaneGeometry(0.075, 0.075),
      ring: new THREE.PlaneGeometry(0.16, 0.16),
      trail: new THREE.PlaneGeometry(0.062, 0.062),
    }),
    [],
  );

  const cursorWorld = screenToCursorWorld(m.cursor.x, m.cursor.y);
  const trailWorld = m.trail.map((p) => screenToCursorWorld(p.x, p.y));

  return (
    <>
      <SceneBackground />

      {/* Lighting: cool key, faint warm fill, cyan rim from behind-left */}
      <directionalLight position={[3.5, 4.5, 5.5]} intensity={2.0} color={0xcfe8ff} />
      <directionalLight position={[-5, -1.5, 2.5]} intensity={0.35} color={0xffd9b8} />
      <pointLight position={[-3.2, 1.8, -4.5]} intensity={26} color={0x7cf7ff} />
      {/* Under-fill so the frost band refracts light instead of dissolving
          into the void — keeps the lower silhouette grounded. */}
      <pointLight position={[0, -4.2, 3.4]} intensity={9} color={0xa9dcec} />

      {/* Neon bars behind the slab */}
      {BARS.map((b, i) => {
        const bob = Math.sin(m.t * 0.7 + b.phase) * 0.07 * m.env;
        return (
          <group
            key={i}
            position={[b.x, b.y + bob, b.z]}
            rotation={[0, b.rotY, b.rotZ]}
          >
            <mesh geometry={geos.bars[i]} material={mats.barMats[i]} />
            <mesh geometry={geos.halos[i]} material={mats.haloMats[i]} />
          </group>
        );
      })}

      {/* The glass slab, spring-tilted toward the cursor */}
      <group position={[0, 0, m.lift]} rotation={[m.rx, m.ry, 0]}>
        <mesh geometry={geos.card} material={mats.glass} />
      </group>

      {/* Cursor + trail (in front of the slab) */}
      {m.vis > 0.003 && (
        <group>
          <group position={[cursorWorld.x, cursorWorld.y, CURSOR_Z]}>
            <mesh geometry={geos.ring} material={mats.cursorRing} />
            <mesh geometry={geos.core} material={mats.cursorCore} />
          </group>
          {trailWorld.map((p, k) => (
            <mesh
              key={k}
              geometry={geos.trail}
              material={mats.trailMats[k]}
              position={[p.x, p.y, CURSOR_Z]}
              scale={m.trail[k].s}
            />
          ))}
        </group>
      )}
    </>
  );
};

// ---------------------------------------------------------------------------
// HTML card face — the "real HTML stat card". Rendered in a screen-space
// HtmlInCanvas surface whose matrix3d is driven by the SAME spring/tilt
// values as the 3D slab (camera is fixed => homography attachment is exact).
// Content stays in the sharp zone; the lower third is bare frost glass.
// ---------------------------------------------------------------------------

const SPARK_HEIGHTS = [30, 46, 26, 52, 68];

const CardFace: React.FC = () => (
  <div
    style={{
      width: "100%",
      height: "100%",
      boxSizing: "border-box",
      padding: 56,
      fontFamily: fontStack,
      color: INK,
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
    }}
  >
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        fontFamily: monoStack,
        fontSize: 23,
        fontWeight: 600,
        letterSpacing: 7,
        color: "rgba(244,247,251,0.52)",
      }}
    >
      <span
        style={{
          width: 10,
          height: 10,
          borderRadius: "50%",
          background: ACCENT,
          boxShadow: `0 0 14px ${ACCENT}`,
          display: "block",
        }}
      />
      REVENUE
    </div>
    <div
      style={{
        marginTop: 16,
        fontSize: 138,
        fontWeight: 800,
        letterSpacing: -4,
        lineHeight: 0.95,
        color: INK,
      }}
    >
      $128.4K
    </div>
    <div
      style={{
        marginTop: 26,
        display: "flex",
        alignItems: "center",
        flexWrap: "nowrap",
        gap: 26,
      }}
    >
      <span
        style={{
          fontFamily: monoStack,
          fontSize: 26,
          fontWeight: 700,
          padding: "10px 20px",
          borderRadius: 999,
          color: ACCENT,
          background: "rgba(124,247,255,0.13)",
          border: "1px solid rgba(124,247,255,0.5)",
          flexShrink: 0,
          whiteSpace: "nowrap",
        }}
      >
        +12.4%
      </span>
      <span
        style={{
          fontSize: 24,
          color: "rgba(244,247,251,0.38)",
          flexShrink: 0,
          whiteSpace: "nowrap",
        }}
      >
        vs last month
      </span>
    </div>
    <div
      style={{
        marginTop: 28,
        display: "flex",
        alignItems: "flex-end",
        gap: 14,
        height: 68,
      }}
    >
      {SPARK_HEIGHTS.map((v, i) => {
        const last = i === SPARK_HEIGHTS.length - 1;
        return (
          <span
            key={i}
            style={{
              width: 46,
              height: v,
              borderRadius: 6,
              background: last ? ACCENT : "rgba(197,209,222,0.6)",
              boxShadow: last ? "0 0 18px rgba(124,247,255,0.45)" : "none",
              display: "block",
            }}
          />
        );
      })}
    </div>
  </div>
);

// ---------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------

export const GlassCard: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();

  const m = computeMotion(frame, fps);
  const transform = faceMatrix(m);

  return (
    <AbsoluteFill style={{ backgroundColor: BG }}>
      <ThreeWebGPUCanvas
        width={width}
        height={height}
        camera={{ position: [0, 0, CAM_Z], fov: 34 }}
      >
        <GlassCardScene m={m} />
      </ThreeWebGPUCanvas>
      <HtmlInCanvas
        width={FACE_W}
        height={FACE_H}
        pixelDensity={1}
        style={{
          position: "absolute",
          left: FACE_LEFT,
          top: FACE_TOP,
          transform,
          transformOrigin: "0 0",
        }}
      >
        <CardFace />
      </HtmlInCanvas>
    </AbsoluteFill>
  );
};
