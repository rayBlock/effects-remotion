import { createEffect, type EffectApplyParams, type EffectDescriptor } from "remotion";

type SurfaceMode = 0 | 1 | 2 | 3 | 4;

type WebGpuSurfaceParams = {
  mode: SurfaceMode;
  time: number;
  intensity?: number;
  bend?: number;
  progress?: number;
  scale?: number;
  seed?: number;
  mix?: number;
};

type WebGpuComputeParams = {
  time: number;
  intensity?: number;
  progress?: number;
  scale?: number;
  seed?: number;
  mix?: number;
  variant?: 0 | 1 | 2 | 3 | 4 | 5;
};

type WebGpuSurfaceState = {
  context: GPUCanvasContext;
  format: GPUTextureFormat | null;
  configuredWidth: number;
  configuredHeight: number;
  pipeline: GPURenderPipeline | null;
  sampler: GPUSampler | null;
  uniformBuffer: GPUBuffer | null;
  bindGroupLayout: GPUBindGroupLayout | null;
  sourceTexture: GPUTexture | null;
  sourceWidth: number;
  sourceHeight: number;
};

type WebGpuComputeState = WebGpuSurfaceState & {
  computePipeline: GPUComputePipeline | null;
  computeBindGroupLayout: GPUBindGroupLayout | null;
  renderPipeline: GPURenderPipeline | null;
  renderBindGroupLayout: GPUBindGroupLayout | null;
  fieldTexture: GPUTexture | null;
  fieldWidth: number;
  fieldHeight: number;
};

type SurfaceParamsWithoutMode = Omit<WebGpuSurfaceParams, "mode">;

export type WebGpuEffectPreset = (params: SurfaceParamsWithoutMode) => EffectDescriptor<unknown>;

const fullscreenVertex = /* wgsl */ `
struct VertexOut {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vertexMain(@builtin(vertex_index) vertexIndex: u32) -> VertexOut {
  var positions = array<vec2f, 6>(
    vec2f(-1.0, -1.0),
    vec2f(1.0, -1.0),
    vec2f(-1.0, 1.0),
    vec2f(-1.0, 1.0),
    vec2f(1.0, -1.0),
    vec2f(1.0, 1.0)
  );

  var uvs = array<vec2f, 6>(
    vec2f(0.0, 1.0),
    vec2f(1.0, 1.0),
    vec2f(0.0, 0.0),
    vec2f(0.0, 0.0),
    vec2f(1.0, 1.0),
    vec2f(1.0, 0.0)
  );

  var out: VertexOut;
  out.position = vec4f(positions[vertexIndex], 0.0, 1.0);
  out.uv = uvs[vertexIndex];
  return out;
}
`;

const surfaceShader = /* wgsl */ `
${fullscreenVertex}

struct Params {
  // a: time, intensity, bend, mode
  a: vec4f,
  // b: progress, scale, seed, mix
  b: vec4f,
};

@group(0) @binding(0) var sourceTexture: texture_2d<f32>;
@group(0) @binding(1) var sourceSampler: sampler;
@group(0) @binding(2) var<uniform> params: Params;

fn hash(p: vec2f) -> f32 {
  return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453123);
}

fn noise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  let a = hash(i);
  let b = hash(i + vec2f(1.0, 0.0));
  let c = hash(i + vec2f(0.0, 1.0));
  let d = hash(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

fn fbm(p: vec2f) -> f32 {
  var value = 0.0;
  var amp = 0.5;
  var freq = 1.0;
  for (var i = 0; i < 5; i = i + 1) {
    value += noise(p * freq) * amp;
    freq *= 2.07;
    amp *= 0.52;
  }
  return value;
}

fn safeUv(uv: vec2f) -> vec2f {
  return clamp(uv, vec2f(0.001), vec2f(0.999));
}

fn sampleSource(uv: vec2f) -> vec4f {
  return textureSample(sourceTexture, sourceSampler, safeUv(uv));
}

fn signal(uv: vec2f, source: vec4f, time: f32, intensity: f32, bend: f32, seed: f32) -> vec4f {
  let carrier = sin(uv.x * 18.0 + time * 0.043 + sin(uv.y * 9.0 - time * 0.027 + seed));
  let pulse = sin((uv.x + uv.y) * 26.0 - time * 0.064);
  let field = carrier * 0.5 + 0.5;
  let displaced = sampleSource(uv + vec2f(carrier * 0.018 * bend, pulse * 0.011 * bend));
  let scan = smoothstep(0.48, 0.5, fract((uv.y + time * 0.0035) * 58.0));
  let grid = smoothstep(0.965, 1.0, max(fract(uv.x * 10.0), fract(uv.y * 6.0)));
  let sparks = step(0.988, hash(floor((uv + vec2f(time * 0.002, -time * 0.001)) * 90.0 + seed)));
  let signalColor = mix(vec3f(0.02, 0.86, 0.78), vec3f(1.0, 0.82, 0.22), field) + vec3f(1.0, 0.12, 0.36) * sparks * 0.7;
  let luma = dot(displaced.rgb, vec3f(0.299, 0.587, 0.114));
  let graded = mix(displaced.rgb, displaced.rgb * vec3f(0.78, 1.08, 1.16) + signalColor * luma, intensity * 0.45);
  let overlay = signalColor * (field * 0.28 + scan * 0.14 + grid * 0.3 + sparks * 0.46) * intensity * displaced.a;
  return vec4f(graded + overlay, displaced.a * source.a);
}

fn liquidLens(uv: vec2f, time: f32, intensity: f32, bend: f32, scale: f32, seed: f32) -> vec4f {
  let centerA = vec2f(0.34 + sin(time * 0.018 + seed) * 0.09, 0.42 + cos(time * 0.014) * 0.08);
  let centerB = vec2f(0.72 + cos(time * 0.013 + seed) * 0.08, 0.62 + sin(time * 0.021) * 0.1);
  let toA = uv - centerA;
  let toB = uv - centerB;
  let vortexA = vec2f(-toA.y, toA.x) / (dot(toA, toA) * 15.0 + 0.24);
  let vortexB = vec2f(toB.y, -toB.x) / (dot(toB, toB) * 18.0 + 0.28);
  let turbulent = fbm(uv * (8.0 + scale * 12.0) + vec2f(time * 0.018, -time * 0.012));
  let offset = (vortexA + vortexB) * 0.016 * bend + vec2f(turbulent - 0.5, noise(uv * 14.0 - time * 0.01) - 0.5) * 0.038 * bend;
  let red = sampleSource(uv + offset * 1.35 + vec2f(0.006, 0.0) * intensity).r;
  let green = sampleSource(uv + offset).g;
  let blue = sampleSource(uv + offset * 0.65 - vec2f(0.006, 0.0) * intensity).b;
  let base = sampleSource(uv + offset);
  let caustic = pow(max(0.0, sin((turbulent + uv.x * 0.7 + uv.y * 0.45) * 18.0 + time * 0.055)), 8.0);
  let membrane = mix(vec3f(0.0, 0.25, 0.28), vec3f(0.95, 0.82, 0.28), turbulent) * 0.42 * intensity;
  let lensGlow = vec3f(0.0, 0.9, 0.82) * caustic * intensity * 0.82;
  return vec4f(vec3f(red, green, blue) * (0.74 + intensity * 0.35) + membrane + lensGlow, base.a);
}

fn dataMosaic(uv: vec2f, time: f32, intensity: f32, progress: f32, scale: f32, seed: f32) -> vec4f {
  let cells = 18.0 + scale * 58.0;
  let cellUv = (floor(uv * cells) + 0.5) / cells;
  let base = sampleSource(cellUv);
  let px = 1.0 / cells;
  let right = sampleSource(cellUv + vec2f(px, 0.0));
  let down = sampleSource(cellUv + vec2f(0.0, px));
  let edge = length(base.rgb - right.rgb) + length(base.rgb - down.rgb);
  let pulse = step(0.82, noise(floor(uv * cells) + vec2f(seed, floor(time * 0.16))));
  let reveal = smoothstep(progress - 0.18, progress + 0.2, uv.x + noise(cellUv * 12.0 + seed) * 0.18);
  let amber = vec3f(1.0, 0.76, 0.25);
  let cyan = vec3f(0.0, 0.78, 0.8);
  let line = step(0.94, fract(uv.x * cells)) + step(0.94, fract(uv.y * cells));
  let map = mix(cyan, amber, clamp(edge * 2.6 + pulse * 0.5, 0.0, 1.0));
  let color = mix(base.rgb, map, intensity * (0.32 + reveal * 0.5)) + line * map * 0.08 * intensity;
  return vec4f(color, base.a);
}

fn fieldSynth(uv: vec2f, source: vec4f, time: f32, intensity: f32, progress: f32, scale: f32, seed: f32) -> vec4f {
  let p = (uv - 0.5) * vec2f(1.78, 1.0);
  let rings = sin(length(p) * (34.0 + scale * 18.0) - time * 0.08);
  let flow = fbm(uv * (5.0 + scale * 8.0) + vec2f(time * 0.014 + seed, -time * 0.011));
  let contour = smoothstep(0.035, 0.0, abs(fract(flow * 7.0 + progress * 2.0) - 0.5) - 0.455);
  let beams = smoothstep(0.92, 1.0, sin((atan2(p.y, p.x) + flow * 0.85) * 9.0 + time * 0.035) * 0.5 + 0.5);
  let material = mix(vec3f(0.02, 0.22, 0.24), vec3f(0.96, 0.9, 0.34), rings * 0.5 + 0.5);
  material *= 0.62 + flow * 1.28;
  material += vec3f(0.0, 0.98, 0.78) * contour * 1.05;
  material += vec3f(1.0, 0.12, 0.36) * beams * 0.48;
  material += vec3f(0.0, 0.55, 0.5) * smoothstep(0.64, 0.96, flow) * 0.52;
  return vec4f(mix(source.rgb * 0.5, material, intensity), source.a);
}

fn portalWipe(uv: vec2f, time: f32, intensity: f32, progress: f32, scale: f32, seed: f32) -> vec4f {
  let centered = uv - 0.5;
  let radius = length(centered * vec2f(1.6, 1.0));
  let turbulence = fbm(uv * (8.0 + scale * 12.0) + vec2f(seed, time * 0.012));
  let angularish = sin(centered.x * 18.0 + centered.y * 13.0 + time * 0.04) * cos(centered.x * -9.0 + centered.y * 16.0 - time * 0.025);
  let threshold = progress * 1.32 - 0.12 + turbulence * 0.16 + angularish * 0.035;
  let mask = smoothstep(threshold - 0.04, threshold + 0.04, radius);
  let edge = 1.0 - smoothstep(0.025, 0.085, abs(radius - threshold));
  let tunnelUv = 0.5 + centered * (1.0 + (1.0 - progress) * 0.28 + edge * 0.12);
  let warped = sampleSource(tunnelUv + vec2f(cos(centered.y * 11.0 + time * 0.03), sin(centered.x * 10.0 - time * 0.02)) * edge * 0.025 * intensity);
  let portal = vec3f(0.0, 0.9, 0.82) * edge + vec3f(1.0, 0.82, 0.28) * pow(edge, 3.0);
  let shards = step(0.965, hash(floor(uv * 72.0 + time * 0.13 + seed))) * (1.0 - mask);
  let tunnel = mix(vec3f(0.0, 0.16, 0.18), vec3f(0.74, 0.84, 0.32), fbm(uv * 7.0 + time * 0.01 + seed));
  let color = warped.rgb * (0.38 + mask * 0.52) + tunnel * (0.42 + edge * 0.5) + portal * intensity + shards * vec3f(1.0, 0.2, 0.42);
  return vec4f(color, warped.a);
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  let time = params.a.x;
  let intensity = params.a.y;
  let bend = params.a.z;
  let mode = params.a.w;
  let progress = params.b.x;
  let scale = params.b.y;
  let seed = params.b.z;
  let mixAmount = params.b.w;
  let source = sampleSource(in.uv);

  var outColor = signal(in.uv, source, time, intensity, bend, seed);
  if (mode > 0.5 && mode < 1.5) {
    outColor = liquidLens(in.uv, time, intensity, bend, scale, seed);
  } else if (mode > 1.5 && mode < 2.5) {
    outColor = dataMosaic(in.uv, time, intensity, progress, scale, seed);
  } else if (mode > 2.5 && mode < 3.5) {
    outColor = fieldSynth(in.uv, source, time, intensity, progress, scale, seed);
  } else if (mode > 3.5) {
    outColor = portalWipe(in.uv, time, intensity, progress, scale, seed);
  }

  let modeTint = mix(vec3f(0.0, 0.82, 0.72), vec3f(1.0, 0.72, 0.18), fract(mode * 0.27 + 0.18));
  let liveField = 0.5 + 0.5 * sin(in.uv.x * (8.0 + mode * 3.0) + in.uv.y * (5.0 + scale * 8.0) + time * 0.035 + seed);
  let fallback = modeTint * (0.12 + 0.34 * liveField) * intensity;
  return vec4f(mix(source.rgb, outColor.rgb + fallback, mixAmount), 1.0);
}
`;

const computeShader = /* wgsl */ `
struct Params {
  a: vec4f,
  b: vec4f,
};

@group(0) @binding(0) var fieldTexture: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(1) var<uniform> params: Params;

fn hash(p: vec2f) -> f32 {
  return fract(sin(dot(p, vec2f(41.7, 289.1))) * 43758.5453123);
}

fn orb(uv: vec2f, center: vec2f, radius: f32) -> f32 {
  return smoothstep(radius, 0.0, length(uv - center));
}

@compute @workgroup_size(8, 8)
fn computeMain(@builtin(global_invocation_id) id: vec3u) {
  let dims = textureDimensions(fieldTexture);
  if (id.x >= dims.x || id.y >= dims.y) {
    return;
  }

  let time = params.a.x;
  let intensity = params.a.y;
  let mode = params.a.w;
  let progress = params.b.x;
  let scale = params.b.y;
  let seed = params.b.z;
  let uv = (vec2f(id.xy) + 0.5) / vec2f(dims);
  let p = uv - 0.5;
  let wave = sin((p.x * 9.0 + p.y * 6.0) * (1.0 + scale) + time * 0.05);
  var density = 0.0;

  for (var i = 0; i < 5; i = i + 1) {
    let fi = f32(i);
    let center = vec2f(
      0.5 + sin(time * (0.012 + fi * 0.0019) + seed + fi * 1.7) * (0.18 + 0.02 * sin(fi)),
      0.5 + cos(time * (0.015 + fi * 0.0014) + seed * 0.7 + fi * 1.1) * (0.2 + 0.025 * cos(fi))
    );
    density += orb(uv, center, 0.11 + 0.018 * sin(fi + time * 0.02));
  }

  let cellId = floor(uv * (40.0 + scale * 50.0));
  let cellSeed = hash(cellId + vec2f(seed, seed * 1.37));
  let twinkle = 0.5 + 0.5 * sin(time * (0.024 + cellSeed * 0.018) + cellSeed * 6.2831 + seed);
  let cells = smoothstep(0.62, 0.98, twinkle) * smoothstep(0.48, 0.95, cellSeed);
  let sweep = smoothstep(progress - 0.22, progress + 0.22, uv.x + sin(uv.y * 8.0 + time * 0.04) * 0.08);
  var energy = clamp(density * 0.34 + wave * 0.18 + cells * 0.38 + sweep * 0.22, 0.0, 1.0);
  var color = mix(vec3f(0.01, 0.08, 0.11), vec3f(0.0, 0.9, 0.78), energy);

  if (mode > 0.5 && mode < 1.5) {
    let river = sin((uv.x * 7.0 + uv.y * 16.0) + sin(uv.y * 9.0 + time * 0.026) * 2.2 - time * 0.052);
    let caustic = pow(max(0.0, river * 0.5 + 0.5), 7.0);
    let membrane = smoothstep(0.38, 0.82, density + caustic * 0.34);
    energy = clamp(membrane * 0.76 + wave * 0.12 + sweep * 0.18, 0.0, 1.0);
    color = mix(vec3f(0.0, 0.11, 0.12), vec3f(0.0, 0.82, 0.74), energy);
    color += vec3f(1.0, 0.78, 0.22) * caustic * 0.45;
  } else if (mode > 1.5 && mode < 2.5) {
    let band = 0.5 + 0.5 * sin(uv.x * 8.0 + uv.y * 4.4 - time * 0.035 + seed);
    let fracture = smoothstep(0.82, 1.0, sin(uv.x * 26.0 - uv.y * 11.0 + time * 0.08 + seed) * 0.5 + 0.5);
    let shred = smoothstep(0.72, 0.98, sin((uv.y * 42.0) + time * 0.12 + seed) * 0.5 + 0.5);
    energy = clamp(band * 0.32 + fracture * 0.38 + shred * cells * 0.34 + density * 0.18, 0.0, 1.0);
    color = mix(vec3f(0.16, 0.05, 0.08), vec3f(0.88, 0.1, 0.24), energy);
    color += vec3f(1.0, 0.82, 0.2) * fracture * 0.18;
  } else if (mode > 2.5 && mode < 3.5) {
    let bars = smoothstep(0.64, 1.0, sin(uv.x * 96.0 + time * 0.08) * 0.5 + 0.5);
    let scan = smoothstep(0.018, 0.0, abs(fract((uv.y + time * 0.004) * 30.0) - 0.5) - 0.48);
    let heat = smoothstep(0.2, 1.0, density + bars * 0.22 + cells * 0.28);
    energy = clamp(heat * 0.75 + scan * 0.2 + sweep * 0.2, 0.0, 1.0);
    color = mix(vec3f(0.03, 0.05, 0.1), vec3f(1.0, 0.72, 0.18), energy);
    color = mix(color, vec3f(0.96, 0.08, 0.26), bars * cells * 0.45);
  } else if (mode > 3.5 && mode < 4.5) {
    let r = length(p * vec2f(1.68, 1.0));
    let iris = 1.0 - smoothstep(progress * 0.95 + 0.05, progress * 0.95 + 0.18, r);
    let ring = smoothstep(0.036, 0.0, abs(r - (progress * 0.82 + 0.12)));
    let tunnel = sin((r * 38.0 - time * 0.09) + sin(uv.x * 11.0 + seed) * 1.6) * 0.5 + 0.5;
    energy = clamp(iris * 0.48 + ring * 0.92 + tunnel * 0.26 + density * 0.12, 0.0, 1.0);
    color = mix(vec3f(0.02, 0.03, 0.08), vec3f(0.0, 0.82, 0.78), energy);
    color += vec3f(1.0, 0.78, 0.24) * ring * 0.74;
  } else if (mode > 4.5) {
    let tile = floor(uv * vec2f(34.0 + scale * 28.0, 18.0 + scale * 18.0));
    let tileSeed = hash(tile + seed);
    let phase = sin(time * (0.018 + tileSeed * 0.02) + tileSeed * 9.0);
    let outline = step(0.985, fract(uv.x * (30.0 + scale * 22.0))) + step(0.975, fract(uv.y * (16.0 + scale * 14.0)));
    energy = clamp((phase * 0.5 + 0.5) * smoothstep(0.35, 0.9, tileSeed) + outline * 0.22 + sweep * 0.18, 0.0, 1.0);
    color = mix(vec3f(0.01, 0.07, 0.09), vec3f(0.0, 0.66, 0.62), energy);
    color += vec3f(0.98, 0.82, 0.24) * outline * 0.08;
  }

  let hot = vec3f(1.0, 0.78, 0.2) * pow(energy, 5.0);
  textureStore(fieldTexture, vec2i(id.xy), vec4f((color + hot) * intensity, 1.0));
}
`;

const computeRenderShader = /* wgsl */ `
${fullscreenVertex}

struct Params {
  a: vec4f,
  b: vec4f,
};

@group(0) @binding(0) var fieldTexture: texture_2d<f32>;
@group(0) @binding(1) var sourceTexture: texture_2d<f32>;
@group(0) @binding(2) var sourceSampler: sampler;
@group(0) @binding(3) var<uniform> params: Params;

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  let time = params.a.x;
  let mode = params.a.w;
  let progress = params.b.x;
  let field = textureSample(fieldTexture, sourceSampler, in.uv);
  var uv = in.uv;

  if (mode > 0.5 && mode < 1.5) {
    let flow = vec2f(
      sin(in.uv.y * 10.0 + time * 0.028),
      cos(in.uv.x * 8.0 - time * 0.022)
    ) * 0.024;
    uv = clamp(in.uv + flow * (0.35 + field.r), vec2f(0.001), vec2f(0.999));
  } else if (mode > 1.5 && mode < 2.5) {
    let slice = floor(in.uv.y * 18.0);
    uv = clamp(in.uv + vec2f(sin(slice * 1.7 + time * 0.075) * 0.012 * field.g, 0.0), vec2f(0.001), vec2f(0.999));
  } else if (mode > 2.5 && mode < 3.5) {
    let cells = vec2f(42.0, 24.0);
    uv = (floor(in.uv * cells) + 0.5) / cells;
  } else if (mode > 3.5 && mode < 4.5) {
    let centered = in.uv - 0.5;
    let r = length(centered * vec2f(1.68, 1.0));
    uv = clamp(0.5 + centered * (1.0 + (1.0 - progress) * 0.18 + field.g * 0.16 + r * 0.06), vec2f(0.001), vec2f(0.999));
  } else if (mode > 4.5) {
    let cells = vec2f(28.0, 16.0);
    let snapped = (floor(in.uv * cells) + 0.5) / cells;
    uv = mix(in.uv, snapped, 0.62);
  }

  let source = textureSample(sourceTexture, sourceSampler, uv);
  let mixAmount = params.b.w;
  let luma = dot(source.rgb, vec3f(0.299, 0.587, 0.114));
  var color = mix(source.rgb, field.rgb + source.rgb * luma * 0.34, mixAmount);

  if (mode > 1.5 && mode < 2.5) {
    let red = textureSample(sourceTexture, sourceSampler, clamp(uv + vec2f(0.01, 0.0), vec2f(0.001), vec2f(0.999))).r;
    let blue = textureSample(sourceTexture, sourceSampler, clamp(uv - vec2f(0.012, 0.0), vec2f(0.001), vec2f(0.999))).b;
    color = mix(color, vec3f(red, source.g, blue) + field.rgb * 0.8, mixAmount * 0.82);
  }

  return vec4f(color, max(source.a, field.a));
}
`;

const clampNumber = (value: number | undefined, fallback: number, min: number, max: number) =>
  Math.max(min, Math.min(value ?? fallback, max));

const getExternalSourceSize = (source: CanvasImageSource, fallbackWidth: number, fallbackHeight: number) => {
  if ("displayWidth" in source && "displayHeight" in source) {
    return { width: source.displayWidth, height: source.displayHeight };
  }

  if ("videoWidth" in source && "videoHeight" in source) {
    return { width: source.videoWidth, height: source.videoHeight };
  }

  if ("naturalWidth" in source && "naturalHeight" in source) {
    return { width: source.naturalWidth, height: source.naturalHeight };
  }

  if ("width" in source && "height" in source) {
    return { width: Number(source.width), height: Number(source.height) };
  }

  return { width: fallbackWidth, height: fallbackHeight };
};

const createBaseState = (target: HTMLCanvasElement): WebGpuSurfaceState => {
  const context = target.getContext("webgpu");

  if (!context) {
    throw new Error("Failed to acquire WebGPU context for custom WebGPU effect.");
  }

  return {
    context,
    format: null,
    configuredWidth: 0,
    configuredHeight: 0,
    pipeline: null,
    sampler: null,
    uniformBuffer: null,
    bindGroupLayout: null,
    sourceTexture: null,
    sourceWidth: 0,
    sourceHeight: 0,
  };
};

const ensureSourceTexture = (device: GPUDevice, state: WebGpuSurfaceState, width: number, height: number) => {
  if (state.sourceTexture && state.sourceWidth === width && state.sourceHeight === height) {
    return state.sourceTexture;
  }

  state.sourceTexture?.destroy();
  state.sourceTexture = device.createTexture({
    size: { width, height },
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  state.sourceWidth = width;
  state.sourceHeight = height;

  return state.sourceTexture;
};

const ensureFieldTexture = (device: GPUDevice, state: WebGpuComputeState, width: number, height: number) => {
  if (state.fieldTexture && state.fieldWidth === width && state.fieldHeight === height) {
    return state.fieldTexture;
  }

  state.fieldTexture?.destroy();
  state.fieldTexture = device.createTexture({
    size: { width, height },
    format: "rgba8unorm",
    usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  state.fieldWidth = width;
  state.fieldHeight = height;

  return state.fieldTexture;
};

const initializeSurfacePipeline = (device: GPUDevice, state: WebGpuSurfaceState, format: GPUTextureFormat) => {
  if (state.pipeline && state.format === format) {
    return;
  }

  const bindGroupLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
    ],
  });

  state.pipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] }),
    vertex: {
      module: device.createShaderModule({ code: surfaceShader }),
      entryPoint: "vertexMain",
    },
    fragment: {
      module: device.createShaderModule({ code: surfaceShader }),
      entryPoint: "fragmentMain",
      targets: [{ format }],
    },
    primitive: { topology: "triangle-list" },
  });
  state.bindGroupLayout = bindGroupLayout;
  state.sampler = device.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge",
  });
  state.uniformBuffer = device.createBuffer({
    size: 32,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  state.format = format;
};

const initializeComputePipelines = (device: GPUDevice, state: WebGpuComputeState, format: GPUTextureFormat) => {
  if (state.computePipeline && state.renderPipeline && state.format === format) {
    return;
  }

  const computeBindGroupLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, storageTexture: { access: "write-only", format: "rgba8unorm" } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
    ],
  });
  const renderBindGroupLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
    ],
  });

  state.computePipeline = device.createComputePipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [computeBindGroupLayout] }),
    compute: {
      module: device.createShaderModule({ code: computeShader }),
      entryPoint: "computeMain",
    },
  });
  state.renderPipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [renderBindGroupLayout] }),
    vertex: {
      module: device.createShaderModule({ code: computeRenderShader }),
      entryPoint: "vertexMain",
    },
    fragment: {
      module: device.createShaderModule({ code: computeRenderShader }),
      entryPoint: "fragmentMain",
      targets: [{ format }],
    },
    primitive: { topology: "triangle-list" },
  });
  state.computeBindGroupLayout = computeBindGroupLayout;
  state.renderBindGroupLayout = renderBindGroupLayout;
  state.sampler = device.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge",
  });
  state.uniformBuffer = device.createBuffer({
    size: 32,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  state.format = format;
};

const configureTarget = (target: HTMLCanvasElement, state: WebGpuSurfaceState, device: GPUDevice, width: number, height: number) => {
  const format = navigator.gpu.getPreferredCanvasFormat();

  if (target.width !== width) {
    target.width = width;
  }

  if (target.height !== height) {
    target.height = height;
  }

  if (state.format !== format || state.configuredWidth !== width || state.configuredHeight !== height) {
    state.context.configure({
      device,
      format,
      alphaMode: "premultiplied",
    });
    state.configuredWidth = width;
    state.configuredHeight = height;
  }

  return format;
};

const writeUniforms = (
  device: GPUDevice,
  buffer: GPUBuffer,
  values: {
    time: number;
    intensity: number;
    bend: number;
    mode: number;
    progress: number;
    scale: number;
    seed: number;
    mix: number;
  },
) => {
  device.queue.writeBuffer(
    buffer,
    0,
    new Float32Array([values.time, values.intensity, values.bend, values.mode, values.progress, values.scale, values.seed, values.mix]),
  );
};

const validateTime = (time: number, label: string) => {
  if (typeof time !== "number" || !Number.isFinite(time)) {
    throw new Error(`${label} requires a finite time param.`);
  }
};

const webGpuSurface = createEffect<WebGpuSurfaceParams, WebGpuSurfaceState>({
  type: "custom-webgpu-surface-lab",
  label: "WebGPU Surface Lab",
  documentationLink: null,
  backend: "webgpu",
  schema: {},
  calculateKey: (params) => JSON.stringify(params),
  validateParams: (params) => validateTime(params.time, "webGpuSurface"),
  setup: createBaseState,
  apply: ({ source, target, state, params, width, height, gpuDevice }: EffectApplyParams<WebGpuSurfaceParams, WebGpuSurfaceState>) => {
    if (!gpuDevice) {
      throw new Error("Remotion did not provide a GPUDevice for the WebGPU effect.");
    }

    const device = gpuDevice as GPUDevice;
    const format = configureTarget(target, state, device, width, height);
    initializeSurfacePipeline(device, state, format);

    if (!state.pipeline || !state.sampler || !state.uniformBuffer || !state.bindGroupLayout) {
      throw new Error("WebGPU surface pipeline did not initialize.");
    }

    const sourceSize = getExternalSourceSize(source, width, height);
    const sourceTexture = ensureSourceTexture(device, state, sourceSize.width, sourceSize.height);
    device.queue.copyExternalImageToTexture(
      { source: source as ImageBitmap | HTMLCanvasElement | OffscreenCanvas },
      { texture: sourceTexture },
      sourceSize,
    );
    writeUniforms(device, state.uniformBuffer, {
      time: params.time,
      intensity: clampNumber(params.intensity, 0.7, 0, 1.8),
      bend: clampNumber(params.bend, 0.5, 0, 2.5),
      mode: params.mode,
      progress: clampNumber(params.progress, 0, 0, 1),
      scale: clampNumber(params.scale, 0.5, 0, 2),
      seed: params.seed ?? 0,
      mix: clampNumber(params.mix, 1, 0, 1),
    });

    const bindGroup = device.createBindGroup({
      layout: state.bindGroupLayout,
      entries: [
        { binding: 0, resource: sourceTexture.createView() },
        { binding: 1, resource: state.sampler },
        { binding: 2, resource: { buffer: state.uniformBuffer } },
      ],
    });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: state.context.getCurrentTexture().createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });

    pass.setPipeline(state.pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(6);
    pass.end();
    device.queue.submit([encoder.finish()]);
  },
  cleanup: (state) => {
    state.sourceTexture?.destroy();
    state.uniformBuffer?.destroy();
  },
});

export const webGpuComputeField = createEffect<WebGpuComputeParams, WebGpuComputeState>({
  type: "custom-webgpu-compute-field",
  label: "WebGPU Compute Field",
  documentationLink: null,
  backend: "webgpu",
  schema: {},
  calculateKey: (params) => JSON.stringify(params),
  validateParams: (params) => validateTime(params.time, "webGpuComputeField"),
  setup: (target) => ({
    ...createBaseState(target),
    computePipeline: null,
    computeBindGroupLayout: null,
    renderPipeline: null,
    renderBindGroupLayout: null,
    fieldTexture: null,
    fieldWidth: 0,
    fieldHeight: 0,
  }),
  apply: ({ source, target, state, params, width, height, gpuDevice }: EffectApplyParams<WebGpuComputeParams, WebGpuComputeState>) => {
    if (!gpuDevice) {
      throw new Error("Remotion did not provide a GPUDevice for the WebGPU compute effect.");
    }

    const device = gpuDevice as GPUDevice;
    const format = configureTarget(target, state, device, width, height);
    initializeComputePipelines(device, state, format);

    if (
      !state.computePipeline ||
      !state.renderPipeline ||
      !state.computeBindGroupLayout ||
      !state.renderBindGroupLayout ||
      !state.sampler ||
      !state.uniformBuffer
    ) {
      throw new Error("WebGPU compute pipelines did not initialize.");
    }

    const fieldTexture = ensureFieldTexture(device, state, width, height);
    const sourceSize = getExternalSourceSize(source, width, height);
    const sourceTexture = ensureSourceTexture(device, state, sourceSize.width, sourceSize.height);
    device.queue.copyExternalImageToTexture(
      { source: source as ImageBitmap | HTMLCanvasElement | OffscreenCanvas },
      { texture: sourceTexture },
      sourceSize,
    );
    writeUniforms(device, state.uniformBuffer, {
      time: params.time,
      intensity: clampNumber(params.intensity, 0.8, 0, 1.8),
      bend: 0,
      mode: params.variant ?? 0,
      progress: clampNumber(params.progress, 0, 0, 1),
      scale: clampNumber(params.scale, 0.5, 0, 2),
      seed: params.seed ?? 0,
      mix: clampNumber(params.mix, 1, 0, 1),
    });

    const computeBindGroup = device.createBindGroup({
      layout: state.computeBindGroupLayout,
      entries: [
        { binding: 0, resource: fieldTexture.createView() },
        { binding: 1, resource: { buffer: state.uniformBuffer } },
      ],
    });
    const renderBindGroup = device.createBindGroup({
      layout: state.renderBindGroupLayout,
      entries: [
        { binding: 0, resource: fieldTexture.createView() },
        { binding: 1, resource: sourceTexture.createView() },
        { binding: 2, resource: state.sampler },
        { binding: 3, resource: { buffer: state.uniformBuffer } },
      ],
    });
    const encoder = device.createCommandEncoder();
    const computePass = encoder.beginComputePass();
    computePass.setPipeline(state.computePipeline);
    computePass.setBindGroup(0, computeBindGroup);
    computePass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
    computePass.end();

    const renderPass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: state.context.getCurrentTexture().createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });
    renderPass.setPipeline(state.renderPipeline);
    renderPass.setBindGroup(0, renderBindGroup);
    renderPass.draw(6);
    renderPass.end();

    device.queue.submit([encoder.finish()]);
  },
  cleanup: (state) => {
    state.sourceTexture?.destroy();
    state.fieldTexture?.destroy();
    state.uniformBuffer?.destroy();
  },
});

export const webGpuSignal: WebGpuEffectPreset = (params) => webGpuSurface({ ...params, mode: 0 });
export const webGpuLiquidLens: WebGpuEffectPreset = (params) => webGpuSurface({ ...params, mode: 1 });
export const webGpuDataMosaic: WebGpuEffectPreset = (params) => webGpuSurface({ ...params, mode: 2 });
export const webGpuFieldSynth: WebGpuEffectPreset = (params) => webGpuSurface({ ...params, mode: 3 });
export const webGpuPortalWipe: WebGpuEffectPreset = (params) => webGpuSurface({ ...params, mode: 4 });
